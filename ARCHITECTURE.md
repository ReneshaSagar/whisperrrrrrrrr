# Omnipanel AI — System Architecture

## 1. Dual-Pipeline Architecture with Unified Intelligence Layer

Omnipanel AI cleanly isolates real-time candidate evaluation from external recruiter meeting intelligence while fusing both into an auditable, evidence-backed orchestration engine.

```
INTERVIEW PIPELINE (Agora + Gemini Live)             RECRUITER PIPELINE (Official Wispr MCP)
========================================             =======================================
Candidate Browser (Mic + Camera + Monaco/Excalidraw) Recruiter Dashboard (/admin/wispr)
       |                                                    |
       v                                                    v
Pre-Flight Green Room & Explicit Consent             Wispr Flow Connect (OAuth 2.1 + PKCE)
       |                                                    |  -> RFC 9728 Metadata Discovery
       v                                                    |  -> RFC 8414 Auth Server Metadata
Agora RTC Channel (WebRTC Audio Transport)                  |  -> RFC 7591 Dynamic Client Reg
       |                                                    v
       v                                             Encrypted Token Vault (AES-256-GCM)
Gemini Live Conversational Interviewer (Priya/Arjun)        |
       |                                                    v
       v                                             Official Wispr Remote MCP Server
Actual Audio/Text Processing                         https://api.wisprflow.ai/connect/mcp
  - Agora Data Stream STT (`stream-message`)           (StreamableHTTPClientTransport)
  - Web Speech API + MediaRecorder Server Fallback          |
       |                                                    v
       v                                             Dynamic Tool Discovery (`listTools`)
Deduplicated Timestamped `TRANSCRIPT_SEGMENT`        & Read-Only Context Retrieval
       |                                                    |
       +------------------------+---------------------------+
                                |
                                v
               UNIFIED HIRING INTELLIGENCE LAYER
       - `ContextOrchestrator` (`lib/intelligence/contextOrchestrator.ts`)
       - Source Provenance & Epistemic Separation (`lib/intelligence/provenance.ts`)
       - Prompt-Injection Sanitizer (`lib/security/session.ts`)
       - Competency Evaluation Engine (`app/api/interviews/[id]/evaluate-final/route.ts`)
                                |
                                v
               Evidence-Backed Recommendations & Human Decision Gate
```

## 2. Strict Architectural Boundaries

1. **Wispr Flow Role**: External read-only recruiter context provider over official remote MCP (`https://api.wisprflow.ai/connect/mcp`) using `@modelcontextprotocol/client`. Retrieves meetings, meeting transcripts, summaries, Scratchpad notes, and calendar context. Wispr MCP is **never** placed inside the Agora real-time audio loop and **never** misattributed as the candidate interview transcriber.
2. **Agora RTC + Gemini Live Role**: Powers live candidate audio streaming, multi-agent floor arbitration (`Priya` & `Arjun` & HR evaluator), real-time workspace synchronization (`Monaco` + `Excalidraw`), and live interview transcription.
3. **Omnipanel Integrations**: Gmail, GitHub, and LinkedIn run on independent OAuth / REST API credentials and never masquerade as automatic Wispr MCP capabilities.

## 3. Unified Data Model (`frontend/lib/db.ts` — Schema v2)

All relational collections enforce `organizationId` tenant isolation and `SourceProvenance` metadata:
- `organizations`, `users`
- `companies`, `jobs`, `candidates`, `applications`
- `interviews`, `interviewSessions`, `transcriptSegments`, `interviewEvaluations`, `competencies`
- `wisprConnections` (encrypted tokens/client registration/OAuth state, connection state machine, live `discoveredTools` registry)
- `wisprMeetings`, `wisprNotes`, `wisprCalendarEventsNormalized`
- `hiringContexts`, `actionItems` (`CONFIRMED_TASK` vs `AI_INFERRED_SUGGESTION`)
- `auditLogs`, `integrationHealthLogs`
