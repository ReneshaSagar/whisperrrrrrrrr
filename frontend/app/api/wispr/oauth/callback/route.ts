import { NextRequest, NextResponse } from 'next/server';
import { completeWisprOAuthCallback } from '@/lib/wispr/authManager';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const origin = url.origin;

  const result = await completeWisprOAuthCallback({
    searchParams: url.searchParams,
    origin,
  });

  const redirectBase = new URL('/admin/wispr', origin);
  if (result.ok) {
    redirectBase.searchParams.set('oauth', 'connected');
    redirectBase.searchParams.set('tools', String(result.toolCount ?? 0));
  } else {
    redirectBase.searchParams.set('oauth', 'error');
    redirectBase.searchParams.set('reason', result.error || 'OAuth authorization failed.');
  }

  return NextResponse.redirect(redirectBase);
}
