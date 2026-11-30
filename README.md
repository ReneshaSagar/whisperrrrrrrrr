<div align="center">

# 🎙️ Omnipanel AI — Voice-First AI Hiring Intelligence Platform

**Agora RTC + Gemini Live Interview Engine + Official Wispr Flow Remote MCP (`https://api.wisprflow.ai/connect/mcp`)**

[![Next.js](https://img.shields.io/badge/Next.js-16_Turbopack-black?logo=next.js)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-blue?logo=react)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-blue?logo=typescript)](https://www.typescriptlang.org)
[![MCP Client](https://img.shields.io/badge/%40modelcontextprotocol%2Fclient-v2.4.0-emerald)](https://ts.sdk.modelcontextprotocol.io/)
[![Agora](https://img.shields.io/badge/Agora-WebRTC-orange?logo=agora)](https://www.agora.io)
[![Gemini](https://img.shields.io/badge/Gemini-Live_%2B_2.5-4285F4?logo=google)](https://ai.google.dev)

</div>

---

## Architecture Overview

Omnipanel AI cleanly separates two independent pipelines into a unified **ContextOrchestrator**:

1. **Interview Pipeline (Agora RTC + Gemini Live)** — Handles real-time candidate microphone audio, multi-agent conversational interviews (`Priya` & `Arjun`), live speech recognition (`Agora stream-message` + browser Web Speech + `MediaRecorder` Gemini audio fallback), deduplicated timestamped `TRANSCRIPT_SEGMENT` persistence, and evidence-backed competency evaluations requiring human hiring approval.
2. **Recruiter Intelligence Pipeline (Official Wispr Flow Remote MCP)** — Connects per-recruiter using `@modelcontextprotocol/client` (`StreamableHTTPClientTransport`) and genuine **OAuth 2.1 + PKCE (`S256`) + Dynamic Client Registration (RFC 7591)** against `https://api.wisprflow.ai/connect/mcp` (`mcp-auth.wisprflow.com`). Dynamically discovers available read-only tools via `listTools()` to retrieve real meetings, transcripts, summaries, Scratchpad notes, and calendar context.
3. **Unified Intelligence & Epistemic Provenance** — `ContextOrchestrator` merges candidate direct evidence, interviewer observations, job requirements, and untrusted external Wispr discussions without ever conflating recruiter opinions with candidate answers.

For deep dives, see:
- [`ARCHITECTURE.md`](ARCHITECTURE.md)
- [`INTEGRATION_GUIDE.md`](INTEGRATION_GUIDE.md)
- [`SECURITY.md`](SECURITY.md)
- [`DEPLOYMENT.md`](DEPLOYMENT.md)
- [`TESTING.md`](TESTING.md)

---

## Fresh Windows Setup (For Madhav & New Developers)

### Prerequisites
- Node.js `v20.x` or `v22+` (verified on `v24.10.0`)
- Git

### 1. Clone & Install
```powershell
git clone https://github.com/ReneshaSagar/whisperrrrrrrrr.git
cd whisperrrrrrrrr
npm run setup
```

### 2. Configure Environment Variables
```powershell
Copy-Item .env.example frontend\.env.local
```
Edit `frontend\.env.local` with your own credentials:
- **Wispr Flow MCP**: No static API key is required! Leave `WISPR_CLIENT_ID` / `WISPR_CLIENT_SECRET` blank to use Wispr's RFC 7591 Dynamic Client Registration automatically, then click **"Connect Wispr Flow (OAuth) →"** inside `/admin/wispr` to authorize with your own Wispr account.
- **Interview Infrastructure**: Add your `NEXT_PUBLIC_AGORA_APP_ID`, `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE`, `AGORA_CUSTOMER_ID`, `AGORA_CUSTOMER_SECRET`, and `GEMINI_API_KEY`.
- **Security Keys**: Generate `WISPR_TOKEN_ENCRYPTION_KEY` and `AUTH_SECRET` for production (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).

*(Note: Antigravity IDE MCP sessions are completely separate and NOT required to run Omnipanel AI.)*

### 3. Verify & Run
```powershell
cd frontend
npm run typecheck
npm run lint
npm test
npm run dev
```

Open **`http://localhost:3000/admin/wispr`** to connect your Wispr Flow account, or **`http://localhost:3000/admin`** for recruiting operations and **`http://localhost:3000/api/health`** for subsystem telemetry.
