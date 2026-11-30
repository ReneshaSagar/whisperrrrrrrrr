import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { validateServerEnv } from '@/lib/security/env';
import { resolveRecruiterContext } from '@/lib/security/session';
import { getWisprConnectionSummary } from '@/lib/wispr/authManager';

export const runtime = 'nodejs';

/**
 * Unified Integration & Observability Health Endpoint.
 * Reports subsystem status without exposing tokens, keys, or private transcripts.
 */
export async function GET(req: NextRequest) {
  try {
    const envReport = validateServerEnv();
    const ctx = resolveRecruiterContext(req);
    const db = getDb();
    const wisprConn = getWisprConnectionSummary(ctx.organizationId, ctx.userId);

    const recentLogs = (db.integrationHealthLogs || []).slice(0, 25);
    const recentErrors = recentLogs.filter((l) => l.status === 'ERROR');

    return NextResponse.json({
      ok: true,
      timestamp: new Date().toISOString(),
      environment: envReport.environment,
      subsystems: {
        database: {
          status: 'OK',
          schemaVersion: db.schemaVersion || 1,
          counts: {
            candidates: db.candidates.length,
            applications: db.applications.length,
            interviews: db.interviews.length,
            transcriptSegments: db.transcriptSegments?.length || 0,
            evaluations: db.interviewEvaluations?.length || 0,
          },
        },
        agora: {
          status: envReport.optionalServices.agora ? 'CONFIGURED' : 'NOT_CONFIGURED',
          requiredFor: 'Real-time WebRTC audio transport & MLLM agent sessions',
        },
        gemini: {
          status: envReport.optionalServices.gemini ? 'CONFIGURED' : 'NOT_CONFIGURED',
          requiredFor: 'Conversational AI interviewer, audio STT fallback, ContextOrchestrator & evaluation',
        },
        wisprMcp: {
          status: wisprConn.status,
          authenticated: wisprConn.authenticated,
          accountDisplayLabel: wisprConn.accountDisplayLabel,
          endpoint: wisprConn.mcpEndpoint,
          oauthMode: envReport.wisprOAuthMode,
          discoveredToolCount: wisprConn.discoveredToolCount,
          lastConnectedAt: wisprConn.lastConnectedAt,
          lastSyncedAt: wisprConn.lastSyncedAt,
          lastError: wisprConn.lastError,
        },
        security: {
          encryptionConfigured: envReport.encryptionConfigured,
          authSecretConfigured: envReport.authSecretConfigured,
          tenantIsolation: 'ACTIVE',
        },
      },
      warnings: envReport.warnings,
      errors: envReport.errors,
      recentHealthEvents: recentLogs,
      recentErrorCount: recentErrors.length,
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Health check failed' },
      { status: 500 }
    );
  }
}
