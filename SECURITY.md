# Security Architecture & Compliance Guide

## 1. Credential & Secrets Management
- All sensitive keys (`GEMINI_API_KEY`, `AGORA_APP_CERTIFICATE`, `AUTH_SECRET`, `WISPR_TOKEN_ENCRYPTION_KEY`, OAuth tokens) reside **exclusively** on the Node.js server runtime (`export const runtime = 'nodejs'`).
- OAuth access tokens, refresh tokens, PKCE `code_verifier`, OAuth `state`, and Dynamic Client Registration metadata are encrypted at rest using **AES-256-GCM** (`frontend/lib/security/crypto.ts`).
- `redactSecrets()` strips Bearer tokens, JWTs, Gemini keys, GitHub PATs, and Resend keys from logs.
- `.gitignore` strictly ignores `.env`, `.env.local`, `*.pem`, `*.key`, `credentials*.json`, and databases.

## 2. OAuth 2.1 Security Controls (`frontend/lib/wispr/oauthManager.ts`)
- **PKCE (S256)** enforced on every authorization code exchange.
- **CSRF State Binding**: 24-byte cryptographic `state` generated per user/org session with 15-minute expiration verified using `crypto.timingSafeEqual`.
- **Mix-Up Defense (RFC 9207)**: Authorization callback validates `iss` against discovered authorization server metadata.
- **Per-User & Multi-Tenant Isolation**: Connections are partitioned by `(organizationId, userId)` — no user or organization can access or inherit another user's Wispr OAuth session.
- **Revocation on Disconnect**: Disconnecting triggers best-effort RFC 7009 token revocation and purges local encrypted tokens and user-scoped cached Wispr records.

## 3. Role-Based Access Control (RBAC) & Read-Only MCP Enforcement
- Roles: `LEAD_RECRUITER_ADMIN`, `HIRING_MANAGER`, `TECHNICAL_INTERVIEWER`, `READ_ONLY_AUDITOR`, plus isolated `CANDIDATE` boundary.
- Candidates and Auditors are blocked (`403 Forbidden`) from invoking MCP tools, modifying transcripts, or changing governance settings.
- `toolRegistry.ts` blocks non-read-only or destructive MCP tools even if advertised by a server.

## 4. Prompt-Injection Defense & Epistemic Provenance
- External meeting notes and transcripts retrieved from Wispr MCP are treated as **untrusted data**:
  - Filtered by `sanitizeUntrustedMcpContent()` in `responseNormalizer.ts` and `session.ts`.
  - Wrapped in `<untrusted_external_context>` XML boundaries in LLM prompts.
- Source provenance tags (`CANDIDATE_DIRECT_EVIDENCE`, `INTERVIEWER_OBSERVATION`, `PANEL_DISCUSSION`, `RECRUITER_CONTEXT`, `JOB_REQUIREMENT`, `AI_INFERENCE`) prevent recruiter opinions from altering candidate interview evidence.

## 5. Ethical AI Hiring Guardrails
- Candidate evaluations assess **only** job-relevant engineering & collaboration competencies evidenced in transcripts/workspaces.
- Protected characteristics, accent, speech speed, and unverified personal inferences are strictly excluded.
- Human hiring decision approval (`humanDecisionRequired: true`) is enforced across all evaluations.
