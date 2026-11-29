import { NextRequest, NextResponse } from 'next/server';
import { ensureWisprStore } from '@/lib/wispr/store';
import { buildWisprTranscriptStatements } from '@/lib/wispr/intelligenceEngine';
import { formatUtcToLocalTime } from '@/lib/wispr/mcpClient';

export async function GET(req: NextRequest) {
  try {
    const { db } = ensureWisprStore();
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').toLowerCase().trim();
    const sourceFilter = searchParams.get('source') || 'ALL'; // 'ALL' | 'INTERVIEWS' | 'MEETINGS'

    const interviewRecords = db.interviews.map((interview: any) => {
      const app = db.applications.find((a) => a.id === interview.applicationId);
      const cand = db.candidates.find((c) => c.id === app?.candidateId);
      const job = db.jobs.find((j) => j.id === app?.jobId);

      const statements =
        Array.isArray(interview.wisprStatements) && interview.wisprStatements.length > 0
          ? interview.wisprStatements
          : buildWisprTranscriptStatements(interview.transcript || [], interview.scheduledAt, false);

      return {
        id: interview.id,
        recordType: 'INTERVIEW_CONVERSATION' as const,
        applicationId: app?.id || interview.applicationId,
        candidateName: cand?.name || 'Candidate',
        jobTitle: job?.title || 'Engineering Role',
        date: interview.completedAt || interview.scheduledAt,
        dateLocal: formatUtcToLocalTime(interview.completedAt || interview.scheduledAt),
        status: interview.status,
        statementCount: statements.length,
        isRefined: Boolean(interview.wisprIsRefined),
        conciseSummary:
          interview.wisprMoM?.conciseSummary ||
          interview.scorecard?.overall_summary ||
          `Live multi-agent interview conversation between ${cand?.name || 'Candidate'}, Priya Sharma, and Arjun Mehta (${statements.length} statements).`,
        matchingStatements: q
          ? statements.filter(
              (s: any) =>
                s.text.toLowerCase().includes(q) ||
                s.speaker.toLowerCase().includes(q) ||
                (s.topic || '').toLowerCase().includes(q) ||
                (s.technicalTerms || []).some((t: string) => t.toLowerCase().includes(q))
            )
          : statements.slice(0, 4),
        allTechnicalTerms: Array.from(
          new Set(statements.flatMap((s: any) => s.technicalTerms || []))
        ),
      };
    });

    const filteredInterviews =
      sourceFilter === 'MEETINGS'
        ? []
        : interviewRecords.filter((rec) => {
            if (!q) return true;
            return (
              rec.candidateName.toLowerCase().includes(q) ||
              rec.jobTitle.toLowerCase().includes(q) ||
              rec.conciseSummary.toLowerCase().includes(q) ||
              rec.matchingStatements.length > 0
            );
          });

    const meetingRecords = (db.wisprNotetakerMeetings || []).map((m) => ({
      id: m.id,
      recordType: 'RECRUITER_MEETING' as const,
      title: m.title,
      meetingType: m.meetingType,
      linkedApplicationId: m.linkedApplicationId,
      linkedCandidateName: m.linkedCandidateName,
      linkedJobTitle: m.linkedJobTitle,
      date: m.startTime,
      dateLocal: formatUtcToLocalTime(m.startTime),
      summary: m.summary,
      conciseSummary: m.conciseSummary || m.summary,
      matchingTurns: q
        ? m.transcript.filter(
            (t) =>
              t.text.toLowerCase().includes(q) || t.speaker.toLowerCase().includes(q)
          )
        : m.transcript.slice(0, 3),
      actionItems: m.actionItems,
      shareLink: m.shareLink,
    }));

    const filteredMeetings =
      sourceFilter === 'INTERVIEWS'
        ? []
        : meetingRecords.filter((m) => {
            if (!q) return true;
            return (
              m.title.toLowerCase().includes(q) ||
              m.summary.toLowerCase().includes(q) ||
              (m.linkedCandidateName || '').toLowerCase().includes(q) ||
              (m.linkedJobTitle || '').toLowerCase().includes(q) ||
              m.matchingTurns.length > 0
            );
          });

    return NextResponse.json({
      ok: true,
      query: q,
      interviews: filteredInterviews,
      meetings: filteredMeetings,
      totalMatches: filteredInterviews.length + filteredMeetings.length,
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
