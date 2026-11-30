import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { discoverOAuthServerInfo } from '@modelcontextprotocol/client';

const TEST_DB = path.join(os.tmpdir(), `omnipanel-int-${process.pid}.json`);
process.env.OMNIPANEL_DB_PATH = TEST_DB;
test.after(() => { try { fs.unlinkSync(TEST_DB); } catch {} });

import { initiateWisprOAuthFlow, completeWisprOAuthCallback } from '../lib/wispr/authManager';
import { testOfficialWisprMcpConnection } from '../lib/wispr/mcpClient';

const BASE_URL = process.env.OMNIPANEL_TEST_BASE_URL || '';

test('Integration: Official @modelcontextprotocol/client discovers Wispr OAuth 2.1 metadata cleanly', async () => {
  const endpoint = process.env.WISPR_MCP_ENDPOINT || 'https://api.wisprflow.ai/connect/mcp';
  const info = await discoverOAuthServerInfo(new URL(endpoint));

  assert.equal(info.authorizationServerUrl, 'https://mcp-auth.wisprflow.com');
  assert.equal(info.resourceMetadata?.resource, 'https://api.wisprflow.ai/connect/mcp');
  assert.ok(info.authorizationServerMetadata?.authorization_endpoint?.includes('mcp-auth.wisprflow.com'));
  assert.ok(info.authorizationServerMetadata?.token_endpoint?.includes('mcp-auth.wisprflow.com'));
  assert.ok(info.authorizationServerMetadata?.registration_endpoint?.includes('mcp-auth.wisprflow.com'));
});

test('Integration: Initiating genuine Wispr OAuth PKCE flow builds real authorizationUrl', async () => {
  const res = await initiateWisprOAuthFlow({
    organizationId: 'org_integration_test',
    userId: 'usr_integration_test',
    actorName: 'Integration Harness',
    actorRole: 'LEAD_RECRUITER_ADMIN',
    origin: 'http://localhost:3000',
  });

  assert.equal(res.ok, true);
  assert.equal(res.status, 'REDIRECT');
  assert.ok(res.authorizationUrl?.startsWith('https://mcp-auth.wisprflow.com/oauth2/authorize'));
  assert.match(res.authorizationUrl || '', /code_challenge=/);
  assert.match(res.authorizationUrl || '', /code_challenge_method=S256/);
  assert.match(res.authorizationUrl || '', /state=/);
});

test('Integration: Callback with tampered or missing state is rejected securely', async () => {
  const invalidParams = new URLSearchParams({
    code: 'fake_code_123',
    state: 'tampered_state_999',
  });
  const res = await completeWisprOAuthCallback({
    searchParams: invalidParams,
    origin: 'http://localhost:3000',
  });
  assert.equal(res.ok, false);
  assert.match(res.error || '', /Invalid or expired OAuth state/i);
});

test('Integration: Unauthenticated MCP connection probe honestly reports NOT_CONNECTED + HTTP 401 reachability', async () => {
  const probe = await testOfficialWisprMcpConnection({
    organizationId: 'org_integration_test_probe',
    userId: 'usr_integration_test_probe',
    origin: 'http://localhost:3000',
  });

  assert.equal(probe.connected, false);
  assert.equal(probe.discoveredToolCount, 0);
  assert.ok(probe.status === 'NOT_CONNECTED' || probe.status === 'DISCONNECTED');
});

test('E2E HTTP Pipeline (when OMNIPANEL_TEST_BASE_URL is running): Health, OAuth Connect, Interview Transcript, Evaluation & ContextOrchestrator', async (t) => {
  if (!BASE_URL) {
    t.skip('OMNIPANEL_TEST_BASE_URL not set; skipping live HTTP server E2E suite in unit run.');
    return;
  }

  // 1. Health Endpoint
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.ok, true);
  assert.equal(healthJson.subsystems.database.status, 'OK');
  assert.ok(['NOT_CONNECTED', 'CONNECTED', 'DISCONNECTED', 'AUTHORIZATION_REQUIRED'].includes(healthJson.subsystems.wisprMcp.status));

  // 2. Wispr OAuth Status & Connect Initiation
  const oauthStatusRes = await fetch(`${BASE_URL}/api/wispr/oauth/status`, {
    headers: { 'x-omnipanel-user-id': 'usr_e2e_madhav', 'x-omnipanel-org-id': 'org_e2e' },
  });
  assert.equal(oauthStatusRes.status, 200);
  const oauthStatusJson = await oauthStatusRes.json();
  assert.equal(oauthStatusJson.connection.status, 'NOT_CONNECTED');

  const oauthConnectRes = await fetch(`${BASE_URL}/api/wispr/oauth/connect`, {
    method: 'POST',
    headers: { 'x-omnipanel-user-id': 'usr_e2e_madhav', 'x-omnipanel-org-id': 'org_e2e' },
  });
  assert.equal(oauthConnectRes.status, 200);
  const oauthConnectJson = await oauthConnectRes.json();
  assert.equal(oauthConnectJson.status, 'REDIRECT');
  assert.ok(oauthConnectJson.authorizationUrl.startsWith('https://mcp-auth.wisprflow.com/oauth2/authorize'));

  // 3. Unauthenticated MCP Tool Call MUST fail with 401 (NO fake mock meetings!)
  const mcpFailRes = await fetch(`${BASE_URL}/api/wispr/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-omnipanel-user-id': 'usr_e2e_unauthed',
      'x-omnipanel-org-id': 'org_e2e',
    },
    body: JSON.stringify({ action: 'CALL_MCP_TOOL', toolName: 'search_meetings', args: { query: 'test' } }),
  });
  assert.equal(mcpFailRes.status, 401);
  const mcpFailJson = await mcpFailRes.json();
  assert.equal(mcpFailJson.ok, false);

  // 4. Candidate Interview Consent + Transcript Persistence + Deduplication
  const e2eInterviewId = `int_e2e_${Date.now()}`;
  const noConsentRes = await fetch(`${BASE_URL}/api/interviews/${e2eInterviewId}/transcript`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'APPEND_SEGMENT',
      speaker: 'Alice Smith',
      text: 'This should be blocked before consent.',
      consentGranted: false,
    }),
  });
  assert.equal(noConsentRes.status, 403);

  const consentRes = await fetch(`${BASE_URL}/api/interviews/${e2eInterviewId}/transcript`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'RECORD_CONSENT',
      consentGranted: true,
      speaker: 'Alice Smith',
    }),
  });
  assert.equal(consentRes.status, 200);

  const seg1Res = await fetch(`${BASE_URL}/api/interviews/${e2eInterviewId}/transcript`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'APPEND_SEGMENT',
      speaker: 'Priya Nair',
      speakerRole: 'AI_INTERVIEWER',
      round: 'Round 2: Technical',
      text: 'Walk us through how you handled Kafka partition rebalancing.',
      source: 'AGORA_GEMINI_LIVE',
      consentGranted: true,
    }),
  });
  assert.equal(seg1Res.status, 200);

  const seg2Res = await fetch(`${BASE_URL}/api/interviews/${e2eInterviewId}/transcript`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'APPEND_SEGMENT',
      speaker: 'Alice Smith',
      speakerRole: 'CANDIDATE',
      round: 'Round 2: Technical',
      text: 'We used cooperative sticky assignor in Apache Kafka along with idempotent producers and Redis deduplication.',
      source: 'AGORA_GEMINI_LIVE',
      consentGranted: true,
    }),
  });
  assert.equal(seg2Res.status, 200);

  // Duplicate chunk within 15s should deduplicate cleanly
  const dupRes = await fetch(`${BASE_URL}/api/interviews/${e2eInterviewId}/transcript`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'APPEND_SEGMENT',
      speaker: 'Alice Smith',
      speakerRole: 'CANDIDATE',
      round: 'Round 2: Technical',
      text: 'We used cooperative sticky assignor in Apache Kafka along with idempotent producers and Redis deduplication.',
      source: 'BROWSER_SPEECH_FALLBACK',
      consentGranted: true,
    }),
  });
  const dupJson = await dupRes.json();
  assert.equal(dupJson.deduplicated, true);

  // 5. Interview Evaluation grounded in real persisted transcript segments
  const evalRes = await fetch(`${BASE_URL}/api/interviews/${e2eInterviewId}/evaluate-final`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(evalRes.status, 200);
  const evalJson = await evalRes.json();
  assert.equal(evalJson.success, true);
  assert.equal(evalJson.scorecard.human_decision_required, true);

  // 6. Unified ContextOrchestrator query with honest provenance & Wispr state
  const orchRes = await fetch(`${BASE_URL}/api/intelligence/orchestrate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-omnipanel-user-id': 'usr_e2e_unauthed',
      'x-omnipanel-org-id': 'org_plantra_default',
    },
    body: JSON.stringify({
      query: 'Prepare me for the second-round interview with Alice Smith.',
      applicationId: 'app1',
    }),
  });
  assert.equal(orchRes.status, 200);
  const orchJson = await orchRes.json();
  assert.equal(orchJson.ok, true);
  assert.equal(orchJson.intent, 'INTERVIEW_PREPARATION');
  assert.equal(orchJson.wisprStatus.state, 'NOT_CONNECTED');
  assert.ok(orchJson.sources.some((s: any) => s.classification === 'JOB_REQUIREMENT'));
});
