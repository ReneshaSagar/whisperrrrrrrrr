import {
  Client,
  StreamableHTTPClientTransport,
  UnauthorizedError,
  OAuthError,
  IssuerMismatchError,
} from '@modelcontextprotocol/client';
import { getDb, saveDb, recordIntegrationHealth } from '@/lib/db';
import { redactSecrets } from '@/lib/security/crypto';
import {
  DEFAULT_WISPR_MCP_ENDPOINT,
  PersistentWisprOAuthProvider,
  extractVerifiedIdentityFromTokens,
  getOrCreateWisprConnectionRecord,
  resolveWisprRedirectUri,
  updateWisprConnectionState,
} from './oauthManager';
import { buildToolRegistryFromServerTools, validateToolInvocation } from './toolRegistry';
import { normalizeMcpCallToolResult } from './responseNormalizer';
import {
  WisprConnectionState,
  WisprToolDescriptor,
  WisprToolInvocationResult,
} from './types';

const MCP_CONNECT_TIMEOUT_MS = 12_000;
const MCP_TOOL_TIMEOUT_MS = 18_000;

export interface ConnectedWisprClientHandle {
  client: Client;
  transport: StreamableHTTPClientTransport;
  tools: WisprToolDescriptor[];
  endpoint: string;
}

function classifyMcpError(err: any): { status: WisprConnectionState; message: string } {
  const rawMsg = redactSecrets(err?.message || String(err || 'Unknown MCP error'));

  if (err instanceof UnauthorizedError || /unauthorized|401|invalid_token/i.test(rawMsg)) {
    return {
      status: 'EXPIRED',
      message: 'Wispr Flow authorization is missing or expired. Reconnect your Wispr account.',
    };
  }
  if (err instanceof IssuerMismatchError) {
    return {
      status: 'ERROR',
      message: 'OAuth issuer validation mismatch. Connection rejected for security.',
    };
  }
  if (err instanceof OAuthError || /oauth|invalid_grant|invalid_client/i.test(rawMsg)) {
    return {
      status: 'AUTHORIZATION_REQUIRED',
      message: `Wispr Flow OAuth error: ${rawMsg}`,
    };
  }
  if (/timeout|abort|timed out|ECONNREFUSED|ENOTFOUND|fetch failed/i.test(rawMsg)) {
    return {
      status: 'DEGRADED',
      message: `Unable to reach Wispr MCP server (${DEFAULT_WISPR_MCP_ENDPOINT}): ${rawMsg}`,
    };
  }
  return {
    status: 'ERROR',
    message: rawMsg,
  };
}

/**
 * Establishes a real authenticated MCP connection using the official @modelcontextprotocol/client
 * StreamableHTTPClientTransport and performs live MCP initialization + tool discovery.
 */
export async function connectAndDiscoverWisprMcp(params: {
  organizationId: string;
  userId: string;
  origin?: string;
}): Promise<{
  ok: boolean;
  status: WisprConnectionState;
  handle?: ConnectedWisprClientHandle;
  tools: WisprToolDescriptor[];
  error?: string;
}> {
  const record = getOrCreateWisprConnectionRecord(params.organizationId, params.userId);
  const endpoint = record.mcpEndpoint || DEFAULT_WISPR_MCP_ENDPOINT;
  const redirectUri = resolveWisprRedirectUri(params.origin);

  const provider = new PersistentWisprOAuthProvider({
    organizationId: params.organizationId,
    userId: params.userId,
    redirectUri,
  });

  const storedTokens = await provider.tokens();
  if (!storedTokens?.access_token) {
    const status: WisprConnectionState =
      record.status === 'DISCONNECTED' ? 'DISCONNECTED' : 'NOT_CONNECTED';
    updateWisprConnectionState(params.organizationId, params.userId, { status });
    return {
      ok: false,
      status,
      tools: [],
      error: 'Wispr Flow is not connected. Connect your account to retrieve recruiter meeting context.',
    };
  }

  if (record.status !== 'CONNECTED') {
    updateWisprConnectionState(params.organizationId, params.userId, { status: 'CONNECTING' });
  }

  const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
    authProvider: provider,
    redirectPolicy: 'same-origin',
  });

  const client = new Client(
    { name: 'omnipanel-ai', version: '2.0.0' },
    { capabilities: {} }
  );

  try {
    const abortController = new AbortController();
    const timer = setTimeout(() => abortController.abort(), MCP_CONNECT_TIMEOUT_MS);

    try {
      await client.connect(transport, { signal: abortController.signal });
    } finally {
      clearTimeout(timer);
    }

    const listRes = await client.listTools(undefined, { cacheMode: 'refresh' });
    const discoveredTools = buildToolRegistryFromServerTools(listRes.tools || []);
    const now = new Date().toISOString();
    const latestTokens = (await provider.tokens()) as any;
    const derivedIdentity =
      record.accountIdentity || extractVerifiedIdentityFromTokens(latestTokens);

    updateWisprConnectionState(params.organizationId, params.userId, {
      status: 'CONNECTED',
      ...(derivedIdentity ? { accountIdentity: derivedIdentity } : {}),
      discoveredTools,
      lastConnectedAt: now,
      lastSyncedAt: now,
      lastError: undefined,
    });

    const db = getDb();
    if (db.wisprSettings) {
      db.wisprSettings.mcpConnected = true;
      db.wisprSettings.mcpAuthStatus = 'CONNECTED';
      db.wisprSettings.mcpLastSyncedAt = now;
    }
    recordIntegrationHealth(
      db,
      'WISPR_MCP',
      'OK',
      `Connected to ${endpoint} and discovered ${discoveredTools.length} live Wispr MCP tool(s).`
    );
    saveDb(db);

    return {
      ok: true,
      status: 'CONNECTED',
      handle: { client, transport, tools: discoveredTools, endpoint },
      tools: discoveredTools,
    };
  } catch (err: any) {
    try {
      await transport.close();
    } catch {
      // ignore close errors
    }

    const classified = classifyMcpError(err);
    updateWisprConnectionState(params.organizationId, params.userId, {
      status: classified.status,
      lastError: classified.message,
    });

    const db = getDb();
    if (db.wisprSettings) {
      db.wisprSettings.mcpConnected = false;
      db.wisprSettings.mcpAuthStatus = classified.status;
    }
    recordIntegrationHealth(db, 'WISPR_MCP', 'ERROR', classified.message);
    saveDb(db);

    return {
      ok: false,
      status: classified.status,
      tools: [],
      error: classified.message,
    };
  }
}

/**
 * Executes a verified, read-only tool on the user's connected official Wispr MCP server.
 * Never returns mocked meetings or fabricated responses when unavailable.
 */
export async function invokeWisprMcpTool<T = any>(params: {
  organizationId: string;
  userId: string;
  toolName: string;
  args?: Record<string, any>;
  origin?: string;
}): Promise<WisprToolInvocationResult<T>> {
  const connResult = await connectAndDiscoverWisprMcp({
    organizationId: params.organizationId,
    userId: params.userId,
    origin: params.origin,
  });

  if (!connResult.ok || !connResult.handle) {
    return {
      ok: false,
      state: connResult.status,
      endpoint: DEFAULT_WISPR_MCP_ENDPOINT,
      toolName: params.toolName,
      error:
        connResult.error ||
        'Wispr Flow is not connected. Connect your account to retrieve recruiter meeting context.',
    };
  }

  const { client, transport, tools, endpoint } = connResult.handle;
  try {
    const validation = validateToolInvocation(tools, params.toolName, params.args || {});
    if (!validation.valid) {
      return {
        ok: false,
        state: 'CONNECTED',
        endpoint,
        toolName: params.toolName,
        error: validation.reason,
      };
    }

    const rawResult = await client.callTool(
      {
        name: params.toolName,
        arguments: params.args || {},
      },
      { timeout: MCP_TOOL_TIMEOUT_MS }
    );

    const normalized = normalizeMcpCallToolResult<T>(rawResult);
    const now = new Date().toISOString();

    if (normalized.isError) {
      updateWisprConnectionState(params.organizationId, params.userId, {
        status: 'DEGRADED',
        lastError: normalized.sanitizedText || `MCP tool ${params.toolName} returned an error.`,
      });
      return {
        ok: false,
        state: 'DEGRADED',
        endpoint,
        toolName: params.toolName,
        rawText: normalized.sanitizedText,
        error: normalized.sanitizedText || `Tool "${params.toolName}" reported an execution error.`,
      };
    }

    updateWisprConnectionState(params.organizationId, params.userId, {
      status: 'CONNECTED',
      lastSyncedAt: now,
      lastError: undefined,
    });

    return {
      ok: true,
      state: 'CONNECTED',
      endpoint,
      toolName: params.toolName,
      data: (normalized.structuredData ?? normalized.sanitizedText) as T,
      rawText: normalized.sanitizedText,
      structuredContent: normalized.structuredData,
      injectionWarning: normalized.injectionWarning,
    };
  } catch (err: any) {
    const classified = classifyMcpError(err);
    updateWisprConnectionState(params.organizationId, params.userId, {
      status: classified.status,
      lastError: classified.message,
    });
    const db = getDb();
    recordIntegrationHealth(db, 'WISPR_MCP', 'ERROR', classified.message);
    saveDb(db);

    return {
      ok: false,
      state: classified.status,
      endpoint,
      toolName: params.toolName,
      error: classified.message,
    };
  } finally {
    try {
      await transport.close();
    } catch {
      // ignore close errors
    }
  }
}
