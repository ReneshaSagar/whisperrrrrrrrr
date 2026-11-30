"use client";
import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';

export default function ScheduleInterviewPage() {
  const router = useRouter();
  const routeParams = useParams<{ id: string }>();
  const appId = typeof routeParams?.id === 'string' ? routeParams.id : '';

  const [date, setDate] = useState(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  });
  const [time, setTime] = useState('16:00');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    // Recover and clean accidental native GET query params (?date=...&time=...) if present
    if (typeof window !== 'undefined' && window.location.search) {
      const sp = new URLSearchParams(window.location.search);
      const qDate = sp.get('date');
      const qTime = sp.get('time');
      if (qDate) setDate(qDate);
      if (qTime) setTime(qTime);
      if ((qDate || qTime) && appId) {
        window.history.replaceState(null, '', `/admin/applications/${appId}/schedule`);
      }
    }
  }, [appId]);

  const submitSchedule = async () => {
    setErrorMsg(null);
    if (!appId) {
      setErrorMsg('Application ID could not be resolved from the URL.');
      return;
    }
    if (!date || !time) {
      setErrorMsg('Please select both an interview date and time.');
      return;
    }

    const parsedDate = new Date(`${date}T${time}`);
    if (isNaN(parsedDate.getTime())) {
      setErrorMsg('Invalid date or time selected. Please choose a valid schedule slot.');
      return;
    }

    setLoading(true);
    const scheduledAt = parsedDate.toISOString();

    try {
      const res = await fetch('/api/interviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applicationId: appId, scheduledAt }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.interview?.id) {
        router.push(`/admin/interviews/${data.interview.id}/blueprint`);
        return;
      }
      if (res.ok) {
        router.push('/admin/schedule');
        return;
      }
      setErrorMsg(data.error || `Failed to schedule interview (HTTP ${res.status}).`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Network error while scheduling interview.');
    } finally {
      setLoading(false);
    }
  };

  const handleSchedule = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await submitSchedule();
  };

  return (
    <div className="max-w-xl mx-auto mt-8 pb-16">
      <Link
        href={appId ? `/admin/applications/${appId}` : '/admin/jobs'}
        className="px-3 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-white/60 hover:text-white hover:border-white/20 transition-all font-mono text-xs inline-flex items-center gap-1.5 mb-6"
      >
        <span>←</span> Back to Application
      </Link>

      <div className="bg-[#0a0a0d] p-8 sm:p-10 rounded-3xl border border-white/[0.08] shadow-[0_0_50px_rgba(0,0,0,0.5)] relative overflow-hidden">
        <div className="inline-flex items-center gap-2 font-mono text-[11px] text-cyan-300 bg-cyan-500/10 px-3 py-0.5 rounded-full border border-cyan-500/20 mb-4">
          <span>📅</span> SESSION DISPATCH
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mb-2">Schedule AI Interview</h1>
        <p className="text-xs text-white/50 mb-6 leading-relaxed">
          Select a date and time to orchestrate the multi-agent AI interview panel and generate the interview blueprint.
        </p>

        {errorMsg && (
          <div className="mb-5 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center justify-between gap-3">
            <span>{errorMsg}</span>
            {errorMsg.toLowerCase().includes('already scheduled') && (
              <Link
                href="/admin/schedule"
                className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white font-mono text-[11px] shrink-0"
              >
                View Schedule →
              </Link>
            )}
          </div>
        )}

        <form onSubmit={handleSchedule} className="space-y-5">
          <div>
            <label className="block text-xs font-mono font-bold uppercase tracking-wider text-white/60 mb-2">
              Interview Date
            </label>
            <input
              name="date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full bg-[#030304] border border-white/[0.1] rounded-2xl px-4 py-3 text-white text-sm font-mono focus:outline-none focus:border-white/30 focus:ring-1 focus:ring-white/20 transition-all"
            />
          </div>

          <div>
            <label className="block text-xs font-mono font-bold uppercase tracking-wider text-white/60 mb-2">
              Interview Time (Local)
            </label>
            <input
              name="time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              required
              className="w-full bg-[#030304] border border-white/[0.1] rounded-2xl px-4 py-3 text-white text-sm font-mono focus:outline-none focus:border-white/30 focus:ring-1 focus:ring-white/20 transition-all"
            />
          </div>

          <div className="pt-6 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={submitSchedule}
              disabled={loading || !appId}
              className="w-full py-3.5 bg-white text-black font-sans font-bold text-xs rounded-full hover:bg-neutral-200 disabled:opacity-40 shadow-[0_0_20px_rgba(255,255,255,0.2)] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin"></span>
                  <span>Scheduling Session...</span>
                </>
              ) : (
                <>
                  <span>Confirm Schedule & Generate Blueprint</span>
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

