"use client";
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Sparkles, Mic, Wand2 } from 'lucide-react';
import WisprDictationButton from '@/components/wispr/WisprDictationButton';

export default function NewJobPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');
  const [stages, setStages] = useState('Technical Deep Dive, HR & Team Fit');
  const [interviewQuestions, setInterviewQuestions] = useState('');
  const [mcpServerUrl, setMcpServerUrl] = useState('https://api.wisprflow.ai/connect/mcp');
  const [voiceBrief, setVoiceBrief] = useState('');
  const [structuring, setStructuring] = useState(false);

  const handleAutoStructureFromVoice = async (rawVoiceText: string) => {
    if (!rawVoiceText.trim()) return;
    setStructuring(true);
    try {
      const [jobRes, qRes] = await Promise.all([
        fetch('/api/wispr/voice-assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'STRUCTURE_VOICE_JOB_OR_QUESTIONS',
            mode: 'JOB_DESCRIPTION',
            text: rawVoiceText,
          }),
        }),
        fetch('/api/wispr/voice-assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'STRUCTURE_VOICE_JOB_OR_QUESTIONS',
            mode: 'INTERVIEW_QUESTIONS',
            text: rawVoiceText,
          }),
        }),
      ]);

      const jobData = await jobRes.json();
      const qData = await qRes.json();

      if (jobData.ok && jobData.structuredJob) {
        setTitle(jobData.structuredJob.title);
        setDescription(jobData.structuredJob.description);
        setRequirements(jobData.structuredJob.requirements);
        setStages(jobData.structuredJob.stages);
      }
      if (qData.ok && qData.structuredOutput) {
        setInterviewQuestions(
          `${qData.structuredOutput.assessmentInstructions}\n\n${qData.structuredOutput.suggestedQuestions}`
        );
      }
    } finally {
      setStructuring(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);

    const fullDescription = interviewQuestions.trim()
      ? `${description}\n\n--- Interview Questions & Assessment Instructions (Wispr Flow Dictation) ---\n${interviewQuestions}`
      : description;

    const payload = {
      title,
      description: fullDescription,
      requirements,
      stages: stages.split(',').map((s) => s.trim()).filter(Boolean),
      mcpServerUrl,
    };

    try {
      const res = await fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        router.push('/admin/jobs');
      } else {
        alert('Failed to create job');
      }
    } catch (err) {
      alert('Error: ' + err);
    }
    setLoading(false);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-16">
      <div className="flex items-center gap-4">
        <Link
          href="/admin/jobs"
          className="px-3 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-white/60 hover:text-white hover:border-white/20 transition-all font-mono text-xs flex items-center gap-1.5"
        >
          <span>←</span> Back to Jobs
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Create Job Requisition
        </h1>
      </div>

      {/* Wispr Flow Voice-to-Job-Description & Interview Questions Card (Requirements 9 & 10) */}
      <div className="bg-[#0a0a0d] p-6 sm:p-8 rounded-3xl border border-emerald-500/25 shadow-[0_0_40px_rgba(16,185,129,0.08)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-[10px] text-emerald-300 bg-emerald-500/10 px-3 py-0.5 rounded-full border border-emerald-500/25 mb-1.5">
              <Sparkles className="w-3 h-3" />
              <span>WISPR FLOW VOICE-TO-REQUISITION & INTERVIEW QUESTION GENERATOR</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white">
              Dictate Job Description, Requirements & Assessment Instructions
            </h2>
            <p className="text-xs text-white/50">
              Speak a 1-sentence role brief via Wispr Flow to auto-populate the job description, technical requirements, and Priya & Arjun interview questions.
            </p>
          </div>

          <WisprDictationButton
            label="Dictate Full Role Brief"
            placeholderSample="We need a Principal Distributed Systems and AI Infrastructure Engineer proficient in TypeScript, Go, Apache Kafka, PostgreSQL, Kubernetes, and vLLM streaming pipelines with sub-50ms p99 latency."
            onTranscript={(spoken) => {
              setVoiceBrief(spoken);
              handleAutoStructureFromVoice(spoken);
            }}
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={voiceBrief}
            onChange={(e) => setVoiceBrief(e.target.value)}
            placeholder="Or type/edit your spoken brief here to structure Job Description & Interview Questions..."
            className="flex-1 bg-[#030304] border border-white/[0.1] rounded-2xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-emerald-500/40"
          />
          <button
            type="button"
            onClick={() => handleAutoStructureFromVoice(voiceBrief)}
            disabled={structuring || !voiceBrief.trim()}
            className="px-4 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black font-bold text-xs font-mono flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>{structuring ? 'Structuring...' : 'Generate from Voice Brief'}</span>
          </button>
        </div>
      </div>

      {/* Main Requisition Form */}
      <div className="bg-[#0a0a0d] p-8 sm:p-10 rounded-3xl border border-white/[0.08] shadow-[0_0_50px_rgba(0,0,0,0.5)]">
        <div className="inline-flex items-center gap-2 font-mono text-[11px] text-cyan-300 bg-cyan-500/10 px-3 py-0.5 rounded-full border border-cyan-500/20 mb-4">
          <span>⚡</span> NEW REQUISITION CONFIG
        </div>
        <p className="text-xs text-white/50 mb-8 leading-relaxed">
          Define role requirements, multi-stage evaluation criteria, voice-dictated interview questions, and official Wispr Flow Model Context Protocol (MCP) integrations.
        </p>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-white/60">
                Job Title
              </label>
              <WisprDictationButton
                compact
                label="Dictate Title"
                placeholderSample="Staff Distributed Systems & AI Platform Engineer"
                onTranscript={(spoken) => setTitle(spoken)}
              />
            </div>
            <input
              name="title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-[#030304] border border-white/[0.1] rounded-2xl px-4 py-3 text-white text-sm focus:outline-none focus:border-white/30 focus:ring-1 focus:ring-white/20 transition-all placeholder:text-white/20"
              placeholder="e.g. Distributed Systems Engineer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-white/60">
                Job Description
              </label>
              <WisprDictationButton
                compact
                label="Dictate Description"
                placeholderSample="Lead the architecture and scaling of our real-time multi-agent voice and distributed event ingestion pipelines using Apache Kafka, Redis, TypeScript, and Go."
                onTranscript={(spoken) =>
                  setDescription((prev) => (prev ? `${prev}\n${spoken}` : spoken))
                }
              />
            </div>
            <textarea
              name="description"
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-[#030304] border border-white/[0.1] rounded-2xl px-4 py-3 text-white text-sm focus:outline-none focus:border-white/30 focus:ring-1 focus:ring-white/20 transition-all placeholder:text-white/20 leading-relaxed custom-scrollbar"
              placeholder="High-level mission and charter for this engineering role..."
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-white/60">
                Requirements / Skills (One per line)
              </label>
              <WisprDictationButton
                compact
                label="Dictate Requirements"
                placeholderSample="• 5+ years building distributed systems in TypeScript, Node.js, or Go\n• Hands-on production experience with PostgreSQL, Redis, Apache Kafka, and Kubernetes\n• Strong mastery of Raft consensus, CAP theorem, and O(1) concurrency structures"
                onTranscript={(spoken) =>
                  setRequirements((prev) => (prev ? `${prev}\n${spoken}` : spoken))
                }
              />
            </div>
            <textarea
              name="requirements"
              required
              rows={4}
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              className="w-full bg-[#030304] border border-white/[0.1] rounded-2xl px-4 py-3 text-white text-sm font-mono focus:outline-none focus:border-white/30 focus:ring-1 focus:ring-white/20 transition-all placeholder:text-white/20 leading-relaxed custom-scrollbar"
              placeholder="- Distributed consensus (Raft, Paxos)&#10;- Rust / Go systems development&#10;- High-throughput streaming"
            />
          </div>

          {/* Voice-Dictated Interview Questions & Assessment Instructions (Requirement 10) */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-emerald-300">
                Interview Questions & Assessment Instructions (Priya & Arjun Directives)
              </label>
              <WisprDictationButton
                compact
                label="Dictate Questions & Instructions"
                placeholderSample="Priya should ask the candidate to implement an O(1) sliding window rate limiter in TypeScript and walk through Kafka backpressure. Arjun should challenge on Raft split-brain network partitions and Redis cache stampede recovery."
                onTranscript={(spoken) =>
                  setInterviewQuestions((prev) => (prev ? `${prev}\n${spoken}` : spoken))
                }
              />
            </div>
            <textarea
              name="interviewQuestions"
              rows={4}
              value={interviewQuestions}
              onChange={(e) => setInterviewQuestions(e.target.value)}
              className="w-full bg-[#030304] border border-emerald-500/25 rounded-2xl px-4 py-3 text-white text-sm font-mono focus:outline-none focus:border-emerald-500/50 transition-all placeholder:text-white/20 leading-relaxed custom-scrollbar"
              placeholder="Dictate specific interview questions and rubric instructions for Priya Sharma and Arjun Mehta..."
            />
          </div>

          <div>
            <label className="block text-xs font-mono font-bold uppercase tracking-wider text-white/60 mb-2">
              Interview Stages (Comma separated)
            </label>
            <input
              name="stages"
              value={stages}
              onChange={(e) => setStages(e.target.value)}
              className="w-full bg-[#030304] border border-white/[0.1] rounded-2xl px-4 py-3 text-white text-sm font-mono focus:outline-none focus:border-white/30 focus:ring-1 focus:ring-white/20 transition-all"
            />
            <p className="text-[11px] font-mono text-white/40 mt-1.5">
              Stages determine the multi-round prompt orchestrator structure.
            </p>
          </div>

          <div>
            <label className="block text-xs font-mono font-bold uppercase tracking-wider text-purple-300 mb-2 flex items-center justify-between">
              <span>Wispr Flow Official MCP Server URL</span>
              <span className="text-[10px] bg-emerald-500/10 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-500/20">
                Official Wispr MCP Connected
              </span>
            </label>
            <input
              name="mcpServerUrl"
              type="url"
              value={mcpServerUrl}
              onChange={(e) => setMcpServerUrl(e.target.value)}
              className="w-full bg-[#030304] border border-purple-500/20 rounded-2xl px-4 py-3 text-white text-sm font-mono focus:outline-none focus:border-purple-500/40 focus:ring-1 focus:ring-purple-500/30 transition-all placeholder:text-white/20"
              placeholder="https://api.wisprflow.ai/connect/mcp"
            />
            <p className="text-[11px] font-mono text-white/40 mt-1.5">
              Official Wispr Flow Model Context Protocol endpoint (https://api.wisprflow.ai/connect/mcp) for authorised meeting notes, transcripts, scratchpad notes, and calendar context.
            </p>
          </div>

          <div className="pt-6 border-t border-white/[0.06]">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 bg-white text-black font-sans font-bold text-xs rounded-full hover:bg-neutral-200 disabled:opacity-40 shadow-[0_0_20px_rgba(255,255,255,0.2)] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin"></span>
                  <span>Creating Requisition...</span>
                </>
              ) : (
                <>
                  <span>Create Job Posting</span>
                  <span>→</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
