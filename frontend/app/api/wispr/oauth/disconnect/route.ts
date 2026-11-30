import { NextRequest, NextResponse } from 'next/server';
import { disconnectWisprAccount } from '@/lib/wispr/authManager';
import { authorizeAction, resolveRecruiterContext } from '@/lib/security/session';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const ctx = resolveRecruiterContext(req);
    const perm = authorizeAction(ctx, 'ACCESS_MCP');
    if (!perm.allowed) {
      return NextResponse.json({ ok: false, error: perm.reason }, { status: 403 });
    }

    const origin = new URL(req.url).origin;
    const res = await disconnectWisprAccount({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      actorName: ctx.name,
      actorRole: ctx.role,
      origin,
    });

    return NextResponse.json(res);
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Failed to disconnect Wispr account.' },
      { status: 500 }
    );
  }
}
