<div align="center">

# 🎙️ Omnipanel AI — Voice-First Hiring Intelligence powered by Wispr Flow

**End-to-End Voice Productivity, Real-Time Interview Intelligence & Official Wispr Flow Remote MCP (`https://api.wisprflow.ai/connect/mcp`)**

[![Next.js](https://img.shields.io/badge/Next.js-16_Turbopack-black?logo=next.js)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-blue?logo=react)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-blue?logo=typescript)](https://www.typescriptlang.org)
[![Wispr Flow MCP](https://img.shields.io/badge/Wispr_Flow-Official_MCP_OAuth_2.1-10B981)](https://api.wisprflow.ai/connect/mcp)
[![MCP Client](https://img.shields.io/badge/%40modelcontextprotocol%2Fclient-v2.4.0-emerald)](https://ts.sdk.modelcontextprotocol.io/)
[![Gemini](https://img.shields.io/badge/Gemini-2.5_Intelligence-4285F4?logo=google)](https://ai.google.dev)
[![Docker](https://img.shields.io/badge/Docker-One_Command_Launch-2496ED?logo=docker)](docker-compose.yml)

</div>

---

## 🌟 Why Omnipanel AI + Wispr Flow

**Omnipanel AI** (built for Plantra Labs- dummy company portal) unifies **voice-first recruiting workflows**, **multi-agent conversational AI interviews**, and **Wispr Flow's official Model Context Protocol (MCP)** into one secure hiring intelligence platform.

Instead of fragmented recruiting notes, static scorecards, and manual interview debriefs, recruiters speak naturally through **Wispr Flow** (supporting **English & Hindi-English / Hinglish code-switching**), connect their live Wispr Flow account via **OAuth 2.1 + PKCE (`S256`)**, and query complete verbatim meeting transcripts alongside candidate interview evidence inside a unified **ContextOrchestrator**.

### Core Capabilities

- **Official Wispr Flow Remote MCP Integration (`https://api.wisprflow.ai/connect/mcp`)**
  - Uses the official `@modelcontextprotocol/client` (`StreamableHTTPClientTransport`) with **RFC 9728 / RFC 8414** discovery and **RFC 7591 Dynamic Client Registration** against `mcp-auth.wisprflow.com`.
  - Discovers **16 read-only Wispr MCP tools** dynamically (`search_meetings`, `get_meeting`, `get_meeting_participants_enriched`, `get_participant_contacts`, `resolve_share_link`, `search_scratchpad_notes`, `get_scratchpad_note`, `search_calendar_events`, `resolve_calendar_link`, `get_calendar_event`, `get_meeting_by_calendar_id`, `list_meeting_series`, `list_upcoming_meetings`, `get_upcoming_meeting`, `list_folders`, `list_folder_meetings`).
  - Encrypts per-user OAuth tokens at rest using **AES-256-GCM** with strict multi-tenant & per-user account boundaries.
- **Complete Wispr Verbatim Transcript & Meeting Intelligence**
  - Automatically resolves meeting titles/IDs, invokes `get_meeting` with `view_transcript`, handles bounded continuation chunks for long meetings, preserves speaker labels & timestamps, and separates derived summaries (`WISPR_MEETING`) from verbatim transcripts (`WISPR_TRANSCRIPT`).
- **Wispr Flow Voice Dictation Across Every Hiring Workflow**
  - **Voice-to-Requisition**: Dictate job descriptions, technical skills, and structured interview questions in English or Hinglish.
  - **Recruiter Voice Assistant & Workflow Orchestrator**: Filter shortlisted candidates, compare top applicants, synthesize interview debriefs, dictate Scratchpad notes, and add candidate profile feedback directly by voice.
  - **Human-Controlled Decision Gate**: Separates `CANDIDATE_DIRECT_EVIDENCE`, `WISPR_TRANSCRIPT`, `WISPR_MEETING`, `PANEL_DISCUSSION`, and `AI_INFERENCE` with source citations—never automating hire/reject decisions without human sign-off.
- **Zero-Secret Startup & Graceful States**
  - Launches cleanly via Docker or Node.js **with zero `.env` file and zero API keys required** to explore the platform; unconfigured external keys display clear `NOT_CONNECTED` / key-status states in `/admin/wispr` and `/api/health`.

---

## 📸 Platform Walkthrough & Screenshots

### 1. Public Brand Portal, Careers Hub & Open Positions
Clean landing experience and Plantra Labs careers portal showcasing active roles, multi-round autonomous voice evaluation, and applicant intake.

| Plantra Labs Landing Page | Careers Portal |
|:---:|:---:|
| ![Landing Hero](photos/01_landing_hero.jpg) | ![Careers Portal](photos/02_careers_portal.jpg) |

![Open Positions](photos/03_open_positions.jpg)

---

### 2. Wispr Flow OAuth 2.1 MCP Hub & Live Tool Discovery (`/admin/wispr`)
Per-recruiter OAuth 2.1 + PKCE connection to `https://api.wisprflow.ai/connect/mcp` discovering **16 live Wispr Flow MCP tools** for meetings, verbatim transcripts, Scratchpad notes, and calendar context—paired with the **Wispr Flow Recruiter Voice Assistant**.

![Wispr Flow OAuth MCP Hub](photos/04_wispr_mcp_hub.jpg)

| 16 Live Discovered Wispr MCP Tools | Live `search_meetings` + Wispr Transcript Sync |
|:---:|:---:|
| ![Discovered Wispr MCP Tools](photos/05_wispr_mcp_tools.jpg) | ![Live Wispr MCP & Desktop Transcript](photos/07_wispr_live_mcp_sync.jpg) |

---

### 3. Wispr Flow Voice-to-Requisition & Dictated Candidate Feedback
Recruiters dictate full engineering requisitions, technical rubrics, assessment instructions, and candidate feedback notes using Wispr Flow voice input (English & Hinglish code-switching).

| Wispr Flow Voice-to-Requisition (`/admin/jobs/new`) | Candidate Profile Feedback Dictation & Decision Gate |
|:---:|:---:|
| ![Wispr Voice Job Requisition](photos/06_wispr_voice_job_requisition.jpg) | ![Candidate Feedback & Hiring Gate](photos/11_wispr_candidate_feedback_decision.jpg) |

---

### 4. Multi-Round Conversational Interview Rooms & Live Transcription
Three specialized AI interview stages with Monaco live coding, multi-agent conversational turn-taking, real-time bilingual (EN + Hinglish) timestamped transcripts, and automated Minutes of Meeting (MoM) + rubric-backed scorecards.

![Round 1 Coding & Live Transcript](photos/08_live_interview_round1_coding.jpg)

| Round 2: Multi-Agent Technical Panel | Round 3: Leadership & Culture Evaluation |
|:---:|:---:|
| ![Round 2 Technical Panel](photos/09_live_interview_round2_panel.jpg) | ![Round 3 HR & Culture](photos/10_live_interview_round3_hr.jpg) |

---

## 🏗️ System Architecture

```text
+-----------------------------------------------------------------------------------+
|                        OMNIPANEL AI RECRUITER & CANDIDATE UI                      |
|  Public Careers (/jobs) · Admin ATS (/admin) · Wispr Hub (/admin/wispr) · Rooms   |
+----------------------------------+--------------------------------+---------------+
                                   |                                |
                                   v                                v
+------------------------------------------+     +----------------------------------+
|     WISPR FLOW MCP & VOICE PIPELINE      |     |   REAL-TIME INTERVIEW PIPELINE   |
|  - OAuth 2.1 + PKCE (S256) + RFC 7591    |     |  - Live Audio & Multi-Agent UI   |
|  - @modelcontextprotocol/client (HTTP)   |     |  - Speaker-Aware Transcripts     |
|  - search_meetings / get_meeting         |     |  - Coding Workspace + Proctor    |
|  - view_transcript chunked extraction    |     |  - Evidence-Backed Evaluation    |
|  - Scratchpad Notes & Calendar Tools     |     |  - Human Hiring Approval Gate    |
+--------------------+---------------------+     +----------------+-----------------+
                     |                                            |
                     +----------------------+---------------------+
                                            |
                                            v
+-----------------------------------------------------------------------------------+
|                        UNIFIED CONTEXT ORCHESTRATOR (AI LAYER)                    |
|  - Epistemic Provenance Buckets:                                                  |
|      CANDIDATE_DIRECT_EVIDENCE | WISPR_TRANSCRIPT | WISPR_MEETING                 |
|      PANEL_DISCUSSION          | RECRUITER_CONTEXT | JOB_REQUIREMENT              |
|  - <untrusted_external_context> Prompt-Injection Defense                          |
|  - Tenant Isolation, RBAC, AES-256-GCM Token Encryption & Audit Logs              |
+-----------------------------------------------------------------------------------+
```

For additional technical documentation, see:
- [`ARCHITECTURE.md`](ARCHITECTURE.md)
- [`INTEGRATION_GUIDE.md`](INTEGRATION_GUIDE.md)
- [`SECURITY.md`](SECURITY.md)
- [`DEPLOYMENT.md`](DEPLOYMENT.md)
- [`TESTING.md`](TESTING.md)

---

## 🚀 Quick Start

### Option 1: One-Command Docker Launch (No `.env` or API Keys Required)

```bash
git clone https://github.com/ReneshaSagar/whisperrrrrrrrr.git
cd whisperrrrrrrrr
docker compose up --build
```

Then open **`http://localhost:3000`** in your browser.
- The application starts immediately without requiring a `.env` file or secret API keys (`PORT=3000`).
- Optional integrations that require external credentials cleanly report `NOT_CONNECTED` / key-not-configured status inside **`/admin/wispr`** and **`/api/health`**.

---

### Option 2: Local Development Setup (Windows / macOS / Linux)

#### Prerequisites
- Node.js `v20.x` or `v22+` (verified on `v24.10.0`)
- Git

#### 1. Clone & Install
```powershell
git clone https://github.com/ReneshaSagar/whisperrrrrrrrr.git
cd whisperrrrrrrrr
npm run setup
```

#### 2. (Optional) Configure Environment Variables
Copy `.env.example` to `frontend\.env.local` if you want to enable external LLM evaluation, Wispr token encryption in production, or optional notifications:

```powershell
Copy-Item .env.example frontend\.env.local
```

- **Wispr Flow Remote MCP**: Leave `WISPR_CLIENT_ID` / `WISPR_CLIENT_SECRET` blank—Omnipanel uses Wispr Flow's **RFC 7591 Dynamic Client Registration** automatically when you click **"Connect Wispr Flow Account"** on `/admin/wispr`.
- **AI Synthesis (`GEMINI_API_KEY`)**: Enables Gemini 2.5 reasoning over retrieved Wispr transcripts & candidate interview evaluations.
- **Security Secrets**: For production deployments (`next start`), set `WISPR_TOKEN_ENCRYPTION_KEY` (32-byte hex/base64) and `AUTH_SECRET`:
  ```powershell
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```

*(IDE MCP sessions are completely decoupled and not required to run Omnipanel AI.)*

#### 3. Run Locally & Execute Tests
```powershell
cd frontend
npm run typecheck
npm run lint
npm test
npm run dev
```

Open **`http://localhost:3000`** for the landing portal, **`http://localhost:3000/admin/wispr`** to connect your Wispr Flow account, or **`http://localhost:3000/admin`** for ATS & recruiting operations.
