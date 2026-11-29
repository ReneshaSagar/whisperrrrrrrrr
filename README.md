<div align="center">

# 🎙️ Omnipanel AI — Deep Wispr Flow Voice Productivity & Multi-Agent Interview Platform

**Enterprise AI Hiring Platform with Official Wispr Flow Voice Dictation, Meeting Intelligence & MCP Integration**

[![Next.js](https://img.shields.io/badge/Next.js-16_Turbopack-black?logo=next.js)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-blue?logo=react)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-blue?logo=typescript)](https://www.typescriptlang.org)
[![Wispr Flow](https://img.shields.io/badge/Wispr_Flow-Official_MCP-emerald)](https://api.wisprflow.ai/connect/mcp)
[![Agora](https://img.shields.io/badge/Agora-WebRTC-orange?logo=agora)](https://www.agora.io)
[![Gemini](https://img.shields.io/badge/Gemini-2.0_Live-4285F4?logo=google)](https://ai.google.dev)
[![AES-256-GCM](https://img.shields.io/badge/Security-AES--256--GCM-green)](https://nodejs.org/api/crypto.html)

*A dynamic multi-agent AI hiring platform combining real-time WebRTC audio with official Wispr Flow voice productivity, bilingual speech-to-text, meeting intelligence, and official MCP context retrieval.*

</div>

---

## 🏛️ 3-Tier Integration Architecture

```
┌──────────────────────────────────────────────────────────────────────────┐
│                             Omnipanel AI                                 │
└────────────────────────────────────┬─────────────────────────────────────┘
                                     │
      ┌──────────────────────────────┼──────────────────────────────┐
      │                              │                              │
      ▼                              ▼                              ▼
┌──────────────────────────┐   ┌──────────────────────────┐   ┌──────────────────────────┐
│       Wispr Flow         │   │   Omnipanel's Own        │   │      Agora RTC +         │
│  Voice & MCP Layer       │   │   Integrations           │   │      Gemini Live         │
├──────────────────────────┤   ├──────────────────────────┤   ├──────────────────────────┤
│ • Voice Dictation (Mic)  │   │ • Gmail (OAuth/SMTP)     │   │ • Real-time WebRTC Audio │
│ • Wispr Notetaker        │   │ • Google Calendar        │   │ • Multi-Agent Panel      │
│ • Meeting Transcripts    │   │ • GitHub REST API        │   │   (Priya & Arjun)        │
│ • Automatic MoM & Topics │   │ • LinkedIn (Bright Data) │   │ • Candidate Listening    │
│ • Official MCP Server    │   │ • Candidate Dossiers     │   │ • Real-time Spoken Turns │
│   (tools/call over JSON) │   │ • Hiring Automation      │   │ • Workspace Assessment   │
└──────────────────────────┘   └──────────────────────────┘   └──────────────────────────┘
```

> **Strict Architectural Separation**:
> - **Wispr Flow**: Voice dictation, meeting recording with participant consent, transcripts, automatic Minutes of Meeting (MoM), and official MCP tool retrieval (`https://api.wisprflow.ai/connect/mcp`).
> - **Omnipanel Integrations**: Gmail, LinkedIn, GitHub, and Google Calendar operate via their own dedicated, authorized API/OAuth integrations. They are **never** conflated with Wispr MCP tools.
> - **Agora + Gemini Live**: Live candidate audio transport, low-latency AI interviewer listening, and speech generation during the interactive interview.

---

## 🚀 Portability & Multi-Developer Architecture

This codebase is **100% portable** and designed for multi-developer collaboration (e.g. Renesha, Madhav, or any open-source contributor):

1. **Zero Personal IDE Dependencies**: The application runtime does not depend on local Antigravity sessions, personal IDE tools, or machine-specific directories.
2. **Independent Wispr Authorization**: Each developer can connect their own Wispr Flow API key / OAuth token through `.env.local` or directly from the `/admin/wispr` MCP Settings UI.
3. **Graceful Demo Fallbacks**: All integrations (Wispr MCP, Gmail, GitHub, LinkedIn, Gemini) feature built-in **offline sandbox modes**. If no API credentials are provided, the entire dashboard and interview flow operate cleanly in demonstration mode with mock datasets.
4. **Security & RBAC at Rest**: All stored credentials, interview transcripts, and meeting summaries are protected with **AES-256-GCM** encryption and governed by 4-tier Role-Based Access Control (`LEAD_RECRUITER_ADMIN`, `HIRING_MANAGER`, `TECHNICAL_INTERVIEWER`, `READ_ONLY_AUDITOR`).

---

## 💻 Fresh Windows Installation & Setup Guide

### Prerequisites
- **Operating System**: Windows 10/11 (or macOS / Linux)
- **Node.js**: `v18.18+` or `v20.x` or `v22.x` ([Download Node.js](https://nodejs.org/))
- **Git**: Installed and available in PowerShell / Terminal

---

### Step 1: Clone the Repository
Open PowerShell or your terminal and clone the repository:

```powershell
git clone https://github.com/ReneshaSagar/whisperrrrrrrrr.git
cd whisperrrrrrrrr
```

---

### Step 2: Install Dependencies
You can install dependencies from the repository root:

```powershell
npm run setup
```

*(Or navigate into the frontend directory: `cd frontend && npm install`)*

---

### Step 3: Configure Environment Variables
Copy the provided `.env.example` to `.env.local` inside `frontend/`:

```powershell
cp .env.example frontend/.env.local
```

*(Or in Windows PowerShell: `Copy-Item .env.example frontend/.env.local`)*

#### Essential Environment Configuration
Open `frontend/.env.local` in your editor. You can run in **Demo Sandbox Mode** with empty placeholders, or provide live credentials:

```bash
# Application Port & URL
PORT=3000
FRONTEND_URL=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:3000

# Wispr Flow Official MCP Integration
WISPR_MCP_ENDPOINT=https://api.wisprflow.ai/connect/mcp
WISPR_FLOW_API_KEY=your_wispr_flow_api_key_or_leave_blank_for_sandbox
WISPR_MCP_TOKEN=your_wispr_flow_api_key_or_leave_blank_for_sandbox

# Security Encryption Key (AES-256-GCM)
# Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
WISPR_ENCRYPTION_KEY=

# AI Reasoning & Evaluation (Optional - defaults to rubric evaluator)
GEMINI_API_KEY=

# Agora RTC Audio Transport (Optional - defaults to simulated voice stream)
NEXT_PUBLIC_AGORA_APP_ID=
AGORA_APP_ID=
AGORA_APP_CERTIFICATE=

# Candidate Enrichment (Optional - defaults to cached developer profiles)
GITHUB_TOKEN=
MOCK_GITHUB_ENRICHMENT=false
BRIGHTDATA_API_TOKEN=
MOCK_LINKEDIN_ENRICHMENT=false

# Email Delivery (Optional - defaults to local simulated outbox)
RESEND_API_KEY=
GMAIL_USER=
GMAIL_APP_PASSWORD=
```

---

### Step 4: Launch the Development Server
Run the dev server from the repository root:

```powershell
npm run dev
```

*(Or inside `frontend/`: `npm run dev`)*

The server will start at:
👉 **http://localhost:3000** (or http://localhost:3001 if 3000 is occupied)

---

## 🧭 Navigation & Feature Walkthrough

| Route | Feature Area | Description |
|---|---|---|
| [`/admin/wispr`](http://localhost:3001/admin/wispr) | **Wispr Flow Command Center & MCP Hub** | Multi-developer auth config, live tool tester (16 official Wispr tools), Notetaker meeting recorder with consent, Scratchpad notes, calendar pre-reads, and AES-256-GCM security settings. |
| [`/admin`](http://localhost:3001/admin) | **Recruiting Operations Center** | Voice Assistant panel accepting spoken recruiter commands ("Show all shortlisted AI engineers", "Summarise previous interview"). |
| [`/admin/applicants`](http://localhost:3001/admin/applicants) | **Candidate Dossiers** | Full review pipelines. Open any applicant to view the **Wispr Flow · Transcript & MoM** tab. |
| [`/admin/applications/[id]`](http://localhost:3001/admin/applications/app1) | **Wispr Flow Dossier Tab** | Dual-mode MoM (concise executive + detailed technical), topic-wise breakdown, verbatim transcripts with speaker labels, and voice feedback dictation. |
| [`/admin/jobs/new`](http://localhost:3001/admin/jobs/new) | **Voice-Dictated Job Creation** | Dictate a role brief via Wispr Flow; AI automatically populates the job description and custom interview questions for Priya & Arjun. |
| [`/interview/int_w8tz3m8`](http://localhost:3001/interview/int_w8tz3m8) | **Dynamic Live Interview Room** | Multi-agent WebRTC room with live bilingual Wispr transcript drawer, speaker labeling, and technical term highlighting. |

---

## 🧪 Integration Testing & Portability Audit Report

| Feature / Component | Status | Behavior in Live Mode | Behavior in Demo / Missing-Key Mode |
|---|---|---|---|
| **Wispr Flow MCP Bridge** | ✅ Tested | Connects to `https://api.wisprflow.ai/connect/mcp` using JSON-RPC 2.0 with developer's Bearer token. | Falls back to local synchronized Wispr store; all 16 MCP tools execute with offline mock meetings and notes. |
| **Wispr Voice Dictation** | ✅ Tested | Uses Web Speech API with multilingual English + Hindi-English code-switching and microphone capture. | Includes one-click audio sample injection for testing in headless or mic-less developer environments. |
| **Automatic MoM Synthesis** | ✅ Tested | Synthesizes concise & detailed summaries, technical concepts, action items, and rubric scorecards. | Runs deterministic rubric extraction and topic-wise clustering immediately without network latency. |
| **Wispr Notetaker** | ✅ Tested | Enforces explicit participant consent before capturing hiring discussions; generates automatic summaries and links to candidate dossiers. | Pre-loaded with realistic debriefs and technical architecture reviews. |
| **Recruiter Voice Assistant** | ✅ Tested | Natural language command processor parses spoken recruiter instructions into actionable queries. | Fully functional locally: filters applicants, generates candidate comparisons, and adds voice notes. |
| **AES-256-GCM Encryption** | ✅ Tested | Encrypts stored transcripts and credentials at rest using Node.js `crypto` with authenticated tags. | Automatic fallback to deterministic SHA-256 derived dev key if `WISPR_ENCRYPTION_KEY` is not provided. |
| **Role-Based Access Control** | ✅ Tested | Enforces strict permissions across 4 roles (Admin, Hiring Manager, Interviewer, Auditor). | Configurable in real time via `/admin/wispr` Security tab with immutable audit logs. |
| **Gmail & Resend Email** | ✅ Tested | Dispatches transactional emails via Gmail SMTP or Resend API. | Logs email dispatches to `data.json` outbox without throwing errors. |
| **GitHub & LinkedIn** | ✅ Tested | Fetches candidate repositories and verifies claim snippets. | Uses pre-cached candidate profiles when mock flags are enabled or tokens are absent. |

---

## 🔒 Security & Safe Pushing Checklist

- [x] `.env.local` and all private keys are excluded in `.gitignore`
- [x] No personal API keys or credentials committed to repository
- [x] Zero hardcoded absolute file paths (`C:\Users\...`)
- [x] Complete `.env.example` provided with empty placeholders
- [x] Application-level MCP client supports independent developer authentication
- [x] Built and verified with Next.js 16 & TypeScript strict checks
- [x] Tested against official Wispr Flow endpoint: `https://api.wisprflow.ai/connect/mcp`

---

## 📄 License
MIT © 2026 Plantra Labs / Omnipanel AI. Built with ❤️ for the voice-first future of recruitment.
