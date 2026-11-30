"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Mic,
  Sparkles,
  Send,
  X,
  Users,
  FileText,
  BarChart2,
  CheckCircle2,
  ArrowUpRight,
  MessageSquare,
  Bot,
  Terminal,
} from 'lucide-react';
import WisprDictationButton from './WisprDictationButton';

interface RecruiterVoiceAssistantProps {
  applicationId?: string;
  jobId?: string;
  candidateName?: string;
  onFeedbackSaved?: (note: any) => void;
  embedded?: boolean;
}

const EXAMPLE_VOICE_COMMANDS = [
  'Prepare me for the second-round interview with Alice Smith.',
  'What concerns did the panel raise about Alice Smith?',
  'What are my pending hiring action items?',
  "Compare the panel's feedback with the candidate's actual interview answers.",
  'What should I ask this candidate next?',
  'Show me all shortlisted AI engineers.',
];

export default function RecruiterVoiceAssistantPanel({
  applicationId,
  jobId,
  candidateName,
  onFeedbackSaved,
  embedded = false,
}: RecruiterVoiceAssistantProps) {
  const [commandInput, setCommandInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [orchestratedResult, setOrchestratedResult] = useState<any>(null);

  const executeVoiceCommand = async (cmdText: string) => {
    const query = cmdText.trim();
    if (!query) return;
    setCommandInput(query);
    setLoading(true);
    setResult(null);
    setOrchestratedResult(null);

    const isDirectAtsAction =
      /shortlist|show\s+me\s+all|add\s+my\s+feedback|hiring\s+report|top\s+five/i.test(query);

    try {
      if (isDirectAtsAction) {
        const res = await fetch('/api/wispr/voice-assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'EXECUTE_VOICE_COMMAND',
            command: query,
            applicationId,
            jobId,
          }),
        });
        const data = await res.json();
        if (data.ok) {
          setResult(data);
          if (data.payload?.type === 'FEEDBACK_SAVED' && onFeedbackSaved) {
            onFeedbackSaved(data.payload.note);
          }
        }
      } else {
        const res = await fetch('/api/intelligence/orchestrate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query,
            applicationId,
            jobId,
            includeWispr: true,
          }),
        });
        const data = await res.json();
        setOrchestratedResult(data);
      }
    } catch (e) {
      console.error('Voice / orchestrator command error:', e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`bg-[#0a0a0d] border border-emerald-500/25 rounded-3xl ${
        embedded ? 'p-5 sm:p-6' : 'p-6 sm:p-8'
      } shadow-[0_0_40px_rgba(16,185,129,0.08)] space-y-5`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.06]">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-mono text-[10px] font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>WISPR FLOW VOICE PRODUCTIVITY + OMNIPANEL COMMAND AGENT</span>
          </div>
          <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <Bot className="w-4 h-4 text-emerald-400" />
            <span>Recruiter Voice Assistant & Workflow Orchestrator</span>
          </h3>
          <p className="text-xs text-white/50">
            Speak or dictate instructions via Wispr Flow to filter candidates, summarise interviews, add feedback, compare top applicants, or generate hiring reports.
          </p>
        </div>

        <WisprDictationButton
          label="Speak Command"
          placeholderSample={
            candidateName
              ? `Summarise ${candidateName}'s previous interview.`
              : 'Show me all shortlisted AI engineers.'
          }
          onTranscript={(spoken) => {
            setCommandInput(spoken);
            executeVoiceCommand(spoken);
          }}
        />
      </div>

      {/* Input & Submit Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Mic className="w-4 h-4 text-emerald-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') executeVoiceCommand(commandInput);
            }}
            placeholder='Speak or type a command, e.g. "Prepare a comparison of the top five applicants"...'
            className="w-full bg-[#030304] border border-white/[0.1] focus:border-emerald-500/50 rounded-2xl py-3 pl-10 pr-4 text-xs sm:text-sm text-white placeholder:text-white/30 focus:outline-none transition"
          />
        </div>
        <button
          type="button"
          onClick={() => executeVoiceCommand(commandInput)}
          disabled={loading || !commandInput.trim()}
          className="px-5 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{loading ? 'Processing...' : 'Run Voice Workflow'}</span>
        </button>
      </div>

      {/* 1-Click Voice Command Examples */}
      <div className="space-y-2">
        <span className="text-[10px] font-mono uppercase tracking-wider text-white/40 block">
          Quick Voice Workflow Commands (Click or Speak):
        </span>
        <div className="flex flex-wrap gap-2">
          {EXAMPLE_VOICE_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => executeVoiceCommand(cmd)}
              className="px-3 py-1.5 rounded-xl bg-white/[0.03] hover:bg-emerald-500/15 border border-white/[0.08] hover:border-emerald-500/30 text-xs font-mono text-white/70 hover:text-emerald-200 transition cursor-pointer text-left"
            >
              &ldquo;{cmd}&rdquo;
            </button>
          ))}
        </div>
      </div>

      {/* Result Display Card */}
      {result && (
        <div className="bg-[#040406] border border-emerald-500/30 rounded-2xl p-5 space-y-4 animate-in fade-in duration-200">
          <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] pb-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  {result.intent}
                </span>
                <span className="text-xs font-mono text-white/40">
                  Spoken: &ldquo;{result.command}&rdquo;
                </span>
              </div>
              <h4 className="text-sm sm:text-base font-bold text-white mt-1.5">{result.title}</h4>
            </div>
            <button
              type="button"
              onClick={() => setResult(null)}
              className="p-1 text-white/40 hover:text-white rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs sm:text-sm text-white/80 leading-relaxed bg-white/[0.02] p-3.5 rounded-xl border border-white/[0.06]">
            {result.responseSummary}
          </p>

          {/* Payload Type 1: Candidate List */}
          {result.payload?.type === 'CANDIDATE_LIST' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {result.payload.candidates.map((c: any) => (
                <div
                  key={c.applicationId}
                  className="p-3.5 rounded-xl bg-[#09090d] border border-white/[0.08] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-white truncate">{c.candidateName}</div>
                    <div className="text-[11px] text-white/50 truncate">{c.jobTitle}</div>
                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                        Score: {c.score}/100
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/20">
                        {c.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>
                  <Link
                    href={`/admin/applications/${c.applicationId}`}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white text-xs font-mono shrink-0 flex items-center gap-1"
                  >
                    <span>Dossier</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </Link>
                </div>
              ))}
            </div>
          )}

          {/* Payload Type 2: Top 5 Comparison Table */}
          {result.payload?.type === 'TOP_5_COMPARISON' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-white/[0.03] text-[10px] font-mono uppercase text-white/50 border-b border-white/[0.08]">
                  <tr>
                    <th className="py-2.5 px-3">Rank</th>
                    <th className="py-2.5 px-3">Applicant</th>
                    <th className="py-2.5 px-3">Composite</th>
                    <th className="py-2.5 px-3">R1 Coding</th>
                    <th className="py-2.5 px-3">R2 Tech Panel</th>
                    <th className="py-2.5 px-3">R3 HR</th>
                    <th className="py-2.5 px-3">Key Strength</th>
                    <th className="py-2.5 px-3">Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {result.payload.applicants.map((app: any) => (
                    <tr key={app.applicationId} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">#{app.rank}</td>
                      <td className="py-2.5 px-3">
                        <Link
                          href={`/admin/applications/${app.applicationId}`}
                          className="font-bold text-white hover:text-emerald-300 underline"
                        >
                          {app.candidateName}
                        </Link>
                        <div className="text-[10px] text-white/40 truncate max-w-[160px]">{app.jobTitle}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-white">{app.compositeScore}/100</td>
                      <td className="py-2.5 px-3 font-mono text-cyan-300">{app.codingScore}%</td>
                      <td className="py-2.5 px-3 font-mono text-indigo-300">{app.technicalScore}%</td>
                      <td className="py-2.5 px-3 font-mono text-amber-300">{app.hrScore}%</td>
                      <td className="py-2.5 px-3 text-white/70 max-w-xs truncate">{app.topStrength}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          {app.verdict}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Payload Type 3: Interview Summary */}
          {result.payload?.type === 'INTERVIEW_SUMMARY' && (
            <div className="space-y-3">
              <pre className="text-xs font-mono text-white/80 bg-[#09090d] p-3.5 rounded-xl border border-white/[0.06] whitespace-pre-wrap leading-relaxed">
                {result.payload.conciseSummary}
              </pre>
              {result.payload.technicalConcepts?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {result.payload.technicalConcepts.map((tc: any, i: number) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-lg bg-purple-500/10 border border-purple-500/25 text-purple-200 text-[11px] font-mono"
                    >
                      {tc.concept} ({tc.depthDemonstrated})
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Payload Type 4: Position Hiring Report */}
          {result.payload?.type === 'HIRING_REPORT' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {[
                  { label: 'Total Applicants', val: result.payload.metrics.totalApplicants },
                  { label: 'AI Panel Evaluated', val: result.payload.metrics.interviewedByAiPanel },
                  { label: 'Offers Extended', val: result.payload.metrics.offersExtended },
                  { label: 'Avg Rubric Score', val: `${result.payload.metrics.avgRubricScore}/100` },
                  { label: 'Wispr Meetings', val: result.payload.metrics.wisprMeetingsLinked },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="p-3 rounded-xl bg-[#09090d] border border-white/[0.06] text-center"
                  >
                    <div className="text-base font-bold font-mono text-emerald-400">{m.val}</div>
                    <div className="text-[10px] font-mono text-white/40 uppercase mt-0.5">{m.label}</div>
                  </div>
                ))}
              </div>
              <ul className="space-y-1.5 text-xs text-white/75">
                {result.payload.keyInsights.map((ins: string, idx: number) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{ins}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Grounded Unified ContextOrchestrator Response Card */}
      {orchestratedResult && (
        <div className="bg-[#040406] border border-cyan-500/35 rounded-2xl p-5 space-y-4 animate-in fade-in duration-200">
          <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] pb-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  {orchestratedResult.intent || 'ORCHESTRATOR'}
                </span>
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-white/[0.05] text-white/60 border border-white/10">
                  Wispr: {orchestratedResult.wisprStatus?.state || 'NOT_CONNECTED'}
                </span>
                <span className="text-[10px] font-mono text-white/40">
                  Model: {orchestratedResult.aiModelUsed || 'grounding'}
                </span>
              </div>
              <h4 className="text-sm sm:text-base font-bold text-white">
                Unified Context Orchestrator Brief
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setOrchestratedResult(null)}
              className="p-1 text-white/40 hover:text-white rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {orchestratedResult.wisprStatus?.message && (
            <div className="p-3 rounded-xl bg-amber-950/25 border border-amber-500/30 text-[11px] font-mono text-amber-200">
              {orchestratedResult.wisprStatus.message}
            </div>
          )}

          {orchestratedResult.error ? (
            <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-500/30 text-xs text-rose-200">
              {orchestratedResult.error}
            </div>
          ) : (
            <div className="text-xs sm:text-sm text-white/85 whitespace-pre-wrap leading-relaxed bg-white/[0.02] p-4 rounded-xl border border-white/[0.06]">
              {orchestratedResult.answer}
            </div>
          )}

          {/* Epistemic Provenance Buckets Count */}
          {orchestratedResult.sources?.length > 0 && (
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-white/50">
                Verified Sources & Provenance ({orchestratedResult.sources.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-52 overflow-y-auto custom-scrollbar">
                {orchestratedResult.sources.map((src: any) => (
                  <div
                    key={src.id}
                    className="p-2.5 rounded-xl bg-[#09090d] border border-white/[0.07] text-[11px] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-1.5 flex-wrap">
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] font-bold ${
                          src.classification === 'CANDIDATE_DIRECT_EVIDENCE'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : src.classification === 'WISPR_TRANSCRIPT'
                            ? 'bg-amber-500/15 text-amber-300'
                            : src.classification === 'WISPR_MEETING'
                            ? 'bg-sky-500/15 text-sky-300'
                            : src.classification === 'PANEL_DISCUSSION'
                            ? 'bg-purple-500/15 text-purple-300'
                            : 'bg-cyan-500/15 text-cyan-300'
                        }`}
                      >
                        {src.classification}
                      </span>
                      <span className="font-mono text-[9.5px] text-white/40">
                        [{src.recordId}] · {src.system}
                      </span>
                    </div>
                    <p className="text-white/70 line-clamp-2">{src.excerpt}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {orchestratedResult.humanApprovalNotice && (
            <div className="text-[10.5px] font-mono text-white/45 pt-1 border-t border-white/[0.06]">
              ⚖️ {orchestratedResult.humanApprovalNotice}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
