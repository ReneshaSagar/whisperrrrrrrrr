import { NextRequest, NextResponse } from 'next/server';
import { saveDb } from '@/lib/db';
import { ensureWisprStore, appendWisprAuditLog } from '@/lib/wispr/store';
import {
  OFFICIAL_WISPR_MCP_ENDPOINT,
  WISPR_MCP_SUPPORTED_TOOLS,
  callOfficialWisprMcpServer,
  executeSynchronizedWisprMcpTool,
  formatUtcToLocalTime,
  testOfficialWisprMcpConnection,
} from '@/lib/wispr/mcpClient';
import { normalizeTechnicalTranscript } from '@/lib/wispr/security';
import { WisprNotetakerMeeting, WisprScratchpadNote } from '@/lib/wispr/types';

export async function GET(req: NextRequest) {
  try {
    const { db } = ensureWisprStore();
    const { searchParams } = new URL(req.url);
    const query = (searchParams.get('query') || '').toLowerCase().trim();
    const applicationId = searchParams.get('applicationId');
    const jobId = searchParams.get('jobId');

    let meetings = [...(db.wisprNotetakerMeetings || [])];
    if (applicationId) {
      meetings = meetings.filter(
        (m) => m.linkedApplicationId === applicationId || !m.linkedApplicationId
      );
    }
    if (jobId) {
      meetings = meetings.filter((m) => m.linkedJobId === jobId || !m.linkedJobId);
    }
    if (query) {
      meetings = meetings.filter(
        (m) =>
          m.title.toLowerCase().includes(query) ||
          m.summary.toLowerCase().includes(query) ||
          m.transcript.some((t) => t.text.toLowerCase().includes(query))
      );
    }

    const meetingTasks = (db.wisprNotetakerMeetings || []).flatMap((m) =>
      (m.actionItems || []).map((a) => ({
        ...a,
        meetingId: m.id,
        meetingTitle: m.title,
        linkedApplicationId: m.linkedApplicationId,
        linkedJobId: m.linkedJobId,
      }))
    );

    const activeApiKey = (db.wisprSettings as any)?.customApiKey || process.env.WISPR_MCP_TOKEN || process.env.WISPR_FLOW_API_KEY;
    const integrationStatuses = {
      wisprMcp: {
        state: activeApiKey ? 'CONNECTED' : 'DEMO_MODE',
        endpoint: (db.wisprSettings as any)?.customEndpoint || OFFICIAL_WISPR_MCP_ENDPOINT,
        hasToken: Boolean(activeApiKey),
        mode: activeApiKey ? 'Live Official Wispr MCP' : 'Local Synchronized Sandbox (Demo)',
      },
      gmail: {
        state: process.env.GMAIL_APP_PASSWORD || process.env.RESEND_API_KEY ? 'CONNECTED' : 'DEMO_MODE',
        provider: process.env.RESEND_API_KEY ? 'Resend API' : process.env.GMAIL_USER ? 'Gmail SMTP' : 'Local Outbox (Demo)',
      },
      googleCalendar: {
        state: 'CONNECTED',
        provider: 'Wispr Calendar Context & GCal Synced',
      },
      github: {
        state: process.env.GITHUB_TOKEN && process.env.MOCK_GITHUB_ENRICHMENT !== 'true' ? 'CONNECTED' : 'DEMO_MODE',
        provider: process.env.GITHUB_TOKEN ? 'GitHub REST API' : 'Cached Candidate Repositories',
      },
      linkedin: {
        state: process.env.BRIGHTDATA_API_TOKEN && process.env.MOCK_LINKEDIN_ENRICHMENT !== 'true' ? 'CONNECTED' : 'DEMO_MODE',
        provider: process.env.BRIGHTDATA_API_TOKEN ? 'Bright Data Scraper API' : 'Permitted Candidate Cache',
      },
      gemini: {
        state: process.env.GEMINI_API_KEY ? 'CONNECTED' : 'DEMO_MODE',
        provider: process.env.GEMINI_API_KEY ? 'Gemini 2.0 Live' : 'Deterministic Rubric Evaluator',
      },
    };

    return NextResponse.json({
      ok: true,
      mcpEndpoint: (db.wisprSettings as any)?.customEndpoint || OFFICIAL_WISPR_MCP_ENDPOINT,
      integrationStatuses,
      hasCustomApiKey: Boolean((db.wisprSettings as any)?.customApiKey),
      settings: db.wisprSettings,
      supportedTools: WISPR_MCP_SUPPORTED_TOOLS,
      meetings: meetings.map((m) => ({
        ...m,
        startTimeLocal: formatUtcToLocalTime(m.startTime),
        endTimeLocal: formatUtcToLocalTime(m.endTime),
      })),
      scratchpadNotes: (db.wisprScratchpadNotes || []).map((n) => ({
        ...n,
        updatedAtLocal: formatUtcToLocalTime(n.updatedAt),
      })),
      meetingTasks,
      calendarEvents: (db.wisprCalendarEvents || []).map((e) => ({
        ...e,
        startTimeLocal: formatUtcToLocalTime(e.startTime),
        endTimeLocal: formatUtcToLocalTime(e.endTime),
      })),
      candidates: db.candidates.map((c) => ({ id: c.id, name: c.name, email: c.email })),
      applications: db.applications.map((a) => {
        const cand = db.candidates.find((c) => c.id === a.candidateId);
        const job = db.jobs.find((j) => j.id === a.jobId);
        return {
          id: a.id,
          candidateName: cand?.name || 'Candidate',
          jobTitle: job?.title || 'Role',
          status: a.status,
        };
      }),
      jobs: db.jobs.map((j) => ({ id: j.id, title: j.title })),
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { db } = ensureWisprStore();
    const activeRole = body.role || db.wisprSettings?.activeRole || 'LEAD_RECRUITER_ADMIN';
    const action = body.action || 'CALL_MCP_TOOL';

    // ── 0. TEST MCP CONNECTION / INDEPENDENT DEVELOPER AUTH (Multi-Dev & Portability) ──
    if (action === 'TEST_CONNECTION') {
      const testToken = (body.token || (db.wisprSettings as any)?.customApiKey || process.env.WISPR_MCP_TOKEN || process.env.WISPR_FLOW_API_KEY || '').trim();
      const testResult = await testOfficialWisprMcpConnection(testToken);
      appendWisprAuditLog(db, {
        actorName: 'Madhav Gairola',
        actorRole: activeRole,
        accountBoundary: 'RECRUITER_ACCOUNT',
        action: 'MCP_CONTEXT_RETRIEVED',
        resourceType: 'MCP',
        resourceId: testResult.endpoint,
        details: `Tested official Wispr Flow MCP connection. Result: ${testResult.message}`,
        encryptedAtRest: true,
      });
      saveDb(db);
      return NextResponse.json({ ok: true, ...testResult });
    }

    if (action === 'SAVE_WISPR_CONFIG') {
      if (!(db.wisprSettings as any)) db.wisprSettings = {} as any;
      (db.wisprSettings as any).customApiKey = (body.token || '').trim();
      if (body.endpoint) {
        (db.wisprSettings as any).customEndpoint = body.endpoint.trim();
      }
      (db.wisprSettings as any).mcpMode = body.token ? 'LIVE_OFFICIAL_MCP' : 'LOCAL_SYNCHRONIZED_SANDBOX';

      appendWisprAuditLog(db, {
        actorName: 'Madhav Gairola',
        actorRole: activeRole,
        accountBoundary: 'RECRUITER_ACCOUNT',
        action: 'SECURITY_SETTINGS_UPDATED',
        resourceType: 'SETTINGS',
        resourceId: 'wispr_config',
        details: body.token
          ? 'Configured independent developer Wispr Flow API key.'
          : 'Reset Wispr Flow to local synchronized sandbox mode.',
        encryptedAtRest: true,
      });
      saveDb(db);
      return NextResponse.json({
        ok: true,
        message: body.token
          ? 'Wispr Flow credentials updated successfully.'
          : 'Wispr Flow reset to local sandbox mode.',
        mode: (db.wisprSettings as any).mcpMode,
      });
    }

    if (action === 'RESET_TO_SANDBOX') {
      if (db.wisprSettings) {
        delete (db.wisprSettings as any).customApiKey;
        (db.wisprSettings as any).mcpMode = 'LOCAL_SYNCHRONIZED_SANDBOX';
      }
      appendWisprAuditLog(db, {
        actorName: 'Madhav Gairola',
        actorRole: activeRole,
        accountBoundary: 'RECRUITER_ACCOUNT',
        action: 'SECURITY_SETTINGS_UPDATED',
        resourceType: 'SETTINGS',
        resourceId: 'wispr_config',
        details: 'Explicitly switched Wispr Flow back to offline synchronized sandbox mode.',
        encryptedAtRest: true,
      });
      saveDb(db);
      return NextResponse.json({ ok: true, message: 'Switched to local sandbox mode.' });
    }

    // ── 1. EXECUTE WISPR MCP TOOL (https://api.wisprflow.ai/connect/mcp) ──
    if (action === 'CALL_MCP_TOOL') {
      const toolName = body.toolName || 'search_meetings';
      const args = body.args || {};
      const activeApiKey = body.authToken || (db.wisprSettings as any)?.customApiKey || process.env.WISPR_MCP_TOKEN || process.env.WISPR_FLOW_API_KEY;

      const officialRes = await callOfficialWisprMcpServer({
        toolName,
        args,
        authToken: activeApiKey,
        role: activeRole,
      });

      if (!officialRes.ok) {
        return NextResponse.json({ ok: false, error: officialRes.error }, { status: 403 });
      }

      const synchronizedResult = executeSynchronizedWisprMcpTool({
        toolName,
        args,
        meetings: db.wisprNotetakerMeetings || [],
        scratchpadNotes: db.wisprScratchpadNotes || [],
        calendarEvents: db.wisprCalendarEvents || [],
      });

      appendWisprAuditLog(db, {
        actorName: 'Madhav Gairola',
        actorRole: activeRole,
        accountBoundary: 'RECRUITER_ACCOUNT',
        action: 'MCP_CONTEXT_RETRIEVED',
        resourceType: 'MCP',
        resourceId: `${OFFICIAL_WISPR_MCP_ENDPOINT}#${toolName}`,
        details: `Invoked Wispr Flow MCP tool "${toolName}" with args ${JSON.stringify(args)}.`,
        encryptedAtRest: true,
      });

      db.wisprSettings.mcpLastSyncedAt = new Date().toISOString();
      saveDb(db);

      return NextResponse.json({
        ok: true,
        endpoint: OFFICIAL_WISPR_MCP_ENDPOINT,
        toolName,
        source: officialRes.source,
        result: officialRes.data || synchronizedResult,
      });
    }

    // ── 2. CAPTURE HIRING DISCUSSION VIA WISPR NOTETAKER WITH PARTICIPANT CONSENT ──
    if (action === 'CAPTURE_NOTETAKER_MEETING') {
      if (!body.consentGranted) {
        return NextResponse.json(
          {
            ok: false,
            error: 'Explicit participant consent is required before Wispr Notetaker can capture a hiring discussion.',
          },
          { status: 400 }
        );
      }

      const rawTranscriptText = (body.transcriptText || '').trim();
      const { normalizedText, technicalTerms } = normalizeTechnicalTranscript(rawTranscriptText);
      const linkedApp = db.applications.find((a) => a.id === body.linkedApplicationId);
      const linkedCand = db.candidates.find((c) => c.id === linkedApp?.candidateId);
      const linkedJob =
        db.jobs.find((j) => j.id === body.linkedJobId) ||
        db.jobs.find((j) => j.id === linkedApp?.jobId);

      // Parse dialogue lines into speaker turns
      const rawLines = normalizedText
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);

      const transcriptTurns =
        rawLines.length > 0
          ? rawLines.map((line, idx) => {
              const colonIdx = line.indexOf(':');
              const speaker =
                colonIdx > 0 && colonIdx < 35 ? line.slice(0, colonIdx).trim() : idx % 2 === 0 ? 'Madhav Gairola' : 'Hiring Manager';
              const text = colonIdx > 0 && colonIdx < 35 ? line.slice(colonIdx + 1).trim() : line;
              return {
                id: `nt_turn_${Date.now()}_${idx}`,
                speaker,
                timestamp: `0${Math.floor((idx * 35) / 60)}:${String((idx * 35) % 60).padStart(2, '0')}`,
                text,
              };
            })
          : [
              {
                id: `nt_turn_${Date.now()}_0`,
                speaker: 'Madhav Gairola',
                timestamp: '00:15',
                text: `Reviewed hiring discussion for ${linkedCand?.name || 'Candidate'} (${
                  linkedJob?.title || 'Engineering Requisition'
                }). All participants confirmed recording consent.`,
              },
            ];

      const autoSummary = `Wispr Notetaker Summary: Hiring discussion covering ${
        linkedCand?.name ? `candidate ${linkedCand.name} for ` : ''
      }${linkedJob?.title || 'engineering pipeline'}. Key technical areas discussed: ${
        technicalTerms.length > 0 ? technicalTerms.join(', ') : 'system architecture, rubric calibration, and hiring timeline'
      }. ${normalizedText.slice(0, 260)}${normalizedText.length > 260 ? '...' : ''}`;

      const newMeeting: WisprNotetakerMeeting = {
        id: `wispr_mtg_${Date.now()}`,
        title:
          body.title ||
          `Hiring Committee Sync: ${linkedCand?.name || linkedJob?.title || 'Engineering Debrief'}`,
        meetingType: body.meetingType || 'HIRING_DEBRIEF',
        startTime: new Date(Date.now() - 1800 * 1000).toISOString(),
        endTime: new Date().toISOString(),
        participants: body.participants || [
          { name: 'Madhav Gairola', email: 'madhav@plantralabs.com', role: 'Lead Talent Ops', consentGranted: true },
          { name: 'Hiring Manager', email: 'hiring@plantralabs.com', role: 'Engineering Lead', consentGranted: true },
        ],
        consentGranted: true,
        consentTimestamp: new Date().toISOString(),
        linkedApplicationId: linkedApp?.id || undefined,
        linkedJobId: linkedJob?.id || undefined,
        linkedCandidateName: linkedCand?.name || undefined,
        linkedJobTitle: linkedJob?.title || undefined,
        conciseSummary: autoSummary.slice(0, 180),
        summary: autoSummary,
        keyDecisions: [
          `Documented committee assessment for ${linkedCand?.name || linkedJob?.title || 'pipeline'}.`,
          ...(technicalTerms.length > 0
            ? [`Verified technical discussion points on ${technicalTerms.slice(0, 4).join(', ')}.`]
            : []),
        ],
        actionItems: [
          {
            id: `act_nt_${Date.now()}_1`,
            task:
              body.customActionItem ||
              `Follow up on hiring decision and update ATS status for ${
                linkedCand?.name || linkedJob?.title || 'candidate'
              }`,
            owner: 'Madhav Gairola',
            priority: 'HIGH',
            status: 'PENDING',
            linkedTopic: technicalTerms[0] || 'Hiring Decision',
          },
        ],
        transcript: transcriptTurns,
        folders: [{ id: 'fld_hiring_debriefs', name: 'Plantra Engineering Hiring Debriefs' }],
        shareLink: `https://notes.wisprflow.ai/shared/wispr_mtg_${Date.now()}`,
        source: 'WISPR_NOTETAKER',
        shared: false,
      };

      db.wisprNotetakerMeetings.unshift(newMeeting);

      appendWisprAuditLog(db, {
        actorName: 'Madhav Gairola',
        actorRole: activeRole,
        accountBoundary: 'RECRUITER_ACCOUNT',
        action: 'NOTETAKER_MEETING_CAPTURED',
        resourceType: 'MEETING',
        resourceId: newMeeting.id,
        details: `Captured hiring discussion "${newMeeting.title}" with explicit participant consent via Wispr Notetaker.${
          linkedApp ? ` Linked to Application #${linkedApp.id}.` : ''
        }`,
        encryptedAtRest: true,
      });

      saveDb(db);
      return NextResponse.json({
        ok: true,
        meeting: {
          ...newMeeting,
          startTimeLocal: formatUtcToLocalTime(newMeeting.startTime),
          endTimeLocal: formatUtcToLocalTime(newMeeting.endTime),
        },
      });
    }

    // ── 3. CONNECT HIRING DISCUSSION TO CANDIDATE OR JOB RECORD (Requirement 13) ──
    if (action === 'LINK_MEETING_TO_RECORD') {
      const mtg = db.wisprNotetakerMeetings.find((m) => m.id === body.meetingId);
      if (!mtg) {
        return NextResponse.json({ ok: false, error: 'Meeting not found' }, { status: 404 });
      }
      const app = db.applications.find((a) => a.id === body.linkedApplicationId);
      const cand = db.candidates.find((c) => c.id === app?.candidateId);
      const job =
        db.jobs.find((j) => j.id === body.linkedJobId) ||
        db.jobs.find((j) => j.id === app?.jobId);

      mtg.linkedApplicationId = app?.id || body.linkedApplicationId || undefined;
      mtg.linkedJobId = job?.id || body.linkedJobId || undefined;
      mtg.linkedCandidateName = cand?.name || mtg.linkedCandidateName;
      mtg.linkedJobTitle = job?.title || mtg.linkedJobTitle;

      saveDb(db);
      return NextResponse.json({ ok: true, meeting: mtg });
    }

    // ── 4. SAVE WISPR SCRATCHPAD NOTE ──
    if (action === 'SAVE_SCRATCHPAD_NOTE') {
      const { normalizedText, technicalTerms } = normalizeTechnicalTranscript(body.content || '');
      const newNote: WisprScratchpadNote = {
        id: `wispr_note_${Date.now()}`,
        title: body.title || `Recruiter Voice Note (${new Date().toLocaleDateString()})`,
        content: normalizedText,
        updatedAt: new Date().toISOString(),
        linkedApplicationId: body.linkedApplicationId || undefined,
        linkedJobId: body.linkedJobId || undefined,
        tags: technicalTerms.length > 0 ? technicalTerms.slice(0, 4) : ['Wispr Dictation', 'Recruiter Note'],
        source: 'WISPR_VOICE_DICTATION',
      };
      db.wisprScratchpadNotes.unshift(newNote);
      saveDb(db);
      return NextResponse.json({
        ok: true,
        note: {
          ...newNote,
          updatedAtLocal: formatUtcToLocalTime(newNote.updatedAt),
        },
      });
    }

    // ── 5. TOGGLE MEETING ACTION ITEM STATUS ──
    if (action === 'TOGGLE_TASK_STATUS') {
      for (const mtg of db.wisprNotetakerMeetings) {
        const task = mtg.actionItems.find((a) => a.id === body.taskId);
        if (task) {
          task.status = task.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
          saveDb(db);
          return NextResponse.json({ ok: true, task });
        }
      }
      return NextResponse.json({ ok: false, error: 'Task not found' }, { status: 404 });
    }

    return NextResponse.json({ ok: false, error: 'Unknown MCP action' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
