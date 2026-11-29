"use client";

import React, { useState, useEffect } from 'react';
import {
  Mic,
  Sparkles,
  FileText,
  Brain,
  CheckCircle2,
  AlertTriangle,
  Download,
  Trash2,
  Edit3,
  Check,
  Clock,
  ShieldCheck,
  Lock,
  Layers,
  Code2,
  Server,
  Cpu,
  MessageSquare,
  Mail,
  Send,
  Wand2,
  Search,
  HelpCircle,
  ArrowRight,
  Copy,
} from 'lucide-react';
import WisprDictationButton from '@/components/wispr/WisprDictationButton';
import RecruiterVoiceAssistantPanel from '@/components/wispr/RecruiterVoiceAssistantPanel';

interface WisprFlowTabProps {
  application: any;
  candidate: any;
  job: any;
  interview: any;
}

export default function WisprFlowTab({
  application,
  candidate,
  job,
  interview,
}: WisprFlowTabProps) {
  const [subTab, setSubTab] = useState<
    'transcript' | 'mom' | 'intelligence' | 'voice_notes' | 'communication'
  >('mom');
  const [loading, setLoading] = useState(true);
  const [wisprData, setWisprData] = useState<any>(null);
  const [momMode, setMomMode] = useState<'concise' | 'detailed'>('concise');

  // Transcript review & search state
  const [transcriptSearch, setTranscriptSearch] = useState('');
  const [editingStmtId, setEditingStmtId] = useState<string | null>(null);
  const [editStmtText, setEditStmtText] = useState('');
  const [refining, setRefining] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  // Voice Note state
  const [noteCategory, setNoteCategory] = useState<string>('CANDIDATE_FEEDBACK');
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Email Draft state
  const [selectedDraftIdx, setSelectedDraftIdx] = useState(0);
  const [customDraftBody, setCustomDraftBody] = useState('');
  const [copiedEmail, setCopiedEmail] = useState(false);

  const targetId = interview?.id || application?.id || 'demo-interview-test';

  const showToast = (msg: string) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(null), 4000);
  };

  const fetchWisprDossier = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/wispr/interview/${targetId}`);
      const data = await res.json();
      if (data.ok) {
        setWisprData(data);
        if (data.communicationIntelligence?.contextualEmailDrafts?.[0]?.body) {
          setCustomDraftBody(data.communicationIntelligence.contextualEmailDrafts[0].body);
        }
      }
    } catch (e) {
      console.error('Failed to load Wispr dossier:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWisprDossier();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetId]);

  const handleRefineTranscriptAndMoM = async () => {
    setRefining(true);
    try {
      const res = await fetch(`/api/wispr/interview/${targetId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'GENERATE_FINAL_REFINED_TRANSCRIPT',
          candidateName: candidate?.name,
          jobTitle: job?.title,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        setWisprData((prev: any) => ({
          ...prev,
          isRefined: true,
          statements: data.statements,
          mom: data.mom,
          intelligence: data.intelligence,
        }));
        showToast('Final refined transcript, Automatic MoM, and Topic-Wise Interview Intelligence generated!');
      } else {
        showToast(data.error || 'Could not refine transcript.');
      }
    } finally {
      setRefining(false);
    }
  };

  const handleSaveStatementEdit = async (statementId: string) => {
    try {
      const res = await fetch(`/api/wispr/interview/${targetId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'REVIEW_EDIT_STATEMENT',
          statementId,
          updatedText: editStmtText,
          reviewerName: 'Madhav Gairola',
        }),
      });
      const data = await res.json();
      if (data.ok) {
        setWisprData((prev: any) => ({
          ...prev,
          statements: data.statements,
        }));
        setEditingStmtId(null);
        showToast('Transcript statement corrected and marked as human-verified.');
      } else {
        showToast(data.error || 'Permission denied.');
      }
    } catch (e: any) {
      showToast(e.message);
    }
  };

  const handleExportDossier = async (format: 'MARKDOWN' | 'JSON') => {
    try {
      const res = await fetch(`/api/wispr/interview/${targetId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'EXPORT_TRANSCRIPT_OR_MOM',
          format,
        }),
      });
      const check = await res.json();
      if (!check.ok) {
        showToast(check.error || 'Export restricted by RBAC.');
        return;
      }

      const mom = wisprData?.mom;
      const statements = wisprData?.statements || [];
      let content = '';
      let mime = 'text/markdown';
      let ext = 'md';

      if (format === 'JSON') {
        content = JSON.stringify(
          {
            candidate: candidate?.name,
            jobTitle: job?.title,
            exportedAt: new Date().toISOString(),
            isRefined: wisprData?.isRefined,
            mom,
            intelligence: wisprData?.intelligence,
            statements,
          },
          null,
          2
        );
        mime = 'application/json';
        ext = 'json';
      } else {
        content = [
          `# Wispr Flow Interview Transcript & Minutes of Meeting (MoM)`,
          `**Candidate:** ${candidate?.name || 'Candidate'} (${candidate?.email || ''})`,
          `**Role:** ${job?.title || 'Engineering Position'}`,
          `**Transcript Status:** ${wisprData?.isRefined ? 'Final Refined & Verified' : 'Preliminary Speech-to-Text'}`,
          `**Encryption:** AES-256-GCM At-Rest`,
          ``,
          `## 1. Concise Summary`,
          mom?.conciseSummary || '',
          ``,
          `## 2. Detailed Summary`,
          mom?.detailedSummary || '',
          ``,
          `## 3. Questions Asked by Priya Sharma (Lead Interviewer)`,
          ...(mom?.priyaQuestions || []).map(
            (q: any) => `- **[${q.timestamp}] Priya:** ${q.question}\n  - *Candidate Answer Summary:* ${q.candidateAnswerSummary}`
          ),
          ``,
          `## 4. Questions Asked by Arjun Mehta (Technical Challenger)`,
          ...(mom?.arjunQuestions || []).map(
            (q: any) => `- **[${q.timestamp}] Arjun:** ${q.question}\n  - *Candidate Answer Summary:* ${q.candidateAnswerSummary}`
          ),
          ``,
          `## 5. Action Items & Follow-Ups`,
          ...(mom?.actionItemsAndFollowUps || []).map(
            (a: any) => `- [${a.status === 'COMPLETED' ? 'x' : ' '}] ${a.task} (Owner: ${a.owner}, Priority: ${a.priority})`
          ),
          ``,
          `## 6. Timestamped Transcript`,
          ...statements.map(
            (s: any) => `[${s.displayTime}] **${s.speaker}** (${s.language}): ${s.text}`
          ),
        ].join('\n');
      }

      const blob = new Blob([content], { type: `${mime};charset=utf-8` });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `wispr-flow-${(candidate?.name || 'candidate').replace(/\s+/g, '_')}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(`Exported authorised ${format} transcript & MoM (logged to security audit trail).`);
    } catch (e: any) {
      showToast('Export failed: ' + e.message);
    }
  };

  const handleDeleteTranscript = async () => {
    try {
      const res = await fetch(`/api/wispr/interview/${targetId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.ok) {
        setWisprData((prev: any) => ({
          ...prev,
          statements: [],
          mom: null,
          intelligence: null,
        }));
        showToast(data.message || 'Deleted transcript per retention policy.');
      } else {
        showToast(data.error || 'Delete denied by RBAC.');
      }
    } catch (e: any) {
      showToast('Delete error: ' + e.message);
    }
  };

  const handleSaveRecruiterVoiceNote = async () => {
    if (!noteText.trim()) return;
    setSavingNote(true);
    try {
      const res = await fetch('/api/wispr/voice-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_DICTATED_NOTE',
          applicationId: application.id,
          candidateId: candidate?.id,
          category: noteCategory,
          text: noteText,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        setWisprData((prev: any) => ({
          ...prev,
          recruiterNotes: data.allNotesForApplication,
        }));
        setNoteText('');
        showToast('Voice-dictated note saved directly to candidate profile!');
      } else {
        showToast(data.error || 'Could not save note.');
      }
    } finally {
      setSavingNote(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-12 text-center space-y-3">
        <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs font-mono text-white/50">
          Loading Wispr Flow Transcription, Automatic MoM & Interview Intelligence...
        </p>
      </div>
    );
  }

  const statements = wisprData?.statements || [];
  const mom = wisprData?.mom;
  const intel = wisprData?.intelligence;
  const comm = wisprData?.communicationIntelligence;
  const recruiterNotes = wisprData?.recruiterNotes || [];

  const filteredStatements = statements.filter((s: any) => {
    if (!transcriptSearch.trim()) return true;
    const q = transcriptSearch.toLowerCase();
    return (
      s.text.toLowerCase().includes(q) ||
      s.speaker.toLowerCase().includes(q) ||
      (s.topic || '').toLowerCase().includes(q) ||
      (s.technicalTerms || []).some((t: string) => t.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Status Toast */}
      {statusToast && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-mono flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{statusToast}</span>
          </div>
          <button onClick={() => setStatusToast(null)} className="text-white/50 hover:text-white">
            ✕
          </button>
        </div>
      )}

      {/* ── Architectural Separation & Governance Banner (Matches User Diagram + Requirement 31 & 32) ── */}
      <div className="bg-[#0a0a0d] border border-emerald-500/25 rounded-3xl p-5 sm:p-6 shadow-[0_0_35px_rgba(16,185,129,0.08)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/[0.06]">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-mono text-[10px] font-bold">
              <Sparkles className="w-3 h-3" />
              <span>WISPR FLOW DEEP INTEGRATION · VOICE, TRANSCRIPTION, MOM & MCP LAYER</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-white">
              Wispr Flow Interview Intelligence & Voice Productivity Hub
            </h2>
            <p className="text-xs text-white/50">
              Candidate: <strong className="text-white">{candidate?.name}</strong> · Role:{' '}
              <strong className="text-white">{job?.title}</strong>
            </p>
          </div>

          {/* Action Toolbar: Refine, Export, Delete */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={handleRefineTranscriptAndMoM}
              disabled={refining}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs font-mono transition flex items-center gap-1.5 cursor-pointer shadow-[0_0_20px_rgba(16,185,129,0.25)]"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>{refining ? 'Refining...' : 'Refine Transcript & MoM'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleExportDossier('MARKDOWN')}
              className="px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-white text-xs font-mono transition flex items-center gap-1.5 cursor-pointer"
              title="Authorised Markdown Export"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>Export .MD</span>
            </button>

            <button
              type="button"
              onClick={() => handleExportDossier('JSON')}
              className="px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-white text-xs font-mono transition flex items-center gap-1.5 cursor-pointer"
              title="Authorised JSON Export"
            >
              <Download className="w-3.5 h-3.5 text-purple-400" />
              <span>Export .JSON</span>
            </button>

            <button
              type="button"
              onClick={handleDeleteTranscript}
              className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 transition cursor-pointer"
              title="Delete Recording & Transcript per Retention Policy"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 3-Layer Architectural Role Separation Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-2xl bg-emerald-950/25 border border-emerald-500/30 space-y-1">
            <div className="font-mono font-bold text-emerald-300 text-[11px] uppercase">
              1. Wispr Flow
            </div>
            <p className="text-white/75 text-[11px]">
              Voice dictation · Notetaker · Meeting transcripts · MoM · MCP context retrieval
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-cyan-950/20 border border-cyan-500/25 space-y-1">
            <div className="font-mono font-bold text-cyan-300 text-[11px] uppercase">
              2. Omnipanel&apos;s Own Integrations
            </div>
            <p className="text-white/75 text-[11px]">
              Gmail · LinkedIn · GitHub · Google Calendar · Candidate intelligence · Rubric scoring
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-purple-950/20 border border-purple-500/25 space-y-1">
            <div className="font-mono font-bold text-purple-300 text-[11px] uppercase">
              3. Agora + Gemini Live
            </div>
            <p className="text-white/75 text-[11px]">
              Live candidate audio · AI agent listening (Priya & Arjun) · Real-time conversation
            </p>
          </div>
        </div>

        {/* Security, Consent & Preliminary Safeguard Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-mono">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Consent Verified ({wisprData?.consent?.languageMode || 'EN + Hinglish'})
            </span>
            <span className="px-2.5 py-1 rounded-full bg-purple-500/10 border border-purple-500/25 text-purple-300 flex items-center gap-1">
              <Lock className="w-3.5 h-3.5" />
              AES-256-GCM Encrypted At Rest
            </span>
            <span
              className={`px-2.5 py-1 rounded-full border flex items-center gap-1 ${
                wisprData?.isRefined
                  ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              }`}
            >
              {wisprData?.isRefined
                ? '✓ Final Refined Transcript'
                : '⚠️ Contains Preliminary STT — Review Before Final Decision'}
            </span>
          </div>
          <span className="text-white/40">
            Wispr = Transcription & Intelligence | Omnipanel = Rubric Scoring
          </span>
        </div>
      </div>

      {/* ── Sub-Navigation Pills ── */}
      <div className="flex gap-2 flex-wrap bg-[#0a0a0d] p-2 rounded-2xl border border-white/[0.08]">
        {[
          { id: 'mom', label: 'Automatic Minutes of Meeting (MoM)', icon: FileText },
          { id: 'intelligence', label: 'Topic-Wise Interview Intelligence', icon: Brain },
          { id: 'transcript', label: `Transcript & Review (${statements.length})`, icon: Mic },
          { id: 'voice_notes', label: `Recruiter Voice Dictation (${recruiterNotes.length})`, icon: Sparkles },
          { id: 'communication', label: 'Communication Intelligence', icon: Mail },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id as any)}
            className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition flex items-center gap-2 cursor-pointer ${
              subTab === id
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
          SUB-TAB 1: AUTOMATIC MINUTES OF MEETING (MoM) (Requirements 12–21)
      ═════════════════════════════════════════════════════════════════════════ */}
      {subTab === 'mom' && (
        <div className="space-y-6">
          {!mom ? (
            <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-10 text-center space-y-4">
              <FileText className="w-10 h-10 text-emerald-400 mx-auto" />
              <h3 className="text-lg font-bold text-white">Generate Automatic Minutes of Meeting (MoM)</h3>
              <p className="text-xs text-white/50 max-w-md mx-auto">
                Click below to synthesize the interview summary, Priya & Arjun questions, candidate answer summaries, technical concepts, decisions, and action items.
              </p>
              <button
                type="button"
                onClick={handleRefineTranscriptAndMoM}
                className="px-6 py-3 rounded-full bg-emerald-500 text-black font-bold text-xs cursor-pointer"
              >
                Generate Automatic MoM Now →
              </button>
            </div>
          ) : (
            <>
              {/* Summary Card with Concise vs Detailed Toggle (Requirement 14 & 20) */}
              <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.06]">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 font-bold">
                      AUTOMATICALLY SAVED AGAINST APPLICATION #{application.id} & INTERVIEW #{interview?.id || 'SESSION'}
                    </span>
                    <h3 className="text-lg font-bold text-white mt-0.5">
                      Executive Interview Minutes of Meeting (MoM)
                    </h3>
                  </div>

                  {/* Concise vs Detailed Toggle */}
                  <div className="inline-flex bg-[#030304] p-1 rounded-xl border border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setMomMode('concise')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-mono transition cursor-pointer ${
                        momMode === 'concise'
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/30 font-bold'
                          : 'text-white/50 hover:text-white'
                      }`}
                    >
                      Concise Summary
                    </button>
                    <button
                      type="button"
                      onClick={() => setMomMode('detailed')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-mono transition cursor-pointer ${
                        momMode === 'detailed'
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/30 font-bold'
                          : 'text-white/50 hover:text-white'
                      }`}
                    >
                      Detailed Summary
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#030304] border border-white/[0.06] space-y-3">
                  <div className="text-xs text-white/80 leading-relaxed">
                    <strong className="text-emerald-300 font-mono uppercase text-[10px] block mb-1">
                      Entire Interview Overview:
                    </strong>
                    {mom.entireInterviewSummary}
                  </div>
                  <div className="border-t border-white/[0.06] pt-3">
                    <strong className="text-purple-300 font-mono uppercase text-[10px] block mb-1.5">
                      {momMode === 'concise' ? 'Concise Executive Version:' : 'Detailed Multi-Round Breakdown:'}
                    </strong>
                    <pre className="text-xs font-mono text-white/80 whitespace-pre-wrap leading-relaxed">
                      {momMode === 'concise' ? mom.conciseSummary : mom.detailedSummary}
                    </pre>
                  </div>
                </div>
              </div>

              {/* Important Questions Asked by Priya & Arjun + Candidate Answer Summaries (Requirements 15 & 16) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Priya Sharma Questions */}
                <div className="bg-[#0a0a0d] border border-purple-500/25 rounded-3xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-purple-300 flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-purple-400" />
                      Questions Asked by Priya Sharma (Lead)
                    </h4>
                    <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/25">
                      {mom.priyaQuestions?.length || 0} Extracted
                    </span>
                  </div>
                  <div className="space-y-3">
                    {(mom.priyaQuestions || []).map((q: any, i: number) => (
                      <div
                        key={q.id || i}
                        className="p-4 rounded-2xl bg-[#030304] border border-white/[0.06] space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-white/40">
                          <span className="text-purple-300 font-bold">{q.round}</span>
                          <span>{q.timestamp}</span>
                        </div>
                        <p className="font-semibold text-white leading-snug">&ldquo;{q.question}&rdquo;</p>
                        <div className="p-2.5 rounded-xl bg-purple-950/20 border border-purple-500/20 text-purple-100/90 text-[11px]">
                          <strong className="text-purple-300 font-mono">Candidate Answer Summary: </strong>
                          {q.candidateAnswerSummary}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Arjun Mehta Questions */}
                <div className="bg-[#0a0a0d] border border-cyan-500/25 rounded-3xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-2">
                      <Cpu className="w-4 h-4 text-cyan-400" />
                      Questions Asked by Arjun Mehta (Challenger)
                    </h4>
                    <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/25">
                      {mom.arjunQuestions?.length || 0} Extracted
                    </span>
                  </div>
                  <div className="space-y-3">
                    {(mom.arjunQuestions || []).map((q: any, i: number) => (
                      <div
                        key={q.id || i}
                        className="p-4 rounded-2xl bg-[#030304] border border-white/[0.06] space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-white/40">
                          <span className="text-cyan-300 font-bold">{q.round}</span>
                          <span>{q.timestamp}</span>
                        </div>
                        <p className="font-semibold text-white leading-snug">&ldquo;{q.question}&rdquo;</p>
                        <div className="p-2.5 rounded-xl bg-cyan-950/20 border border-cyan-500/20 text-cyan-100/90 text-[11px]">
                          <strong className="text-cyan-300 font-mono">Candidate Answer Summary: </strong>
                          {q.candidateAnswerSummary}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Important Technical Concepts Discussed (Requirement 17) */}
              <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-4">
                <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-2">
                  <Code2 className="w-4 h-4" />
                  Important Technical Concepts & Vocabulary Discussed
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(mom.technicalConceptsDiscussed || []).map((tc: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-2xl bg-[#030304] border border-white/[0.07] space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white">{tc.concept}</span>
                        <span
                          className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                            tc.depthDemonstrated === 'DEEP'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : tc.depthDemonstrated === 'WORKING'
                              ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                              : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          }`}
                        >
                          {tc.depthDemonstrated}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-white/40">
                        Category: {tc.category} · Speaker: {tc.mentionedBy}
                      </div>
                      <p className="text-[11px] text-white/65 line-clamp-2 italic">&ldquo;{tc.context}&rdquo;</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Key Decisions & Action Items (Requirements 18 & 19) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-3">
                  <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-white/80 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    Key Decisions & Discussion Points
                  </h4>
                  <ul className="space-y-2 text-xs text-white/80">
                    {(mom.keyDecisionsAndDiscussionPoints || []).map((pt: string, i: number) => (
                      <li
                        key={i}
                        className="p-3 rounded-xl bg-[#030304] border border-white/[0.06] flex items-start gap-2.5"
                      >
                        <span className="text-emerald-400 font-bold">•</span>
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-3">
                  <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-300 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-400" />
                    Generated Action Items & Follow-Up Topics
                  </h4>
                  <div className="space-y-2.5">
                    {(mom.actionItemsAndFollowUps || []).map((act: any) => (
                      <div
                        key={act.id}
                        className="p-3.5 rounded-xl bg-[#030304] border border-white/[0.06] flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="font-semibold text-white">{act.task}</div>
                          <div className="text-[10px] font-mono text-white/40">
                            Owner: {act.owner} · Topic: {act.linkedTopic || 'Follow-Up'}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9.5px] font-mono font-bold shrink-0 border ${
                            act.priority === 'HIGH'
                              ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                              : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          }`}
                        >
                          {act.priority}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          SUB-TAB 2: TOPIC-WISE INTERVIEW INTELLIGENCE (Requirements 22–31)
      ═════════════════════════════════════════════════════════════════════════ */}
      {subTab === 'intelligence' && (
        <div className="space-y-6">
          {!intel ? (
            <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-10 text-center">
              <button
                onClick={handleRefineTranscriptAndMoM}
                className="px-6 py-3 rounded-full bg-emerald-500 text-black font-bold text-xs cursor-pointer"
              >
                Synthesize Topic-Wise Interview Intelligence →
              </button>
            </div>
          ) : (
            <>
              {/* Architectural Scoring Note Banner */}
              <div className="p-4 rounded-2xl bg-indigo-950/25 border border-indigo-500/30 text-xs text-indigo-200 leading-relaxed flex items-start gap-3">
                <Brain className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                <span>{intel.scoringBoundaryNotice}</span>
              </div>

              {/* Topics Covered & Topic-Wise Organised Transcripts (Requirements 23 & 24) */}
              <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-5">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-purple-300 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-purple-400" />
                  Important Topics Covered & Topic-Wise Organised Transcript
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {(intel.topicsCovered || []).map((tc: any, i: number) => (
                    <div
                      key={i}
                      className="p-4 rounded-2xl bg-[#030304] border border-white/[0.07] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{tc.topic}</span>
                        <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30">
                          {tc.importance}
                        </span>
                      </div>
                      <p className="text-[11px] text-white/60">{tc.summary}</p>
                    </div>
                  ))}
                </div>

                {/* Topic-wise Transcript Segments */}
                <div className="space-y-4 pt-2">
                  {(intel.topicWiseTranscript || []).map((group: any, gIdx: number) => (
                    <div
                      key={gIdx}
                      className="rounded-2xl bg-[#030304] border border-white/[0.07] overflow-hidden"
                    >
                      <div className="px-4 py-3 bg-white/[0.03] border-b border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <span className="text-xs font-bold text-emerald-300">{group.topic}</span>
                        <span className="text-[11px] font-mono text-white/50">{group.keyTakeaway}</span>
                      </div>
                      <div className="p-4 space-y-2.5 max-h-60 overflow-y-auto custom-scrollbar">
                        {(group.statements || []).map((s: any, sIdx: number) => (
                          <div key={s.id || sIdx} className="text-xs flex items-start gap-2.5">
                            <span className="text-[10px] font-mono text-white/35 shrink-0 mt-0.5">
                              [{s.displayTime}]
                            </span>
                            <div>
                              <strong className="text-white/90">{s.speaker}: </strong>
                              <span className="text-white/70">{s.text}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Candidate Explanations of Projects, Architectures & Algorithms (Requirement 25) */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Projects */}
                <div className="bg-[#0a0a0d] border border-cyan-500/20 rounded-3xl p-5 space-y-3">
                  <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-300">
                    1. Candidate Project Explanations
                  </h4>
                  {(intel.candidateExplanations?.projects || []).length > 0 ? (
                    intel.candidateExplanations.projects.map((p: any, i: number) => (
                      <div
                        key={i}
                        className="p-3.5 rounded-2xl bg-[#030304] border border-white/[0.06] space-y-1.5 text-xs"
                      >
                        <div className="font-bold text-white">{p.title}</div>
                        <p className="text-white/75 text-[11px] leading-relaxed">&ldquo;{p.candidateExplanation}&rdquo;</p>
                        <div className="text-[10px] font-mono text-cyan-300">{p.architectureDetails}</div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-white/40 italic">
                      No project-specific verbal explanations extracted yet.
                    </p>
                  )}
                </div>

                {/* Architectures */}
                <div className="bg-[#0a0a0d] border border-purple-500/20 rounded-3xl p-5 space-y-3">
                  <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-purple-300">
                    2. System Architecture Explanations
                  </h4>
                  {(intel.candidateExplanations?.architectures || []).length > 0 ? (
                    intel.candidateExplanations.architectures.map((a: any, i: number) => (
                      <div
                        key={i}
                        className="p-3.5 rounded-2xl bg-[#030304] border border-white/[0.06] space-y-1.5 text-xs"
                      >
                        <div className="font-bold text-white">{a.system}</div>
                        <p className="text-white/75 text-[11px] leading-relaxed">&ldquo;{a.explanation}&rdquo;</p>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {(a.tradeOffsMentioned || []).map((t: string, idx: number) => (
                            <span
                              key={idx}
                              className="px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-300 text-[9.5px] font-mono"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-white/40 italic">
                      No system architecture explanations extracted yet.
                    </p>
                  )}
                </div>

                {/* Algorithms */}
                <div className="bg-[#0a0a0d] border border-emerald-500/20 rounded-3xl p-5 space-y-3">
                  <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-300">
                    3. Algorithm & Complexity Explanations
                  </h4>
                  {(intel.candidateExplanations?.algorithms || []).length > 0 ? (
                    intel.candidateExplanations.algorithms.map((alg: any, i: number) => (
                      <div
                        key={i}
                        className="p-3.5 rounded-2xl bg-[#030304] border border-white/[0.06] space-y-1.5 text-xs"
                      >
                        <div className="font-bold text-white">{alg.algorithm}</div>
                        <p className="text-white/75 text-[11px] leading-relaxed">&ldquo;{alg.explanation}&rdquo;</p>
                        <div className="text-[10px] font-mono text-emerald-300">
                          Complexity: {alg.complexityMentioned}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-white/40 italic">
                      No algorithmic complexity walkthroughs extracted yet.
                    </p>
                  )}
                </div>
              </div>

              {/* Highlighted Technical Answers & Unanswered / Incomplete Explanations (Requirements 26 & 27) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#0a0a0d] border border-emerald-500/20 rounded-3xl p-6 space-y-3">
                  <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    Highlighted Important Technical Answers
                  </h4>
                  {(intel.highlightedTechnicalAnswers || []).length > 0 ? (
                    intel.highlightedTechnicalAnswers.map((ans: any, i: number) => (
                      <div
                        key={i}
                        className="p-4 rounded-2xl bg-[#030304] border border-emerald-500/20 space-y-2 text-xs"
                      >
                        <div className="flex justify-between text-[10px] font-mono text-emerald-400">
                          <span>{ans.questionContext}</span>
                          <span>{ans.timestamp}</span>
                        </div>
                        <p className="text-white/85 italic">&ldquo;{ans.answerQuote}&rdquo;</p>
                        <div className="text-[11px] text-white/55">{ans.whyImportant}</div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-white/40">No highlighted technical answers yet.</p>
                  )}
                </div>

                <div className="bg-[#0a0a0d] border border-amber-500/20 rounded-3xl p-6 space-y-3">
                  <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    Unanswered Questions & Incomplete Explanations
                  </h4>
                  {(intel.unansweredAndIncomplete || []).length > 0 ? (
                    intel.unansweredAndIncomplete.map((u: any, i: number) => (
                      <div
                        key={i}
                        className="p-4 rounded-2xl bg-[#030304] border border-amber-500/20 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-amber-300">Asked by {u.questionAskedBy}</span>
                          <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[9.5px] font-mono">
                            {u.status}
                          </span>
                        </div>
                        <p className="text-white/80">&ldquo;{u.question}&rdquo;</p>
                        <div className="text-[11px] text-rose-300/85">
                          <strong>Missing: </strong>
                          {u.whatWasMissing}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-emerald-300/80">
                      All interviewer questions received substantive candidate answers.
                    </p>
                  )}
                </div>
              </div>

              {/* Evidence-Linked Summaries & Suggested Follow-Up Questions (Requirements 28, 29, 30) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-3">
                  <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-300">
                    Evidence-Linked Interview Summaries
                  </h4>
                  <div className="space-y-2.5">
                    {(intel.evidenceLinkedSummaries || []).map((ev: any, i: number) => (
                      <div
                        key={i}
                        className="p-3.5 rounded-2xl bg-[#030304] border border-white/[0.06] space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white">{ev.claimOrFinding}</span>
                          <span className="text-[9.5px] font-mono text-cyan-300">{ev.timestamp}</span>
                        </div>
                        <p className="text-white/70 italic border-l-2 border-cyan-500/40 pl-2.5">
                          &ldquo;{ev.linkedEvidenceQuote}&rdquo; — {ev.speaker}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-[#0a0a0d] border border-purple-500/25 rounded-3xl p-6 space-y-3">
                  <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-purple-300 flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-purple-400" />
                    Suggested Follow-Up Questions Based on Conversation
                  </h4>
                  <div className="space-y-2.5">
                    {(intel.suggestedFollowUpQuestions || []).map((fq: any, i: number) => (
                      <div
                        key={i}
                        className="p-3.5 rounded-2xl bg-[#030304] border border-purple-500/20 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono">
                          <span className="text-purple-300 font-bold">{fq.targetTopic}</span>
                          <span className="px-2 py-0.5 rounded bg-purple-500/10 text-purple-200">
                            Assign: {fq.suggestedInterviewer}
                          </span>
                        </div>
                        <p className="font-semibold text-white">&ldquo;{fq.question}&rdquo;</p>
                        <p className="text-[11px] text-white/55">Rationale: {fq.rationale}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          SUB-TAB 3: TIMESTAMPED TRANSCRIPT & INLINE REVIEW (Requirements 1–11, 20)
      ═════════════════════════════════════════════════════════════════════════ */}
      {subTab === 'transcript' && (
        <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.06]">
            <div>
              <h3 className="text-base font-bold text-white">
                Timestamped Multi-Speaker Interview Transcript (Candidate · Priya · Arjun)
              </h3>
              <p className="text-xs text-white/50">
                Supports English & Hindi-English code-switching with technical terminology preservation and inline correction.
              </p>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={transcriptSearch}
                onChange={(e) => setTranscriptSearch(e.target.value)}
                placeholder="Search speaker, concept, or quote..."
                className="w-full bg-[#030304] border border-white/[0.1] rounded-xl py-2 pl-9 pr-3 text-xs text-white focus:outline-none focus:border-emerald-500/40"
              />
            </div>
          </div>

          {filteredStatements.length === 0 ? (
            <div className="p-10 text-center text-white/40 text-xs font-mono">
              No transcript statements found matching your query.
            </div>
          ) : (
            <div className="space-y-3 max-h-[620px] overflow-y-auto custom-scrollbar pr-1">
              {filteredStatements.map((stmt: any) => {
                const isCandidate = stmt.speakerRole === 'CANDIDATE';
                const isArjun = stmt.speakerRole === 'ARJUN_CHALLENGER';
                const isPriya = stmt.speakerRole === 'PRIYA_LEAD';

                const badgeClass = isCandidate
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : isArjun
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                  : isPriya
                  ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30';

                return (
                  <div
                    key={stmt.id}
                    className={`p-4 rounded-2xl border space-y-2 ${
                      isCandidate
                        ? 'bg-emerald-950/10 border-emerald-500/20'
                        : 'bg-[#030304] border-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2.5 py-0.5 rounded-md text-[10.5px] font-mono font-bold border ${badgeClass}`}>
                          {stmt.speaker}
                        </span>
                        <span className="text-[10px] font-mono text-white/40">{stmt.round}</span>
                        {stmt.topic && (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.04] text-white/60">
                            {stmt.topic}
                          </span>
                        )}
                        <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-white/[0.03] text-white/50 uppercase">
                          {stmt.language}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[10.5px] font-mono text-white/40">{stmt.displayTime}</span>
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                            stmt.isReviewed
                              ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/25'
                              : 'bg-amber-500/10 text-amber-300 border border-amber-500/25'
                          }`}
                        >
                          {stmt.isReviewed ? '✓ Verified' : 'Preliminary'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStmtId(stmt.id);
                            setEditStmtText(stmt.text);
                          }}
                          className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-white/60 hover:text-white transition cursor-pointer"
                          title="Review & Correct Transcript Statement"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {editingStmtId === stmt.id ? (
                      <div className="space-y-2 pt-1">
                        <textarea
                          value={editStmtText}
                          onChange={(e) => setEditStmtText(e.target.value)}
                          rows={3}
                          className="w-full bg-[#09090d] border border-emerald-500/40 rounded-xl p-3 text-xs text-white focus:outline-none"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingStmtId(null)}
                            className="px-3 py-1.5 rounded-lg bg-white/[0.06] text-white/70 text-xs font-mono"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveStatementEdit(stmt.id)}
                            className="px-3.5 py-1.5 rounded-lg bg-emerald-500 text-black font-bold text-xs font-mono flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Save & Verify</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs sm:text-sm text-white/85 leading-relaxed">{stmt.text}</p>
                    )}

                    {(stmt.technicalTerms || []).length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-1">
                        <span className="text-[9.5px] font-mono text-white/35">Preserved Tech Lexicon:</span>
                        {stmt.technicalTerms.map((term: string) => (
                          <span
                            key={term}
                            className="px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/25 text-cyan-300 text-[10px] font-mono"
                          >
                            {term}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          SUB-TAB 4: RECRUITER VOICE DICTATION & WORKFLOWS (Section 4, Items 5–12)
      ═════════════════════════════════════════════════════════════════════════ */}
      {subTab === 'voice_notes' && (
        <div className="space-y-6">
          {/* Direct Voice Dictation into Candidate Profile */}
          <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Mic className="w-4 h-4 text-emerald-400" />
                  <span>Dictate Feedback, Evaluation Notes & Hiring Updates into Profile</span>
                </h3>
                <p className="text-xs text-white/50">
                  Use Wispr Flow voice-to-text to dictate candidate feedback, interview evaluation notes, or internal comments directly into {candidate?.name}&apos;s profile.
                </p>
              </div>

              <WisprDictationButton
                label="Dictate into Note"
                placeholderSample={`Dictated evaluation note for ${candidate?.name}: Strong distributed systems and sliding window rate limiter implementation in Round 1. Arjun Mehta's partition tolerance probe was answered with clear Raft consensus trade-offs. Recommend advancing to final offer stage.`}
                onTranscript={(text) =>
                  setNoteText((prev) => (prev ? `${prev} ${text}` : text))
                }
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-mono uppercase text-white/40 mb-1">
                  Dictation Category
                </label>
                <select
                  value={noteCategory}
                  onChange={(e) => setNoteCategory(e.target.value)}
                  className="w-full bg-[#030304] border border-white/[0.1] rounded-xl px-3 py-2.5 text-xs font-mono text-white"
                >
                  <option value="CANDIDATE_FEEDBACK">Candidate Feedback</option>
                  <option value="EVALUATION_NOTE">Interview Evaluation Note</option>
                  <option value="HIRING_UPDATE">Hiring Update</option>
                  <option value="INTERNAL_COMMENT">Internal Recruiter Comment</option>
                  <option value="ASSESSMENT_INSTRUCTION">Assessment Instruction</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-mono uppercase text-white/40 mb-1">
                  Spoken / Transcribed Content
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Click 'Dictate into Note' or type feedback..."
                    className="flex-1 bg-[#030304] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-emerald-500/40"
                  />
                  <button
                    type="button"
                    onClick={handleSaveRecruiterVoiceNote}
                    disabled={savingNote || !noteText.trim()}
                    className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black font-bold text-xs font-mono shrink-0 cursor-pointer"
                  >
                    {savingNote ? 'Saving...' : 'Save to Profile'}
                  </button>
                </div>
              </div>
            </div>

            {/* Saved Voice Notes List */}
            <div className="space-y-2.5 pt-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-white/40">
                Saved Voice-Dictated Profile Notes ({recruiterNotes.length})
              </div>
              {recruiterNotes.map((n: any) => (
                <div
                  key={n.id}
                  className="p-4 rounded-2xl bg-[#030304] border border-white/[0.07] space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono font-bold">
                        {n.category.replace(/_/g, ' ')}
                      </span>
                      <span className="text-white/60 font-mono text-[11px]">by {n.authorName}</span>
                    </div>
                    <span className="text-[10px] font-mono text-white/35">
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-white/85 leading-relaxed">{n.text}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Voice-Driven Recruiter Workflows Scoped to Candidate */}
          <RecruiterVoiceAssistantPanel
            applicationId={application.id}
            jobId={job?.id}
            candidateName={candidate?.name}
            embedded={true}
            onFeedbackSaved={(newNote) => {
              setWisprData((prev: any) => ({
                ...prev,
                recruiterNotes: [newNote, ...(prev?.recruiterNotes || [])],
              }));
            }}
          />
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          SUB-TAB 5: CANDIDATE & RECRUITER COMMUNICATION INTELLIGENCE (Section 8)
      ═════════════════════════════════════════════════════════════════════════ */}
      {subTab === 'communication' && comm && (
        <div className="space-y-6">
          {/* Email Thread Summary & Pre-Meeting Hiring Brief */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-2">
                  <Mail className="w-4 h-4 text-cyan-400" />
                  Authorised Recruiter-Candidate Email Summary
                </h4>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
                  Omnipanel Gmail OAuth/SMTP
                </span>
              </div>
              <p className="text-xs text-white/80 leading-relaxed bg-[#030304] p-4 rounded-2xl border border-white/[0.06]">
                {comm.emailThreadSummary}
              </p>

              {/* Unanswered Invitations Alert */}
              {comm.unansweredInvitations?.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-950/30 border border-amber-500/30 space-y-1 text-xs">
                  <div className="font-bold text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Unanswered Interview Invitation Detected
                  </div>
                  {comm.unansweredInvitations.map((inv: any) => (
                    <div key={inv.emailId} className="text-amber-200/80 text-[11px]">
                      &ldquo;{inv.subject}&rdquo; — {inv.hoursElapsed}h elapsed ({inv.status.replace(/_/g, ' ')})
                    </div>
                  ))}
                </div>
              )}

              {/* Pending Communication Tasks */}
              <div className="space-y-2 pt-1">
                <div className="text-[10px] font-mono uppercase tracking-wider text-white/40">
                  Pending Communication Tasks
                </div>
                {comm.pendingCommunicationTasks.map((t: any) => (
                  <div
                    key={t.id}
                    className="p-3 rounded-xl bg-[#030304] border border-white/[0.06] flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-white/85">{t.task}</span>
                    <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 text-[10px] font-mono shrink-0">
                      {t.urgency} · {t.dueBy}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Pre-Meeting Hiring Discussion Brief */}
            <div className="bg-[#0a0a0d] border border-purple-500/25 rounded-3xl p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-purple-300 flex items-center gap-2">
                  <Brain className="w-4 h-4 text-purple-400" />
                  Pre-Meeting Hiring Discussion Brief
                </h4>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/20">
                  Wispr Notetaker + MCP Context
                </span>
              </div>
              <pre className="text-xs font-mono text-white/80 bg-[#030304] p-4 rounded-2xl border border-white/[0.06] whitespace-pre-wrap leading-relaxed">
                {comm.preMeetingHiringBrief}
              </pre>
            </div>
          </div>

          {/* Contextual Email Drafts & Follow-Up Reminder Composer */}
          <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-white">
                  Contextual Email Drafts & Follow-Up Reminders
                </h4>
                <p className="text-xs text-white/50">
                  Generated from interview transcript context and communication history. Customize via Wispr Flow voice dictation.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {(comm.contextualEmailDrafts || []).map((d: any, idx: number) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setSelectedDraftIdx(idx);
                      setCustomDraftBody(d.body);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-mono cursor-pointer border ${
                      selectedDraftIdx === idx
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40 font-bold'
                        : 'bg-white/[0.03] text-white/60 border-white/[0.08]'
                    }`}
                  >
                    {d.type.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-cyan-300">
                  Subject: {comm.contextualEmailDrafts?.[selectedDraftIdx]?.subject}
                </span>
                <WisprDictationButton
                  compact
                  label="Dictate Email Addition"
                  placeholderSample="Please also let us know if you prefer a morning or afternoon slot in IST."
                  onTranscript={(spoken) =>
                    setCustomDraftBody((prev) => `${prev}\n\n${spoken}`)
                  }
                />
              </div>
              <textarea
                value={customDraftBody}
                onChange={(e) => setCustomDraftBody(e.target.value)}
                rows={6}
                className="w-full bg-[#030304] border border-white/[0.1] rounded-2xl p-4 text-xs font-mono text-white/85 focus:outline-none focus:border-cyan-500/40"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(customDraftBody);
                    setCopiedEmail(true);
                    setTimeout(() => setCopiedEmail(false), 2500);
                  }}
                  className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-white text-xs font-mono flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedEmail ? 'Copied Draft!' : 'Copy Email Draft'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Communication History Timeline */}
          <div className="bg-[#0a0a0d] border border-white/[0.08] rounded-3xl p-6 space-y-3">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-white/60">
              Relevant Communication History
            </h4>
            <div className="space-y-2">
              {(comm.communicationHistory || []).map((h: any) => (
                <div
                  key={h.id}
                  className="p-3.5 rounded-2xl bg-[#030304] border border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-white/[0.05] text-cyan-300 font-mono text-[10px]">
                        {h.direction}
                      </span>
                      <span className="font-bold text-white">{h.subject}</span>
                    </div>
                    <p className="text-white/60 text-[11px]">{h.snippet}</p>
                  </div>
                  <div className="text-[10px] font-mono text-white/35 shrink-0">
                    {h.actor} · {new Date(h.timestamp).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
