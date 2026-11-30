import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { saveDb } from '@/lib/db';
import { ensureWisprStore, appendWisprAuditLog } from '@/lib/wispr/store';
import {
  OFFICIAL_WISPR_MCP_ENDPOINT,
  callOfficialWisprMcpServer,
  formatUtcToLocalTime,
  testOfficialWisprMcpConnection,
} from '@/lib/wispr/mcpClient';
import { getWisprConnectionSummary } from '@/lib/wispr/authManager';
import {
  authorizeAction,
  checkRateLimit,
  getClientIp,
  resolveRecruiterContext,
} from '@/lib/security/session';
import { normalizeTechnicalTranscript } from '@/lib/wispr/security';

export const runtime = 'nodejs';

const McpPostSchema = z.object({
  action: z.enum([
    'TEST_CONNECTION',
    'DISCOVER_TOOLS',
    'CALL_MCP_TOOL',
    'LINK_MEETING_TO_RECORD',
    'TOGGLE_TASK_STATUS',
    'SAVE_RECRUITER_NOTE',
  ]),
  toolName: z.string().optional(),
  args: z.record(z.string(), z.any()).optional(),
  meetingId: z.string().optional(),
  linkedApplicationId: z.string().optional(),
  linkedJobId: z.string().optional(),
  taskId: z.string().optional(),
  title: z.string().optional(),
  content: z.string().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const ctx = resolveRecruiterContext(req);
    const perm = authorizeAction(ctx, 'VIEW_TRANSCRIPT');
    if (!perm.allowed) {
      return NextResponse.json({ ok: false, error: perm.reason }, { status: 403 });
    }

    const { db } = ensureWisprStore();
    const { searchParams } = new URL(req.url);
    const query = (searchParams.get('query') || '').toLowerCase().trim();
    const applicationId = searchParams.get('applicationId');
    const jobId = searchParams.get('jobId');

    const connectionSummary = getWisprConnectionSummary(ctx.organizationId, ctx.userId);

    // Tenant & user isolated Wispr meetings synced from genuine MCP calls
    let meetings = (db.wisprMeetings || []).filter(
      (m) => m.organizationId === ctx.organizationId && m.userId === ctx.userId
    );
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
          (m.summary || '').toLowerCase().includes(query)
      );
    }

    // Only notes scoped to this org/user
    const notes = (db.wisprNotes || []).filter(
      (n) => n.organizationId === ctx.organizationId && n.userId === ctx.userId
    );
    const calendarEvents = (db.wisprCalendarEventsNormalized || []).filter(
      (e) => e.organizationId === ctx.organizationId && e.userId === ctx.userId
    );
    const actionItems = (db.actionItems || []).filter(
      (a) => a.organizationId === ctx.organizationId
    );

    const hasEmail = Boolean(
      process.env.RESEND_API_KEY || (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD)
    );
    const hasAgora = Boolean(
      process.env.AGORA_APP_ID &&
        process.env.AGORA_APP_CERTIFICATE &&
        process.env.AGORA_CUSTOMER_ID &&
        process.env.AGORA_CUSTOMER_SECRET
    );
    const hasGemini = Boolean(
      process.env.GEMINI_API_KEY ||
        process.env.GEMINI_DIRECT_API_KEY ||
        process.env.REQUESTY_API_KEY ||
        process.env.OPENAI_API_KEY
    );

    const integrationStatuses = {
      wisprMcp: {
        state: connectionSummary.status,
        authenticated: connectionSummary.authenticated,
        endpoint: connectionSummary.mcpEndpoint,
        connected: connectionSummary.status === 'CONNECTED' && connectionSummary.authenticated,
        discoveredToolCount: connectionSummary.discoveredToolCount,
        accountIdentity: connectionSummary.accountIdentity,
        accountDisplayLabel: connectionSummary.accountDisplayLabel,
        lastConnectedAt: connectionSummary.lastConnectedAt,
        lastSyncedAt: connectionSummary.lastSyncedAt,
        lastError: connectionSummary.lastError,
      },
      agora: {
        state: hasAgora ? 'CONNECTED' : 'NOT_CONFIGURED',
        provider: hasAgora ? 'Agora RTC + MLLM SDK' : 'Missing AGORA_* credentials',
      },
      gemini: {
        state: hasGemini ? 'CONNECTED' : 'NOT_CONFIGURED',
        provider: hasGemini ? 'Gemini 2.0 / 2.5 Live' : 'Deterministic Rubric Evaluator Only',
      },
      gmail: {
        state: hasEmail ? 'CONNECTED' : 'NOT_CONFIGURED',
        provider: process.env.RESEND_API_KEY
          ? 'Resend API'
          : process.env.GMAIL_USER
          ? 'Gmail SMTP'
          : 'Unconfigured (local log only)',
      },
      github: {
        state:
          process.env.GITHUB_TOKEN || process.env.GH_TOKEN
            ? process.env.MOCK_GITHUB_ENRICHMENT === 'true'
              ? 'DEMO_FIXTURE'
              : 'CONNECTED'
            : 'NOT_CONFIGURED',
        provider:
          process.env.GITHUB_TOKEN || process.env.GH_TOKEN
            ? 'GitHub REST API'
            : 'Public / Unconfigured',
      },
      linkedin: {
        state:
          process.env.BRIGHTDATA_API_TOKEN
            ? process.env.MOCK_LINKEDIN_ENRICHMENT === 'true'
              ? 'DEMO_FIXTURE'
              : 'CONNECTED'
            : 'NOT_CONFIGURED',
        provider: process.env.BRIGHTDATA_API_TOKEN
          ? 'Bright Data Partner Scraper'
          : 'Not configured',
      },
    };

    return NextResponse.json({
      ok: true,
      mcpEndpoint: connectionSummary.mcpEndpoint || OFFICIAL_WISPR_MCP_ENDPOINT,
      connection: connectionSummary,
      integrationStatuses,
      supportedTools: connectionSummary.discoveredTools,
      meetings: meetings.map((m) => ({
        ...m,
        startTimeLocal: m.startTime ? formatUtcToLocalTime(m.startTime) : undefined,
        endTimeLocal: m.endTime ? formatUtcToLocalTime(m.endTime) : undefined,
      })),
      scratchpadNotes: notes.map((n) => ({
        ...n,
        updatedAtLocal: formatUtcToLocalTime(n.updatedAt),
      })),
      meetingTasks: actionItems,
      calendarEvents: calendarEvents.map((e) => ({
        ...e,
        startTimeLocal: e.startTime ? formatUtcToLocalTime(e.startTime) : undefined,
        endTimeLocal: e.endTime ? formatUtcToLocalTime(e.endTime) : undefined,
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
      settings: db.wisprSettings,
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`wispr_mcp:${ip}`, 40, 60_000);
    if (!limit.allowed) {
      return NextResponse.json({ ok: false, error: 'Rate limit exceeded.' }, { status: 429 });
    }

    const ctx = resolveRecruiterContext(req);
    const perm = authorizeAction(ctx, 'ACCESS_MCP');
    if (!perm.allowed) {
      return NextResponse.json({ ok: false, error: perm.reason }, { status: 403 });
    }

    const rawBody = await req.json();
    const parsed = McpPostSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: 'Invalid request payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const { db } = ensureWisprStore();
    const origin = new URL(req.url).origin;

    if (body.action === 'TEST_CONNECTION' || body.action === 'DISCOVER_TOOLS') {
      const result = await testOfficialWisprMcpConnection({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        origin,
      });

      appendWisprAuditLog(db as any, {
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        actorName: ctx.name,
        actorRole: ctx.role,
        accountBoundary: 'RECRUITER_ACCOUNT',
        action: 'MCP_CONTEXT_RETRIEVED',
        resourceType: 'MCP',
        resourceId: result.endpoint,
        details: `Verified Wispr MCP connection status=${result.status} tools=${result.discoveredToolCount}`,
        encryptedAtRest: true,
      });
      saveDb(db);

      return NextResponse.json({
        ...result,
        connection: getWisprConnectionSummary(ctx.organizationId, ctx.userId),
      });
    }

    if (body.action === 'CALL_MCP_TOOL') {
      if (!body.toolName) {
        return NextResponse.json({ ok: false, error: 'toolName is required.' }, { status: 400 });
      }

      const res = await callOfficialWisprMcpServer({
        toolName: body.toolName,
        args: body.args || {},
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        role: ctx.role,
        origin,
      });

      appendWisprAuditLog(db as any, {
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        actorName: ctx.name,
        actorRole: ctx.role,
        accountBoundary: 'RECRUITER_ACCOUNT',
        action: res.ok ? 'MCP_CONTEXT_RETRIEVED' : 'WISPR_OAUTH_ERROR',
        resourceType: 'MCP',
        resourceId: `${res.endpoint}#${body.toolName}`,
        details: res.ok
          ? `Executed official Wispr MCP tool "${body.toolName}".`
          : `MCP call "${body.toolName}" failed (${res.state}): ${res.error}`,
        encryptedAtRest: true,
      });
      saveDb(db);

      if (!res.ok) {
        const statusCode =
          res.state === 'NOT_CONNECTED' ||
          res.state === 'DISCONNECTED' ||
          res.state === 'EXPIRED' ||
          res.state === 'AUTHORIZATION_REQUIRED'
            ? 401
            : 502;
        return NextResponse.json(
          {
            ok: false,
            state: res.state,
            endpoint: res.endpoint,
            toolName: body.toolName,
            error: res.error,
          },
          { status: statusCode }
        );
      }

      return NextResponse.json({
        ok: true,
        state: res.state,
        endpoint: res.endpoint,
        toolName: body.toolName,
        source: 'LIVE_OFFICIAL_WISPR_MCP',
        injectionWarning: res.injectionWarning,
        result: res.structuredContent ?? res.data,
        rawText: res.rawText,
      });
    }

    if (body.action === 'LINK_MEETING_TO_RECORD') {
      const mtg = (db.wisprMeetings || []).find(
        (m) =>
          m.id === body.meetingId &&
          m.organizationId === ctx.organizationId &&
          m.userId === ctx.userId
      );
      if (!mtg) {
        return NextResponse.json(
          { ok: false, error: 'Synced Wispr meeting not found for this user.' },
          { status: 404 }
        );
      }
      if (body.linkedApplicationId !== undefined) mtg.linkedApplicationId = body.linkedApplicationId;
      if (body.linkedJobId !== undefined) mtg.linkedJobId = body.linkedJobId;
      mtg.updatedAt = new Date().toISOString();
      saveDb(db);
      return NextResponse.json({ ok: true, meeting: mtg });
    }

    if (body.action === 'TOGGLE_TASK_STATUS') {
      const task = (db.actionItems || []).find(
        (t) => t.id === body.taskId && t.organizationId === ctx.organizationId
      );
      if (!task) {
        return NextResponse.json({ ok: false, error: 'Action item not found.' }, { status: 404 });
      }
      task.status = task.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
      task.updatedAt = new Date().toISOString();
      saveDb(db);
      return NextResponse.json({ ok: true, task });
    }

    if (body.action === 'SAVE_RECRUITER_NOTE') {
      const notePerm = authorizeAction(ctx, 'DICTATE_FEEDBACK');
      if (!notePerm.allowed) {
        return NextResponse.json({ ok: false, error: notePerm.reason }, { status: 403 });
      }
      const content = (body.content || '').trim();
      if (!content) {
        return NextResponse.json({ ok: false, error: 'Note content is required.' }, { status: 400 });
      }
      const { normalizedText } = normalizeTechnicalTranscript(content);
      const now = new Date().toISOString();
      if (!db.wisprNotes) db.wisprNotes = [];
      const newNote = {
        id: `wn_local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        title: (body.title || 'Recruiter Context Note').trim(),
        content: normalizedText,
        source: 'RECRUITER_DICTATION' as const,
        linkedApplicationId: body.linkedApplicationId,
        linkedJobId: body.linkedJobId,
        provenance: {
          sourceSystem: 'RECRUITER_UI' as const,
          sourceRecordId: `note_${Date.now()}`,
          sourceDate: now,
          speaker: ctx.name,
          timestamp: now,
          sourceType: 'RECRUITER_CONTEXT' as const,
          retrievedAt: now,
        },
        createdAt: now,
        updatedAt: now,
      };
      db.wisprNotes.unshift(newNote);
      saveDb(db);
      return NextResponse.json({ ok: true, note: newNote });
    }

    return NextResponse.json({ ok: false, error: 'Unsupported action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
