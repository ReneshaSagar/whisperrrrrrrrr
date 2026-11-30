import type { CallToolResult } from '@modelcontextprotocol/client';
import { sanitizeUntrustedMcpContent } from '@/lib/security/session';
import type { EvidenceClassificationType, SourceProvenance } from '@/lib/db';

export interface NormalizedMcpToolOutput<T = any> {
  isError: boolean;
  structuredData: T | null;
  rawText: string;
  sanitizedText: string;
  injectionWarning: boolean;
}

/**
 * Extracts and normalizes text + structured JSON content from an official MCP CallToolResult,
 * applying untrusted-content prompt-injection sanitization.
 */
export function normalizeMcpCallToolResult<T = any>(result: CallToolResult): NormalizedMcpToolOutput<T> {
  const isError = Boolean(result.isError);
  const textBlocks: string[] = [];

  if (Array.isArray(result.content)) {
    for (const block of result.content) {
      if (block && block.type === 'text' && typeof (block as any).text === 'string') {
        textBlocks.push((block as any).text);
      } else if (block && block.type === 'resource' && (block as any).resource?.text) {
        textBlocks.push(String((block as any).resource.text));
      }
    }
  }

  const rawText = textBlocks.join('\n').trim();
  // Preserve up to Wispr's max single-chunk payload size (40k chars + JSON envelope)
  const { sanitized: sanitizedText, injectionAttemptDetected } = sanitizeUntrustedMcpContent(rawText, 48000);

  let structuredData: T | null = null;
  if (result.structuredContent !== undefined) {
    structuredData = sanitizeObjectRecursively(result.structuredContent as T);
  } else if (rawText) {
    try {
      const parsed = JSON.parse(rawText);
      structuredData = sanitizeObjectRecursively(parsed as T);
    } catch {
      // Tool returned plain markdown/text rather than JSON — leave structuredData null
    }
  }

  return {
    isError,
    structuredData,
    rawText,
    sanitizedText,
    injectionWarning: injectionAttemptDetected,
  };
}

function sanitizeObjectRecursively<T>(value: T): T {
  if (typeof value === 'string') {
    return sanitizeUntrustedMcpContent(value, 48000).sanitized as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeObjectRecursively(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = sanitizeObjectRecursively(v);
    }
    return out as T;
  }
  return value;
}

export function buildWisprProvenance(params: {
  sourceRecordId: string;
  sourceDate?: string;
  speaker?: string;
  timestamp?: string;
  sourceType?: EvidenceClassificationType;
  candidateId?: string;
  jobId?: string;
}): SourceProvenance {
  return {
    sourceSystem: 'WISPR_MCP',
    sourceRecordId: params.sourceRecordId,
    sourceDate: params.sourceDate || new Date().toISOString(),
    speaker: params.speaker,
    timestamp: params.timestamp,
    sourceType: params.sourceType || 'PANEL_DISCUSSION',
    retrievedAt: new Date().toISOString(),
    candidateId: params.candidateId,
    jobId: params.jobId,
  };
}
