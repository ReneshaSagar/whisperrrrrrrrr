import { getDb, saveDb, WisprMeetingRecord } from '@/lib/db';
import { getOrCreateWisprConnectionRecord } from './oauthManager';
import { resolveDiscoveredToolName } from './toolRegistry';
import { invokeWisprMcpTool } from './connectionManager';
import { buildWisprProvenance } from './responseNormalizer';
import { WisprConnectionState } from './types';

export interface MeetingQueryResult {
  ok: boolean;
  state: WisprConnectionState;
  meetings: any[];
  rawText?: string;
  toolUsed?: string;
  injectionWarning?: boolean;
  error?: string;
}

/**
 * Searches real meetings from the user's connected Wispr Flow MCP account using dynamically
 * discovered tools (e.g. search_meetings). Never fabricates meetings when disconnected.
 */
export async function searchWisprMeetings(params: {
  organizationId: string;
  userId: string;
  query?: string;
  limit?: number;
  origin?: string;
}): Promise<MeetingQueryResult> {
  const conn = getOrCreateWisprConnectionRecord(params.organizationId, params.userId);
  if (conn.status !== 'CONNECTED' && !conn.encryptedTokens) {
    return {
      ok: false,
      state: conn.status === 'DISCONNECTED' ? 'DISCONNECTED' : 'NOT_CONNECTED',
      meetings: [],
      error: 'Wispr Flow is not connected. Connect your account to retrieve recruiter meeting context.',
    };
  }

  const candidateTool =
    resolveDiscoveredToolName(conn.discoveredTools || [], ['search_meetings', 'list_meetings'], 'MEETINGS') ||
    { name: 'search_meetings', category: 'MEETINGS' as const, readOnly: true };

  const args: Record<string, any> = {};
  if (params.query) args.query = params.query;
  if (params.limit) args.limit = params.limit;

  const res = await invokeWisprMcpTool<any>({
    organizationId: params.organizationId,
    userId: params.userId,
    toolName: candidateTool.name,
    args,
    origin: params.origin,
  });

  if (!res.ok) {
    return {
      ok: false,
      state: res.state,
      meetings: [],
      toolUsed: candidateTool.name,
      error: res.error,
    };
  }

  const rawItems: any[] = Array.isArray(res.data)
    ? res.data
    : Array.isArray(res.data?.meetings)
    ? res.data.meetings
    : Array.isArray(res.data?.items)
    ? res.data.items
    : [];

  // Cache metadata safely under tenant/user isolation with retention policy TTL
  if (rawItems.length > 0) {
    const db = getDb();
    if (!db.wisprMeetings) db.wisprMeetings = [];
    const org = (db.organizations || []).find((o) => o.id === params.organizationId);
    const retentionDays = org?.retentionPolicyDays || 90;
    const expiresAt = new Date(Date.now() + retentionDays * 86400 * 1000).toISOString();

    for (const item of rawItems.slice(0, 25)) {
      const extId = String(item.meeting_id || item.id || item.uuid || '');
      if (!extId) continue;
      const now = new Date().toISOString();
      const existingIdx = db.wisprMeetings.findIndex(
        (m) => m.organizationId === params.organizationId && m.userId === params.userId && m.externalMeetingId === extId
      );
      const record: WisprMeetingRecord = {
        id: existingIdx >= 0 ? db.wisprMeetings[existingIdx].id : `wm_${extId.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
        organizationId: params.organizationId,
        userId: params.userId,
        externalMeetingId: extId,
        title: String(item.title || item.name || 'Wispr Meeting'),
        startTime: item.start_time || item.startTime,
        endTime: item.end_time || item.endTime,
        participants: Array.isArray(item.participants)
          ? item.participants.map((p: any) => (typeof p === 'string' ? p : p.name || p.email)).filter(Boolean)
          : undefined,
        summary: item.summary || item.flow_summary || item.concise_summary,
        provenance: buildWisprProvenance({
          sourceRecordId: extId,
          sourceDate: item.start_time || item.created_at || now,
          sourceType: 'PANEL_DISCUSSION',
        }),
        expiresAt,
        createdAt: existingIdx >= 0 ? db.wisprMeetings[existingIdx].createdAt : now,
        updatedAt: now,
      };
      if (existingIdx >= 0) db.wisprMeetings[existingIdx] = record;
      else db.wisprMeetings.unshift(record);
    }
    saveDb(db);
  }

  return {
    ok: true,
    state: res.state,
    meetings: rawItems,
    rawText: res.rawText,
    toolUsed: candidateTool.name,
    injectionWarning: res.injectionWarning,
  };
}

export async function getWisprMeetingDetails(params: {
  organizationId: string;
  userId: string;
  meetingId: string;
  origin?: string;
}) {
  const conn = getOrCreateWisprConnectionRecord(params.organizationId, params.userId);
  const tool =
    resolveDiscoveredToolName(conn.discoveredTools || [], ['get_meeting', 'get_meeting_details'], 'MEETINGS') ||
    { name: 'get_meeting' };

  return invokeWisprMcpTool<any>({
    organizationId: params.organizationId,
    userId: params.userId,
    toolName: tool.name,
    args: { meeting_id: params.meetingId },
    origin: params.origin,
  });
}
