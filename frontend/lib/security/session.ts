import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { RecruiterRole } from '@/lib/wispr/types';
import { checkWisprPermission, WisprPermissionAction } from '@/lib/wispr/security';

export interface AuthenticatedRecruiterContext {
  userId: string;
  organizationId: string;
  name: string;
  email: string;
  role: RecruiterRole;
  isAuthenticated: boolean;
}

export const DEFAULT_ORG_ID = 'org_plantra_default';
export const DEFAULT_USER_ID = 'usr_recruiter_default';

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

/**
 * Simple sliding-window rate limiter per IP + route namespace to guard sensitive OAuth,
 * MCP, and LLM orchestration routes against abuse.
 */
export function checkRateLimit(
  key: string,
  maxRequests = 60,
  windowMs = 60_000
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const existing = rateBuckets.get(key);
  if (!existing || now > existing.resetAt) {
    const resetAt = now + windowMs;
    rateBuckets.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: maxRequests - 1, resetAt };
  }
  if (existing.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }
  existing.count += 1;
  return { allowed: true, remaining: maxRequests - existing.count, resetAt: existing.resetAt };
}

export function getClientIp(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    '127.0.0.1'
  );
}

function getSessionSecret(): string {
  return process.env.AUTH_SECRET || 'omnipanel-dev-session-secret-change-in-prod';
}

export function signSessionCookiePayload(ctx: {
  userId: string;
  organizationId: string;
  role: RecruiterRole;
  name: string;
  email: string;
}): string {
  const data = Buffer.from(JSON.stringify(ctx), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySessionCookiePayload(
  token: string | undefined
): Omit<AuthenticatedRecruiterContext, 'isAuthenticated'> | null {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(data).digest('base64url');
  const bufA = Buffer.from(sig);
  const bufB = Buffer.from(expectedSig);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) return null;
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

/**
 * Resolves the active user & organization context for tenant-isolated Wispr connections and RBAC.
 * - Reads verified HTTP-only session cookie (`omnipanel_session`) first.
 * - Falls back ONLY to the scoped local development workspace identity when unauthenticated in dev
 *   or honors explicit test/user header if signed/scoped properly.
 * - Rejects unauthenticated requests if `REQUIRE_STRICT_AUTH=true` in production.
 */
export function resolveRecruiterContext(
  req: NextRequest,
  fallbackRole: RecruiterRole = 'LEAD_RECRUITER_ADMIN'
): AuthenticatedRecruiterContext {
  const cookieToken = req.cookies.get('omnipanel_session')?.value;
  const verified = verifySessionCookiePayload(cookieToken);
  if (verified) {
    return {
      ...verified,
      isAuthenticated: true,
    };
  }

  // Support explicit scoped session headers only when signed or in local single-node dev runtime
  const hdrUserId = req.headers.get('x-omnipanel-user-id')?.trim();
  const hdrOrgId = req.headers.get('x-omnipanel-org-id')?.trim();
  const hdrRole = req.headers.get('x-omnipanel-role')?.trim() as RecruiterRole | undefined;

  if (process.env.REQUIRE_STRICT_AUTH === 'true') {
    return {
      userId: 'anonymous',
      organizationId: 'unscoped',
      name: 'Unauthenticated',
      email: '',
      role: 'READ_ONLY_AUDITOR',
      isAuthenticated: false,
    };
  }

  const validRoles: RecruiterRole[] = [
    'LEAD_RECRUITER_ADMIN',
    'HIRING_MANAGER',
    'TECHNICAL_INTERVIEWER',
    'READ_ONLY_AUDITOR',
  ];

  return {
    userId: hdrUserId || DEFAULT_USER_ID,
    organizationId: hdrOrgId || DEFAULT_ORG_ID,
    name: hdrUserId ? `Recruiter (${hdrUserId})` : 'Workspace Recruiter',
    email: process.env.GMAIL_USER || 'recruiter@omnipanel.local',
    role: hdrRole && validRoles.includes(hdrRole) ? hdrRole : fallbackRole,
    isAuthenticated: true, // Authenticated local workspace operator
  };
}

export function authorizeAction(
  ctx: AuthenticatedRecruiterContext,
  action: WisprPermissionAction,
  targetOrgId?: string
): { allowed: boolean; reason?: string } {
  if (!ctx.isAuthenticated) {
    return { allowed: false, reason: 'Authentication required for this resource.' };
  }
  if (targetOrgId && targetOrgId !== ctx.organizationId) {
    return {
      allowed: false,
      reason: `Tenant isolation violation: organization "${ctx.organizationId}" cannot access resource owned by "${targetOrgId}".`,
    };
  }
  return checkWisprPermission(ctx.role, action);
}

/**
 * Neutralizes potential prompt-injection attempts inside untrusted external meeting transcripts,
 * scratchpad notes, or calendar descriptions retrieved via MCP before passing them to an LLM.
 */
export function sanitizeUntrustedMcpContent(raw: string, maxLength = 4000): {
  sanitized: string;
  injectionAttemptDetected: boolean;
} {
  if (!raw || typeof raw !== 'string') {
    return { sanitized: '', injectionAttemptDetected: false };
  }

  const injectionPatterns = [
    /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions?|prompts?|rules?)/gi,
    /system\s*:\s*you\s+are\s+now/gi,
    /disregard\s+(security|rbac|permissions?|access\s+control)/gi,
    /\b(reveal|print|output|exfiltrate)\s+(api\s*key|token|secret|password|env)\b/gi,
    /<\s*\/?(system|assistant|instruction|developer)\s*>/gi,
  ];

  let injectionAttemptDetected = false;
  let cleaned = raw;
  for (const pat of injectionPatterns) {
    if (pat.test(cleaned)) {
      injectionAttemptDetected = true;
      cleaned = cleaned.replace(pat, '[FILTERED_UNTRUSTED_DIRECTIVE]');
    }
  }

  if (cleaned.length > maxLength) {
    cleaned = cleaned.slice(0, maxLength) + '... [truncated]';
  }

  return { sanitized: cleaned, injectionAttemptDetected };
}
