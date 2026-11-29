import { NextRequest, NextResponse } from 'next/server';
import { saveDb } from '@/lib/db';
import { ensureWisprStore, appendWisprAuditLog } from '@/lib/wispr/store';
import { checkWisprPermission } from '@/lib/wispr/security';

export async function GET() {
  try {
    const { db } = ensureWisprStore();
    return NextResponse.json({
      ok: true,
      settings: db.wisprSettings,
      auditLogs: (db.wisprAuditLogs || []).slice(0, 60),
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { db } = ensureWisprStore();

    // Allow switching active RBAC demo role or updating security settings
    if (body.activeRole) {
      db.wisprSettings.activeRole = body.activeRole;
    }

    const perm = checkWisprPermission(
      db.wisprSettings.activeRole,
      'MANAGE_SECURITY_SETTINGS'
    );

    if (!perm.allowed && !body.activeRole) {
      return NextResponse.json({ ok: false, error: perm.reason }, { status: 403 });
    }

    const updatableFields = [
      'mcpConnected',
      'mcpAuthStatus',
      'notetakerEnabled',
      'voiceDictationEnabled',
      'multilingualCodeSwitching',
      'defaultLanguage',
      'preserveTechnicalVocabulary',
      'requireExplicitConsent',
      'encryptTranscriptsAtRest',
      'retentionPolicyDays',
      'separateAccountBoundaries',
      'neverUsePreliminaryForDecisions',
    ] as const;

    const changedKeys: string[] = [];
    for (const key of updatableFields) {
      if (body[key] !== undefined) {
        (db.wisprSettings as any)[key] = body[key];
        changedKeys.push(`${key}=${body[key]}`);
      }
    }

    if (body.activeRole) {
      changedKeys.push(`activeRole=${body.activeRole}`);
    }

    appendWisprAuditLog(db, {
      actorName: 'Madhav Gairola',
      actorRole: db.wisprSettings.activeRole,
      accountBoundary: 'RECRUITER_ACCOUNT',
      action: 'SECURITY_SETTINGS_UPDATED',
      resourceType: 'SETTINGS',
      resourceId: 'wispr_global_settings',
      details: `Updated Wispr Flow security & governance settings: ${changedKeys.join(', ')}`,
      encryptedAtRest: true,
    });

    saveDb(db);
    return NextResponse.json({
      ok: true,
      settings: db.wisprSettings,
      auditLogs: (db.wisprAuditLogs || []).slice(0, 60),
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
