import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { orchestrateRecruiterQuery } from '@/lib/intelligence/contextOrchestrator';
import {
  authorizeAction,
  checkRateLimit,
  getClientIp,
  resolveRecruiterContext,
} from '@/lib/security/session';

export const runtime = 'nodejs';

const OrchestrateBodySchema = z.object({
  query: z.string().min(2).max(2000),
  applicationId: z.string().optional(),
  candidateId: z.string().optional(),
  jobId: z.string().optional(),
  includeWispr: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`orchestrate:${ip}`, 30, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { ok: false, error: 'Too many requests to ContextOrchestrator.' },
        { status: 429 }
      );
    }

    const ctx = resolveRecruiterContext(req);
    const perm = authorizeAction(ctx, 'VIEW_TRANSCRIPT');
    if (!perm.allowed) {
      return NextResponse.json({ ok: false, error: perm.reason }, { status: 403 });
    }

    const raw = await req.json();
    const parsed = OrchestrateBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: 'Invalid query payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await orchestrateRecruiterQuery({
      query: parsed.data.query,
      ctx,
      applicationId: parsed.data.applicationId,
      candidateId: parsed.data.candidateId,
      jobId: parsed.data.jobId,
      includeWispr: parsed.data.includeWispr,
      origin: new URL(req.url).origin,
    });

    if (!result.ok) {
      const status =
        result.wisprStatus?.state === 'ERROR' && result.error?.toLowerCase().includes('denied')
          ? 403
          : 422;
      return NextResponse.json(result, { status });
    }

    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Context orchestration failed' },
      { status: 500 }
    );
  }
}
