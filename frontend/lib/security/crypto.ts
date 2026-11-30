import crypto from 'crypto';

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
  authTag: string;
  algorithm: 'AES-256-GCM';
  keyVersion: number;
}

let cachedDerivedKey: Buffer | null = null;
let warnedMissingEncryptionKey = false;

/**
 * Resolves a 32-byte AES-256 encryption key strictly from server environment variables.
 * In development without an explicit key, derives an instance-consistent SHA-256 key
 * from AUTH_SECRET / process env fallback and logs a one-time warning (never logs the key).
 */
function getAes256Key(): Buffer {
  if (cachedDerivedKey) return cachedDerivedKey;

  const envKey =
    process.env.WISPR_TOKEN_ENCRYPTION_KEY ||
    process.env.WISPR_ENCRYPTION_KEY ||
    '';

  if (envKey) {
    if (/^[0-9a-fA-F]{64}$/.test(envKey.trim())) {
      cachedDerivedKey = Buffer.from(envKey.trim(), 'hex');
      return cachedDerivedKey;
    }
    try {
      const b64 = Buffer.from(envKey.trim(), 'base64');
      if (b64.length === 32) {
        cachedDerivedKey = b64;
        return cachedDerivedKey;
      }
    } catch {
      // Fall through to SHA-256 derivation of supplied passphrase
    }
    cachedDerivedKey = crypto.createHash('sha256').update(envKey.trim()).digest();
    return cachedDerivedKey;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'SECURITY_CONFIG_ERROR: WISPR_TOKEN_ENCRYPTION_KEY (or WISPR_ENCRYPTION_KEY) must be configured in production.'
    );
  }

  if (!warnedMissingEncryptionKey) {
    warnedMissingEncryptionKey = true;
    console.warn(
      '[Security] WISPR_TOKEN_ENCRYPTION_KEY is not set. Using derived local development key (configure WISPR_TOKEN_ENCRYPTION_KEY in .env.local for production).'
    );
  }

  const seed = process.env.AUTH_SECRET || 'omnipanel-local-dev-key-material';
  cachedDerivedKey = crypto.createHash('sha256').update(seed).digest();
  return cachedDerivedKey;
}

export function encryptSensitiveString(plaintext: string): EncryptedPayload {
  const key = getAes256Key();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return {
    ciphertext: encrypted,
    iv: iv.toString('hex'),
    authTag,
    algorithm: 'AES-256-GCM',
    keyVersion: 1,
  };
}

export function decryptSensitiveString(payload: EncryptedPayload): string {
  const key = getAes256Key();
  const iv = Buffer.from(payload.iv, 'hex');
  const authTag = Buffer.from(payload.authTag, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(payload.ciphertext, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export function encryptSensitiveJson<T>(data: T): EncryptedPayload {
  return encryptSensitiveString(JSON.stringify(data));
}

export function decryptSensitiveJson<T>(payload: EncryptedPayload | undefined | null): T | null {
  if (!payload || !payload.ciphertext || !payload.iv || !payload.authTag) return null;
  try {
    const raw = decryptSensitiveString(payload);
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function generateCryptographicToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString('base64url');
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Redacts common bearer tokens, API keys, and sensitive fields from log strings.
 */
export function redactSecrets(input: string): string {
  if (!input) return input;
  return input
    .replace(/(Bearer\s+)[A-Za-z0-9._\-~+/]+=*/gi, '$1[REDACTED]')
    .replace(/\b(AIza[0-9A-Za-z\-_]{20,})\b/g, '[REDACTED_GEMINI_KEY]')
    .replace(/\b(sk-[A-Za-z0-9\-_]{16,}|rqsty-[A-Za-z0-9\-_\/=+]{16,})\b/g, '[REDACTED_LLM_KEY]')
    .replace(/\b(ghp_[A-Za-z0-9]{20,})\b/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/\b(re_[A-Za-z0-9_]{16,})\b/g, '[REDACTED_RESEND_KEY]')
    .replace(/(access_token|refresh_token|client_secret|code_verifier)["']?\s*[:=]\s*["']?[^"'\s,}]+/gi, '$1=[REDACTED]');
}

export function resetEncryptionKeyCacheForTests(): void {
  cachedDerivedKey = null;
}
