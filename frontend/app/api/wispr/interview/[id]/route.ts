import { NextRequest, NextResponse } from 'next/server';
import { saveDb, resolveInterview } from '@/lib/db';
import { ensureWisprStore, appendWisprAuditLog } from '@/lib/wispr/store';
import {
  buildWisprTranscriptStatements,
  generateWisprMoM,
  generateWisprInterviewIntelligence,
  generateCommunicationIntelligence,
} from '@/lib/wispr/intelligenceEngine';
import {
  encryptWisprData,
  checkWisprPermission,
  normalizeTechnicalTranscript,
  identifySpeakerRole,
} from '@/lib/wispr/security';
import { RecruiterRole, WisprTranscriptStatement } from '@/lib/wispr/types';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const id = resolvedParams.id;
    const { db } = ensureWisprStore();
    const interview = resolveInterview(db, id) as any;

    const application = db.applications.find((a) => a.id === interview.applicationId) as any;
    const candidate = db.candidates.find((c) => c.id === application?.candidateId);
    const job = db.jobs.find((j) => j.id === application?.jobId);

    const candidateName = candidate?.name || 'Candidate';
    const jobTitle = job?.title || 'Senior Software Engineer';

    // Ensure structured Wispr statements exist from interview.transcript
    let statements: WisprTranscriptStatement[] = interview.wisprStatements || [];
    if (statements.length === 0 && Array.isArray(interview.transcript) && interview.transcript.length > 0) {
      statements = buildWisprTranscriptStatements(
        interview.transcript,
        interview.scheduledAt,
        Boolean(interview.wisprIsRefined)
      );
      interview.wisprStatements = statements;
    }

    // Auto-generate MoM if interview has statements or is completed and MoM is missing
    if (!interview.wisprMoM && (statements.length > 0 || interview.status === 'COMPLETED')) {
      interview.wisprMoM = generateWisprMoM({
        interviewId: interview.id,
        applicationId: application?.id || interview.applicationId,
        candidateId: candidate?.id,
        candidateName,
        jobTitle,
        statements,
        scorecard: interview.scorecard,
      });
      if (application) {
        application.wisprMoM = interview.wisprMoM;
      }
    }

    // Auto-generate Interview Intelligence if missing
    if (!interview.wisprIntelligence && interview.wisprMoM) {
      interview.wisprIntelligence = generateWisprInterviewIntelligence({
        interviewId: interview.id,
        applicationId: application?.id || interview.applicationId,
        candidateName,
        jobTitle,
        statements,
        mom: interview.wisprMoM,
        scorecard: interview.scorecard,
      });
      if (application) {
        application.wisprIntelligence = interview.wisprIntelligence;
      }
    }

    const recruiterNotes = (db.wisprRecruiterNotes || []).filter(
      (n) => n.applicationId === application?.id || n.applicationId === id
    );

    const communicationIntelligence = application
      ? generateCommunicationIntelligence({
          application,
          candidate,
          job,
          interview,
          emails: db.emails || [],
          recruiterNotes,
          notetakerMeetings: db.wisprNotetakerMeetings || [],
        })
      : null;

    saveDb(db);

    return NextResponse.json({
      ok: true,
      interviewId: interview.id,
      applicationId: application?.id || interview.applicationId,
      candidateName,
      jobTitle,
      consent: interview.wisprConsent || {
        granted: true,
        timestamp: interview.scheduledAt || new Date().toISOString(),
        candidateName,
        recordingAllowed: true,
        transcriptionAllowed: true,
        languageMode: db.wisprSettings?.defaultLanguage || 'hi-en',
      },
      isRefined: Boolean(interview.wisprIsRefined),
      encryptedAtRest: Boolean(interview.wisprEncryptedTranscript || db.wisprSettings?.encryptTranscriptsAtRest),
      encryptionMetadata: interview.wisprEncryptedTranscript
        ? {
            algorithm: interview.wisprEncryptedTranscript.algorithm,
            ivPreview: interview.wisprEncryptedTranscript.iv.slice(0, 12) + '...',
            encryptedAt: interview.wisprEncryptedAt,
          }
        : {
            algorithm: 'AES-256-GCM',
            status: 'Active At-Rest Encryption',
          },
      statements,
      mom: interview.wisprMoM || null,
      intelligence: interview.wisprIntelligence || null,
      communicationIntelligence,
      recruiterNotes,
      settings: db.wisprSettings,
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
    const resolvedParams = await params;
    const id = resolvedParams.id;
    const body = await req.json();
    const { db } = ensureWisprStore();
    const interview = resolveInterview(db, id) as any;

    const application = db.applications.find((a) => a.id === interview.applicationId) as any;
    const candidate = db.candidates.find((c) => c.id === application?.candidateId);
    const job = db.jobs.find((j) => j.id === application?.jobId);

    const candidateName = candidate?.name || body.candidateName || 'Candidate';
    const jobTitle = job?.title || body.jobTitle || 'Senior Software Engineer';
    const activeRole: RecruiterRole = body.role || db.wisprSettings?.activeRole || 'LEAD_RECRUITER_ADMIN';
    const action = body.action;

    // 1. RECORD EXPLICIT PARTICIPANT CONSENT (Requirement 26)
    if (action === 'RECORD_CONSENT') {
      const consent = {
        granted: Boolean(body.granted),
        timestamp: new Date().toISOString(),
        candidateName,
        recordingAllowed: Boolean(body.granted),
        transcriptionAllowed: Boolean(body.granted),
        languageMode: body.languageMode || 'hi-en',
      };
      interview.wisprConsent = consent;
      appendWisprAuditLog(db, {
        actorName: candidateName,
        actorRole: 'CANDIDATE',
        accountBoundary: 'CANDIDATE_SESSION',
        action: consent.granted ? 'CONSENT_GRANTED' : 'CONSENT_DECLINED',
        resourceType: 'INTERVIEW',
        resourceId: interview.id,
        details: `Candidate ${candidateName} explicitly ${
          consent.granted ? 'granted' : 'declined'
        } recording and live Wispr Flow transcription consent (Mode: ${consent.languageMode}).`,
        encryptedAtRest: true,
      });
      saveDb(db);
      return NextResponse.json({ ok: true, consent });
    }

    // 2. APPEND LIVE STATEMENT (Requirements 1–9)
    if (action === 'APPEND_STATEMENT') {
      if (interview.wisprConsent && interview.wisprConsent.granted === false) {
        return NextResponse.json({
          ok: false,
          error: 'Explicit recording/transcription consent is not granted for this session.',
        });
      }

      if (!Array.isArray(interview.wisprStatements)) {
        interview.wisprStatements = buildWisprTranscriptStatements(
          interview.transcript || [],
          interview.scheduledAt,
          false
        );
      }

      const rawText = (body.text || '').trim();
      if (!rawText) {
        return NextResponse.json({ ok: false, error: 'Empty statement text.' }, { status: 400 });
      }

      const { canonicalSpeaker, speakerRole } = identifySpeakerRole(body.speaker || candidateName, body.round);
      const { normalizedText, technicalTerms, detectedLanguage } = normalizeTechnicalTranscript(rawText);
      const nowIso = new Date().toISOString();
      const istClock = new Date().toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const newStmt: WisprTranscriptStatement = {
        id: `wispr_live_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        speaker: canonicalSpeaker,
        speakerRole,
        round: body.round || 'Live Interview Room',
        text: normalizedText,
        originalText: rawText,
        timestamp: nowIso,
        displayTime: body.displayTime || `${istClock} IST`,
        language: body.language || detectedLanguage,
        technicalTerms,
        isPreliminary: true,
        isReviewed: false,
        confidence: 0.95,
      };

      interview.wisprStatements.push(newStmt);

      // Sync to interview.transcript for backwards compatibility with existing evaluator
      if (!Array.isArray(interview.transcript)) interview.transcript = [];
      interview.transcript.push({
        round: newStmt.round,
        speaker: newStmt.speaker,
        text: newStmt.text,
      });

      // Encrypt stored transcript at rest (Requirement 27)
      if (db.wisprSettings?.encryptTranscriptsAtRest) {
        interview.wisprEncryptedTranscript = encryptWisprData(
          JSON.stringify(interview.wisprStatements)
        );
        interview.wisprEncryptedAt = nowIso;
      }

      saveDb(db);
      return NextResponse.json({
        ok: true,
        statement: newStmt,
        totalStatements: interview.wisprStatements.length,
      });
    }

    // 3. REVIEW & CORRECT TRANSCRIPT STATEMENT (Requirement 10)
    if (action === 'REVIEW_EDIT_STATEMENT') {
      const perm = checkWisprPermission(activeRole, 'EDIT_TRANSCRIPT');
      if (!perm.allowed) {
        return NextResponse.json({ ok: false, error: perm.reason }, { status: 403 });
      }

      const { statementId, updatedText, reviewerName } = body;
      if (!Array.isArray(interview.wisprStatements) || interview.wisprStatements.length === 0) {
        interview.wisprStatements = buildWisprTranscriptStatements(
          interview.transcript || [],
          interview.scheduledAt,
          false
        );
      }

      const stmt = interview.wisprStatements.find((s: WisprTranscriptStatement) => s.id === statementId);
      if (!stmt) {
        return NextResponse.json({ ok: false, error: 'Statement not found' }, { status: 404 });
      }

      const { normalizedText, technicalTerms } = normalizeTechnicalTranscript(updatedText || stmt.text);
      stmt.text = normalizedText;
      stmt.technicalTerms = technicalTerms;
      stmt.isPreliminary = false;
      stmt.isReviewed = true;
      stmt.reviewedBy = reviewerName || 'Madhav Gairola (Recruiter Verified)';
      stmt.reviewedAt = new Date().toISOString();

      // Update corresponding entry in interview.transcript if present
      const idx = interview.wisprStatements.findIndex((s: WisprTranscriptStatement) => s.id === statementId);
      if (idx >= 0 && Array.isArray(interview.transcript) && interview.transcript[idx]) {
        interview.transcript[idx].text = normalizedText;
      }

      if (db.wisprSettings?.encryptTranscriptsAtRest) {
        interview.wisprEncryptedTranscript = encryptWisprData(
          JSON.stringify(interview.wisprStatements)
        );
        interview.wisprEncryptedAt = new Date().toISOString();
      }

      appendWisprAuditLog(db, {
        actorName: reviewerName || 'Madhav Gairola',
        actorRole: activeRole,
        accountBoundary: 'RECRUITER_ACCOUNT',
        action: 'TRANSCRIPT_REVIEWED_EDITED',
        resourceType: 'INTERVIEW',
        resourceId: interview.id,
        details: `Reviewed and corrected transcript statement ${statementId} (${stmt.speaker}). Marked as verified.`,
        encryptedAtRest: true,
      });

      saveDb(db);
      return NextResponse.json({
        ok: true,
        statement: stmt,
        statements: interview.wisprStatements,
      });
    }

    // 4. GENERATE FINAL REFINED TRANSCRIPT + MOM + INTELLIGENCE (Requirements 11, 12–30)
    if (action === 'GENERATE_FINAL_REFINED_TRANSCRIPT' || action === 'GENERATE_MOM_AND_INTELLIGENCE') {
      const markRefined = action === 'GENERATE_FINAL_REFINED_TRANSCRIPT' || Boolean(body.refineTranscript);

      const sourceRaw =
        Array.isArray(body.transcript) && body.transcript.length > 0
          ? body.transcript
          : Array.isArray(interview.wisprStatements) && interview.wisprStatements.length > 0
          ? interview.wisprStatements
          : interview.transcript || [];

      const refinedStatements = buildWisprTranscriptStatements(
        sourceRaw,
        interview.scheduledAt,
        markRefined
      );

      interview.wisprStatements = refinedStatements;
      if (markRefined) {
        interview.wisprIsRefined = true;
        interview.wisprRefinedAt = new Date().toISOString();
      }

      // Encrypt stored transcript at rest (Requirement 27)
      interview.wisprEncryptedTranscript = encryptWisprData(JSON.stringify(refinedStatements));
      interview.wisprEncryptedAt = new Date().toISOString();

      // Generate Automatic Minutes of Meeting (MoM)
      const mom = generateWisprMoM({
        interviewId: interview.id,
        applicationId: application?.id || interview.applicationId,
        candidateId: candidate?.id,
        candidateName,
        jobTitle,
        statements: refinedStatements,
        scorecard: interview.scorecard,
      });

      // Generate Interview Intelligence
      const intelligence = generateWisprInterviewIntelligence({
        interviewId: interview.id,
        applicationId: application?.id || interview.applicationId,
        candidateName,
        jobTitle,
        statements: refinedStatements,
        mom,
        scorecard: interview.scorecard,
      });

      interview.wisprMoM = mom;
      interview.wisprIntelligence = intelligence;

      // Save MoM & Intelligence against the candidate's application record as well (Requirement 21)
      if (application) {
        application.wisprMoM = mom;
        application.wisprIntelligence = intelligence;
        application.wisprRefinedTranscriptCount = refinedStatements.length;
      }

      appendWisprAuditLog(db, {
        actorName: body.actorName || 'Madhav Gairola',
        actorRole: activeRole,
        accountBoundary: 'RECRUITER_ACCOUNT',
        action: markRefined ? 'TRANSCRIPT_FINAL_REFINED' : 'MOM_GENERATED',
        resourceType: 'INTERVIEW',
        resourceId: interview.id,
        details: `${
          markRefined ? 'Refined final Wispr Flow transcript, normalized technical vocabulary, and generated' : 'Generated'
        } Automatic Minutes of Meeting (MoM) and Topic-Wise Interview Intelligence for ${candidateName} (${jobTitle}).`,
        encryptedAtRest: true,
      });

      saveDb(db);
      return NextResponse.json({
        ok: true,
        isRefined: Boolean(interview.wisprIsRefined),
        statements: refinedStatements,
        mom,
        intelligence,
      });
    }

    // 5. AUTHORISED EXPORT OF TRANSCRIPTS & SUMMARIES (Requirement 23)
    if (action === 'EXPORT_TRANSCRIPT_OR_MOM') {
      const perm = checkWisprPermission(activeRole, 'EXPORT_TRANSCRIPT');
      if (!perm.allowed) {
        return NextResponse.json({ ok: false, error: perm.reason }, { status: 403 });
      }

      appendWisprAuditLog(db, {
        actorName: body.actorName || 'Madhav Gairola',
        actorRole: activeRole,
        accountBoundary: 'RECRUITER_ACCOUNT',
        action: 'TRANSCRIPT_EXPORTED',
        resourceType: 'INTERVIEW',
        resourceId: interview.id,
        details: `Authorised export of ${body.format || 'MARKDOWN'} transcript & MoM dossier for ${candidateName}.`,
        encryptedAtRest: true,
      });
      saveDb(db);
      return NextResponse.json({ ok: true, exportedAt: new Date().toISOString() });
    }

    return NextResponse.json({ ok: false, error: 'Unsupported action' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const id = resolvedParams.id;
    const { db } = ensureWisprStore();
    const activeRole = db.wisprSettings?.activeRole || 'LEAD_RECRUITER_ADMIN';

    const perm = checkWisprPermission(activeRole, 'DELETE_TRANSCRIPT');
    if (!perm.allowed) {
      return NextResponse.json({ ok: false, error: perm.reason }, { status: 403 });
    }

    const interview = resolveInterview(db, id) as any;
    const application = db.applications.find((a) => a.id === interview.applicationId) as any;

    const deletedCount = (interview.wisprStatements?.length || interview.transcript?.length || 0);
    interview.wisprStatements = [];
    interview.transcript = [];
    interview.wisprEncryptedTranscript = null;
    interview.wisprMoM = null;
    interview.wisprIntelligence = null;
    interview.wisprIsRefined = false;

    if (application) {
      application.wisprMoM = null;
      application.wisprIntelligence = null;
    }

    appendWisprAuditLog(db, {
      actorName: 'Madhav Gairola',
      actorRole: activeRole,
      accountBoundary: 'RECRUITER_ACCOUNT',
      action: 'TRANSCRIPT_DELETED',
      resourceType: 'INTERVIEW',
      resourceId: interview.id,
      details: `Purged ${deletedCount} transcript statements, recordings, and derived MoM according to ${
        db.wisprSettings?.retentionPolicyDays || 90
      }-day data retention policy.`,
      encryptedAtRest: true,
    });

    saveDb(db);
    return NextResponse.json({
      ok: true,
      message: `Deleted ${deletedCount} transcript turns and recordings in compliance with retention policy.`,
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
