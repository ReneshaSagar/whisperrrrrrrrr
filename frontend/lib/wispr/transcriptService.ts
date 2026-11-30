import { getOrCreateWisprConnectionRecord } from './oauthManager';
import { resolveDiscoveredToolName } from './toolRegistry';
import { invokeWisprMcpTool } from './connectionManager';

/**
 * Retrieves real meeting transcript passages from the connected Wispr Flow MCP account
 * using dynamically discovered meeting/transcript tools.
 */
export async function retrieveWisprMeetingTranscript(params: {
  organizationId: string;
  userId: string;
  meetingId: string;
  origin?: string;
}) {
  const conn = getOrCreateWisprConnectionRecord(params.organizationId, params.userId);
  if (conn.status !== 'CONNECTED' && !conn.encryptedTokens) {
    return {
      ok: false,
      state: conn.status === 'DISCONNECTED' ? ('DISCONNECTED' as const) : ('NOT_CONNECTED' as const),
      transcript: null,
      error: 'Wispr Flow is not connected. Connect your account to retrieve recruiter meeting transcripts.',
    };
  }

  // Wispr's get_meeting or dedicated transcript tool exposes bounded verbatim transcript when authorized
  const tool =
    resolveDiscoveredToolName(
      conn.discoveredTools || [],
      ['get_meeting_transcript', 'get_transcript', 'get_meeting'],
      'TRANSCRIPTS'
    ) || { name: 'get_meeting' };

  const res = await invokeWisprMcpTool<any>({
    organizationId: params.organizationId,
    userId: params.userId,
    toolName: tool.name,
    args: { meeting_id: params.meetingId },
    origin: params.origin,
  });

  if (!res.ok) {
    return {
      ok: false,
      state: res.state,
      transcript: null,
      toolUsed: tool.name,
      error: res.error,
    };
  }

  return {
    ok: true,
    state: res.state,
    transcript: res.data?.transcript || res.data?.content || res.rawText || null,
    meetingData: res.data,
    rawText: res.rawText,
    toolUsed: tool.name,
    injectionWarning: res.injectionWarning,
  };
}
