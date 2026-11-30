import type {
  OAuthClientProvider,
  OAuthClientMetadata,
  StoredOAuthClientInformation,
  StoredOAuthTokens,
  OAuthClientInformationContext,
} from '@modelcontextprotocol/client';
import { getDb, saveDb, WisprConnectionRecord, WisprConnectionStatus } from '@/lib/db';
import {
  encryptSensitiveJson,
  decryptSensitiveJson,
  generateCryptographicToken,
  timingSafeEqualStrings,
} from '@/lib/security/crypto';

export const DEFAULT_WISPR_MCP_ENDPOINT = (
  process.env.WISPR_MCP_ENDPOINT || 'https://api.wisprflow.ai/connect/mcp'
).replace(/\/+$/, '');

interface PersistedOAuthStateRecord {
  state: string;
  createdAt: number;
  expiresAt: number;
  redirectUri: string;
}

interface PersistedCodeVerifierRecord {
  verifier: string;
  createdAt: number;
}

/**
 * Finds or creates a tenant- and user-isolated WISPR_CONNECTION record in the database.
 */
export function getOrCreateWisprConnectionRecord(
  organizationId: string,
  userId: string,
  endpoint = DEFAULT_WISPR_MCP_ENDPOINT
): WisprConnectionRecord {
  const db = getDb();
  if (!db.wisprConnections) db.wisprConnections = [];

  let record = db.wisprConnections.find(
    (c) => c.organizationId === organizationId && c.userId === userId
  );

  if (!record) {
    const now = new Date().toISOString();
    record = {
      id: `wconn_${organizationId}_${userId}`.replace(/[^a-zA-Z0-9_-]/g, '_'),
      organizationId,
      userId,
      status: 'NOT_CONNECTED',
      mcpEndpoint: endpoint,
      discoveredTools: [],
      createdAt: now,
      updatedAt: now,
    };
    db.wisprConnections.push(record);
    saveDb(db);
  } else if (endpoint && record.mcpEndpoint !== endpoint) {
    record.mcpEndpoint = endpoint;
    record.updatedAt = new Date().toISOString();
    saveDb(db);
  }

  return record;
}

export function updateWisprConnectionState(
  organizationId: string,
  userId: string,
  patch: Partial<WisprConnectionRecord>
): WisprConnectionRecord {
  const ensured = getOrCreateWisprConnectionRecord(organizationId, userId);
  const db = getDb();
  if (!db.wisprConnections) db.wisprConnections = [];
  let idx = db.wisprConnections.findIndex(
    (c) => c.id === ensured.id || (c.organizationId === organizationId && c.userId === userId)
  );
  if (idx === -1) {
    db.wisprConnections.push(ensured);
    idx = db.wisprConnections.length - 1;
  }
  const current = db.wisprConnections[idx];
  const updated: WisprConnectionRecord = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  db.wisprConnections[idx] = updated;
  saveDb(db);
  return updated;
}

/**
 * Resolves the active Wispr OAuth callback URL using explicit env override or incoming request origin.
 */
export function resolveWisprRedirectUri(origin?: string): string {
  if (process.env.WISPR_REDIRECT_URI && process.env.WISPR_REDIRECT_URI.trim()) {
    return process.env.WISPR_REDIRECT_URI.trim();
  }
  const baseOrigin = (
    origin ||
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.FRONTEND_URL ||
    'http://localhost:3000'
  ).replace(/\/+$/, '');
  return `${baseOrigin}/api/wispr/oauth/callback`;
}

/**
 * Genuine @modelcontextprotocol/client OAuthClientProvider implementation backed by
 * AES-256-GCM encrypted persistence scoped strictly to (organizationId, userId).
 *
 * Supports RFC 9728 Protected Resource Metadata discovery, RFC 8414 Authorization Server discovery,
 * RFC 7591 Dynamic Client Registration (supported by https://mcp-auth.wisprflow.com/oauth2/register),
 * PKCE S256, RFC 9207 issuer validation, and optional static WISPR_CLIENT_ID/WISPR_CLIENT_SECRET.
 */
export class PersistentWisprOAuthProvider implements OAuthClientProvider {
  public readonly organizationId: string;
  public readonly userId: string;
  public readonly callbackUrl: string;
  public pendingAuthorizationUrl: string | null = null;
  public pendingState: string | null = null;

  constructor(options: { organizationId: string; userId: string; redirectUri: string }) {
    this.organizationId = options.organizationId;
    this.userId = options.userId;
    this.callbackUrl = options.redirectUri;
  }

  get redirectUrl(): string {
    return this.callbackUrl;
  }

  get clientMetadata(): OAuthClientMetadata {
    return {
      client_name: 'Omnipanel AI Recruiter Intelligence',
      redirect_uris: [this.callbackUrl],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: process.env.WISPR_CLIENT_SECRET ? 'client_secret_post' : 'none',
      scope: 'openid offline_access',
    };
  }

  async state(): Promise<string> {
    if (this.pendingState) return this.pendingState;
    const state = generateCryptographicToken(24);
    this.pendingState = state;
    const stateRecord: PersistedOAuthStateRecord = {
      state,
      createdAt: Date.now(),
      expiresAt: Date.now() + 15 * 60 * 1000, // 15 min CSRF window
      redirectUri: this.callbackUrl,
    };
    updateWisprConnectionState(this.organizationId, this.userId, {
      encryptedOAuthState: encryptSensitiveJson(stateRecord),
      status: 'CONNECTING',
    });
    return state;
  }

  verifyCallbackState(receivedState: string | null): { valid: boolean; redirectUri?: string; reason?: string } {
    if (!receivedState) {
      return { valid: false, reason: 'Missing OAuth state parameter on callback.' };
    }
    const conn = getOrCreateWisprConnectionRecord(this.organizationId, this.userId);
    const saved = decryptSensitiveJson<PersistedOAuthStateRecord>(conn.encryptedOAuthState);
    if (!saved || !saved.state) {
      return { valid: false, reason: 'No active pending OAuth state found for this user session.' };
    }
    if (Date.now() > saved.expiresAt) {
      return { valid: false, reason: 'OAuth authorization state expired (exceeded 15 minutes). Please reconnect.' };
    }
    if (!timingSafeEqualStrings(saved.state, receivedState)) {
      return { valid: false, reason: 'OAuth state mismatch (possible CSRF attempt).' };
    }
    return { valid: true, redirectUri: saved.redirectUri };
  }

  clearPendingState(): void {
    updateWisprConnectionState(this.organizationId, this.userId, {
      encryptedOAuthState: undefined,
    });
  }

  async clientInformation(
    ctx?: OAuthClientInformationContext
  ): Promise<StoredOAuthClientInformation | undefined> {
    // Allow optional static client registration when explicitly configured via env
    if (process.env.WISPR_CLIENT_ID && process.env.WISPR_CLIENT_ID.trim()) {
      return {
        client_id: process.env.WISPR_CLIENT_ID.trim(),
        client_secret: process.env.WISPR_CLIENT_SECRET?.trim() || undefined,
        issuer: ctx?.issuer,
      };
    }

    const conn = getOrCreateWisprConnectionRecord(this.organizationId, this.userId);
    const storedMap = decryptSensitiveJson<Record<string, StoredOAuthClientInformation>>(
      conn.encryptedClientInfo
    );
    if (!storedMap) return undefined;

    if (ctx?.issuer && storedMap[ctx.issuer]) {
      return storedMap[ctx.issuer];
    }
    const firstKey = Object.keys(storedMap)[0];
    return firstKey ? storedMap[firstKey] : undefined;
  }

  async saveClientInformation(
    clientInformation: StoredOAuthClientInformation,
    ctx?: OAuthClientInformationContext
  ): Promise<void> {
    const conn = getOrCreateWisprConnectionRecord(this.organizationId, this.userId);
    const existingMap =
      decryptSensitiveJson<Record<string, StoredOAuthClientInformation>>(conn.encryptedClientInfo) || {};
    const issuerKey = ctx?.issuer || clientInformation.issuer || 'default';
    existingMap[issuerKey] = {
      ...clientInformation,
      issuer: ctx?.issuer || clientInformation.issuer,
    };
    updateWisprConnectionState(this.organizationId, this.userId, {
      encryptedClientInfo: encryptSensitiveJson(existingMap),
      issuer: ctx?.issuer || clientInformation.issuer || conn.issuer,
    });
  }

  async tokens(ctx?: OAuthClientInformationContext): Promise<StoredOAuthTokens | undefined> {
    const conn = getOrCreateWisprConnectionRecord(this.organizationId, this.userId);
    const tokenMap = decryptSensitiveJson<Record<string, StoredOAuthTokens>>(conn.encryptedTokens);
    if (!tokenMap) return undefined;

    if (ctx?.issuer && tokenMap[ctx.issuer]) {
      return tokenMap[ctx.issuer];
    }
    // Per MCP SDK contract: when ctx is undefined, return the most-recently-saved token set
    const latestKey = tokenMap.__latest ? String(tokenMap.__latest) : Object.keys(tokenMap).find((k) => k !== '__latest');
    return latestKey ? tokenMap[latestKey] : undefined;
  }

  async saveTokens(tokens: StoredOAuthTokens, ctx?: OAuthClientInformationContext): Promise<void> {
    const conn = getOrCreateWisprConnectionRecord(this.organizationId, this.userId);
    const existingMap =
      decryptSensitiveJson<Record<string, any>>(conn.encryptedTokens) || {};
    const issuerKey = ctx?.issuer || tokens.issuer || conn.issuer || 'default';
    existingMap[issuerKey] = {
      ...tokens,
      issuer: ctx?.issuer || tokens.issuer || conn.issuer,
    };
    existingMap.__latest = issuerKey;

    updateWisprConnectionState(this.organizationId, this.userId, {
      encryptedTokens: encryptSensitiveJson(existingMap),
      issuer: ctx?.issuer || tokens.issuer || conn.issuer,
      lastError: undefined,
    });
  }

  async redirectToAuthorization(authorizationUrl: URL): Promise<void> {
    this.pendingAuthorizationUrl = authorizationUrl.toString();
    updateWisprConnectionState(this.organizationId, this.userId, {
      status: 'AUTHORIZATION_REQUIRED' as WisprConnectionStatus,
    });
  }

  async saveCodeVerifier(codeVerifier: string): Promise<void> {
    const rec: PersistedCodeVerifierRecord = {
      verifier: codeVerifier,
      createdAt: Date.now(),
    };
    updateWisprConnectionState(this.organizationId, this.userId, {
      encryptedCodeVerifier: encryptSensitiveJson(rec),
    });
  }

  async codeVerifier(): Promise<string> {
    const conn = getOrCreateWisprConnectionRecord(this.organizationId, this.userId);
    const rec = decryptSensitiveJson<PersistedCodeVerifierRecord>(conn.encryptedCodeVerifier);
    if (!rec?.verifier) {
      throw new Error('PKCE code verifier not found for current OAuth authorization session.');
    }
    return rec.verifier;
  }

  async invalidateCredentials(
    scope: 'all' | 'client' | 'tokens' | 'verifier' | 'discovery'
  ): Promise<void> {
    const patch: Partial<WisprConnectionRecord> = {};
    if (scope === 'all' || scope === 'tokens') {
      patch.encryptedTokens = undefined;
      patch.status = 'EXPIRED';
    }
    if (scope === 'all' || scope === 'client') {
      patch.encryptedClientInfo = undefined;
    }
    if (scope === 'all' || scope === 'verifier') {
      patch.encryptedCodeVerifier = undefined;
      patch.encryptedOAuthState = undefined;
    }
    if (scope === 'all' || scope === 'discovery') {
      patch.issuer = undefined;
    }
    if (scope === 'all') {
      patch.discoveredTools = [];
      patch.status = 'DISCONNECTED';
      patch.accountIdentity = undefined;
    }
    updateWisprConnectionState(this.organizationId, this.userId, patch);
  }
}

/**
 * Helper to find which user/org initiated an OAuth flow matching a callback `state` parameter.
 */
export function findConnectionByOAuthState(receivedState: string): WisprConnectionRecord | null {
  if (!receivedState) return null;
  const db = getDb();
  const list = db.wisprConnections || [];
  for (const conn of list) {
    const saved = decryptSensitiveJson<PersistedOAuthStateRecord>(conn.encryptedOAuthState);
    if (saved && saved.state && timingSafeEqualStrings(saved.state, receivedState) && Date.now() <= saved.expiresAt) {
      return conn;
    }
  }
  return null;
}
