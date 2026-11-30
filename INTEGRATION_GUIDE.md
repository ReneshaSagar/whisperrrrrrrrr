# Integration Guide — Wispr Flow MCP, Agora RTC & Gemini Live

## 1. Official Wispr Flow Remote MCP Integration

- **Endpoint**: `https://api.wisprflow.ai/connect/mcp`
- **Transport**: MCP Streamable HTTP (`StreamableHTTPClientTransport` from `@modelcontextprotocol/client`)
- **Authorization**: OAuth 2.1 with PKCE (`S256`)
  - Protected Resource Metadata: `https://api.wisprflow.ai/.well-known/oauth-protected-resource`
  - Authorization Server (`mcp-auth.wisprflow.com`):
    - Authorize: `/oauth2/authorize`
    - Token: `/oauth2/token`
    - Dynamic Client Registration (RFC 7591): `/oauth2/register`
    - Token Revocation (RFC 7009): `/oauth2/revoke`
- **Scopes**: `openid offline_access` (read-only meeting/note/calendar access)

### How Individual Developers Connect Their Own Wispr Account
1. Start the server (`npm run dev`).
2. Navigate to **`/admin/wispr`** and open the **Wispr MCP** tab.
3. Click **"Connect Wispr Flow (OAuth) →"**.
4. Omnipanel's backend executes RFC 9728 discovery + Dynamic Client Registration + PKCE and redirects your browser to `mcp-auth.wisprflow.com`.
5. Sign in with your own Wispr Flow account and approve access.
6. The callback (`/api/wispr/oauth/callback`) validates `state` + `iss` (RFC 9207), encrypts tokens with AES-256-GCM, runs `client.listTools()` to dynamically populate your tool registry, and marks status `CONNECTED`.

*Note: Antigravity's IDE-level MCP configuration is completely separate from Omnipanel's backend MCP integration. Developers do NOT need IDE-level MCP plugins installed to run Omnipanel.*

---

## 2. Live Interview Pipeline (Agora RTC + Gemini Live)

- **Required Environment Variables**:
  - `NEXT_PUBLIC_AGORA_APP_ID`, `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE`, `AGORA_CUSTOMER_ID`, `AGORA_CUSTOMER_SECRET`
  - `GEMINI_API_KEY` (or `GEMINI_DIRECT_API_KEY`)
- **Live Audio & STT Pipeline**:
  - Candidate mic audio is captured in browser via Agora RTC (`frontend/lib/agora.ts`).
  - `agora-agents` starts `GeminiLive` agent sessions (`transcribeAgent: true, transcribeUser: true`) via `/api/agora-mllm/start-dynamic-mllm`.
  - Transcript segments arrive via Agora RTC `"stream-message"` and cross-browser STT fallback (`/api/interviews/[id]/transcribe-chunk`), deduplicate within `/api/interviews/[id]/transcript`, and persist to `TRANSCRIPT_SEGMENT`.

---

## 3. Optional External Integrations
- **GitHub**: Set `GITHUB_TOKEN` to retrieve candidate repository & contribution metrics.
- **LinkedIn**: Set `BRIGHTDATA_API_TOKEN` (+ optional `BRIGHTDATA_DATASET_ID`) for compliant enrichment.
- **Email**: Set `RESEND_API_KEY` or `GMAIL_USER` + `GMAIL_APP_PASSWORD`.

All optional integrations degrade gracefully without breaking core interviews or recruiter review when unconfigured.
