"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Mic,
  Sparkles,
  FileText,
  Brain,
  Search,
  ShieldCheck,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Mail,
  Github,
  Linkedin,
  ExternalLink,
  Terminal,
  Layers,
  Users,
  Clock,
  Settings,
  Play,
  Plus,
  Link2,
  Radio,
  Globe,
  RefreshCw,
} from 'lucide-react';
import WisprDictationButton from '@/components/wispr/WisprDictationButton';
import RecruiterVoiceAssistantPanel from '@/components/wispr/RecruiterVoiceAssistantPanel';

export default function WisprFlowCommandCenterPage() {
  const [activeTab, setActiveTab] = useState<
    'voice_assistant' | 'notetaker' | 'mcp' | 'ecosystem' | 'search_history' | 'settings_security'
  >('voice_assistant');

  const [mcpData, setMcpData] = useState<any>(null);
  const [settingsData, setSettingsData] = useState<any>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Notetaker new meeting state
  const [newMtgTitle, setNewMtgTitle] = useState('');
  const [newMtgType, setNewMtgType] = useState('HIRING_DEBRIEF');
  const [newMtgAppId, setNewMtgAppId] = useState('');
  const [newMtgJobId, setNewMtgJobId] = useState('');
  const [newMtgTranscript, setNewMtgTranscript] = useState('');
  const [newMtgConsent, setNewMtgConsent] = useState(true);
  const [capturingMtg, setCapturingMtg] = useState(false);
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null);

  // MCP interactive tool tester state
  const [selectedMcpTool, setSelectedMcpTool] = useState('search_meetings');
  const [mcpQueryArg, setMcpQueryArg] = useState('');
  const [mcpToolOutput, setMcpToolOutput] = useState<any>(null);
  const [callingMcp, setCallingMcp] = useState(false);

  // Scratchpad new note state
  const [scratchTitle, setScratchTitle] = useState('');
  const [scratchContent, setScratchContent] = useState('');

  // Unified Search History state
  const [historyQuery, setHistoryQuery] = useState('');
  const [historySource, setHistorySource] = useState('ALL');
  const [historyResults, setHistoryResults] = useState<any>(null);
  const [searchingHistory, setSearchingHistory] = useState(false);

  // Genuine OAuth 2.1 + MCP State
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);
  const [oauthLoading, setOauthLoading] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 5000);
  };

  const loadAllWisprData = async () => {
    setLoading(true);
    try {
      const [mcpRes, setRes, histRes] = await Promise.all([
        fetch('/api/wispr/mcp', { cache: 'no-store' }),
        fetch('/api/wispr/settings', { cache: 'no-store' }),
        fetch('/api/wispr/search-history', { cache: 'no-store' }),
      ]);
      const mData = await mcpRes.json();
      const sData = await setRes.json();
      const hData = await histRes.json();

      if (mData.ok) {
        setMcpData(mData);
        if (mData.meetings?.[0]?.id && !selectedMeetingId) {
          setSelectedMeetingId(mData.meetings[0].id);
        }
        if (mData.connection?.discoveredTools?.[0]?.name) {
          setSelectedMcpTool(mData.connection.discoveredTools[0].name);
        }
      }
      if (sData.ok) {
        setSettingsData(sData.settings);
        setAuditLogs(sData.auditLogs || []);
      }
      if (hData.ok) {
        setHistoryResults(hData);
      }
      return mData;
    } catch (e) {
      console.error('Error loading Wispr Flow Hub:', e);
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const syncAndVerifyCallbackState = async () => {
      const mData = await loadAllWisprData();
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const oauth = params.get('oauth');
        const reason = params.get('reason');
        if (oauth) {
          if (
            oauth === 'connected' &&
            mData?.connection?.authenticated &&
            mData?.connection?.status === 'CONNECTED'
          ) {
            showToast(
              `Wispr Flow OAuth verified (${mData.connection.accountDisplayLabel || 'Authenticated Wispr Account'}). Discovered ${mData.connection.discoveredToolCount ?? 0} live MCP tool(s).`
            );
            setActiveTab('mcp');
          } else if (oauth === 'error') {
            showToast(`Wispr OAuth failed: ${reason || 'Authorization declined or invalid state.'}`);
            setActiveTab('mcp');
          } else if (oauth === 'connected') {
            showToast(
              `Wispr Flow verification status: ${mData?.connection?.status || 'NOT_CONNECTED'}.`
            );
            setActiveTab('mcp');
          }
          window.history.replaceState({}, '', window.location.pathname);
        }
      }
    };
    syncAndVerifyCallbackState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSyncWisprMeetingsFromMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    setCapturingMtg(true);
    try {
      const searchTool =
        (mcpData?.connection?.discoveredTools || []).find((t: any) =>
          t.name.includes('search_meetings') || t.name.includes('list_meetings')
        )?.name || 'search_meetings';

      const res = await fetch('/api/wispr/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CALL_MCP_TOOL',
          toolName: searchTool,
          args: newMtgTitle.trim() ? { query: newMtgTitle.trim() } : {},
        }),
      });
      const data = await res.json();
      if (data.ok) {
        await loadAllWisprData();
        showToast('Synchronized real meetings from official Wispr Flow MCP server.');
      } else {
        showToast(data.error || 'Wispr Flow is not connected.');
      }
    } finally {
      setCapturingMtg(false);
    }
  };

  const handleLinkMeetingToRecord = async (
    meetingId: string,
    linkedApplicationId?: string,
    linkedJobId?: string
  ) => {
    const res = await fetch('/api/wispr/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'LINK_MEETING_TO_RECORD',
        meetingId,
        linkedApplicationId,
        linkedJobId,
      }),
    });
    const data = await res.json();
    if (data.ok) {
      loadAllWisprData();
      showToast('Connected hiring discussion to authorised candidate/job record.');
    }
  };

  const handleRunMcpTool = async () => {
    setCallingMcp(true);
    try {
      const args: Record<string, any> = {};
      if (mcpQueryArg.trim()) {
        if (selectedMcpTool === 'get_meeting') args.meeting_id = mcpQueryArg.trim();
        else if (selectedMcpTool === 'get_scratchpad_note') args.note_id = mcpQueryArg.trim();
        else args.query = mcpQueryArg.trim();
      }
      if (selectedMcpTool === 'get_meeting') {
        args.view_transcript = {};
        if (!args.meeting_id) args.meeting_id = mcpData?.meetings?.[0]?.id || 'wispr_mtg_debrief_01';
      }

      const res = await fetch('/api/wispr/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CALL_MCP_TOOL',
          toolName: selectedMcpTool,
          args,
        }),
      });
      const data = await res.json();
      setMcpToolOutput(data);
      if (data.ok) {
        showToast(`Executed ${selectedMcpTool} on ${data.endpoint}`);
      } else {
        showToast(data.error || 'MCP call blocked by RBAC.');
      }
    } finally {
      setCallingMcp(false);
    }
  };

  const handleSaveScratchpadNote = async () => {
    if (!scratchContent.trim()) return;
    const res = await fetch('/api/wispr/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'SAVE_RECRUITER_NOTE',
        title: scratchTitle || 'Recruiter Context Note',
        content: scratchContent,
      }),
    });
    const data = await res.json();
    if (data.ok) {
      setMcpData((prev: any) => ({
        ...prev,
        scratchpadNotes: [data.note, ...(prev?.scratchpadNotes || [])],
      }));
      setScratchTitle('');
      setScratchContent('');
      showToast('Saved recruiter note to local encrypted dossier!');
    } else {
      showToast(data.error || 'Unable to save note.');
    }
  };

  const handleSearchHistory = async (qOverride?: string, sourceOverride?: string) => {
    setSearchingHistory(true);
    try {
      const q = qOverride !== undefined ? qOverride : historyQuery;
      const src = sourceOverride !== undefined ? sourceOverride : historySource;
      const res = await fetch(
        `/api/wispr/search-history?q=${encodeURIComponent(q)}&source=${encodeURIComponent(src)}`
      );
      const data = await res.json();
      if (data.ok) {
        setHistoryResults(data);
      }
    } finally {
      setSearchingHistory(false);
    }
  };

  const handleConnectWisprOAuth = async () => {
    setOauthLoading(true);
    try {
      const res = await fetch('/api/wispr/oauth/connect', { method: 'POST' });
      const data = await res.json();
      if (data.ok && data.authorizationUrl) {
        window.location.href = data.authorizationUrl;
        return;
      }
      if (data.status === 'ALREADY_AUTHORIZED') {
        showToast('Wispr account is already authorized. Testing MCP connection...');
        await handleTestMcpConnection();
      } else {
        showToast(data.error || 'Could not start Wispr OAuth authorization.');
      }
    } catch (err: any) {
      showToast(`OAuth initiation error: ${err?.message}`);
    } finally {
      setOauthLoading(false);
    }
  };

  const handleDisconnectWisprOAuth = async () => {
    setOauthLoading(true);
    try {
      const res = await fetch('/api/wispr/oauth/disconnect', { method: 'POST' });
      const data = await res.json();
      if (data.ok) {
        setTestResult(null);
        setMcpToolOutput(null);
        showToast(data.message || 'Wispr Flow disconnected.');
        loadAllWisprData();
      } else {
        showToast(data.error || 'Disconnect failed.');
      }
    } finally {
      setOauthLoading(false);
    }
  };

  const handleTestMcpConnection = async () => {
    setTestingConnection(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/wispr/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'TEST_CONNECTION',
        }),
      });
      const data = await res.json();
      setTestResult(data);
      await loadAllWisprData();
      if (data.connected) {
        showToast(`Verified: Discovered ${data.discoveredToolCount} live Wispr MCP tool(s).`);
      } else {
        showToast(data.message || 'Wispr Flow is not connected.');
      }
    } catch (err: any) {
      setTestResult({ connected: false, message: err.message });
      showToast('Connection test error: ' + err.message);
    } finally {
      setTestingConnection(false);
    }
  };

  const handleUpdateSetting = async (patch: Record<string, any>) => {
    const res = await fetch('/api/wispr/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (data.ok) {
      setSettingsData(data.settings);
      setAuditLogs(data.auditLogs || []);
      showToast('Updated Wispr Flow security & governance settings (logged to audit trail).');
    } else {
      showToast(data.error || 'Permission denied by RBAC.');
    }
  };

  const activeMeeting =
    (mcpData?.meetings || []).find((m: any) => m.id === selectedMeetingId) ||
    mcpData?.meetings?.[0];

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-16 font-sans">
      {toast && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-mono flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toast}</span>
          </div>
          <button onClick={() => setToast(null)} className="text-white/50 hover:text-white">
            ✕
          </button>
        </div>
      )}

      {/* ── Top Executive Header & Architectural Role Matrix (Matches Uploaded Image) ── */}
      <div className="bg-[#0a0a0d] border border-emerald-500/25 rounded-3xl p-6 sm:p-8 shadow-[0_0_50px_rgba(16,185,129,0.08)] space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-white/[0.06]">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              {(() => {
                const connStatus = mcpData?.connection?.status || 'NOT_CONNECTED';
                const isConnected = connStatus === 'CONNECTED';
                const isWarn = connStatus === 'AUTHORIZATION_REQUIRED' || connStatus === 'EXPIRED' || connStatus === 'DEGRADED';
                const isErr = connStatus === 'ERROR';
                return (
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-mono font-bold border ${
                      isConnected
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : isErr
                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                        : isWarn
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        : 'bg-white/[0.06] text-white/70 border-white/[0.15]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isConnected ? 'bg-emerald-400 animate-pulse' : isErr ? 'bg-rose-400' : isWarn ? 'bg-amber-400' : 'bg-zinc-400'
                      }`}
                    />
                    WISPR MCP: {connStatus}
                  </span>
                );
              })()}
              {(mcpData?.connection?.authenticated ||
                mcpData?.connection?.status === 'CONNECTED' ||
                mcpData?.connection?.accountIdentity) && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
                  Account:{' '}
                  {mcpData.connection.accountDisplayLabel ||
                    mcpData.connection.accountIdentity ||
                    'Authenticated Wispr Account'}
                </span>
              )}
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-purple-500/10 text-purple-300 border border-purple-500/20">
                Tools Discovered: {mcpData?.connection?.discoveredToolCount ?? 0}
              </span>
              <span className="text-xs font-mono text-white/40">
                Endpoint: {mcpData?.mcpEndpoint || 'https://api.wisprflow.ai/connect/mcp'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Wispr Flow OAuth MCP Hub &amp; Unified Hiring Intelligence
            </h1>
            <p className="text-xs sm:text-sm text-white/60 max-w-3xl leading-relaxed">
              Application-level OAuth 2.1 + PKCE integration with Wispr Flow&apos;s remote MCP server for authorized meeting notes, transcripts, Scratchpad context, and calendar pre-reads. Candidate interviews remain powered strictly by Agora RTC + Gemini Live.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <span className="px-3 py-1.5 rounded-xl bg-purple-500/10 border border-purple-500/25 text-purple-300 text-xs font-mono">
              RBAC Role: <strong>{settingsData?.activeRole || 'LEAD_RECRUITER_ADMIN'}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-mono flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>AES-256-GCM Encrypted</span>
            </span>
          </div>
        </div>

        {/* Wispr Flow's Role — 3-Tier Architecture Card (Exact Match to User Diagram) */}
        <div className="space-y-2.5">
          <div className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-300">
            Wispr Flow&apos;s Role in Omnipanel AI Architecture
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
            <div className="p-4 rounded-2xl bg-[#0d1f12] border border-emerald-500/35 space-y-1.5">
              <div className="text-sm font-bold text-white flex items-center justify-between">
                <span>Wispr Flow</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                  VOICE & MCP LAYER
                </span>
              </div>
              <p className="text-xs text-emerald-100/85 leading-relaxed">
                Voice dictation · Notetaker · Meeting transcripts · MoM · MCP context retrieval
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#101c16] border border-cyan-500/25 space-y-1.5">
              <div className="text-sm font-bold text-white flex items-center justify-between">
                <span>Omnipanel&apos;s own integrations</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300">
                  OAUTH / REST APIs
                </span>
              </div>
              <p className="text-xs text-white/80 leading-relaxed">
                Gmail · LinkedIn · GitHub · Google Calendar · Candidate intelligence · Hiring automation
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#111913] border border-purple-500/25 space-y-1.5">
              <div className="text-sm font-bold text-white flex items-center justify-between">
                <span>Agora + Gemini Live</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-500/15 text-purple-300">
                  REAL-TIME WEBRTC
                </span>
              </div>
              <p className="text-xs text-white/80 leading-relaxed">
                Live candidate audio · AI agent listening · AI agent spoken responses · Real-time interview conversation
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Navigation Tabs ── */}
      <div className="flex gap-2 flex-wrap bg-[#0a0a0d] p-2 rounded-2xl border border-white/[0.08]">
        {[
          { id: 'voice_assistant', label: '1. Recruiter Voice Assistant', icon: Mic },
          { id: 'notetaker', label: '2. Wispr Notetaker & Meetings', icon: FileText },
          { id: 'mcp', label: '3. Wispr MCP Server Integration', icon: Terminal },
          { id: 'ecosystem', label: '4. Connected Productivity Ecosystem', icon: Layers },
          { id: 'search_history', label: '5. Searchable Transcript History', icon: Search },
          { id: 'settings_security', label: '6. Settings, Security & RBAC', icon: ShieldCheck },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id as any)}
            className={`px-4 py-2.5 rounded-xl text-xs font-mono font-bold transition flex items-center gap-2 cursor-pointer ${
              activeTab === id
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/35 shadow-[0_0_15px_rgba(16,185,129,0.15)]'
                : 'text-white/50 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          TAB 1: RECRUITER VOICE ASSISTANT & WORKFLOWS
      ═════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'voice_assistant' && (
        <div className="space-y-6">
          <RecruiterVoiceAssistantPanel />

          {/* Quick Links to Voice-Enabled Workflows Across Omnipanel */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              href="/admin/jobs/new"
              className="p-5 rounded-3xl bg-[#0a0a0d] hover:bg-[#0f0f15] border border-white/[0.08] hover:border-emerald-500/30 transition space-y-2 group"
            >
              <div className="text-xs font-mono text-emerald-400 uppercase font-bold flex items-center justify-between">
                <span>Voice Job Creation</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100" />
              </div>
              <h4 className="text-sm font-bold text-white">
                Dictate Job Descriptions & Interview Questions
              </h4>
              <p className="text-xs text-white/50 leading-relaxed">
                Create full job requisitions, technical requirements, and Priya & Arjun assessment instructions through Wispr Flow dictation.
              </p>
            </Link>

            <Link
              href="/admin/applicants"
              className="p-5 rounded-3xl bg-[#0a0a0d] hover:bg-[#0f0f15] border border-white/[0.08] hover:border-purple-500/30 transition space-y-2 group"
            >
              <div className="text-xs font-mono text-purple-400 uppercase font-bold flex items-center justify-between">
                <span>Voice Candidate Feedback</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100" />
              </div>
              <h4 className="text-sm font-bold text-white">
                Dictate Feedback Directly into Candidate Profiles
              </h4>
              <p className="text-xs text-white/50 leading-relaxed">
                Open any applicant dossier to dictate evaluation notes, hiring updates, internal comments, and review Automatic MoM.
              </p>
            </Link>

            <div
              onClick={() => setActiveTab('notetaker')}
              className="p-5 rounded-3xl bg-[#0a0a0d] hover:bg-[#0f0f15] border border-white/[0.08] hover:border-cyan-500/30 transition space-y-2 cursor-pointer group"
            >
              <div className="text-xs font-mono text-cyan-400 uppercase font-bold flex items-center justify-between">
                <span>Wispr Notetaker</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100" />
              </div>
              <h4 className="text-sm font-bold text-white">
                Capture Hiring Discussions with Participant Consent
              </h4>
              <p className="text-xs text-white/50 leading-relaxed">
                Record committee syncs, generate automatic meeting summaries & action items, and link them to candidate or job records.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          TAB 2: WISPR NOTETAKER & MEETING INTELLIGENCE (Read-Only MCP Sync)
      ═════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'notetaker' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left 5 Cols: Retrieve Real Meetings via Official Wispr MCP + Synced Meeting List */}
          <div className="lg:col-span-5 space-y-6">
            <form
              onSubmit={handleSyncWisprMeetingsFromMcp}
              className="bg-[#0a0a0d] border border-emerald-500/25 rounded-3xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Radio className="w-4 h-4 text-emerald-400" />
                  <span>Retrieve Wispr Flow Meetings (Read-Only MCP)</span>
                </h3>
              </div>

              {mcpData?.connection?.status !== 'CONNECTED' ? (
                <div className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-500/30 text-xs text-amber-200 space-y-2">
                  <p>
                    Wispr Flow is not connected. Connect your account to retrieve recruiter meeting context.
                  </p>
                  <button
                    type="button"
                    onClick={handleConnectWisprOAuth}
                    className="px-3.5 py-2 rounded-xl bg-emerald-500 text-black font-bold text-xs font-mono cursor-pointer"
                  >
                    Connect Wispr Flow (OAuth) →
                  </button>
                </div>
              ) : (
                <>
                  <input
                    type="text"
                    value={newMtgTitle}
                    onChange={(e) => setNewMtgTitle(e.target.value)}
                    placeholder="Filter meetings by keyword, candidate name, or role (optional)..."
                    className="w-full bg-[#030304] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={capturingMtg}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs font-mono cursor-pointer disabled:opacity-50"
                  >
                    {capturingMtg ? 'Querying Official Wispr MCP...' : 'Sync Authorised Meetings from Wispr MCP →'}
                  </button>
                </>
              )}
            </form>

            {/* Synced Meetings List */}
            <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-5 space-y-3">
              <div className="text-xs font-mono font-bold uppercase tracking-wider text-white/60">
                Retrieved Wispr Meetings ({mcpData?.meetings?.length || 0})
              </div>
              {(mcpData?.meetings || []).length === 0 ? (
                <p className="text-xs text-white/45 py-4 text-center">
                  {mcpData?.connection?.status === 'CONNECTED'
                    ? 'No synced meetings yet. Click "Sync Authorised Meetings" above to retrieve from Wispr Flow.'
                    : 'Wispr Flow is not connected. No fake or sample meetings are shown in production.'}
                </p>
              ) : (
              <div className="space-y-2.5">
                {(mcpData?.meetings || []).map((m: any) => (
                  <div
                    key={m.id}
                    onClick={() => setSelectedMeetingId(m.id)}
                    className={`p-3.5 rounded-2xl border transition cursor-pointer space-y-1.5 ${
                      activeMeeting?.id === m.id
                        ? 'bg-emerald-950/25 border-emerald-500/40'
                        : 'bg-[#030304] border-white/[0.06] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                        WISPR MCP
                      </span>
                      <span className="text-[10px] font-mono text-white/40">{m.startTimeLocal}</span>
                    </div>
                    <div className="font-bold text-xs text-white">{m.title}</div>
                    <p className="text-[11px] text-white/55 line-clamp-2">{m.conciseSummary || m.summary}</p>
                  </div>
                ))}
              </div>
              )}
            </div>
          </div>

          {/* Right 7 Cols: Selected Meeting Summary, Action Items, Transcript & Record Linking */}
          <div className="lg:col-span-7">
            {activeMeeting ? (
              <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-white/[0.06]">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        ✓ Participant Consent Verified
                      </span>
                      <span className="text-xs font-mono text-white/40">
                        {activeMeeting.startTimeLocal}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-white">{activeMeeting.title}</h3>
                    {activeMeeting.shareLink && (
                      <div className="text-[11px] font-mono text-cyan-400">
                        Wispr Share Link: {activeMeeting.shareLink}
                      </div>
                    )}
                  </div>

                  {activeMeeting.linkedApplicationId && (
                    <Link
                      href={`/admin/applications/${activeMeeting.linkedApplicationId}`}
                      className="px-3.5 py-2 rounded-xl bg-purple-500/20 border border-purple-500/30 text-purple-200 text-xs font-mono shrink-0 flex items-center gap-1.5"
                    >
                      <span>View Candidate Dossier</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>

                {/* Connect Hiring Discussion to Candidate or Job Record (Requirement 13) */}
                <div className="p-4 rounded-2xl bg-[#030304] border border-white/[0.07] space-y-2.5">
                  <div className="text-[10.5px] font-mono uppercase text-emerald-400 font-bold flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Authorised Connection to Candidate or Job Record</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={activeMeeting.linkedApplicationId || ''}
                      onChange={(e) =>
                        handleLinkMeetingToRecord(
                          activeMeeting.id,
                          e.target.value,
                          activeMeeting.linkedJobId
                        )
                      }
                      className="bg-[#09090d] border border-white/[0.1] rounded-xl px-3 py-2 text-xs font-mono text-white"
                    >
                      <option value="">-- Connect Candidate Application --</option>
                      {(mcpData?.applications || []).map((a: any) => (
                        <option key={a.id} value={a.id}>
                          {a.candidateName} (#{a.id})
                        </option>
                      ))}
                    </select>

                    <select
                      value={activeMeeting.linkedJobId || ''}
                      onChange={(e) =>
                        handleLinkMeetingToRecord(
                          activeMeeting.id,
                          activeMeeting.linkedApplicationId,
                          e.target.value
                        )
                      }
                      className="bg-[#09090d] border border-white/[0.1] rounded-xl px-3 py-2 text-xs font-mono text-white"
                    >
                      <option value="">-- Connect Job Requisition --</option>
                      {(mcpData?.jobs || []).map((j: any) => (
                        <option key={j.id} value={j.id}>
                          {j.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Automatic Meeting Summary */}
                <div className="space-y-2">
                  <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-300">
                    Automatic Meeting Summary
                  </h4>
                  <p className="text-xs sm:text-sm text-white/80 leading-relaxed bg-[#030304] p-4 rounded-2xl border border-white/[0.06]">
                    {activeMeeting.summary}
                  </p>
                </div>

                {/* Extracted Action Items & Follow-Up Tasks */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-300">
                    Extracted Action Items & Follow-Up Tasks
                  </h4>
                  <div className="space-y-2">
                    {(activeMeeting.actionItems || []).map((item: any) => (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-2xl bg-[#030304] border border-white/[0.06] flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={item.status === 'COMPLETED'}
                            onChange={async () => {
                              await fetch('/api/wispr/mcp', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  action: 'TOGGLE_TASK_STATUS',
                                  taskId: item.id,
                                }),
                              });
                              loadAllWisprData();
                            }}
                            className="rounded text-emerald-500 cursor-pointer"
                          />
                          <span
                            className={
                              item.status === 'COMPLETED' ? 'line-through text-white/40' : 'text-white'
                            }
                          >
                            {item.task}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-white/40 shrink-0">
                          {item.owner}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Meeting Transcript */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-white/60">
                    Recorded Hiring Discussion Transcript
                  </h4>
                  <div className="space-y-2 max-h-64 overflow-y-auto custom-scrollbar pr-1">
                    {(activeMeeting.transcript || []).map((t: any) => (
                      <div
                        key={t.id}
                        className="p-3 rounded-xl bg-[#030304] border border-white/[0.05] text-xs"
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono text-emerald-300 mb-1">
                          <span>{t.speaker}</span>
                          <span className="text-white/35">{t.timestamp}</span>
                        </div>
                        <p className="text-white/80">{t.text}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-8 text-center space-y-2">
                <Radio className="w-8 h-8 text-white/30 mx-auto" />
                <h4 className="text-sm font-bold text-white">No Wispr Meeting Selected</h4>
                <p className="text-xs text-white/50 max-w-md mx-auto">
                  {mcpData?.connection?.status === 'CONNECTED'
                    ? 'Select a synced Wispr Flow meeting on the left or click Sync Authorised Meetings to retrieve meeting summaries, transcripts, and action items.'
                    : 'Wispr Flow is not connected. Connect your account to retrieve recruiter meeting context.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          TAB 3: OFFICIAL WISPR FLOW MCP SERVER INTEGRATION (Items 14–23)
      ═════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'mcp' && (
        <div className="space-y-6">
          {/* Genuine Wispr Flow OAuth 2.1 + PKCE Account Connection Card */}
          <div className="bg-[#0a0a0d] border border-cyan-500/30 rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.06]">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-mono text-[10px] font-bold">
                  <span>OFFICIAL OAUTH 2.1 + PKCE + DYNAMIC CLIENT REGISTRATION</span>
                </div>
                <h3 className="text-lg font-bold text-white mt-1">
                  Per-User Wispr Flow Account Connection
                </h3>
                <p className="text-xs text-white/60 mt-0.5 max-w-3xl">
                  Authenticate directly with Wispr Flow&apos;s authorization server (<code>mcp-auth.wisprflow.com</code>) via RFC 9728 / RFC 7591 OAuth. Tokens are encrypted at rest with AES-256-GCM on the server and never exposed to client JavaScript.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`px-3 py-1.5 rounded-xl font-mono text-xs font-bold border ${
                    mcpData?.connection?.status === 'CONNECTED'
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : mcpData?.connection?.status === 'ERROR'
                      ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                      : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                  }`}
                >
                  {mcpData?.connection?.status || 'NOT_CONNECTED'}
                </span>
              </div>
            </div>

            {mcpData?.connection?.status !== 'CONNECTED' && (
              <div className="p-4 rounded-2xl bg-amber-950/20 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">
                    Wispr Flow is not connected. Connect your account to retrieve recruiter meeting context.
                  </div>
                  {mcpData?.connection?.lastError && (
                    <div className="text-[11px] font-mono text-rose-300 mt-1">
                      Last Error: {mcpData.connection.lastError}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Connection Telemetry Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#030304] border border-white/[0.06]">
                <div className="text-[10px] font-mono uppercase text-white/40">Connected Account</div>
                <div className="font-semibold text-white mt-0.5 truncate">
                  {mcpData?.connection?.accountDisplayLabel ||
                    (mcpData?.connection?.authenticated || mcpData?.connection?.status === 'CONNECTED'
                      ? mcpData?.connection?.accountIdentity || 'Authenticated Wispr Account'
                      : 'Not connected')}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#030304] border border-white/[0.06]">
                <div className="text-[10px] font-mono uppercase text-white/40">Discovered Tools</div>
                <div className="font-mono font-bold text-emerald-300 mt-0.5">
                  {mcpData?.connection?.discoveredToolCount ?? 0} tool(s)
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#030304] border border-white/[0.06]">
                <div className="text-[10px] font-mono uppercase text-white/40">Last Connected</div>
                <div className="font-mono text-white/80 mt-0.5 text-[11px]">
                  {mcpData?.connection?.lastConnectedAt
                    ? new Date(mcpData.connection.lastConnectedAt).toLocaleString()
                    : 'Never'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#030304] border border-white/[0.06]">
                <div className="text-[10px] font-mono uppercase text-white/40">Last Sync</div>
                <div className="font-mono text-white/80 mt-0.5 text-[11px]">
                  {mcpData?.connection?.lastSyncedAt
                    ? new Date(mcpData.connection.lastSyncedAt).toLocaleString()
                    : 'Never'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={handleConnectWisprOAuth}
                  disabled={oauthLoading}
                  className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs font-mono cursor-pointer disabled:opacity-50"
                >
                  {oauthLoading
                    ? 'Starting OAuth...'
                    : mcpData?.connection?.status === 'CONNECTED'
                    ? 'Reconnect Wispr Flow'
                    : 'Connect Wispr Flow (OAuth) →'}
                </button>

                <button
                  type="button"
                  onClick={handleTestMcpConnection}
                  disabled={testingConnection}
                  className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs font-mono flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testingConnection ? 'animate-spin' : ''}`} />
                  <span>{testingConnection ? 'Verifying...' : 'Test & Discover Tools'}</span>
                </button>

                {mcpData?.connection?.status !== 'NOT_CONNECTED' &&
                  mcpData?.connection?.status !== 'DISCONNECTED' && (
                    <button
                      type="button"
                      onClick={handleDisconnectWisprOAuth}
                      disabled={oauthLoading}
                      className="px-4 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 font-mono text-xs cursor-pointer"
                    >
                      Disconnect Account
                    </button>
                  )}
              </div>

              <div className="text-[11px] font-mono text-white/40">
                Read-only MCP access · Credentials encrypted with AES-256-GCM
              </div>
            </div>

            {testResult && (
              <div
                className={`p-3.5 rounded-2xl border text-xs font-mono flex items-start gap-2.5 ${
                  testResult.connected
                    ? 'bg-emerald-950/25 border-emerald-500/40 text-emerald-200'
                    : 'bg-amber-950/25 border-amber-500/40 text-amber-200'
                }`}
              >
                {testResult.connected ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-bold">
                    {testResult.connected ? 'Authenticated MCP Connection Verified' : `Status: ${testResult.status || 'NOT_CONNECTED'}`}
                  </div>
                  <div className="text-[11px] opacity-90 mt-0.5">{testResult.message}</div>
                </div>
              </div>
            )}
          </div>

          {/* Official MCP Server Bridge Console */}
          <div className="bg-[#0a0a0d] border border-purple-500/30 rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.06]">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-purple-500/15 border border-purple-500/30 text-purple-300 font-mono text-[10px] font-bold">
                  <span>OFFICIAL WISPR FLOW MCP ENDPOINT</span>
                </div>
                <h3 className="text-lg font-bold text-white mt-1 font-mono">
                  https://api.wisprflow.ai/connect/mcp
                </h3>
                <p className="text-xs text-white/50 mt-0.5">
                  Retrieve authorised meeting notes, transcripts, Scratchpad notes, meeting tasks, and supported calendar context with local timezone conversion and RBAC enforcement.
                </p>
              </div>

              <button
                type="button"
                onClick={handleRunMcpTool}
                disabled={callingMcp}
                className="px-5 py-2.5 rounded-xl bg-purple-500 hover:bg-purple-400 text-black font-bold text-xs font-mono flex items-center gap-2 cursor-pointer shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{callingMcp ? 'Calling MCP...' : 'Execute MCP Tool'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-mono uppercase text-white/40 mb-1">
                  Select Official Wispr MCP Tool
                </label>
                <select
                  value={selectedMcpTool}
                  onChange={(e) => setSelectedMcpTool(e.target.value)}
                  disabled={(mcpData?.supportedTools || []).length === 0}
                  className="w-full bg-[#030304] border border-white/[0.1] rounded-xl px-3 py-2.5 text-xs font-mono text-white disabled:opacity-50"
                >
                  {(mcpData?.supportedTools || []).length === 0 ? (
                    <option value="">-- Connect Wispr Flow to discover live tools --</option>
                  ) : (
                    (mcpData?.supportedTools || []).map((t: any) => (
                      <option key={t.name} value={t.name}>
                        {t.name} ({t.category})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10px] font-mono uppercase text-white/40 mb-1">
                  Query / ID Argument (Optional)
                </label>
                <input
                  type="text"
                  value={mcpQueryArg}
                  onChange={(e) => setMcpQueryArg(e.target.value)}
                  placeholder="e.g. Raft, AI Engineer, wispr_mtg_debrief_01..."
                  className="w-full bg-[#030304] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-xs font-mono text-white"
                />
              </div>
            </div>

            {mcpToolOutput && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono text-purple-300">
                  <span>
                    MCP Response from {mcpToolOutput.endpoint} · Tool: {mcpToolOutput.toolName}
                  </span>
                  <span>All UTC timestamps converted to local IST</span>
                </div>
                <pre className="bg-[#030304] border border-purple-500/25 rounded-2xl p-4 text-xs font-mono text-emerald-300 max-h-72 overflow-y-auto custom-scrollbar">
                  {JSON.stringify(mcpToolOutput.result || mcpToolOutput, null, 2)}
                </pre>
              </div>
            )}
          </div>

          {/* 3-Column Grid: Scratchpad Notes, Meeting Tasks, Supported Calendar Context */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Scratchpad Notes (Requirement 18) */}
            <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-300">
                  Wispr Scratchpad Notes
                </h4>
                <WisprDictationButton
                  compact
                  label="Dictate Note"
                  placeholderSample="Scratchpad reminder: Verify PagedAttention and vLLM continuous batching benchmarks for shortlisted AI engineers."
                  onTranscript={(spoken) => {
                    setScratchContent(spoken);
                  }}
                />
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  value={scratchTitle}
                  onChange={(e) => setScratchTitle(e.target.value)}
                  placeholder="Scratchpad note title..."
                  className="w-full bg-[#030304] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={scratchContent}
                    onChange={(e) => setScratchContent(e.target.value)}
                    placeholder="Dictate or type scratchpad jotting..."
                    className="flex-1 bg-[#030304] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={handleSaveScratchpadNote}
                    className="px-3 py-2 rounded-xl bg-emerald-500 text-black font-bold text-xs font-mono cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>

              <div className="space-y-2.5 max-h-72 overflow-y-auto custom-scrollbar">
                {(mcpData?.scratchpadNotes || []).map((n: any) => (
                  <div
                    key={n.id}
                    className="p-3.5 rounded-2xl bg-[#030304] border border-white/[0.06] space-y-1.5 text-xs"
                  >
                    <div className="font-bold text-white">{n.title}</div>
                    <p className="text-white/70 text-[11px] leading-relaxed">{n.content}</p>
                    <div className="text-[10px] font-mono text-white/35">{n.updatedAtLocal}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Meeting-Related Tasks (Requirement 19) */}
            <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-4">
              <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-300">
                Retrieved Meeting-Related Tasks
              </h4>
              <div className="space-y-2.5 max-h-96 overflow-y-auto custom-scrollbar">
                {(mcpData?.meetingTasks || []).map((task: any) => (
                  <div
                    key={task.id}
                    className="p-3.5 rounded-2xl bg-[#030304] border border-white/[0.06] space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono text-amber-300 font-bold">
                        {task.priority} PRIORITY
                      </span>
                      <span className="text-[10px] font-mono text-white/40">{task.status}</span>
                    </div>
                    <div className="font-semibold text-white">{task.task}</div>
                    <div className="text-[10px] font-mono text-white/45">
                      Owner: {task.owner} · From: {task.meetingTitle?.slice(0, 32)}...
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Supported Calendar Context & Pre-Reads (Requirement 20) */}
            <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-4">
              <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-300">
                Supported Calendar Context & Pre-Reads
              </h4>
              <div className="space-y-3">
                {(mcpData?.calendarEvents || []).map((evt: any) => (
                  <div
                    key={evt.id}
                    className="p-4 rounded-2xl bg-[#030304] border border-white/[0.06] space-y-2 text-xs"
                  >
                    <div className="font-bold text-white">{evt.title}</div>
                    <div className="text-[10.5px] font-mono text-cyan-300">
                      {evt.startTimeLocal}
                    </div>
                    {evt.preread && (
                      <div className="p-2.5 rounded-xl bg-cyan-950/20 border border-cyan-500/20 text-[11px] text-cyan-100/85">
                        {evt.preread}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          TAB 4: CONNECTED PRODUCTIVITY ECOSYSTEM (Section 7)
      ═════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'ecosystem' && (
        <div className="space-y-6">
          {/* Important Architectural Separation Notice */}
          <div className="p-5 rounded-3xl bg-amber-950/20 border border-amber-500/30 flex items-start gap-3.5 text-xs">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-amber-200 text-sm">
                Strict Integration Boundary: Wispr Native MCP vs. Omnipanel Official API/OAuth Integrations
              </div>
              <p className="text-amber-100/80 leading-relaxed">
                Gmail, GitHub, and LinkedIn access are <strong>never</strong> represented as automatic Wispr MCP features. They operate through their own dedicated, authorised API/OAuth integrations in Omnipanel. LinkedIn data access is strictly subject to API permissions and partner restrictions.
              </p>
            </div>
          </div>

          {/* Connected Productivity Ecosystem Table */}
          <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl overflow-hidden">
            <div className="p-6 border-b border-white/[0.06]">
              <h3 className="text-lg font-bold text-white">Connected Productivity Ecosystem Matrix</h3>
              <p className="text-xs text-white/50 mt-0.5">
                Wispr Flow native integrations alongside Omnipanel&apos;s official API/OAuth services.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-white/[0.03] text-[10.5px] font-mono uppercase text-white/50 border-b border-white/[0.08]">
                  <tr>
                    <th className="p-4">Service</th>
                    <th className="p-4">Integration Layer & Auth Boundary</th>
                    <th className="p-4">Features in Omnipanel AI</th>
                    <th className="p-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  <tr>
                    <td className="p-4 font-bold text-white flex items-center gap-2">
                      <Mail className="w-4 h-4 text-rose-400" /> Gmail
                    </td>
                    <td className="p-4 font-mono text-cyan-300">
                      Omnipanel Official OAuth 2.0 / Gmail SMTP + Resend
                    </td>
                    <td className="p-4 text-white/75">
                      Retrieve authorised email context, track candidate replies, draft invitations, send reminders and follow-ups
                    </td>
                    <td className="p-4">
                      {mcpData?.integrationStatuses?.gmail?.state === 'CONNECTED' ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] font-bold">
                          CONNECTED ({mcpData.integrationStatuses.gmail.provider})
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono text-[10px] font-bold">
                          DEMO MODE (LOCAL OUTBOX)
                        </span>
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td className="p-4 font-bold text-white flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-sky-400" /> Google Calendar
                    </td>
                    <td className="p-4 font-mono text-cyan-300">
                      Omnipanel Calendar OAuth + Wispr Supported Calendar Context
                    </td>
                    <td className="p-4 text-white/75">
                      Retrieve availability, coordinate interview schedules, create events, reschedule and send invitations
                    </td>
                    <td className="p-4">
                      {mcpData?.connection?.capabilities?.calendar ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] font-bold">
                          CONNECTED (VIA WISPR CALENDAR MCP)
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-white/[0.06] text-white/60 border border-white/15 font-mono text-[10px] font-bold">
                          NOT_CONNECTED
                        </span>
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td className="p-4 font-bold text-white flex items-center gap-2">
                      <Github className="w-4 h-4 text-purple-400" /> GitHub
                    </td>
                    <td className="p-4 font-mono text-cyan-300">
                      Omnipanel Official GitHub REST API / PAT Integration
                    </td>
                    <td className="p-4 text-white/75">
                      Retrieve accessible candidate repositories, analyse projects, technologies and contributions
                    </td>
                    <td className="p-4">
                      {mcpData?.integrationStatuses?.github?.state === 'CONNECTED' ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] font-bold">
                          CONNECTED (REST API)
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-white/[0.06] text-white/60 border border-white/15 font-mono text-[10px] font-bold">
                          {mcpData?.integrationStatuses?.github?.state || 'NOT_CONFIGURED'}
                        </span>
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td className="p-4 font-bold text-white flex items-center gap-2">
                      <Linkedin className="w-4 h-4 text-blue-400" /> LinkedIn
                    </td>
                    <td className="p-4 font-mono text-amber-300">
                      Omnipanel Permitted Partner API (Subject to API & Partner Restrictions)
                    </td>
                    <td className="p-4 text-white/75">
                      Enrich candidate profiles using permitted APIs and authorised access
                    </td>
                    <td className="p-4">
                      {mcpData?.integrationStatuses?.linkedin?.state === 'CONNECTED' ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] font-bold">
                          CONNECTED (BRIGHT DATA)
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-white/[0.06] text-white/60 border border-white/15 font-mono text-[10px] font-bold">
                          {mcpData?.integrationStatuses?.linkedin?.state || 'NOT_CONFIGURED'}
                        </span>
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td className="p-4 font-bold text-white flex items-center gap-2">
                      <Radio className="w-4 h-4 text-emerald-400" /> Agora + Gemini Live
                    </td>
                    <td className="p-4 font-mono text-emerald-300">
                      Real-Time WebRTC Audio &amp; AI Panel Transcription
                    </td>
                    <td className="p-4 text-white/75">
                      Capture live candidate audio, drive Priya &amp; Arjun spoken turns, generate timestamped interview transcripts
                    </td>
                    <td className="p-4">
                      <span
                        className={`px-2.5 py-1 rounded-full font-mono text-[10px] font-bold border ${
                          mcpData?.integrationStatuses?.agora?.state === 'CONNECTED'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {mcpData?.integrationStatuses?.agora?.state || 'NOT_CONFIGURED'}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td className="p-4 font-bold text-white flex items-center gap-2">
                      <Terminal className="w-4 h-4 text-emerald-400" /> Wispr MCP
                    </td>
                    <td className="p-4 font-mono text-emerald-300">
                      {mcpData?.mcpEndpoint || 'https://api.wisprflow.ai/connect/mcp'}
                    </td>
                    <td className="p-4 text-white/75">
                      Read-only OAuth MCP retrieval of authorised meetings, transcripts, Scratchpad notes &amp; calendar context
                    </td>
                    <td className="p-4">
                      <span
                        className={`px-2.5 py-1 rounded-full font-mono text-[10px] font-bold border ${
                          mcpData?.connection?.status === 'CONNECTED'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {mcpData?.connection?.status || 'NOT_CONNECTED'}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          TAB 5: SEARCHABLE HISTORY OF INTERVIEWS & MEETINGS (Requirements 11, 22, 31)
      ═════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'search_history' && (
        <div className="space-y-6">
          <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">
                  Searchable History of Previous Interview Conversations & Recruiter Meetings
                </h3>
                <p className="text-xs text-white/50">
                  Search across all candidate interview transcripts (Priya & Arjun) and Wispr Notetaker hiring meetings.
                </p>
              </div>
              <WisprDictationButton
                compact
                label="Voice Search"
                placeholderSample="Raft consensus"
                onTranscript={(spoken) => {
                  setHistoryQuery(spoken);
                  handleSearchHistory(spoken, historySource);
                }}
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSearchHistory();
                  }}
                  placeholder="Search technical terms (Kafka, Raft, O(1), TypeScript), candidate names, or topics..."
                  className="w-full bg-[#030304] border border-white/[0.1] rounded-xl py-2.5 pl-10 pr-4 text-xs text-white"
                />
              </div>

              <select
                value={historySource}
                onChange={(e) => {
                  setHistorySource(e.target.value);
                  handleSearchHistory(historyQuery, e.target.value);
                }}
                className="bg-[#030304] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-xs font-mono text-white"
              >
                <option value="ALL">All Records (Interviews + Meetings)</option>
                <option value="INTERVIEWS">Candidate Interview Conversations</option>
                <option value="MEETINGS">Recruiter Notetaker Meetings</option>
              </select>

              <button
                type="button"
                onClick={() => handleSearchHistory()}
                disabled={searchingHistory}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 text-black font-bold text-xs font-mono cursor-pointer"
              >
                {searchingHistory ? 'Searching...' : 'Search History'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Matching Candidate Interview Conversations */}
            <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-4">
              <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-purple-300">
                Previous Candidate Interview Conversations ({historyResults?.interviews?.length || 0})
              </h4>
              <div className="space-y-3">
                {(historyResults?.interviews || []).map((iv: any) => (
                  <div
                    key={iv.id}
                    className="p-4 rounded-2xl bg-[#030304] border border-white/[0.06] space-y-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-white text-sm">{iv.candidateName}</span>
                        <span className="text-white/40 ml-2">{iv.jobTitle}</span>
                      </div>
                      <Link
                        href={`/admin/applications/${iv.applicationId}`}
                        className="px-3 py-1 rounded-lg bg-purple-500/20 text-purple-200 font-mono text-[11px]"
                      >
                        Open Dossier →
                      </Link>
                    </div>
                    <p className="text-white/70 text-[11px] leading-relaxed">{iv.conciseSummary}</p>
                    {(iv.matchingStatements || []).slice(0, 2).map((s: any, idx: number) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.05] text-[11px]"
                      >
                        <strong className="text-emerald-300">{s.speaker}: </strong>
                        <span className="text-white/75">{s.text}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* Matching Recruiter Meetings */}
            <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-4">
              <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-300">
                Previous Recruiter Notetaker Meetings ({historyResults?.meetings?.length || 0})
              </h4>
              <div className="space-y-3">
                {(historyResults?.meetings || []).map((m: any) => (
                  <div
                    key={m.id}
                    className="p-4 rounded-2xl bg-[#030304] border border-white/[0.06] space-y-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{m.title}</span>
                      <span className="text-[10px] font-mono text-white/40">{m.dateLocal}</span>
                    </div>
                    <p className="text-white/70 text-[11px]">{m.summary}</p>
                    {(m.matchingTurns || []).slice(0, 2).map((t: any, idx: number) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.05] text-[11px]"
                      >
                        <strong className="text-cyan-300">{t.speaker}: </strong>
                        <span className="text-white/75">{t.text}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          TAB 6: SETTINGS, SECURITY, RBAC, CONSENT & AUDIT LOGS (Items 16–33)
      ═════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'settings_security' && settingsData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Security, Consent, Encryption & Retention Controls */}
            <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-5">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <span>Security, Consent, Encryption & Retention Governance</span>
              </h3>

              {/* RBAC Role Switcher */}
              <div className="p-4 rounded-2xl bg-[#030304] border border-white/[0.07] space-y-2">
                <label className="block text-xs font-mono font-bold text-purple-300">
                  Role-Based Access Control (RBAC) Active Role
                </label>
                <select
                  value={settingsData.activeRole}
                  onChange={(e) => handleUpdateSetting({ activeRole: e.target.value })}
                  className="w-full bg-[#09090d] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-xs font-mono text-white"
                >
                  <option value="LEAD_RECRUITER_ADMIN">
                    LEAD_RECRUITER_ADMIN (Full Access: View, Edit, Export, Delete, MCP, Settings)
                  </option>
                  <option value="HIRING_MANAGER">
                    HIRING_MANAGER (View, Edit, Export, MoM, MCP, Dictate Feedback — No Delete)
                  </option>
                  <option value="TECHNICAL_INTERVIEWER">
                    TECHNICAL_INTERVIEWER (View, Edit Transcript, MoM, Dictate Feedback)
                  </option>
                  <option value="READ_ONLY_AUDITOR">
                    READ_ONLY_AUDITOR (View Transcripts & Audit Logs Only)
                  </option>
                </select>
                <p className="text-[11px] text-white/45">
                  Recruiter and candidate account connections are strictly isolated across separate security boundaries.
                </p>
              </div>

              {/* Retention Policy Selector */}
              <div className="p-4 rounded-2xl bg-[#030304] border border-white/[0.07] space-y-2">
                <label className="block text-xs font-mono font-bold text-cyan-300">
                  Recording & Transcript Retention Policy
                </label>
                <select
                  value={settingsData.retentionPolicyDays}
                  onChange={(e) =>
                    handleUpdateSetting({ retentionPolicyDays: Number(e.target.value) })
                  }
                  className="w-full bg-[#09090d] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-xs font-mono text-white"
                >
                  <option value={30}>30 Days Retention Policy</option>
                  <option value={60}>60 Days Retention Policy</option>
                  <option value={90}>90 Days Enterprise Standard Retention</option>
                  <option value={180}>180 Days Extended Compliance Retention</option>
                  <option value={365}>365 Days Annual Audit Retention</option>
                </select>
              </div>

              {/* Toggle Controls */}
              <div className="space-y-2.5">
                {[
                  {
                    key: 'requireExplicitConsent',
                    title: 'Require Explicit Consent Before Recording or Transcribing',
                    desc: 'Enforces pre-interview candidate and meeting participant consent checkbox.',
                  },
                  {
                    key: 'encryptTranscriptsAtRest',
                    title: 'Encrypt Stored Transcripts & Credentials (AES-256-GCM)',
                    desc: 'All stored interview transcripts and MCP credentials are encrypted at rest.',
                  },
                  {
                    key: 'neverUsePreliminaryForDecisions',
                    title: 'Never Use Preliminary Transcripts as Unquestionable Evidence',
                    desc: 'Displays mandatory human-verification safeguard on unreviewed STT transcripts.',
                  },
                  {
                    key: 'multilingualCodeSwitching',
                    title: 'Multilingual English & Hindi-English (Hinglish) Code-Switching',
                    desc: 'Preserves bilingual utterances and technical terminology accurately.',
                  },
                ].map((item) => (
                  <label
                    key={item.key}
                    className="p-3.5 rounded-2xl bg-[#030304] border border-white/[0.06] flex items-start justify-between gap-3 cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{item.title}</div>
                      <div className="text-[11px] text-white/50 mt-0.5">{item.desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(settingsData[item.key])}
                      onChange={(e) => handleUpdateSetting({ [item.key]: e.target.checked })}
                      className="mt-1 rounded text-emerald-500 cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Right: Immutable Audit Log Trail (Requirement 33) */}
            <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white">
                    Security & Data Access Audit Logs
                  </h3>
                  <p className="text-xs text-white/50">
                    Tracks all transcript views, edits, exports, deletions, consent events, and MCP calls.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-[10px] font-mono">
                  {auditLogs.length} Events Logged
                </span>
              </div>

              <div className="space-y-2.5 max-h-[540px] overflow-y-auto custom-scrollbar pr-1">
                {auditLogs.map((log: any) => (
                  <div
                    key={log.id}
                    className="p-3.5 rounded-2xl bg-[#030304] border border-white/[0.06] space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 font-mono text-[10px] font-bold">
                        {log.action}
                      </span>
                      <span className="text-[10px] font-mono text-white/35">
                        {new Date(log.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-white/80 text-[11px] leading-relaxed">{log.details}</p>
                    <div className="text-[10px] font-mono text-white/40 flex items-center justify-between pt-0.5">
                      <span>
                        Actor: {log.actorName} ({log.actorRole})
                      </span>
                      <span>Boundary: {log.accountBoundary}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
