import {
  auth,
  StreamableHTTPClientTransport,
  discoverOAuthServerInfo,
  IssuerMismatchError,
  OAuthError,
} from '@modelcontextprotocol/client';
import { getDb, saveDb, recordIntegrationHealth } from '@/lib/db';
import { redactSecrets } from '@/lib/security/crypto';
import { appendWisprAuditLog } from './store';
import {
  DEFAULT_WISPR_MCP_ENDPOINT,
  PersistentWisprOAuthProvider,
  extractStoredTokensFromRecord,
  extractVerifiedIdentityFromTokens,
  findConnectionByOAuthState,
  getOrCreateWisprConnectionRecord,
  isStoredAccessTokenExpiredWithoutRefresh,
  resolveWisprRedirectUri,
  updateWisprConnectionState,
} from './oauthManager';
import { connectAndDiscoverWisprMcp } from './connectionManager';
import { WisprConnectionSummary } from './types';

/**
 * Resolves a verified human-readable Wispr account identity from JWT claims or OIDC userinfo.
 * Never fabricates an email or username; returns undefined if Wispr does not expose identity.
 */
export async function resolveWisprAccountIdentity(params: {
  endpoint: string;
  tokens?: { access_token?: string; id_token?: string; issuer?: string } | null;
  issuer?: string;
}): Promise<string | undefined> {
  const fromJwt = extractVerifiedIdentityFromTokens(params.tokens);
  if (fromJwt) return fromJwt;

  if (!params.tokens?.access_token) return undefined;

  try {
    const serverInfo = await discoverOAuthServerInfo(new URL(params.endpoint));
    let userinfoUrl = (serverInfo.authorizationServerMetadata as any)?.userinfo_endpoint as
      | string
      | undefined;

    if (!userinfoUrl) {
      const asBase = (
        params.issuer ||
        params.tokens.issuer ||
        serverInfo.authorizationServerUrl ||
        ''
      ).replace(/\/+$/, '');
      if (asBase) {
        const oidcRes = await fetch(`${asBase}/.well-known/openid-configuration`);
        if (oidcRes.ok) {
          const oidcMeta = await oidcRes.json();
          userinfoUrl = oidcMeta?.userinfo_endpoint;
        }
      }
    }

    if (userinfoUrl) {
      const uiRes = await fetch(userinfoUrl, {
        headers: { Authorization: `Bearer ${params.tokens.access_token}` },
      });
      if (uiRes.ok) {
        const ui = await uiRes.json();
        const candidate =
          (typeof ui.email === 'string' && ui.email.trim()) ||
          (typeof ui.name === 'string' && ui.name.trim()) ||
          (typeof ui.preferred_username === 'string' && ui.preferred_username.trim()) ||
          '';
        if (candidate) return candidate;
      }
    }
  } catch {
    // Account identity is strictly optional; only populate when genuinely returned
  }

  return undefined;
}

/**
 * Initiates the genuine OAuth 2.1 + PKCE + Dynamic Client Registration authorization flow
 * with Wispr Flow's official authorization server (`https://mcp-auth.wisprflow.com`).
 */
export async function initiateWisprOAuthFlow(params: {
  organizationId: string;
  userId: string;
  actorName: string;
  actorRole: any;
  origin?: string;
}): Promise<{
  ok: boolean;
  status: 'REDIRECT' | 'ALREADY_AUTHORIZED' | 'ERROR';
  authorizationUrl?: string;
  redirectUri?: string;
  error?: string;
}> {
  const endpoint = DEFAULT_WISPR_MCP_ENDPOINT;
  const redirectUri = resolveWisprRedirectUri(params.origin);
  getOrCreateWisprConnectionRecord(params.organizationId, params.userId, endpoint);

  const provider = new PersistentWisprOAuthProvider({
    organizationId: params.organizationId,
    userId: params.userId,
    redirectUri,
  });

  try {
    // Force a clean authorization redirect when initiating Connect / Reconnect
    const result = await auth(provider, {
      serverUrl: new URL(endpoint),
      scope: 'openid profile email offline_access',
      forceReauthorization: true,
    });

    const db = getDb();
    appendWisprAuditLog(db as any, {
      organizationId: params.organizationId,
      userId: params.userId,
      actorName: params.actorName,
      actorRole: params.actorRole,
      accountBoundary: 'RECRUITER_ACCOUNT',
      action: 'WISPR_OAUTH_INITIATED',
      resourceType: 'OAUTH',
      resourceId: endpoint,
      details: `Initiated official Wispr Flow OAuth 2.1 PKCE authorization flow (callback: ${redirectUri}).`,
      encryptedAtRest: true,
    });
    saveDb(db);

    if (result === 'REDIRECT' && provider.pendingAuthorizationUrl) {
      return {
        ok: true,
        status: 'REDIRECT',
        authorizationUrl: provider.pendingAuthorizationUrl,
        redirectUri,
      };
    }

    if (result === 'AUTHORIZED') {
      return {
        ok: true,
        status: 'ALREADY_AUTHORIZED',
        redirectUri,
      };
    }

    return {
      ok: false,
      status: 'ERROR',
      error: 'Wispr OAuth flow did not produce an authorization URL.',
    };
  } catch (err: any) {
    const safeMsg = redactSecrets(err?.message || 'Failed to initiate Wispr OAuth flow.');
    updateWisprConnectionState(params.organizationId, params.userId, {
      status: 'ERROR',
      lastError: safeMsg,
    });
    const db = getDb();
    recordIntegrationHealth(db, 'WISPR_OAUTH', 'ERROR', safeMsg);
    saveDb(db);
    return {
      ok: false,
      status: 'ERROR',
      error: safeMsg,
    };
  }
}

/**
 * Handles the OAuth callback URL (`code`, `state`, `iss`, or `error`), verifies CSRF state
 * and RFC 9207 issuer, exchanges authorization code + PKCE verifier for encrypted tokens,
 * connects to Wispr MCP, and discovers live tools.
 */
export async function completeWisprOAuthCallback(params: {
  searchParams: URLSearchParams;
  origin?: string;
}): Promise<{
  ok: boolean;
  organizationId?: string;
  userId?: string;
  toolCount?: number;
  error?: string;
}> {
  const oauthError = params.searchParams.get('error');
  const oauthErrorDesc = params.searchParams.get('error_description');
  const stateParam = params.searchParams.get('state');
  const codeParam = params.searchParams.get('code');

  if (!stateParam) {
    return { ok: false, error: 'Missing OAuth state parameter on callback.' };
  }

  const matchedConnection = findConnectionByOAuthState(stateParam);
  if (!matchedConnection) {
    return {
      ok: false,
      error: 'Invalid or expired OAuth state parameter. Please click Connect Wispr Flow again.',
    };
  }

  const { organizationId, userId } = matchedConnection;
  const endpoint = matchedConnection.mcpEndpoint || DEFAULT_WISPR_MCP_ENDPOINT;
  const redirectUri = resolveWisprRedirectUri(params.origin);

  const provider = new PersistentWisprOAuthProvider({
    organizationId,
    userId,
    redirectUri,
  });

  const stateCheck = provider.verifyCallbackState(stateParam);
  if (!stateCheck.valid) {
    return { ok: false, organizationId, userId, error: stateCheck.reason };
  }

  // Handle authorization refusal or error returned by WorkOS / Wispr Auth
  if (oauthError) {
    provider.clearPendingState();
    const safeErr = `Wispr authorization declined or failed (${oauthError}${oauthErrorDesc ? `: ${oauthErrorDesc}` : ''}).`;
    updateWisprConnectionState(organizationId, userId, {
      status: oauthError === 'access_denied' ? 'DISCONNECTED' : 'ERROR',
      lastError: safeErr,
    });
    return { ok: false, organizationId, userId, error: safeErr };
  }

  if (!codeParam) {
    return { ok: false, organizationId, userId, error: 'Missing authorization code on OAuth callback.' };
  }

  // Use exact redirectUri that initiated the auth request so token exchange matches 100%
  const callbackProvider = new PersistentWisprOAuthProvider({
    organizationId,
    userId,
    redirectUri: stateCheck.redirectUri || redirectUri,
  });

  try {
    const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
      authProvider: callbackProvider,
    });

    // Exchanges code + PKCE verifier & validates `iss` per RFC 9207
    await transport.finishAuth(params.searchParams);
    callbackProvider.clearPendingState();

    // Verify user identity from JWT claims or OIDC userinfo endpoint if exposed by Wispr
    const tokens = await callbackProvider.tokens();
    const accountIdentity = await resolveWisprAccountIdentity({
      endpoint,
      tokens: tokens as any,
      issuer: (tokens as any)?.issuer || matchedConnection.issuer,
    });

    if (accountIdentity) {
      updateWisprConnectionState(organizationId, userId, { accountIdentity });
    }

    // Immediately connect to Wispr MCP and discover real tools
    const mcpConn = await connectAndDiscoverWisprMcp({
      organizationId,
      userId,
      origin: params.origin,
    });

    const db = getDb();
    appendWisprAuditLog(db as any, {
      organizationId,
      userId,
      actorName: accountIdentity || 'Recruiter',
      actorRole: 'LEAD_RECRUITER_ADMIN',
      accountBoundary: 'RECRUITER_ACCOUNT',
      action: mcpConn.ok ? 'WISPR_OAUTH_CONNECTED' : 'WISPR_OAUTH_ERROR',
      resourceType: 'OAUTH',
      resourceId: endpoint,
      details: mcpConn.ok
        ? `Authorized Wispr Flow MCP account (${accountIdentity || 'identity private'}) and discovered ${mcpConn.tools.length} tool(s).`
        : `Token exchange completed, but MCP verification failed: ${mcpConn.error}`,
      encryptedAtRest: true,
    });
    saveDb(db);

    if (!mcpConn.ok) {
      return {
        ok: false,
        organizationId,
        userId,
        error: mcpConn.error,
      };
    }

    return {
      ok: true,
      organizationId,
      userId,
      toolCount: mcpConn.tools.length,
    };
  } catch (err: any) {
    callbackProvider.clearPendingState();
    let msg = redactSecrets(err?.message || 'OAuth token exchange failed.');
    if (err instanceof IssuerMismatchError) {
      msg = 'OAuth callback rejected due to RFC 9207 issuer validation mismatch.';
    } else if (err instanceof OAuthError) {
      msg = `Wispr OAuth token exchange failed: ${msg}`;
    }

    updateWisprConnectionState(organizationId, userId, {
      status: 'ERROR',
      lastError: msg,
    });

    const db = getDb();
    recordIntegrationHealth(db, 'WISPR_OAUTH', 'ERROR', msg);
    saveDb(db);

    return { ok: false, organizationId, userId, error: msg };
  }
}

/**
 * Revokes tokens with Wispr Flow's revocation endpoint (if supported), deletes encrypted credentials
 * and cached tenant Wispr meetings/notes synced for that user, and sets status to DISCONNECTED.
 */
export async function disconnectWisprAccount(params: {
  organizationId: string;
  userId: string;
  actorName: string;
  actorRole: any;
  origin?: string;
}): Promise<{ ok: boolean; message: string }> {
  const conn = getOrCreateWisprConnectionRecord(params.organizationId, params.userId);
  const endpoint = conn.mcpEndpoint || DEFAULT_WISPR_MCP_ENDPOINT;
  const redirectUri = resolveWisprRedirectUri(params.origin);
  const provider = new PersistentWisprOAuthProvider({
    organizationId: params.organizationId,
    userId: params.userId,
    redirectUri,
  });

  // Attempt best-effort OAuth RFC 7009 token revocation before purging local encrypted tokens
  try {
    const tokens = await provider.tokens();
    const clientInfo = await provider.clientInformation();
    const serverInfo = await discoverOAuthServerInfo(new URL(endpoint));
    const revokeUrl = (serverInfo.authorizationServerMetadata as any)?.revocation_endpoint;
    if (revokeUrl && tokens?.access_token && clientInfo?.client_id) {
      const body = new URLSearchParams({
        token: tokens.access_token,
        client_id: clientInfo.client_id,
      });
      if (clientInfo.client_secret) {
        body.set('client_secret', clientInfo.client_secret);
      }
      await fetch(revokeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      }).catch(() => {});
    }
  } catch {
    // Best-effort remote revocation; local purge always executes
  }

  await provider.invalidateCredentials('all');

  const db = getDb();
  // Remove Wispr synced records belonging to this disconnected user
  db.wisprMeetings = (db.wisprMeetings || []).filter(
    (m) => !(m.organizationId === params.organizationId && m.userId === params.userId)
  );
  db.wisprNotes = (db.wisprNotes || []).filter(
    (n) => !(n.organizationId === params.organizationId && n.userId === params.userId && n.source === 'WISPR_MCP')
  );
  db.wisprCalendarEventsNormalized = (db.wisprCalendarEventsNormalized || []).filter(
    (e) => !(e.organizationId === params.organizationId && e.userId === params.userId)
  );

  if (db.wisprSettings) {
    db.wisprSettings.mcpConnected = false;
    db.wisprSettings.mcpAuthStatus = 'DISCONNECTED';
  }

  appendWisprAuditLog(db as any, {
    organizationId: params.organizationId,
    userId: params.userId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    accountBoundary: 'RECRUITER_ACCOUNT',
    action: 'WISPR_OAUTH_DISCONNECTED',
    resourceType: 'OAUTH',
    resourceId: endpoint,
    details: 'Disconnected Wispr Flow account, purged encrypted OAuth tokens, and cleared cached remote context.',
    encryptedAtRest: true,
  });

  saveDb(db);
  return {
    ok: true,
    message: 'Wispr Flow account disconnected and encrypted credentials purged.',
  };
}

/**
 * Returns a client-safe connection summary with ZERO credential or token exposure.
 */
export function getWisprConnectionSummary(
  organizationId: string,
  userId: string
): WisprConnectionSummary {
  const conn = getOrCreateWisprConnectionRecord(organizationId, userId);
  const tools = conn.discoveredTools || [];
  const storedTokens = extractStoredTokensFromRecord(conn);
  const hasStoredTokens = Boolean(storedTokens?.access_token);

  // Never show CONNECTED unless tokens are genuinely persisted and not definitively expired.
  // Recover transient CONNECTING state cleanly if valid tokens and prior connection exist.
  let effectiveStatus = conn.status;
  if (effectiveStatus === 'CONNECTED' && !hasStoredTokens) {
    effectiveStatus = 'NOT_CONNECTED';
  } else if (
    (effectiveStatus === 'CONNECTED' || effectiveStatus === 'CONNECTING') &&
    hasStoredTokens &&
    isStoredAccessTokenExpiredWithoutRefresh(storedTokens)
  ) {
    effectiveStatus = 'EXPIRED';
  } else if (
    effectiveStatus === 'CONNECTING' &&
    hasStoredTokens &&
    (tools.length > 0 || Boolean(conn.lastConnectedAt))
  ) {
    effectiveStatus = 'CONNECTED';
  }

  const authenticated = effectiveStatus === 'CONNECTED' && hasStoredTokens;
  const resolvedIdentity =
    (conn.accountIdentity && conn.accountIdentity.trim()) ||
    (authenticated ? extractVerifiedIdentityFromTokens(storedTokens) : undefined);

  const accountDisplayLabel = authenticated
    ? resolvedIdentity || 'Authenticated Wispr Account'
    : 'Not connected';

  return {
    connectionId: conn.id,
    organizationId: conn.organizationId,
    userId: conn.userId,
    status: effectiveStatus,
    authenticated,
    mcpEndpoint: conn.mcpEndpoint,
    accountIdentity: resolvedIdentity,
    accountDisplayLabel,
    issuer: conn.issuer,
    discoveredToolCount: tools.length,
    discoveredTools: tools,
    capabilities: {
      meetings: tools.some((t) => t.category === 'MEETINGS'),
      transcripts: tools.some((t) => t.category === 'TRANSCRIPTS' || t.name.includes('meeting')),
      notes: tools.some((t) => t.category === 'NOTES'),
      calendar: tools.some((t) => t.category === 'CALENDAR'),
    },
    lastConnectedAt: conn.lastConnectedAt,
    lastSyncedAt: conn.lastSyncedAt,
    lastError: conn.lastError,
    updatedAt: conn.updatedAt,
  };
}
