# Testing & Verification Guide

Omnipanel AI maintains isolated **Unit**, **Security**, **Integration**, and **E2E** test suites using Node's built-in `node:test` runner via `tsx`.

## 1. Running the Automated Test Suite

```powershell
cd frontend
npm test
```

All tests use an isolated temporary database (`OMNIPANEL_DB_PATH` inside `os.tmpdir()`) so running tests never mutates your development `data.json`.

## 2. Running Full HTTP End-to-End Tests Against a Live Server

1. Start the application server (in Terminal 1):
   ```powershell
   npm --prefix frontend run dev -- -p 3002
   ```
2. Run the E2E suite pointing at that server (in Terminal 2):
   ```powershell
   cd frontend
   $env:OMNIPANEL_TEST_BASE_URL = "http://localhost:3002"
   npx tsx --test tests/integration-e2e.test.ts
   ```

## 3. Verification Matrix & Status Classification

| Category | Scope | Classification Standard |
|---|---|---|
| **Unit (`tests/unit.test.ts`)** | AES-256-GCM crypto, HMAC sessions, tool registry validation, prompt injection filter, OAuth state CSRF, provenance partitioning, ContextOrchestrator intents, weighted scoring | `PASSED` when assertions execute cleanly |
| **Security (`tests/security.test.ts`)** | Cross-tenant isolation, RBAC enforcement, per-user Wispr separation, unconnected MCP zero-mock check, prompt-injection defense, log secret redaction | `PASSED` when blocked/sanitized cleanly |
| **External Wispr Discovery (`tests/integration-e2e.test.ts`)** | Live RFC 9728 / RFC 8414 discovery against `https://api.wisprflow.ai/connect/mcp` + PKCE `authorize` URL generation + unauthenticated `401` probe | `PASSED` against real remote endpoint |
| **Live Authenticated Wispr Retrieval (`search_meetings`, `get_meeting`, Notes, Calendar)** | Calling authenticated tools after user completes browser login on `mcp-auth.wisprflow.com` | `BLOCKED_BY_EXTERNAL_AUTH` in automated CLI without interactive browser login with real Wispr user account |
| **Live Agora RTC + Gemini Live Voice Loop** | Browser WebRTC publish + live cloud Gemini audio | Requires valid `AGORA_*` + `GEMINI_API_KEY` + interactive browser microphone |
