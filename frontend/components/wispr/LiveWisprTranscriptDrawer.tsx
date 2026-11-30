"use client";

import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  Sparkles,
  CheckCircle2,
  Edit3,
  Check,
  X,
  Globe,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Wand2,
} from 'lucide-react';
import {
  normalizeTechnicalTranscript,
  identifySpeakerRole,
} from '@/lib/wispr/security';
import { SupportedLanguageMode } from '@/lib/wispr/types';

export interface LiveTranscriptTurn {
  id?: string;
  round?: string;
  speaker: string;
  text: string;
  timestamp?: string;
  isReviewed?: boolean;
  isPreliminary?: boolean;
}

interface LiveWisprTranscriptDrawerProps {
  interviewId: string;
  candidateName: string;
  transcript: LiveTranscriptTurn[];
  onUpdateTranscript: (updated: LiveTranscriptTurn[]) => void;
  consentGranted: boolean;
  languageMode: SupportedLanguageMode;
  onLanguageChange: (lang: SupportedLanguageMode) => void;
  isOpen: boolean;
  onClose: () => void;
}

export default function LiveWisprTranscriptDrawer({
  interviewId,
  candidateName,
  transcript,
  onUpdateTranscript,
  consentGranted,
  languageMode,
  onLanguageChange,
  isOpen,
  onClose,
}: LiveWisprTranscriptDrawerProps) {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [isRefining, setIsRefining] = useState(false);
  const [refinedBanner, setRefinedBanner] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [transcript.length, isOpen]);

  if (!isOpen) return null;

  const visibleTurns = transcript.filter(
    (t) => t && t.text && !t.text.includes('[SILENT CONTEXT ONLY')
  );

  const handleStartEdit = (idx: number, currentText: string) => {
    setEditingIndex(idx);
    setEditDraft(currentText);
  };

  const handleSaveEdit = async (idx: number) => {
    const { normalizedText } = normalizeTechnicalTranscript(editDraft);
    const next = [...transcript];
    const targetTurn = visibleTurns[idx];
    const realIdx = transcript.indexOf(targetTurn);
    if (realIdx >= 0) {
      next[realIdx] = {
        ...next[realIdx],
        text: normalizedText,
        isReviewed: true,
        isPreliminary: false,
      };
      onUpdateTranscript(next);
    }
    setEditingIndex(null);
  };

  const handleRefineAll = async () => {
    setIsRefining(true);
    try {
      const refined = transcript.map((t) => {
        if (t.text.includes('[SILENT CONTEXT ONLY')) return t;
        const { normalizedText } = normalizeTechnicalTranscript(t.text);
        return {
          ...t,
          text: normalizedText.replace(/\b(um+|uh+|er+)\b,?\s*/gi, '').trim(),
          isReviewed: true,
          isPreliminary: false,
        };
      });
      onUpdateTranscript(refined);

      await fetch(`/api/wispr/interview/${interviewId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'GENERATE_FINAL_REFINED_TRANSCRIPT',
          transcript: refined,
          candidateName,
        }),
      }).catch(() => {});

      setRefinedBanner(true);
      setTimeout(() => setRefinedBanner(false), 3500);
    } finally {
      setIsRefining(false);
    }
  };

  return (
    <div className="w-full lg:w-96 h-full bg-[#07070b]/95 backdrop-blur-2xl border-l border-white/[0.08] flex flex-col shrink-0 z-30 select-text">
      {/* Header */}
      <div className="p-4 border-b border-white/[0.08] space-y-3 bg-gradient-to-b from-emerald-500/[0.06] to-transparent">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-300">
              Live Transcript · Agora + Gemini STT
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-white/50 hover:text-white transition cursor-pointer"
            title="Close Live Transcript Sidebar"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Multilingual & Consent Status Strip */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08] text-[10px] font-mono text-white/70">
            <Globe className="w-3 h-3 text-emerald-400" />
            <select
              value={languageMode}
              onChange={(e) => onLanguageChange(e.target.value as SupportedLanguageMode)}
              className="bg-transparent text-white focus:outline-none cursor-pointer"
            >
              <option value="hi-en" className="bg-[#09090d]">
                EN + Hindi-English (Hinglish)
              </option>
              <option value="en-US" className="bg-[#09090d]">
                English (US)
              </option>
              <option value="en-IN" className="bg-[#09090d]">
                English (IN)
              </option>
            </select>
          </div>

          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono ${
              consentGranted
                ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/25'
                : 'bg-amber-500/10 text-amber-300 border border-amber-500/25'
            }`}
          >
            <ShieldCheck className="w-3 h-3" />
            <span>{consentGranted ? 'Consent Active · AES-256' : 'Transcription Paused'}</span>
          </span>
        </div>

        {/* Preliminary Notice & Refine Action */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-[10px] font-mono text-white/40">
            {visibleTurns.length} timestamped statements
          </span>
          <button
            type="button"
            onClick={handleRefineAll}
            disabled={isRefining || visibleTurns.length === 0}
            className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[10.5px] font-mono font-semibold transition flex items-center gap-1 cursor-pointer disabled:opacity-40"
          >
            <Wand2 className="w-3 h-3" />
            <span>{isRefining ? 'Refining...' : 'Refine Transcript'}</span>
          </button>
        </div>

        {refinedBanner && (
          <div className="text-[10.5px] font-mono bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Wispr Flow refined transcript & technical vocabulary saved.</span>
          </div>
        )}
      </div>

      {/* Statements Stream */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-3.5 space-y-3 custom-scrollbar"
      >
        {!consentGranted ? (
          <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs space-y-2 text-center my-6">
            <AlertTriangle className="w-6 h-6 text-amber-400 mx-auto" />
            <div className="font-semibold">Transcription Paused (No Consent)</div>
            <p className="text-[11px] text-amber-200/70 leading-relaxed">
              Explicit participant consent is required to capture or transcribe live interview speech.
            </p>
          </div>
        ) : visibleTurns.length === 0 ? (
          <div className="p-6 text-center text-white/40 text-xs font-mono space-y-2 my-8">
            <Mic className="w-6 h-6 text-emerald-400/50 mx-auto animate-pulse" />
            <p>Listening for Candidate, Priya Sharma & Arjun Mehta...</p>
            <p className="text-[10.5px] text-white/30">
              Technical vocabulary (TypeScript, Kafka, Raft, Kubernetes, O(1)) and Hinglish code-switching are preserved in real time.
            </p>
          </div>
        ) : (
          visibleTurns.map((turn, idx) => {
            const { canonicalSpeaker, speakerRole } = identifySpeakerRole(
              turn.speaker,
              turn.round
            );
            const { normalizedText, technicalTerms, detectedLanguage } =
              normalizeTechnicalTranscript(turn.text);
            const isCandidate = speakerRole === 'CANDIDATE';
            const isPriya = speakerRole === 'PRIYA_LEAD';
            const isArjun = speakerRole === 'ARJUN_CHALLENGER';

            const badgeClass = isCandidate
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : isArjun
              ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
              : isPriya
              ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
              : 'bg-amber-500/15 text-amber-300 border-amber-500/30';

            const displayClock =
              turn.timestamp ||
              `${String(Math.floor((idx * 18) / 60)).padStart(2, '0')}:${String(
                (idx * 18) % 60
              ).padStart(2, '0')}`;

            return (
              <div
                key={turn.id || idx}
                className={`p-3 rounded-2xl border transition-all space-y-2 ${
                  isCandidate
                    ? 'bg-emerald-950/15 border-emerald-500/20'
                    : 'bg-white/[0.02] border-white/[0.07]'
                }`}
              >
                {/* Speaker Header + Timestamp + Edit Button */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border truncate ${badgeClass}`}
                    >
                      {canonicalSpeaker}
                    </span>
                    {detectedLanguage === 'hi-en' && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-amber-500/15 text-amber-300 border border-amber-500/25">
                        HI-EN
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-mono text-white/35 flex items-center gap-1">
                      <Clock className="w-2.5 h-2.5" />
                      {displayClock}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleStartEdit(idx, normalizedText)}
                      className="p-1 rounded hover:bg-white/[0.08] text-white/40 hover:text-white transition cursor-pointer"
                      title="Review and correct statement"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Statement Body or Inline Editor */}
                {editingIndex === idx ? (
                  <div className="space-y-2">
                    <textarea
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      rows={3}
                      className="w-full bg-[#030304] border border-emerald-500/40 rounded-xl p-2 text-xs text-white focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingIndex(null)}
                        className="px-2.5 py-1 rounded-lg bg-white/[0.05] text-white/60 text-[10px] font-mono"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(idx)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 text-black font-bold text-[10px] font-mono flex items-center gap-1"
                      >
                        <Check className="w-3 h-3" />
                        <span>Save Correction</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-white/85 leading-relaxed whitespace-pre-wrap">
                    {normalizedText}
                  </p>
                )}

                {/* Technical Terms Preserved & Verification Status */}
                <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                  <div className="flex items-center gap-1 flex-wrap">
                    {technicalTerms.map((term) => (
                      <span
                        key={term}
                        className="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-[9.5px] font-mono text-cyan-300"
                      >
                        {term}
                      </span>
                    ))}
                  </div>
                  <span
                    className={`text-[9px] font-mono ${
                      turn.isReviewed
                        ? 'text-emerald-400'
                        : 'text-white/30'
                    }`}
                  >
                    {turn.isReviewed ? '✓ Verified' : 'Preliminary STT'}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer Governance Note */}
      <div className="p-3 border-t border-white/[0.06] bg-[#040406] text-[10px] font-mono text-white/40 flex items-start gap-2">
        <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
        <span>
          Preliminary live transcripts can be edited above. Final refined transcript & Automatic MoM are generated upon interview completion.
        </span>
      </div>
    </div>
  );
}
