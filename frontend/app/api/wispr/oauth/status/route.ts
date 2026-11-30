import { NextRequest, NextResponse } from 'next/server';
import { getWisprConnectionSummary } from '@/lib/wispr/authManager';
import { resolveRecruiterContext } from '@/lib/security/session';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = resolveRecruiterContext(req);
    const summary = getWisprConnectionSummary(ctx.organizationId, ctx.userId);
    return NextResponse.json({
      ok: true,
      connection: summary,
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Failed to read Wispr connection status.' },
      { status: 500 }
    );
  }
}
