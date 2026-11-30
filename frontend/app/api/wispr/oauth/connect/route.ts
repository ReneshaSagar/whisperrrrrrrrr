import { NextRequest, NextResponse } from 'next/server';
import { initiateWisprOAuthFlow } from '@/lib/wispr/authManager';
import {
  authorizeAction,
  checkRateLimit,
  getClientIp,
  resolveRecruiterContext,
} from '@/lib/security/session';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`wispr_oauth_connect:${ip}`, 20, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { ok: false, error: 'Too many authorization attempts. Please wait a minute and retry.' },
        { status: 429 }
      );
    }

    const ctx = resolveRecruiterContext(req);
    const perm = authorizeAction(ctx, 'ACCESS_MCP');
    if (!perm.allowed) {
      return NextResponse.json({ ok: false, error: perm.reason }, { status: 403 });
    }

    const origin = new URL(req.url).origin;
    const result = await initiateWisprOAuthFlow({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      actorName: ctx.name,
      actorRole: ctx.role,
      origin,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          ok: false,
          status: result.status,
          error: result.error,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      status: result.status,
      authorizationUrl: result.authorizationUrl,
      redirectUri: result.redirectUri,
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Failed to initiate Wispr OAuth flow.' },
      { status: 500 }
    );
  }
}
