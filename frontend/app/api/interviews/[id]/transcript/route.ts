import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getDb,
  saveDb,
  resolveInterview,
  TranscriptSegmentRecord,
  InterviewSessionRecord,
  recordIntegrationHealth,
} from '@/lib/db';
import { normalizeTechnicalTranscript } from '@/lib/wispr/security';
import { appendWisprAuditLog } from '@/lib/wispr/store';
import { resolveRecruiterContext } from '@/lib/security/session';

export const runtime = 'nodejs';

const SegmentInputSchema = z.object({
  action: z.enum(['APPEND_SEGMENT', 'RECORD_CONSENT', 'COMPLETE_SESSION']),
  sessionId: z.string().optional(),
  round: z.string().optional(),
  speaker: z.string().optional(),
  speakerRole: z.enum(['CANDIDATE', 'AI_INTERVIEWER', 'HUMAN_INTERVIEWER', 'SYSTEM']).optional(),
  text: z.string().optional(),
  startTimestamp: z.string().optional(),
  endTimestamp: z.string().optional(),
  language: z.string().optional(),
  source: z.enum(['AGORA_GEMINI_LIVE', 'SERVER_AUDIO_STT', 'BROWSER_SPEECH_FALLBACK']).optional(),
  confidence: z.number().min(0).max(1).optional(),
  consentGranted: z.boolean().optional(),
  agoraChannel: z.string().optional(),
});

function inferSpeakerRole(
  speaker: string,
  explicitRole?: 'CANDIDATE' | 'AI_INTERVIEWER' | 'HUMAN_INTERVIEWER' | 'SYSTEM'
): 'CANDIDATE' | 'AI_INTERVIEWER' | 'HUMAN_INTERVIEWER' | 'SYSTEM' {
  if (explicitRole) return explicitRole;
  const s = (speaker || '').toLowerCase();
  if (s.includes('system') || s.includes('workspace')) return 'SYSTEM';
  if (
    s.includes('priya') ||
    s.includes('arjun') ||
    s.includes('sarah') ||
    s.includes('interviewer') ||
    s.includes('challenger') ||
    s.includes('lead') ||
    s.includes('specialist') ||
    s.includes('hr') ||
    s.includes('ai')
  ) {
    return 'AI_INTERVIEWER';
  }
  return 'CANDIDATE';
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const db = getDb();
    const interview = resolveInterview(db, id);
    const ctx = resolveRecruiterContext(req);

    const segments = (db.transcriptSegments || []).filter(
      (s) =>
        (s.interviewId === interview.id || s.sessionId === id) &&
        s.organizationId === ctx.organizationId
    );

    const session = (db.interviewSessions || []).find(
      (s) => s.interviewId === interview.id && s.organizationId === ctx.organizationId
    );

    return NextResponse.json({
      ok: true,
      interviewId: interview.id,
      session: session || null,
      segments,
      legacyTranscriptCount: interview.transcript?.length || 0,
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const raw = await req.json();
    const parsed = SegmentInputSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: 'Invalid transcript payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const db = getDb();
    const interview = resolveInterview(db, id);
    const ctx = resolveRecruiterContext(req);
    const app = db.applications.find((a) => a.id === interview.applicationId);
    const now = new Date().toISOString();

    if (!db.interviewSessions) db.interviewSessions = [];
    if (!db.transcriptSegments) db.transcriptSegments = [];

    let session: InterviewSessionRecord | undefined = db.interviewSessions.find(
      (s) => s.interviewId === interview.id
    );

    if (!session) {
      session = {
        id: body.sessionId || `sess_${interview.id}`,
        organizationId: ctx.organizationId,
        interviewId: interview.id,
        applicationId: interview.applicationId,
        candidateId: app?.candidateId,
        jobId: app?.jobId,
        agoraChannel: body.agoraChannel || `interview_${interview.id}`,
        status: 'ACTIVE',
        consentGranted: body.consentGranted ?? false,
        consentTimestamp: body.consentGranted ? now : undefined,
        startedAt: now,
        createdAt: now,
        updatedAt: now,
      };
      db.interviewSessions.push(session);
    }

    if (body.action === 'RECORD_CONSENT') {
      session.consentGranted = Boolean(body.consentGranted);
      session.consentTimestamp = now;
      session.updatedAt = now;
      appendWisprAuditLog(db as any, {
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        actorName: body.speaker || 'Candidate',
        actorRole: 'CANDIDATE',
        accountBoundary: 'CANDIDATE_SESSION',
        action: body.consentGranted ? 'CONSENT_GRANTED' : 'CONSENT_DECLINED',
        resourceType: 'INTERVIEW',
        resourceId: interview.id,
        details: body.consentGranted
          ? 'Candidate granted explicit consent for Agora audio & Gemini Live interview transcription.'
          : 'Candidate declined live interview transcription consent.',
        encryptedAtRest: true,
      });
      saveDb(db);
      return NextResponse.json({ ok: true, session });
    }

    if (body.action === 'COMPLETE_SESSION') {
      session.status = 'COMPLETED';
      session.completedAt = now;
      session.updatedAt = now;
      interview.status = 'COMPLETED';
      saveDb(db);
      return NextResponse.json({ ok: true, session });
    }

    // APPEND_SEGMENT with deduplication
    const rawText = (body.text || '').trim();
    if (!rawText || rawText.includes('[SILENT CONTEXT ONLY')) {
      return NextResponse.json({ ok: true, deduplicated: true });
    }

    if (!session.consentGranted) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Explicit candidate consent has not been granted for transcript persistence.',
        },
        { status: 403 }
      );
    }

    const { normalizedText, detectedLanguage } = normalizeTechnicalTranscript(rawText);
    const speakerName = body.speaker || 'Candidate';
    const speakerRole = inferSpeakerRole(speakerName, body.speakerRole);
    const normalizedCmp = normalizedText.toLowerCase().replace(/\s+/g, ' ').trim();

    // Prevent duplicate writes across Agora stream-message & browser fallback within 15s window
    const recentDup = db.transcriptSegments
      .filter((s) => s.interviewId === interview.id && s.speakerRole === speakerRole)
      .slice(-6)
      .find((s) => {
        const existingCmp = s.text.toLowerCase().replace(/\s+/g, ' ').trim();
        const ageMs = Date.now() - Date.parse(s.createdAt);
        return ageMs < 15_000 && (existingCmp === normalizedCmp || existingCmp.includes(normalizedCmp) || normalizedCmp.includes(existingCmp));
      });

    if (recentDup) {
      // If new text is strictly longer/more complete (e.g. from higher-confidence source), refine existing segment
      if (normalizedText.length > recentDup.text.length && (body.source === 'AGORA_GEMINI_LIVE' || body.source === 'SERVER_AUDIO_STT')) {
        recentDup.text = normalizedText;
        recentDup.endTimestamp = body.endTimestamp || now;
        recentDup.source = body.source;
        if (body.confidence !== undefined) recentDup.confidence = body.confidence;
        saveDb(db);
      }
      return NextResponse.json({ ok: true, deduplicated: true, segment: recentDup });
    }

    const segment: TranscriptSegmentRecord = {
      id: `seg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      organizationId: ctx.organizationId,
      interviewId: interview.id,
      sessionId: session.id,
      round: body.round || 'Interview Session',
      speaker: speakerName,
      speakerRole,
      text: normalizedText,
      startTimestamp: body.startTimestamp || now,
      endTimestamp: body.endTimestamp,
      language: body.language || detectedLanguage,
      source: body.source || 'AGORA_GEMINI_LIVE',
      confidence: body.confidence,
      createdAt: now,
    };

    db.transcriptSegments.push(segment);

    if (!Array.isArray(interview.transcript)) interview.transcript = [];
    interview.transcript.push({
      round: segment.round,
      speaker: segment.speaker,
      text: segment.text,
    });

    session.updatedAt = now;
    saveDb(db);

    return NextResponse.json({ ok: true, deduplicated: false, segment });
  } catch (err: any) {
    try {
      const db = getDb();
      recordIntegrationHealth(db, 'TRANSCRIPTION', 'ERROR', err.message);
      saveDb(db);
    } catch {}
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
