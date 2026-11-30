import { getDb, saveDb, WisprNoteRecord } from '@/lib/db';
import { getOrCreateWisprConnectionRecord } from './oauthManager';
import { resolveDiscoveredToolName } from './toolRegistry';
import { invokeWisprMcpTool } from './connectionManager';
import { buildWisprProvenance } from './responseNormalizer';

/**
 * Searches and retrieves real Scratchpad / shared notes via discovered Wispr Flow MCP tools.
 */
export async function searchWisprScratchpadNotes(params: {
  organizationId: string;
  userId: string;
  query?: string;
  origin?: string;
}) {
  const conn = getOrCreateWisprConnectionRecord(params.organizationId, params.userId);
  if (conn.status !== 'CONNECTED' && !conn.encryptedTokens) {
    return {
      ok: false,
      state: conn.status === 'DISCONNECTED' ? ('DISCONNECTED' as const) : ('NOT_CONNECTED' as const),
      notes: [],
      error: 'Wispr Flow is not connected. Connect your account to retrieve Scratchpad notes.',
    };
  }

  const tool =
    resolveDiscoveredToolName(
      conn.discoveredTools || [],
      ['search_scratchpad_notes', 'list_scratchpad_notes', 'search_notes'],
      'NOTES'
    ) || { name: 'search_scratchpad_notes' };

  const args: Record<string, any> = {};
  if (params.query) args.query = params.query;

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
      notes: [],
      toolUsed: tool.name,
      error: res.error,
    };
  }

  const items: any[] = Array.isArray(res.data)
    ? res.data
    : Array.isArray(res.data?.notes)
    ? res.data.notes
    : Array.isArray(res.data?.items)
    ? res.data.items
    : [];

  if (items.length > 0) {
    const db = getDb();
    if (!db.wisprNotes) db.wisprNotes = [];
    for (const item of items.slice(0, 25)) {
      const extId = String(item.note_id || item.id || '');
      if (!extId) continue;
      const now = new Date().toISOString();
      const idx = db.wisprNotes.findIndex(
        (n) => n.organizationId === params.organizationId && n.userId === params.userId && n.externalNoteId === extId
      );
      const record: WisprNoteRecord = {
        id: idx >= 0 ? db.wisprNotes[idx].id : `wn_${extId.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
        organizationId: params.organizationId,
        userId: params.userId,
        externalNoteId: extId,
        title: String(item.title || 'Wispr Scratchpad Note'),
        content: String(item.content || item.text || item.markdown || ''),
        source: 'WISPR_MCP',
        provenance: buildWisprProvenance({
          sourceRecordId: extId,
          sourceDate: item.updated_at || item.created_at || now,
          sourceType: 'RECRUITER_CONTEXT',
        }),
        createdAt: idx >= 0 ? db.wisprNotes[idx].createdAt : now,
        updatedAt: now,
      };
      if (idx >= 0) db.wisprNotes[idx] = record;
      else db.wisprNotes.unshift(record);
    }
    saveDb(db);
  }

  return {
    ok: true,
    state: res.state,
    notes: items,
    rawText: res.rawText,
    toolUsed: tool.name,
    injectionWarning: res.injectionWarning,
  };
}
