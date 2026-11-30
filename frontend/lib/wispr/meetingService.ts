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

export function parseStructuredMcpPayload<T = any>(res: {
  data?: T | null;
  structuredContent?: T | null;
  rawText?: string;
}): T | null {
  if (res.structuredContent && typeof res.structuredContent === 'object') {
    return res.structuredContent;
  }
  if (res.data && typeof res.data === 'object') {
    return res.data;
  }
  if (typeof res.rawText === 'string' && res.rawText.trim().startsWith('{')) {
    try {
      return JSON.parse(res.rawText) as T;
    } catch {
      return null;
    }
  }
  if (typeof res.rawText === 'string' && res.rawText.trim().startsWith('[')) {
    try {
      return JSON.parse(res.rawText) as T;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Searches real meetings from the user's connected Wispr Flow MCP account using dynamically
 * discovered tools (e.g. search_meetings). Never fabricates meetings when disconnected.
 */
export async function searchWisprMeetings(params: {
  organizationId: string;
  userId: string;
  query?: string;
  field?: 'title' | 'content' | 'both';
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
  if (params.field && (candidateTool as any).inputSchema?.properties?.field) {
    args.field = params.field;
  }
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

  const payload = parseStructuredMcpPayload<any>(res);
  const rawItems: any[] = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.meetings)
    ? payload.meetings
    : Array.isArray(payload?.items)
    ? payload.items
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
      const participantsRaw = item.participants || item.attendees;
      const record: WisprMeetingRecord = {
        id: existingIdx >= 0 ? db.wisprMeetings[existingIdx].id : `wm_${extId.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
        organizationId: params.organizationId,
        userId: params.userId,
        externalMeetingId: extId,
        title: String(item.title || item.name || 'Wispr Meeting'),
        startTime: item.start_time || item.startTime || item.start,
        endTime: item.end_time || item.endTime || item.end,
        participants: Array.isArray(participantsRaw)
          ? participantsRaw.map((p: any) => (typeof p === 'string' ? p : p.name || p.email)).filter(Boolean)
          : undefined,
        summary: item.summary || item.flow_summary || item.concise_summary || item.content_excerpt,
        provenance: buildWisprProvenance({
          sourceRecordId: extId,
          sourceDate: item.start_time || item.start || item.modified_at || item.created_at || now,
          sourceType: 'WISPR_MEETING',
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
  viewTranscript?: { start_char?: number; char_limit?: number };
  viewContent?: { start_char?: number; char_limit?: number };
  origin?: string;
}) {
  const conn = getOrCreateWisprConnectionRecord(params.organizationId, params.userId);
  const tool =
    resolveDiscoveredToolName(conn.discoveredTools || [], ['get_meeting', 'get_meeting_details'], 'MEETINGS') ||
    { name: 'get_meeting' };

  const args: Record<string, any> = { meeting_id: params.meetingId };
  const props = (tool as any).inputSchema?.properties || {};
  if (params.viewTranscript && (props.view_transcript || !('inputSchema' in tool))) {
    args.view_transcript = params.viewTranscript;
  }
  if (params.viewContent && props.view_content) {
    args.view_content = params.viewContent;
  }

  return invokeWisprMcpTool<any>({
    organizationId: params.organizationId,
    userId: params.userId,
    toolName: tool.name,
    args,
    origin: params.origin,
  });
}
