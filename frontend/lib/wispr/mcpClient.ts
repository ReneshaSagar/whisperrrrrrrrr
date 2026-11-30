import { invokeWisprMcpTool, connectAndDiscoverWisprMcp } from './connectionManager';
import { DEFAULT_WISPR_MCP_ENDPOINT, getOrCreateWisprConnectionRecord } from './oauthManager';
import { getWisprConnectionSummary } from './authManager';
import { RecruiterRole } from './types';
import { checkWisprPermission } from './security';

export const OFFICIAL_WISPR_MCP_ENDPOINT = DEFAULT_WISPR_MCP_ENDPOINT;

/**
 * Converts a UTC ISO timestamp (ending in 'Z') to the user's local timezone string (IST).
 */
export function formatUtcToLocalTime(utcIso: string): string {
  try {
    const d = new Date(utcIso);
    if (isNaN(d.getTime())) return utcIso;
    return (
      d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }) + ' IST'
    );
  } catch {
    return utcIso;
  }
}

/**
 * Executes a verified tool call against the official Wispr Flow MCP endpoint using the user's
 * authorized OAuth connection. Never fabricates data or silently returns fake fallback responses.
 */
export async function callOfficialWisprMcpServer({
  toolName,
  args = {},
  organizationId = 'org_plantra_default',
  userId = 'usr_recruiter_default',
  role = 'LEAD_RECRUITER_ADMIN',
  origin,
}: {
  toolName: string;
  args?: Record<string, any>;
  organizationId?: string;
  userId?: string;
  role?: RecruiterRole;
  origin?: string;
}) {
  const perm = checkWisprPermission(role, 'ACCESS_MCP');
  if (!perm.allowed) {
    return {
      ok: false,
      state: 'ERROR' as const,
      endpoint: OFFICIAL_WISPR_MCP_ENDPOINT,
      toolName,
      error: perm.reason,
    };
  }

  return invokeWisprMcpTool({
    organizationId,
    userId,
    toolName,
    args,
    origin,
  });
}

/**
 * Tests live connectivity & tool discovery against the official Wispr Flow remote MCP endpoint
 * without mutating authorization success if not actually connected.
 */
export async function testOfficialWisprMcpConnection(params: {
  organizationId: string;
  userId: string;
  origin?: string;
}) {
  const summaryBefore = getWisprConnectionSummary(params.organizationId, params.userId);
  if (summaryBefore.status === 'NOT_CONNECTED' || summaryBefore.status === 'DISCONNECTED') {
    // Also verify endpoint reachability cleanly via RFC 9728 metadata probe
    try {
      const probe = await fetch(OFFICIAL_WISPR_MCP_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 'probe', method: 'initialize', params: {} }),
        signal: AbortSignal.timeout(4500),
      });
      return {
        ok: true,
        connected: false,
        status: summaryBefore.status,
        endpoint: OFFICIAL_WISPR_MCP_ENDPOINT,
        httpStatus: probe.status,
        discoveredToolCount: 0,
        message:
          probe.status === 401
            ? 'Official Wispr MCP endpoint is reachable (HTTP 401 OAuth required). Click "Connect Wispr Flow" to authorize your account.'
            : `Wispr Flow is not connected (endpoint returned HTTP ${probe.status}). Connect your account to retrieve recruiter meeting context.`,
      };
    } catch (err: any) {
      return {
        ok: false,
        connected: false,
        status: 'DEGRADED' as const,
        endpoint: OFFICIAL_WISPR_MCP_ENDPOINT,
        discoveredToolCount: 0,
        message: `Official Wispr MCP endpoint unreachable: ${err?.message || 'Network error'}`,
      };
    }
  }

  const conn = await connectAndDiscoverWisprMcp(params);
  if (conn.handle?.transport) {
    try {
      await conn.handle.transport.close();
    } catch {}
  }

  const updated = getOrCreateWisprConnectionRecord(params.organizationId, params.userId);
  return {
    ok: conn.ok,
    connected: conn.ok && conn.status === 'CONNECTED',
    status: conn.status,
    endpoint: updated.mcpEndpoint,
    discoveredToolCount: conn.tools.length,
    discoveredTools: conn.tools,
    message: conn.ok
      ? `Connected and verified ${conn.tools.length} live Wispr MCP tool(s).`
      : conn.error || 'Connection verification failed.',
  };
}
