import { getDb, saveDb, WisprCalendarEventRecord } from '@/lib/db';
import { getOrCreateWisprConnectionRecord } from './oauthManager';
import { resolveDiscoveredToolName } from './toolRegistry';
import { invokeWisprMcpTool } from './connectionManager';
import { buildWisprProvenance } from './responseNormalizer';

/**
 * Retrieves real calendar events / upcoming meetings via discovered Wispr Flow MCP tools.
 */
export async function retrieveWisprCalendarContext(params: {
  organizationId: string;
  userId: string;
  query?: string;
  windowHours?: number;
  origin?: string;
}) {
  const conn = getOrCreateWisprConnectionRecord(params.organizationId, params.userId);
  if (conn.status !== 'CONNECTED' && !conn.encryptedTokens) {
    return {
      ok: false,
      state: conn.status === 'DISCONNECTED' ? ('DISCONNECTED' as const) : ('NOT_CONNECTED' as const),
      events: [],
      error: 'Wispr Flow is not connected. Connect your account to retrieve calendar context.',
    };
  }

  const preferred = params.query
    ? ['search_calendar_events', 'list_upcoming_meetings']
    : ['list_upcoming_meetings', 'search_calendar_events'];

  const tool =
    resolveDiscoveredToolName(conn.discoveredTools || [], preferred, 'CALENDAR') ||
    { name: preferred[0] };

  const args: Record<string, any> = {};
  if (params.query && tool.name.includes('search')) args.query = params.query;
  if (params.windowHours && tool.name.includes('upcoming')) args.window_hours = params.windowHours;

  const res = await invokeWisprMcpTool<any>({
    organizationId: params.organizationId,
    userId: params.userId,
    toolName: tool.name,
    args,
    origin: params.origin,
  });

  if (!res.ok) {
    return {
      ok: false,
      state: res.state,
      events: [],
      toolUsed: tool.name,
      error: res.error,
    };
  }

  const events: any[] = Array.isArray(res.data)
    ? res.data
    : Array.isArray(res.data?.events)
    ? res.data.events
    : Array.isArray(res.data?.meetings)
    ? res.data.meetings
    : [];

  if (events.length > 0) {
    const db = getDb();
    if (!db.wisprCalendarEventsNormalized) db.wisprCalendarEventsNormalized = [];
    for (const evt of events.slice(0, 25)) {
      const extId = String(evt.event_id || evt.calendar_id || evt.id || '');
      if (!extId) continue;
      const now = new Date().toISOString();
      const idx = db.wisprCalendarEventsNormalized.findIndex(
        (e) => e.organizationId === params.organizationId && e.userId === params.userId && e.externalEventId === extId
      );
      const record: WisprCalendarEventRecord = {
        id: idx >= 0 ? db.wisprCalendarEventsNormalized[idx].id : `wcal_${extId.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
        organizationId: params.organizationId,
        userId: params.userId,
        externalEventId: extId,
        title: String(evt.title || evt.summary || 'Calendar Event'),
        startTime: evt.start_time || evt.startTime,
        endTime: evt.end_time || evt.endTime,
        attendees: Array.isArray(evt.attendees)
          ? evt.attendees.map((a: any) => (typeof a === 'string' ? a : a.email || a.name)).filter(Boolean)
          : undefined,
        provenance: buildWisprProvenance({
          sourceRecordId: extId,
          sourceDate: evt.start_time || now,
          sourceType: 'RECRUITER_CONTEXT',
        }),
        createdAt: idx >= 0 ? db.wisprCalendarEventsNormalized[idx].createdAt : now,
        updatedAt: now,
      };
      if (idx >= 0) db.wisprCalendarEventsNormalized[idx] = record;
      else db.wisprCalendarEventsNormalized.unshift(record);
    }
    saveDb(db);
  }

  return {
    ok: true,
    state: res.state,
    events,
    rawText: res.rawText,
    toolUsed: tool.name,
    injectionWarning: res.injectionWarning,
  };
}
