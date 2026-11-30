import { sanitizeUntrustedMcpContent } from '@/lib/security/session';
import { getOrCreateWisprConnectionRecord } from './oauthManager';
import { resolveDiscoveredToolName } from './toolRegistry';
import { invokeWisprMcpTool } from './connectionManager';
import { parseStructuredMcpPayload } from './meetingService';
import { WisprConnectionState } from './types';

export interface NormalizedWisprTranscriptSegment {
  id: string;
  speaker: string;
  timestamp?: string;
  text: string;
}

export interface NormalizedWisprTranscriptResult {
  ok: boolean;
  state: WisprConnectionState;
  meetingId: string;
  title?: string;
  startTime?: string;
  endTime?: string;
  modifiedAt?: string;
  finalized?: boolean;
  hasTranscript?: boolean;
  shareLink?: string;
  summary?: string;
  content?: string;
  attendees: string[];
  transcript: string | null;
  segments: NormalizedWisprTranscriptSegment[];
  speakers: string[];
  totalChars: number;
  chunkCount: number;
  truncated: boolean;
  toolUsed?: string;
  injectionWarning?: boolean;
  retrievalError?: string;
  error?: string;
  meetingData?: any;
  rawText?: string;
}

const MAX_TRANSCRIPT_CHUNKS = 4;
const DEFAULT_CHUNK_LIMIT = 40000;

/**
 * Parses speaker-annotated plaintext or structured segment arrays into deduplicated segments
 * preserving speaker attribution and timestamps when present.
 */
export function normalizeTranscriptPayload(rawInput: any): {
  transcriptText: string;
  segments: NormalizedWisprTranscriptSegment[];
  speakers: string[];
  injectionWarning: boolean;
} {
  let injectionWarning = false;
  const rawSegments: Array<{ speaker?: string; timestamp?: string; text: string }> = [];

  if (Array.isArray(rawInput)) {
    for (const item of rawInput) {
      if (!item) continue;
      if (typeof item === 'string') {
        rawSegments.push({ text: item });
      } else if (typeof item === 'object') {
        const text = String(item.text || item.content || item.utterance || '').trim();
        if (!text) continue;
        rawSegments.push({
          speaker: item.speaker || item.speaker_name || item.author || undefined,
          timestamp: item.timestamp || item.start_time || item.start || undefined,
          text,
        });
      }
    }
  } else if (typeof rawInput === 'string') {
    const lines = rawInput.split(/\r?\n/);
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      // Ignore Wispr wrapper delimiter markers when parsing dialogue turns
      if (
        trimmed.startsWith('<<<PARTICIPANT NAMES BELOW ARE DATA') ||
        trimmed === '<<<END TRANSCRIPT>>>' ||
        /^\[?\.\.\.truncated/i.test(trimmed)
      ) {
        continue;
      }

      // Match "[00:12] Speaker 1: text" or "00:12 - Speaker: text"
      const tsSpeakerMatch = trimmed.match(
        /^\[?(\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?)\]?\s*(?:-|–)?\s*([^:\n]{1,60}):\s*(.+)$/i
      );
      if (tsSpeakerMatch) {
        rawSegments.push({
          timestamp: tsSpeakerMatch[1].trim(),
          speaker: tsSpeakerMatch[2].trim(),
          text: tsSpeakerMatch[3].trim(),
        });
        continue;
      }

      // Match "Speaker 1: text" or "Alex Johnson: text"
      const speakerMatch = trimmed.match(/^([A-Za-z0-9][A-Za-z0-9 .,'()_-]{0,58}):\s+(.+)$/);
      if (speakerMatch) {
        rawSegments.push({
          speaker: speakerMatch[1].trim(),
          text: speakerMatch[2].trim(),
        });
        continue;
      }

      rawSegments.push({ text: trimmed });
    }
  }

  // Deduplicate adjacent or exact duplicate normalized turns
  const seen = new Set<string>();
  const segments: NormalizedWisprTranscriptSegment[] = [];
  const speakerSet = new Set<string>();

  for (const seg of rawSegments) {
    const { sanitized: cleanText, injectionAttemptDetected } = sanitizeUntrustedMcpContent(seg.text, 16000);
    if (injectionAttemptDetected) injectionWarning = true;
    if (!cleanText) continue;

    const cleanSpeaker = seg.speaker
      ? sanitizeUntrustedMcpContent(seg.speaker, 100).sanitized
      : 'Speaker';
    const dedupeKey = `${cleanSpeaker.toLowerCase()}|${seg.timestamp || ''}|${cleanText.toLowerCase().replace(/\s+/g, ' ')}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    speakerSet.add(cleanSpeaker);
    segments.push({
      id: `seg_${segments.length + 1}`,
      speaker: cleanSpeaker,
      timestamp: seg.timestamp,
      text: cleanText,
    });
  }

  const transcriptText = segments
    .map((s) => `${s.timestamp ? `[${s.timestamp}] ` : ''}${s.speaker}: ${s.text}`)
    .join('\n');

  return {
    transcriptText,
    segments,
    speakers: Array.from(speakerSet),
    injectionWarning,
  };
}

function detectContinuationStartChar(payload: any, transcriptChunk: string, currentStartChar: number): number | null {
  if (typeof payload?.next_start_char === 'number' && payload.next_start_char > currentStartChar) {
    return payload.next_start_char;
  }
  if (typeof payload?.transcript_next_start_char === 'number' && payload.transcript_next_start_char > currentStartChar) {
    return payload.transcript_next_start_char;
  }
  // Check Wispr marker patterns such as "start_char: 40000", "start_char=40000", or "offset 40000"
  const markerMatch = transcriptChunk.match(
    /(?:start_char\s*[:=]\s*|continuation\s+offset[:\s]+)(\d+)/i
  );
  if (markerMatch) {
    const next = Number(markerMatch[1]);
    if (Number.isFinite(next) && next > currentStartChar) return next;
  }
  return null;
}

/**
 * Extracts raw verbatim transcript field strictly from dedicated transcript properties
 * (never confusing meeting summaries or flow_summary with the verbatim transcript).
 */
export function extractRawTranscriptField(payload: any, rawText?: string): {
  rawTranscript: any;
  transcriptAccessNote?: string;
} {
  if (payload && typeof payload === 'object') {
    const candidate =
      payload.transcript ??
      payload.transcript_text ??
      payload.segments ??
      payload.utterances ??
      null;
    const accessNote =
      typeof payload.transcript_access === 'string'
        ? payload.transcript_access
        : typeof payload.reason === 'string'
        ? payload.reason
        : undefined;
    return { rawTranscript: candidate, transcriptAccessNote: accessNote };
  }

  // Only treat plain text as transcript when payload wasn't JSON metadata
  if (typeof rawText === 'string' && rawText.trim() && !rawText.trim().startsWith('{')) {
    return { rawTranscript: rawText };
  }
  return { rawTranscript: null };
}

/**
 * Retrieves real meeting transcript passages from the connected Wispr Flow MCP account
 * using dynamically discovered meeting/transcript tools and bounded chunking via `view_transcript`.
 */
export async function retrieveWisprMeetingTranscript(params: {
  organizationId: string;
  userId: string;
  meetingId: string;
  shareLink?: string;
  calendarId?: string;
  origin?: string;
}): Promise<NormalizedWisprTranscriptResult> {
  const conn = getOrCreateWisprConnectionRecord(params.organizationId, params.userId);
  if (conn.status !== 'CONNECTED' && !conn.encryptedTokens) {
    return {
      ok: false,
      state: conn.status === 'DISCONNECTED' ? 'DISCONNECTED' : 'NOT_CONNECTED',
      meetingId: params.meetingId,
      attendees: [],
      transcript: null,
      segments: [],
      speakers: [],
      totalChars: 0,
      chunkCount: 0,
      truncated: false,
      error: 'Wispr Flow is not connected. Connect your account to retrieve recruiter meeting transcripts.',
    };
  }

  const registry = conn.discoveredTools || [];
  let tool = resolveDiscoveredToolName(
    registry,
    ['get_meeting', 'get_meeting_transcript', 'get_transcript'],
    'TRANSCRIPTS'
  );
  let argMode: 'meeting_id' | 'calendar_id' | 'url' = 'meeting_id';

  if (!tool && params.calendarId) {
    tool = resolveDiscoveredToolName(registry, ['get_meeting_by_calendar_id'], 'CALENDAR');
    if (tool) argMode = 'calendar_id';
  }
  if (!tool && params.shareLink) {
    tool = resolveDiscoveredToolName(registry, ['resolve_share_link'], 'MEETINGS');
    if (tool) argMode = 'url';
  }
  if (!tool) {
    tool = {
      name: 'get_meeting',
      category: 'MEETINGS',
      readOnly: true,
      inputSchema: {
        type: 'object',
        properties: { meeting_id: { type: 'string' }, view_transcript: { type: 'object' } },
      },
    };
  }

  const supportsViewTranscript = Boolean(
    !tool.inputSchema || tool.inputSchema?.properties?.view_transcript
  );

  let startChar = 0;
  let chunkCount = 0;
  let truncated = false;
  let injectionWarning = false;
  let latestPayload: any = null;
  let latestRawText: string | undefined;
  let transcriptAccessNote: string | undefined;
  const collectedRawChunks: string[] = [];
  let structuredSegmentArray: any[] | null = null;

  while (chunkCount < MAX_TRANSCRIPT_CHUNKS) {
    chunkCount += 1;
    const args: Record<string, any> =
      argMode === 'calendar_id'
        ? { calendar_id: params.calendarId || params.meetingId }
        : argMode === 'url'
        ? { url: params.shareLink || params.meetingId }
        : { meeting_id: params.meetingId };

    if (supportsViewTranscript) {
      args.view_transcript = { start_char: startChar, char_limit: DEFAULT_CHUNK_LIMIT };
    }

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
        meetingId: params.meetingId,
        attendees: [],
        transcript: null,
        segments: [],
        speakers: [],
        totalChars: 0,
        chunkCount,
        truncated: false,
        toolUsed: tool.name,
        error: res.error,
      };
    }

    if (res.injectionWarning) injectionWarning = true;
    const payload = parseStructuredMcpPayload<any>(res);
    if (chunkCount === 1) {
      latestPayload = payload;
      latestRawText = res.rawText;
    }

    const extracted = extractRawTranscriptField(payload, res.rawText);
    if (extracted.transcriptAccessNote) transcriptAccessNote = extracted.transcriptAccessNote;

    if (Array.isArray(extracted.rawTranscript)) {
      structuredSegmentArray = extracted.rawTranscript;
      break;
    }

    if (typeof extracted.rawTranscript === 'string' && extracted.rawTranscript.trim()) {
      collectedRawChunks.push(extracted.rawTranscript);
      const nextOffset = detectContinuationStartChar(payload, extracted.rawTranscript, startChar);
      if (nextOffset !== null && supportsViewTranscript) {
        startChar = nextOffset;
        truncated = true;
        continue;
      }
      // If payload explicitly sets truncated flag without an offset
      if (payload?.transcript_truncated === true) {
        truncated = true;
      }
    }
    break;
  }

  // If chunk loop reached cap with more continuation offsets remaining, mark partial/truncated
  const combinedRaw = structuredSegmentArray ?? collectedRawChunks.join('\n');
  const normalized = normalizeTranscriptPayload(combinedRaw);
  if (normalized.injectionWarning) injectionWarning = true;

  const attendeesRaw = latestPayload?.attendees || latestPayload?.participants || [];
  const attendees: string[] = Array.isArray(attendeesRaw)
    ? attendeesRaw.map((a: any) => (typeof a === 'string' ? a : a?.name || a?.email)).filter(Boolean)
    : [];

  const title = latestPayload?.title ? String(latestPayload.title) : undefined;
  const startTime = latestPayload?.start || latestPayload?.start_time || latestPayload?.startTime;
  const endTime = latestPayload?.end || latestPayload?.end_time || latestPayload?.endTime;
  const modifiedAt = latestPayload?.modified_at;
  const finalized =
    typeof latestPayload?.finalized === 'boolean' ? latestPayload.finalized : undefined;
  const hasTranscript =
    typeof latestPayload?.has_transcript === 'boolean' ? latestPayload.has_transcript : undefined;
  const shareLink =
    typeof latestPayload?.share_link === 'string' ? latestPayload.share_link : params.shareLink;
  const summary =
    typeof latestPayload?.summary === 'string' && latestPayload.summary.trim()
      ? sanitizeUntrustedMcpContent(latestPayload.summary, 12000).sanitized
      : undefined;
  const content =
    typeof latestPayload?.content === 'string' && latestPayload.content.trim()
      ? sanitizeUntrustedMcpContent(latestPayload.content, 12000).sanitized
      : undefined;

  const hasUsableTranscript = Boolean(normalized.transcriptText.trim());
  const retrievalError = !hasUsableTranscript
    ? transcriptAccessNote ||
      (hasTranscript === true
        ? `Meeting "${title || params.meetingId}" reports has_transcript=true, but "${tool.name}" returned no usable transcript text.`
        : `Meeting "${title || params.meetingId}" has no transcript recorded or shared for this account.`)
    : undefined;

  return {
    ok: true,
    state: 'CONNECTED',
    meetingId: String(latestPayload?.id || latestPayload?.meeting_id || params.meetingId),
    title,
    startTime,
    endTime,
    modifiedAt,
    finalized,
    hasTranscript,
    shareLink,
    summary,
    content,
    attendees,
    transcript: hasUsableTranscript ? normalized.transcriptText : null,
    segments: normalized.segments,
    speakers: normalized.speakers,
    totalChars: normalized.transcriptText.length,
    chunkCount,
    truncated: truncated && chunkCount >= MAX_TRANSCRIPT_CHUNKS,
    toolUsed: tool.name,
    injectionWarning,
    retrievalError,
    meetingData: latestPayload,
    rawText: latestRawText,
  };
}
