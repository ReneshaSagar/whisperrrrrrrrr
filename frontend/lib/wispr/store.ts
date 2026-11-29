import { getDb, saveDb, Database } from '@/lib/db';
import {
  WisprSettingsConfig,
  WisprNotetakerMeeting,
  WisprScratchpadNote,
  WisprCalendarEvent,
  WisprRecruiterNote,
  WisprAuditLogEntry,
} from './types';
import { OFFICIAL_WISPR_MCP_ENDPOINT } from './mcpClient';

export interface WisprDatabaseSlice {
  wisprSettings: WisprSettingsConfig;
  wisprNotetakerMeetings: WisprNotetakerMeeting[];
  wisprScratchpadNotes: WisprScratchpadNote[];
  wisprCalendarEvents: WisprCalendarEvent[];
  wisprRecruiterNotes: WisprRecruiterNote[];
  wisprAuditLogs: WisprAuditLogEntry[];
}

export function getDefaultWisprSettings(): WisprSettingsConfig {
  return {
    mcpEndpoint: OFFICIAL_WISPR_MCP_ENDPOINT,
    mcpConnected: true,
    mcpAuthStatus: 'AUTHORIZED',
    mcpLastSyncedAt: new Date().toISOString(),
    notetakerEnabled: true,
    voiceDictationEnabled: true,
    multilingualCodeSwitching: true,
    defaultLanguage: 'hi-en',
    preserveTechnicalVocabulary: true,
    requireExplicitConsent: true,
    encryptTranscriptsAtRest: true,
    encryptionAlgorithm: 'AES-256-GCM',
    retentionPolicyDays: 90,
    separateAccountBoundaries: true,
    neverUsePreliminaryForDecisions: true,
    activeRole: 'LEAD_RECRUITER_ADMIN',
    omnipanelIntegrations: {
      gmail: {
        connected: true,
        authMethod: 'OAuth 2.0 + Gmail SMTP / Resend Gateway',
        account: 'talent-ops@plantralabs.com',
        capabilities: [
          'Retrieve authorised email context',
          'Track candidate replies',
          'Draft invitations',
          'Send reminders and follow-ups',
        ],
      },
      googleCalendar: {
        connected: true,
        authMethod: 'Google Calendar OAuth 2.0 & ICS Sync',
        account: 'talent-ops@plantralabs.com',
        capabilities: [
          'Retrieve availability',
          'Coordinate interview schedules',
          'Create events',
          'Reschedule and send invitations',
        ],
      },
      github: {
        connected: true,
        authMethod: 'GitHub REST API v3 (Authorised PAT)',
        account: 'plantra-labs-ats',
        capabilities: [
          'Retrieve accessible candidate repositories',
          'Analyse projects, technologies and contributions',
        ],
      },
      linkedin: {
        connected: true,
        authMethod: 'Permitted Partner API & Authorised Enrichment',
        account: 'Plantra Talent Intelligence',
        capabilities: [
          'Enrich candidate profiles using permitted APIs and authorised access',
        ],
        partnerRestrictionNote:
          'LinkedIn data access is strictly governed by official API permissions and partner restrictions; never exposed as an automatic Wispr MCP feature.',
      },
    },
  };
}

export function getDefaultNotetakerMeetings(db: Database): WisprNotetakerMeeting[] {
  const firstApp = db.applications[0];
  const firstCand = db.candidates.find((c) => c.id === firstApp?.candidateId) || db.candidates[0];
  const firstJob = db.jobs.find((j) => j.id === firstApp?.jobId) || db.jobs[0];

  const secondApp = db.applications[1] || firstApp;
  const secondCand = db.candidates.find((c) => c.id === secondApp?.candidateId) || firstCand;
  const secondJob = db.jobs.find((j) => j.id === secondApp?.jobId) || db.jobs[3] || firstJob;

  return [
    {
      id: 'wispr_mtg_debrief_01',
      title: `Hiring Committee Technical Debrief: ${firstCand?.name || 'Alex Rivera'} (${firstJob?.title || 'Senior Backend Engineer'})`,
      meetingType: 'HIRING_DEBRIEF',
      startTime: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
      endTime: new Date(Date.now() - 17.5 * 3600 * 1000).toISOString(),
      participants: [
        { name: 'Madhav Gairola', email: 'madhav@plantralabs.com', role: 'Lead Talent Ops', consentGranted: true },
        { name: 'Vikramjit Singh', email: 'vikramjit@plantralabs.com', role: 'VP Infrastructure', consentGranted: true },
        { name: 'Renesha Sagar', email: 'renesha@plantralabs.com', role: 'Principal AI Architect', consentGranted: true },
      ],
      consentGranted: true,
      consentTimestamp: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
      linkedApplicationId: firstApp?.id,
      linkedJobId: firstJob?.id,
      linkedCandidateName: firstCand?.name || 'Alex Rivera',
      linkedJobTitle: firstJob?.title || 'Senior Backend Engineer',
      conciseSummary:
        'Committee reviewed Wispr Flow transcript & Omnipanel rubric scores. Strong alignment on Raft consensus and sliding window rate limiter implementation; recommended final compensation calibration.',
      summary:
        'The hiring committee reviewed the refined Wispr Flow interview transcript and Omnipanel multi-round scorecard. Priya Sharma and Arjun Mehta probed distributed sliding window rate limiting in TypeScript/Go, Apache Kafka partitioning, and Redis cluster failover. The committee noted strong O(1) algorithmic clarity and production ownership on Chronos-Raft, requesting one final check on multi-region PostgreSQL connection pooling benchmarks.',
      keyDecisions: [
        `Advance ${firstCand?.name || 'Alex Rivera'} to final offer calibration stage based on verified transcript evidence.`,
        'Adopt Arjun Mehta’s network partition probe as standard benchmark for all Staff/Senior Backend candidates.',
      ],
      actionItems: [
        {
          id: 'w_act_101',
          task: `Prepare final offer packet and equity band for ${firstCand?.name || 'Alex Rivera'}`,
          owner: 'Madhav Gairola',
          priority: 'HIGH',
          status: 'PENDING',
          linkedTopic: 'Offer Calibration',
        },
        {
          id: 'w_act_102',
          task: 'Verify multi-region PostgreSQL p99 latency references from Round 2 transcript',
          owner: 'Vikramjit Singh',
          priority: 'MEDIUM',
          status: 'COMPLETED',
          linkedTopic: 'Technical Verification',
        },
      ],
      transcript: [
        {
          id: 'mt_1',
          speaker: 'Madhav Gairola',
          timestamp: '00:12',
          text: `Everyone has consented to Wispr Notetaker recording. Let's review the interview intelligence and MoM for ${firstCand?.name || 'Alex Rivera'} on the ${firstJob?.title || 'Senior Backend Engineer'} requisition.`,
        },
        {
          id: 'mt_2',
          speaker: 'Renesha Sagar',
          timestamp: '01:05',
          text: 'Looking at the Wispr Flow topic-wise transcript, when Arjun Mehta challenged on Kafka consumer backpressure and Raft split-brain recovery, the candidate gave a very concrete explanation using epoch fencing tokens and Redis Lua atomic scripts.',
        },
        {
          id: 'mt_3',
          speaker: 'Vikramjit Singh',
          timestamp: '02:18',
          text: 'Agreed. And in Round 1 with Priya Sharma, the Monaco workspace sliding window rate limiter passed all concurrency edge cases in O(1) time. I support moving forward to offer calibration.',
        },
        {
          id: 'mt_4',
          speaker: 'Madhav Gairola',
          timestamp: '03:02',
          text: 'Great, I will link this Wispr Notetaker summary directly to the candidate application record and draft the follow-up email.',
        },
      ],
      folders: [{ id: 'fld_hiring_debriefs', name: 'Plantra Engineering Hiring Debriefs' }],
      shareLink: 'https://notes.wisprflow.ai/shared/wispr_mtg_debrief_01',
      source: 'WISPR_NOTETAKER',
      shared: false,
    },
    {
      id: 'wispr_mtg_sync_02',
      title: 'AI / ML Engineering Pipeline & Rubric Calibration Sync',
      meetingType: 'RECRUITER_SYNC',
      startTime: new Date(Date.now() - 42 * 3600 * 1000).toISOString(),
      endTime: new Date(Date.now() - 41.3 * 3600 * 1000).toISOString(),
      participants: [
        { name: 'Madhav Gairola', email: 'madhav@plantralabs.com', role: 'Lead Talent Ops', consentGranted: true },
        { name: 'Renesha Sagar', email: 'renesha@plantralabs.com', role: 'Principal AI Architect', consentGranted: true },
      ],
      consentGranted: true,
      consentTimestamp: new Date(Date.now() - 42 * 3600 * 1000).toISOString(),
      linkedApplicationId: secondApp?.id,
      linkedJobId: 'j4',
      linkedCandidateName: secondCand?.name || 'Candidate Pool',
      linkedJobTitle: 'AI / Machine Learning Engineer — Conversational Systems & LLM Infra',
      conciseSummary:
        'Aligned on evaluation rubrics for AI/ML Engineers: vLLM time-to-first-token (TTFT), RAG grounding, PyTorch fine-tuning, and Hindi-English code-switching voice pipelines.',
      summary:
        'Recruiter and AI Architecture sync captured via Wispr Notetaker. Finalized the assessment criteria for the AI / Machine Learning Engineer role (j4). Emphasized probing vLLM/TensorRT-LLM serving latency, RAG hallucination guardrails, and streaming ASR/TTS duplex pipelines. Confirmed that Priya Sharma will lead RAG architecture questions while Arjun Mehta probes GPU memory bandwidth and KV-cache eviction.',
      keyDecisions: [
        'Prioritize shortlisted AI engineers with production vLLM, PyTorch, or real-time voice pipeline commits on GitHub.',
        'Enable Hindi-English (Hinglish) code-switching transcription mode across all technical panel rooms.',
      ],
      actionItems: [
        {
          id: 'w_act_201',
          task: 'Review all shortlisted AI engineers and schedule Round 1 + Round 2 Agora voice panels',
          owner: 'Madhav Gairola',
          priority: 'HIGH',
          status: 'PENDING',
          linkedTopic: 'AI Engineer Pipeline',
        },
        {
          id: 'w_act_202',
          task: 'Add KV-cache quantization follow-up prompts to Arjun Mehta’s challenger blueprint',
          owner: 'Renesha Sagar',
          priority: 'MEDIUM',
          status: 'COMPLETED',
          linkedTopic: 'Blueprint Calibration',
        },
      ],
      transcript: [
        {
          id: 'mt_201',
          speaker: 'Renesha Sagar',
          timestamp: '00:20',
          text: 'For the AI/ML Engineer conversational systems role, we need Arjun Mehta to specifically probe vLLM KV-cache fragmentation, time-to-first-token under concurrent WebRTC streams, and RAG vector indexing.',
        },
        {
          id: 'mt_202',
          speaker: 'Madhav Gairola',
          timestamp: '01:40',
          text: 'Got it. We also enabled Wispr Flow multilingual English and Hindi-English code-switching so candidates explaining architectures naturally in Hinglish have every technical term like PyTorch, pgvector, and Kubernetes preserved accurately.',
        },
      ],
      folders: [{ id: 'fld_ai_panel_calibrations', name: 'AI Panel & Rubric Calibrations' }],
      shareLink: 'https://notes.wisprflow.ai/shared/wispr_mtg_sync_02',
      source: 'WISPR_MCP',
      shared: false,
    },
    {
      id: 'wispr_mtg_intake_03',
      title: 'Singapore Hub Cloud Platform & Kubernetes Hiring Intake',
      meetingType: 'INTAKE_MEETING',
      startTime: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
      endTime: new Date(Date.now() - 71.2 * 3600 * 1000).toISOString(),
      participants: [
        { name: 'Madhav Gairola', email: 'madhav@plantralabs.com', role: 'Lead Talent Ops', consentGranted: true },
        { name: 'Aryan Kapoor', email: 'aryan@plantralabs.com', role: 'Director of Cloud SRE', consentGranted: true },
      ],
      consentGranted: true,
      consentTimestamp: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
      linkedJobId: 'j5',
      linkedJobTitle: 'Senior Platform Engineer — Cloud Infrastructure & Kubernetes',
      conciseSummary:
        'Intake notes for Senior Platform Engineer (j5): focus on multi-region EKS/GKE, NVIDIA GPU Operator, Terraform GitOps, and OpenTelemetry observability.',
      summary:
        'Captured hiring manager intake requirements via Wispr Flow MCP. The Senior Platform Engineer role requires hands-on Kubernetes fleet autoscaling for GPU inference nodes, Terraform IaC, SOC 2 compliance, and sub-50ms edge routing.',
      keyDecisions: [
        'Require practical incident troubleshooting scenario in Round 2 technical panel.',
      ],
      actionItems: [
        {
          id: 'w_act_301',
          task: 'Generate comparative hiring report for top Platform & Backend applicants',
          owner: 'Madhav Gairola',
          priority: 'MEDIUM',
          status: 'PENDING',
          linkedTopic: 'Hiring Report',
        },
      ],
      transcript: [
        {
          id: 'mt_301',
          speaker: 'Aryan Kapoor',
          timestamp: '00:45',
          text: 'Make sure we test real-world Kubernetes GPU node provisioning, Terraform state locking, and OpenTelemetry trace propagation during the live panel.',
        },
      ],
      folders: [{ id: 'fld_hiring_debriefs', name: 'Plantra Engineering Hiring Debriefs' }],
      shareLink: 'https://notes.wisprflow.ai/shared/wispr_mtg_intake_03',
      source: 'WISPR_MCP',
      shared: true,
      ownerName: 'Aryan Kapoor',
    },
  ];
}

export function getDefaultScratchpadNotes(db: Database): WisprScratchpadNote[] {
  const firstApp = db.applications[0];
  return [
    {
      id: 'wispr_note_01',
      title: 'Recruiter Voice Jotting — Distributed Systems & AI Engineer Bar',
      content:
        'Dictated via Wispr Flow: When evaluating Senior & Staff Backend candidates, look for concrete p99 latency numbers, Apache Kafka consumer group rebalance handling, and lock-free concurrency in Go or TypeScript. Remember that preliminary transcripts must be reviewed before committee sign-off.',
      updatedAt: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
      linkedApplicationId: firstApp?.id,
      linkedJobId: 'j1',
      tags: ['Rubric Bar', 'Distributed Systems', 'Wispr Dictation'],
      source: 'WISPR_MCP',
    },
    {
      id: 'wispr_note_02',
      title: 'Shortlisted AI Engineers & Follow-Up Questions Checklist',
      content:
        'Dictated via Wispr Flow: Ask shortlisted AI/ML engineers about vLLM continuous batching, PagedAttention, RAG retrieval precision, and how they benchmark streaming speech-to-speech latency over Agora WebRTC.',
      updatedAt: new Date(Date.now() - 14 * 3600 * 1000).toISOString(),
      linkedJobId: 'j4',
      tags: ['AI Engineers', 'Follow-Up Probes', 'vLLM'],
      source: 'WISPR_MCP',
    },
    {
      id: 'wispr_note_03',
      title: 'Hiring Committee Compensation & Offer Approval Notes',
      content:
        'Dictated via Wispr Flow: Top applicants scoring 80+ on Omnipanel rubric with verified Round 1 Monaco code and strong Arjun Mehta stress-test answers qualify for fast-track offer letters.',
      updatedAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
      linkedJobId: 'j2',
      tags: ['Offer Fast-Track', 'Committee Policy'],
      source: 'WISPR_VOICE_DICTATION',
    },
  ];
}

export function getDefaultCalendarEvents(db: Database): WisprCalendarEvent[] {
  const firstApp = db.applications[0];
  const firstCand = db.candidates.find((c) => c.id === firstApp?.candidateId) || db.candidates[0];
  return [
    {
      id: 'cal_evt_01',
      title: `Hiring Committee Debrief & Offer Decision: ${firstCand?.name || 'Alex Rivera'}`,
      startTime: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
      endTime: new Date(Date.now() + 3.75 * 3600 * 1000).toISOString(),
      conferenceUrl: 'https://meet.google.com/pln-wispr-ats',
      attendees: [
        { name: 'Madhav Gairola', email: 'madhav@plantralabs.com', role: 'Lead Talent Ops' },
        { name: 'Vikramjit Singh', email: 'vikramjit@plantralabs.com', role: 'VP Infrastructure' },
        { name: 'Renesha Sagar', email: 'renesha@plantralabs.com', role: 'Principal AI Architect' },
      ],
      preread:
        'Wispr Flow Pre-Read: Candidate completed 3-round Agora + Gemini Live panel with Priya Sharma & Arjun Mehta. Review refined transcript, MoM action items, and Omnipanel rubric scorecard prior to voting.',
      linkedApplicationId: firstApp?.id,
      linkedJobId: firstApp?.jobId || 'j1',
    },
    {
      id: 'cal_evt_02',
      title: 'Weekly Top 5 Applicants Comparison & Pipeline Review',
      startTime: new Date(Date.now() + 22 * 3600 * 1000).toISOString(),
      endTime: new Date(Date.now() + 23 * 3600 * 1000).toISOString(),
      conferenceUrl: 'https://meet.google.com/pln-top5-sync',
      attendees: [
        { name: 'Madhav Gairola', email: 'madhav@plantralabs.com', role: 'Lead Talent Ops' },
        { name: 'Aryan Kapoor', email: 'aryan@plantralabs.com', role: 'Director of Cloud SRE' },
      ],
      preread:
        'Wispr Flow Pre-Read: Compare top 5 applicants across Distributed Systems (j1), Staff Architecture (j2), and AI/ML Engineering (j4).',
      linkedJobId: 'j4',
    },
  ];
}

/**
 * Ensures the database has initialized Wispr Flow slices without mutating any existing project collections.
 */
export function ensureWisprStore(): { db: Database & WisprDatabaseSlice; mutated: boolean } {
  const db = getDb() as Database & WisprDatabaseSlice;
  let mutated = false;

  if (!db.wisprSettings) {
    db.wisprSettings = getDefaultWisprSettings();
    mutated = true;
  }
  if (!db.wisprNotetakerMeetings || db.wisprNotetakerMeetings.length === 0) {
    db.wisprNotetakerMeetings = getDefaultNotetakerMeetings(db);
    mutated = true;
  }
  if (!db.wisprScratchpadNotes || db.wisprScratchpadNotes.length === 0) {
    db.wisprScratchpadNotes = getDefaultScratchpadNotes(db);
    mutated = true;
  }
  if (!db.wisprCalendarEvents || db.wisprCalendarEvents.length === 0) {
    db.wisprCalendarEvents = getDefaultCalendarEvents(db);
    mutated = true;
  }
  if (!db.wisprRecruiterNotes) {
    db.wisprRecruiterNotes = [
      {
        id: 'wnote_init_1',
        applicationId: db.applications[0]?.id || 'app1',
        candidateId: db.applications[0]?.candidateId || 'cand1',
        authorName: 'Madhav Gairola',
        authorRole: 'LEAD_RECRUITER_ADMIN',
        category: 'CANDIDATE_FEEDBACK',
        text: 'Strong distributed systems background on GitHub (Chronos-Raft) and clear communication during Priya & Arjun technical panel. Verify multi-region PostgreSQL benchmarks in debrief.',
        dictatedViaWispr: true,
        language: 'en-US',
        technicalTermsPreserved: ['GitHub', 'PostgreSQL'],
        createdAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
      },
    ];
    mutated = true;
  }
  if (!db.wisprAuditLogs) {
    db.wisprAuditLogs = [
      {
        id: 'audit_init_1',
        timestamp: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
        actorName: 'Madhav Gairola',
        actorRole: 'LEAD_RECRUITER_ADMIN',
        accountBoundary: 'RECRUITER_ACCOUNT',
        action: 'MCP_CONTEXT_RETRIEVED',
        resourceType: 'MCP',
        resourceId: 'https://api.wisprflow.ai/connect/mcp',
        details: 'Connected and verified official Wispr Flow MCP server endpoint with RBAC and AES-256-GCM transcript encryption enabled.',
        encryptedAtRest: true,
      },
    ];
    mutated = true;
  }

  if (mutated) {
    saveDb(db);
  }
  return { db, mutated };
}

/**
 * Appends an immutable audit log entry for security and compliance tracking (Requirement 33).
 */
export function appendWisprAuditLog(
  db: Database & Partial<WisprDatabaseSlice>,
  entry: Omit<WisprAuditLogEntry, 'id' | 'timestamp'>
): WisprAuditLogEntry {
  if (!db.wisprAuditLogs) db.wisprAuditLogs = [];
  const fullEntry: WisprAuditLogEntry = {
    id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  db.wisprAuditLogs.unshift(fullEntry);
  // Keep latest 250 entries
  if (db.wisprAuditLogs.length > 250) {
    db.wisprAuditLogs = db.wisprAuditLogs.slice(0, 250);
  }
  return fullEntry;
}
