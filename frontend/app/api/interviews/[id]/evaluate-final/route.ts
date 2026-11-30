import { NextRequest, NextResponse } from 'next/server';
import { getDb, saveDb, resolveInterview } from '@/lib/db';
import OpenAI from 'openai';
import { getAiClient } from '@/lib/aiClient';
import {
  calculateFinalAggregateScore,
  FinalScoreAggregation
} from '@/lib/interview/scoringConfig';
import {
  buildWisprTranscriptStatements,
  generateWisprMoM,
  generateWisprInterviewIntelligence,
} from '@/lib/wispr/intelligenceEngine';
import { encryptWisprData } from '@/lib/wispr/security';
import { appendWisprAuditLog } from '@/lib/wispr/store';

/**
 * Heuristically analyzes candidate responses from full multi-round transcript.
 */
function analyzeCandidateFullTranscript(transcript: any[]) {
  const interviewerTokens = [
    'priya', 'arjun', 'sarah', 'vikram', 'marcus', 'elena', 'aryan', 'maya', 'rohan', 'ananya',
    'interviewer', 'ai', 'system', 'lead', 'specialist', 'panel', 'hr', 'talent', 'proctor', 'agent'
  ];

  const candidateUtterances = transcript.filter((t: any) => {
    const sp = (t.speaker || '').toLowerCase();
    return !interviewerTokens.some(token => sp.includes(token));
  });

  const totalCandidateWords = candidateUtterances.reduce((acc, t) => acc + (t.text || '').split(/\s+/).filter(Boolean).length, 0);
  const isCompletelySilent = candidateUtterances.length === 0 || totalCandidateWords === 0;
  const isVirtuallySilent = totalCandidateWords < 5;
  
  const techPattern = /\b(api|array|async|await|batch|binary|buffer|cache|channel|cluster|complexity|concurrency|database|deadlock|dict|distributed|event|goroutine|grpc|hash|hashmap|http|index|json|kafka|latency|limiter|list|lock|log|map|memory|message|microservice|mutex|network|node|optimize|packet|partition|pipeline|pointer|postgres|process|proto|pubsub|query|queue|raft|rate|redis|replica|request|scale|server|service|set|sliding|socket|stream|sync|tcp|thread|throttle|throughput|timeout|transaction|tree|vector|webrtc|websocket|window|code|function|class|method)\b/gi;
  const behavioralPattern = /\b(team|collab|collaboration|lead|leadership|conflict|agree|disagree|feedback|learn|learned|mistake|failure|ownership|responsible|responsibility|project|deadline|challenge|pressure|resolved|worked|helped|mentor|culture|stakeholder|manager|decision|situation|result|impact|initiative|engineering|deliver|delivery|production|incident|communicate|communication|handled|prioritize)\b/gi;
  const reasoningPattern = /\b(because|tradeoff|trade-off|latency|throughput|bottleneck|failure|failover|partition|replicate|consistent|isolated|asynchronous|concurrency|mutex|lock|deadlock|index|overhead|benchmark|complexity|o\(1\)|o\(n\)|distributed|handling|recovery|mitigate|reason|why|decided|approach|action|outcome|result|improved|solution)\b/gi;

  const verbatimQuotes: string[] = [];
  let substantiveCount = 0;
  let vagueCount = 0;
  let gibberishCount = 0;

  for (const u of candidateUtterances) {
    const txt = (u.text || '').trim();
    const words = txt.split(/\s+/).filter(Boolean);
    const techMatches = txt.match(techPattern) || [];
    const behMatches = txt.match(behavioralPattern) || [];
    const reasoningMatches = txt.match(reasoningPattern) || [];

    // Substantive answer: at least 10+ words with technical or behavioral or reasoning markers
    if (words.length >= 10 && (techMatches.length >= 1 || behMatches.length >= 1 || reasoningMatches.length >= 1)) {
      substantiveCount++;
      const quote = txt.slice(0, 140) + (txt.length > 140 ? '...' : '');
      if (!verbatimQuotes.includes(quote)) {
        verbatimQuotes.push(quote);
      }
    } else if (words.length >= 5) {
      vagueCount++;
      const quote = txt.slice(0, 140) + (txt.length > 140 ? '...' : '');
      if (!verbatimQuotes.includes(quote)) {
        verbatimQuotes.push(quote);
      }
    } else if (words.length > 3 && techMatches.length === 0 && behMatches.length === 0 && !/[a-zA-Z]{4,}/.test(txt)) {
      gibberishCount++;
    }
  }

  return {
    candidateUtteranceCount: candidateUtterances.length,
    totalCandidateWords,
    isCompletelySilent,
    isVirtuallySilent,
    substantiveCount,
    vagueCount,
    gibberishCount,
    verbatimQuotes,
    hasSubstantialEvidence: (substantiveCount >= 2 && totalCandidateWords >= 35) || totalCandidateWords >= 60,
    hasPartialEvidence: (substantiveCount >= 1 || vagueCount >= 1) && totalCandidateWords >= 15
  };
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const resolvedParams = await params;
    const interviewId = resolvedParams.id;
    
    let body: any = {};
    try {
      body = await req.json();
    } catch (e) {
      // Body is optional
    }

    const db = getDb();
    const interview = resolveInterview(db, interviewId);
    
    const application = db.applications.find(a => a.id === interview.applicationId);
    const candidate = db.candidates.find(c => c.id === application?.candidateId);
    const job = db.jobs.find(j => j.id === application?.jobId);
    const blueprint = db.blueprints.find(b => b.interviewId === interview.id || b.id === (interview as any).blueprintId);

    // Merge canonical normalized transcript segments with request body or legacy DB transcript
    const canonicalSegments = (db.transcriptSegments || []).filter(
      (s) => s.interviewId === interview.id
    );
    const transcript = (body?.transcript && body.transcript.length > 0)
      ? body.transcript
      : canonicalSegments.length > 0
        ? canonicalSegments.map((s) => ({ round: s.round, speaker: s.speaker, text: s.text, segmentId: s.id, timestamp: s.startTimestamp }))
        : (interview.transcript && interview.transcript.length > 0)
          ? interview.transcript
          : [];

    if (transcript.length > 0) {
      interview.transcript = transcript;
    }

    // Collect individual round results
    const existingEvaluations = interview.evaluations || [];
    let round1Eval = interview.round1Evaluation;
    let round2Eval = interview.round2Evaluation;
    let round3Eval = interview.round3Evaluation;

    const stats = analyzeCandidateFullTranscript(transcript);

    // Ensure Round 1 is always structured
    if (!round1Eval) {
      const r1 = existingEvaluations.find(e => 
        (e.round || '').toLowerCase().includes('coding') || 
        (e.round || '').toLowerCase().includes('round 1') ||
        (e.round || '').toLowerCase().includes('sliding')
      );
      const r1Score = r1 ? r1.score : (stats.isCompletelySilent ? 0 : stats.hasSubstantialEvidence ? 78 : stats.hasPartialEvidence ? 48 : stats.totalCandidateWords >= 15 ? 28 : 8);
      round1Eval = {
        roundName: r1?.round || 'Round 1: Practical Problem Solving & Codecraft',
        roundType: 'coding',
        score: r1Score,
        decision: r1Score >= 60 ? 'PASS' : 'FAIL',
        reason: r1?.reason || (r1Score >= 60 ? 'Candidate demonstrated algorithmic problem solving and system design in workspace.' : r1Score === 0 ? 'Candidate was completely silent and submitted zero code or architectural design in workspace.' : 'Candidate participated in practical workspace assessment with initial baseline engagement.'),
        workspaceEvidence: interview.round1Evidence || null
      };
      interview.round1Evaluation = round1Eval;
    }

    // Ensure Round 2 is always structured
    if (!round2Eval) {
      const r2 = existingEvaluations.find(e => 
        (e.round || '').toLowerCase().includes('technical') || 
        (e.round || '').toLowerCase().includes('round 2') ||
        (e.round || '').toLowerCase().includes('panel')
      );
      const r2Score = r2 ? r2.score : (stats.isCompletelySilent ? 0 : stats.hasSubstantialEvidence ? 76 : stats.hasPartialEvidence ? 45 : stats.totalCandidateWords >= 15 ? 25 : 7);
      round2Eval = {
        roundName: r2?.round || 'Round 2: Technical Interview Assessment',
        roundType: 'technical',
        score: r2Score,
        decision: r2Score >= 60 ? 'PASS' : 'FAIL',
        technicalBar: r2Score >= 70 ? 'met' : r2Score >= 55 ? 'borderline' : 'not_met',
        summary: r2?.reason || (r2Score >= 60 ? 'Candidate addressed distributed systems architecture and concurrency fundamentals.' : r2Score === 0 ? 'Candidate was completely silent during technical panel inquiries.' : 'Candidate participated in technical panel discussion covering baseline architecture concepts.'),
        reason: r2?.reason || (r2Score >= 60 ? 'Candidate addressed distributed systems architecture and concurrency fundamentals.' : r2Score === 0 ? 'Candidate was completely silent during technical panel inquiries.' : 'Candidate participated in technical panel discussion covering baseline architecture concepts.')
      };
      interview.round2Evaluation = round2Eval;
    }

    // Ensure Round 3 is always structured
    if (!round3Eval) {
      const r3 = existingEvaluations.find(e => 
        (e.round || '').toLowerCase().includes('hr') || 
        (e.round || '').toLowerCase().includes('culture') ||
        (e.round || '').toLowerCase().includes('behavioral') ||
        (e.round || '').toLowerCase().includes('round 3')
      );
      const r3Score = r3 ? r3.score : (stats.isCompletelySilent ? 0 : stats.hasSubstantialEvidence ? 80 : stats.hasPartialEvidence ? 38 : stats.totalCandidateWords >= 15 ? 22 : 18);
      round3Eval = {
        roundName: r3?.round || 'Round 3: Behavioral & Cultural Alignment',
        roundType: 'hr',
        score: r3Score,
        decision: r3Score >= 60 ? 'PASS' : 'FAIL',
        overallRecommendation: r3Score >= 75 ? 'Hire' : r3Score >= 60 ? 'Leaning Hire' : 'No Hire',
        reason: r3?.reason || (r3Score >= 60 ? 'Candidate demonstrated engineering ownership, communication, and team alignment.' : r3Score === 0 ? 'Candidate was completely silent during HR behavioral inquiries.' : 'Candidate completed the HR behavioral discussion with baseline communication.')
      };
      interview.round3Evaluation = round3Eval;
    }

    // Prepare list of round scores for deterministic aggregation: Coding 35%, Technical 50%, HR 15%
    const roundsForAggregation: Array<{ roundName: string; roundType: string; score: number }> = [
      {
        roundName: round1Eval.roundName || 'Round 1: Practical Problem Solving & Codecraft',
        roundType: 'coding',
        score: round1Eval.score
      },
      {
        roundName: round2Eval.roundName || 'Round 2: Technical Interview Assessment',
        roundType: 'technical',
        score: round2Eval.score
      },
      {
        roundName: round3Eval.roundName || 'Round 3: Behavioral & Cultural Alignment',
        roundType: 'hr',
        score: round3Eval.score
      }
    ];

    // Compute central deterministic aggregated score
    const scoreAggregation: FinalScoreAggregation = calculateFinalAggregateScore(roundsForAggregation);

    let rubric = {
      "Problem Solving & Algorithm Craft": "Evaluates implementation correctness, data structures, and edge-case handling (Round 1: Coding 35%)",
      "Distributed Systems & Architecture": "Evaluates architectural trade-offs, scalability, and system decomposition (Round 2: Technical 50%)",
      "Real-World Engineering Experience": "Validates claimed projects, failure modes, and engineering judgment (Round 2: Technical 50%)",
      "Ownership & Accountability": "Evaluates taking responsibility for outcomes, initiative, and delivery (Round 3: HR 15%)",
      "Collaboration & Cultural Alignment": "Evaluates team empathy, constructive conflict resolution, and values alignment (Round 3: HR 15%)",
      "Communication & Articulation": "Evaluates clarity, structured thinking, and active listening across all rounds"
    };

    if (blueprint?.blueprintJson) {
      try {
        const bp = JSON.parse(blueprint.blueprintJson);
        if (bp.rubric) rubric = bp.rubric;
      } catch (e) {}
    }

    const integrityEvents = interview.suspiciousEvents || [];
    const hasIntegrityFlags = integrityEvents.length > 0;
    const proctoringSummary = hasIntegrityFlags 
      ? JSON.stringify(integrityEvents.map(e => ({ type: e.type, details: e.details, timestamp: e.timestamp })))
      : "No integrity flags detected.";

    let scorecard: any = null;

    try {
      const systemInstruction = `You are the Lead Hiring Partner and Chief Technical Proctor at Plantra Labs.
Synthesize the complete multi-round interview results into a final executive scorecard.

CRITICAL SYNTHESIS INSTRUCTIONS:
1. MULTI-ROUND EVALUATION SUMMARY:
   Synthesize evidence from all rounds:
   - Round 1 (Coding & System Design): 35% weight
   - Round 2 (Technical Panel): 50% weight
   - Round 3 (HR & Cultural Fit): 15% weight
2. ZERO-PARTICIPATION & SILENCE CIRCUIT BREAKER:
   - If candidate was completely silent (0 candidate words) or provided no answers across rounds and submitted no code, composite score MUST be 0 / 100 ("No Hire").
   - Never invent or hallucinate strengths or positive feedback if candidate was silent or submitted zero workspace code.
3. GROUNDED EVIDENCE & REALISTIC CALIBRATION:
   - Base all pillar ratings and overall recommendations strictly on substantiated proof (verbatim candidate quotes and concrete workspace outcomes).
   - DO NOT inflate scores for high-level buzzwords, 1-2 sentence hand-wavy answers, or unanswered questions.
   - If candidate was vague, brief, or skipped technical depth, score individual rubric pillars realistically with natural variance between 18-38 (e.g., Problem Solving: 25, Distributed Architecture: 20, Real-World Experience: 28, Ownership: 25, Collaboration: 30, Communication: 35) so the composite naturally sits around ~25-30 ("No Hire" or "Leaning No Hire").
   - NEVER assign uniform identical flat scores across all rubric pillars (e.g., avoid outputting 40-40-40 or 30-30-30 for every item).
   - Only award scores >= 70 when candidate provided deep architectural explanations, clear trade-off justification, or working code.
4. ADVISORY SIGNAL & ETHICAL FAIRNESS CONSTRAINTS:
   Align with the calculated multi-round score: ${scoreAggregation.finalScore}/100.
   - 85+: Strong Hire
   - 75-84: Hire
   - 60-74: Leaning Hire
   - 45-59: Leaning No Hire
   - <45 or integrity disqualification: No Hire / Disqualified
   - Strictly evaluate ONLY job-relevant engineering & collaboration competencies evidenced in the transcript and workspace.
   - NEVER evaluate protected characteristics, ethnicity, gender, mental health, or personality pathology.
   - NEVER penalize accent, non-native English phrasing, Hinglish code-switching, or speech speed as lack of technical competence.
   - This evaluation is an advisory evidence report for an authorized human hiring manager.

Return ONLY valid JSON matching this exact structure:
{
  "overall_recommendation": "Strong Hire" | "Hire" | "Leaning Hire" | "Leaning No Hire" | "No Hire" | "Disqualified / No Hire",
  "confidence": "HIGH" | "MEDIUM" | "LOW",
  "overall_summary": "A concise, professional executive assessment synthesizing candidate performance across coding, technical architecture, and HR rounds.",
  "strengths": ["<Specific demonstrated technical or behavioral strength with evidence>"],
  "weaknesses": ["<Specific missing trade-off, lack of depth, or unverified claim>"],
  "rubric_evaluations": [
    {
      "pillar": "<Competency Name e.g. Problem Solving & Algorithms, Distributed Architecture, Engineering Judgment, Ownership & Accountability, Collaboration & Culture, Communication>",
      "competencyScore": <number 0-100>,
      "round": "Round 1: Coding" | "Round 2: Technical" | "Round 3: HR" | "Cross-Round",
      "evidenceQuality": "STRONG" | "PARTIAL" | "VAGUE" | "NONE",
      "evidence": ["<Verbatim candidate quote or code snippet>"],
      "missingEvidence": ["<Specific edge case or trade-off missed>"],
      "confidence": "HIGH",
      "feedback": "<1-2 sentence assessment>"
    }
  ]
}`;

      const formattedTranscript = transcript.length > 0 
        ? transcript.map((t: any) => `[${t.speaker || 'Speaker'}]: ${t.text || ''}`).join('\n')
        : "No transcript data captured. Candidate was silent or absent.";

      const prompt = `
Candidate Name: ${candidate?.name || 'Candidate'}
Job Title: ${job?.title || 'Senior Software Engineer'}
Job Description: ${job?.description || 'Build scalable software systems'}

Round Evaluations Breakdown:
${JSON.stringify(scoreAggregation.rounds, null, 2)}
Computed Multi-Round Aggregate Score: ${scoreAggregation.finalScore}/100 (${scoreAggregation.formula})

Round 1 Workspace Snapshot:
${round1Eval ? JSON.stringify({
  codeSnippet: round1Eval.workspaceEvidence?.code?.slice(0, 300),
  language: round1Eval.workspaceEvidence?.language,
  testResults: round1Eval.workspaceEvidence?.codeExecutionResults,
  score: round1Eval.score
}, null, 2) : 'No Round 1 workspace data'}

Round 2 Technical Assessment Snapshot:
${round2Eval ? JSON.stringify({
  technicalBar: round2Eval.technicalBar,
  demonstratedExpertise: round2Eval.demonstratedExpertise,
  competencies: round2Eval.competencies ? Object.entries(round2Eval.competencies).map(([k, v]: any) => ({ name: k, score: v.score, weight: v.weight })) : [],
  validatedExperience: round2Eval.validatedExperience,
  areasOfConcern: round2Eval.areasOfConcern,
  score: round2Eval.score
}, null, 2) : 'No Round 2 specific structured assessment'}

Round 3 Behavioral Assessment Snapshot:
${round3Eval ? JSON.stringify({
  overallRecommendation: round3Eval.overallRecommendation,
  competencies: round3Eval.competencies?.map((c: any) => ({ name: c.competency, score: c.score, weight: c.weight })),
  behavioralStrengths: round3Eval.behavioralStrengths,
  behavioralConcerns: round3Eval.behavioralConcerns,
  keyMoments: round3Eval.keyMoments,
  culturalFitSummary: round3Eval.culturalFitSummary,
  score: round3Eval.score
}, null, 2) : 'No Round 3 behavioral assessment'}

Proctoring / Integrity Log:
${proctoringSummary}

Full Multi-Round Transcript:
${formattedTranscript}

Generate the JSON Scorecard.`;

      const { client: openai, model } = getAiClient();
      
      const response = await openai.chat.completions.create({
        model,
        messages: [
          { role: "system", content: systemInstruction },
          { role: "user", content: prompt }
        ],
        response_format: { type: "json_object" }
      });
      
      const resultText = response.choices[0].message.content || '{}';
      const parsed = JSON.parse(resultText.replace(/```json/g, '').replace(/```/g, '').trim());

      let finalScore = scoreAggregation.finalScore;
      let rec = parsed.overall_recommendation || scoreAggregation.recommendation;

      const isCandidateSilent = stats.isCompletelySilent || (stats.totalCandidateWords === 0 && (round1Eval?.score === 0 || !round1Eval?.workspaceEvidence?.code));

      // ── CIRCUIT BREAKER: Zero Participation Candidate ──────────────────
      if (isCandidateSilent) {
        finalScore = 0;
        rec = 'No Hire';
        parsed.overall_summary = "Candidate was completely silent and provided zero verbal responses or code submissions during the multi-round evaluation, resulting in an automatic failure across all assessed competencies.";
        parsed.strengths = ["No strengths demonstrated (candidate was completely silent and unresponsive)."];
        parsed.weaknesses = [
          "Candidate did not answer any interviewer questions across Coding, Technical Panel, or HR rounds.",
          "Zero code or architectural designs submitted in workspace."
        ];
        parsed.rubric_evaluations = Object.keys(rubric).map(pillar => ({
          pillar,
          competencyScore: 0,
          round: pillar.includes('Problem') ? 'Round 1: Coding' : pillar.includes('Architecture') || pillar.includes('Experience') ? 'Round 2: Technical' : pillar.includes('Ownership') || pillar.includes('Collaboration') ? 'Round 3: HR' : 'Cross-Round',
          evidenceQuality: "NONE",
          evidence: [],
          missingEvidence: ["No verbal response or workspace code provided during evaluation."],
          confidence: "HIGH",
          feedback: "Candidate was silent and provided zero demonstrable evidence for this competency."
        }));
      } else if (!stats.hasSubstantialEvidence && stats.substantiveCount === 0 && (!round1Eval || round1Eval.score < 50) && (!round2Eval || round2Eval.score < 50) && (!round3Eval || round3Eval.score < 50)) {
        // Enforce low/failing score if candidate only gave vague buzzwords
        finalScore = Math.min(finalScore, 35);
        rec = 'No Hire';
        parsed.overall_summary = "Candidate provided minimal or high-level buzzword answers without demonstrated algorithmic depth, architecture trade-offs, or clear behavioral examples.";
        if (!parsed.strengths || parsed.strengths.length === 0 || (parsed.strengths.length === 1 && parsed.strengths[0].includes('Practical problem solving'))) {
          parsed.strengths = stats.vagueCount > 0 ? ["Mentioned high-level engineering terminology"] : ["Attended interview session"];
        }
      }

      scorecard = {
        overall_recommendation: rec,
        overallScore: finalScore,
        confidence: parsed.confidence || 'HIGH',
        overall_summary: parsed.overall_summary || `Candidate completed the multi-round assessment with a composite score of ${finalScore}/100.`,
        multiRoundBreakdown: scoreAggregation.rounds,
        scoringFormula: scoreAggregation.formula,
        round1Evaluation: round1Eval || null,
        round2Evaluation: round2Eval || null,
        round3Evaluation: round3Eval || null,
        strengths: Array.isArray(parsed.strengths) ? parsed.strengths : ["Structured problem solving and algorithmic reasoning", "Constructive behavioral alignment and ownership"],
        weaknesses: Array.isArray(parsed.weaknesses) ? parsed.weaknesses : ["Could deepen quantitative benchmarking in distributed systems"],
        rubric_evaluations: Array.isArray(parsed.rubric_evaluations) && parsed.rubric_evaluations.length > 0 
          ? parsed.rubric_evaluations 
          : Object.keys(rubric).map(pillar => {
              const pLower = pillar.toLowerCase();
              let pScore = finalScore;
              if (!stats.hasSubstantialEvidence && finalScore < 60) {
                if (pLower.includes('problem') || pLower.includes('algorithm')) pScore = round1Eval?.score || 25;
                else if (pLower.includes('architecture') || pLower.includes('system')) pScore = round2Eval?.score ? Math.max(15, round2Eval.score - 5) : 20;
                else if (pLower.includes('experience')) pScore = round2Eval?.score || 28;
                else if (pLower.includes('ownership')) pScore = round3Eval?.score ? Math.max(15, round3Eval.score - 5) : 25;
                else if (pLower.includes('collaboration') || pLower.includes('cultural')) pScore = round3Eval?.score || 30;
                else if (pLower.includes('communication')) pScore = stats.totalCandidateWords >= 15 ? 35 : 20;
              }
              return {
                pillar,
                competencyScore: isCandidateSilent ? 0 : pScore,
                round: pillar.includes('Problem') ? 'Round 1: Coding' : pillar.includes('Architecture') || pillar.includes('Experience') ? 'Round 2: Technical' : pillar.includes('Ownership') || pillar.includes('Collaboration') ? 'Round 3: HR' : 'Cross-Round',
                evidenceQuality: isCandidateSilent ? "NONE" : finalScore >= 75 ? "STRONG" : finalScore >= 50 ? "PARTIAL" : "VAGUE",
                evidence: stats.verbatimQuotes.slice(0, 2),
                missingEvidence: finalScore >= 75 ? [] : ["Detailed trade-off analysis and architectural failure modes"],
                confidence: "HIGH",
                feedback: finalScore >= 60 ? "Evaluated across multi-round criteria." : "Candidate provided brief or high-level answers lacking technical depth."
              };
            })
      };

    } catch (llmErr) {
      console.warn('[evaluate-final] LLM evaluation fallback triggered:', llmErr);
      const isCandidateSilent = stats.isCompletelySilent || (stats.totalCandidateWords === 0 && (round1Eval?.score === 0 || !round1Eval?.workspaceEvidence?.code));
      const finalScore = isCandidateSilent ? 0 : (scoreAggregation.finalScore > 0 ? scoreAggregation.finalScore : (stats.hasSubstantialEvidence ? 75 : stats.hasPartialEvidence ? 28 : stats.totalCandidateWords >= 15 ? 24 : 0));
      const isHire = finalScore >= 75;
      const isPass = finalScore >= 60;

      scorecard = {
        overall_recommendation: isCandidateSilent ? "No Hire" : (scoreAggregation.recommendation || (isHire ? "Hire" : isPass ? "Leaning Hire" : "No Hire")),
        overallScore: finalScore,
        confidence: isCandidateSilent ? "HIGH" : "MEDIUM",
        overall_summary: isCandidateSilent
          ? "Candidate was completely silent and provided zero verbal responses or code submissions during the multi-round evaluation, resulting in an automatic failure across all assessed competencies."
          : isPass
            ? `Candidate completed the multi-round assessment for ${job?.title || 'the role'} with a composite score of ${finalScore}/100.`
            : `Candidate completed the multi-round assessment with a composite score of ${finalScore}/100. Responses were brief or superficial, failing to meet the bar for senior technical depth.`,
        multiRoundBreakdown: scoreAggregation.rounds,
        scoringFormula: scoreAggregation.formula,
        round1Evaluation: round1Eval || null,
        round2Evaluation: round2Eval || null,
        round3Evaluation: round3Eval || null,
        strengths: isCandidateSilent ? [
          "No strengths demonstrated (candidate was completely silent and unresponsive)."
        ] : isPass ? [
          "Practical problem solving in workspace and clear algorithmic approach",
          "Collaborative communication during live technical panel",
          "Accountability and positive cultural fit"
        ] : [
          "Familiarity with general high-level terminology and concepts"
        ],
        weaknesses: isCandidateSilent ? [
          "Candidate did not answer any interviewer questions across Coding, Technical Panel, or HR rounds.",
          "Zero code or architectural designs submitted in workspace."
        ] : isPass ? [
          "Could deepen quantitative benchmarking and metric tracking in system design"
        ] : [
          "Lacked concrete architectural trade-off justification and depth",
          "Superficial technical explanations without detailed failure mode handling",
          "Workspace implementation was incomplete or unverified"
        ],
        rubric_evaluations: Object.keys(rubric || {}).map(pillar => {
          const pLower = pillar.toLowerCase();
          let pScore = finalScore;
          if (!stats.hasSubstantialEvidence && finalScore < 60) {
            if (pLower.includes('problem') || pLower.includes('algorithm')) pScore = round1Eval?.score || 25;
            else if (pLower.includes('architecture') || pLower.includes('system')) pScore = round2Eval?.score ? Math.max(15, round2Eval.score - 5) : 20;
            else if (pLower.includes('experience')) pScore = round2Eval?.score || 28;
            else if (pLower.includes('ownership')) pScore = round3Eval?.score ? Math.max(15, round3Eval.score - 5) : 25;
            else if (pLower.includes('collaboration') || pLower.includes('cultural')) pScore = round3Eval?.score || 30;
            else if (pLower.includes('communication')) pScore = stats.totalCandidateWords >= 15 ? 35 : 20;
          }
          return {
            pillar,
            competencyScore: isCandidateSilent ? 0 : pScore,
            round: pillar.includes('Problem') ? 'Round 1: Coding' : pillar.includes('Architecture') || pillar.includes('Experience') ? 'Round 2: Technical' : pillar.includes('Ownership') || pillar.includes('Collaboration') ? 'Round 3: HR' : 'Cross-Round',
            evidenceQuality: isCandidateSilent ? "NONE" : isHire ? "STRONG" : isPass ? "PARTIAL" : "VAGUE",
            evidence: isCandidateSilent ? [] : stats.verbatimQuotes.slice(0, 2),
            missingEvidence: isCandidateSilent ? ["No verbal response or workspace code provided during evaluation."] : isHire ? [] : ["Detailed multi-region failover mechanics and concurrency trade-offs"],
            confidence: isCandidateSilent ? "HIGH" : "MEDIUM",
            feedback: isCandidateSilent ? "Candidate was silent and did not demonstrate this competency." : isPass ? "Demonstrated practical knowledge in discussion and code." : "Candidate provided brief or high-level answers lacking architectural depth."
          };
        })
      };
    }

    // Save scorecard and update interview status
    scorecard.human_decision_required = true;
    scorecard.evidence_classification_note = 'Competency scores reflect CANDIDATE_DIRECT_EVIDENCE from Agora + Gemini Live transcript and workspace execution.';
    interview.scorecard = scorecard;
    interview.status = 'COMPLETED';
    (interview as any).completedAt = new Date().toISOString();

    // Persist structured INTERVIEW_EVALUATION and COMPETENCY relational records
    try {
      if (!db.interviewEvaluations) db.interviewEvaluations = [];
      if (!db.competencies) db.competencies = [];
      const evalId = `eval_${interview.id}_${Date.now()}`;
      const nowIso = new Date().toISOString();
      const orgId = 'org_plantra_default';

      const compRecords = (scorecard.rubric_evaluations || []).map((re: any, idx: number) => ({
        id: `comp_${evalId}_${idx}`,
        evaluationId: evalId,
        name: re.pillar || `Competency ${idx + 1}`,
        jobRelevance: job?.title || 'Target Engineering Role',
        evidence: (Array.isArray(re.evidence) ? re.evidence : []).map((q: string) => ({
          quote: q,
          speaker: candidate?.name || 'Candidate',
          timestamp: nowIso,
          sourceType: 'CANDIDATE_DIRECT_EVIDENCE' as const,
        })),
        score: Number(re.competencyScore ?? 0),
        rationale: re.feedback || '',
        confidence: re.confidence === 'HIGH' ? 0.9 : re.confidence === 'LOW' ? 0.45 : 0.7,
        missingInformation: Array.isArray(re.missingEvidence) ? re.missingEvidence : [],
        followUpQuestions: (re.missingEvidence || []).map(
          (m: string) => `Probe candidate depth on: ${m}`
        ),
      }));

      db.competencies.push(...compRecords);
      db.interviewEvaluations.push({
        id: evalId,
        organizationId: orgId,
        interviewId: interview.id,
        applicationId: interview.applicationId,
        round: 'FINAL_COMPOSITE',
        competencies: compRecords,
        overallScore: Number(scorecard.overallScore ?? scoreAggregation.finalScore),
        humanDecisionRequired: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const activeSess = (db.interviewSessions || []).find((s) => s.interviewId === interview.id);
      if (activeSess) {
        activeSess.status = 'COMPLETED';
        activeSess.completedAt = nowIso;
        activeSess.updatedAt = nowIso;
      }
    } catch (evalPersistErr) {
      console.warn('[evaluate-final] Evaluation entity persistence warning:', evalPersistErr);
    }

    // ── Post-Interview Evidence Transcript Refinement & Omnipanel MoM Synthesis ──
    try {
      const refinedStatements = buildWisprTranscriptStatements(
        transcript,
        interview.scheduledAt,
        true
      );
      (interview as any).wisprStatements = refinedStatements;
      (interview as any).wisprIsRefined = true;
      (interview as any).wisprRefinedAt = new Date().toISOString();
      (interview as any).wisprEncryptedTranscript = encryptWisprData(JSON.stringify(refinedStatements));
      (interview as any).wisprEncryptedAt = new Date().toISOString();

      const autoMoM = generateWisprMoM({
        interviewId: interview.id,
        applicationId: application?.id || interview.applicationId,
        candidateId: candidate?.id,
        candidateName: candidate?.name || 'Candidate',
        jobTitle: job?.title || 'Senior Software Engineer',
        statements: refinedStatements,
        scorecard,
      });

      const autoIntelligence = generateWisprInterviewIntelligence({
        interviewId: interview.id,
        applicationId: application?.id || interview.applicationId,
        candidateName: candidate?.name || 'Candidate',
        jobTitle: job?.title || 'Senior Software Engineer',
        statements: refinedStatements,
        mom: autoMoM,
        scorecard,
      });

      (interview as any).wisprMoM = autoMoM;
      (interview as any).wisprIntelligence = autoIntelligence;

      if (application) {
        (application as any).wisprMoM = autoMoM;
        (application as any).wisprIntelligence = autoIntelligence;
      }

      appendWisprAuditLog(db as any, {
        actorName: 'Omnipanel Evidence Evaluation Engine',
        actorRole: 'LEAD_RECRUITER_ADMIN',
        accountBoundary: 'RECRUITER_ACCOUNT',
        action: 'MOM_GENERATED',
        resourceType: 'INTERVIEW',
        resourceId: interview.id,
        details: `Refined interview transcript (${refinedStatements.length} segments from Agora/Gemini Live), generated MoM, and persisted competency evaluation awaiting human approval for ${candidate?.name || 'Candidate'}.`,
        encryptedAtRest: true,
      });
    } catch (wisprErr) {
      console.warn('[evaluate-final] Auto-MoM warning:', wisprErr);
    }

    // Update application pipeline record
    if (application) {
      const rec = scorecard.overall_recommendation || 'Hire';
      const score = scorecard.overallScore ?? 75;

      application.status = 'UNDER_REVIEW';
      application.evaluationScore = score;
      application.evaluationSummary = scorecard.overall_summary || 'Autonomous multi-round practical coding, technical panel, and HR evaluation completed.';
      application.decisionStage = 'PENDING_HIRING_DECISION';
      application.decisionReason = `Multi-round assessment concluded with composite evaluation score ${score}/100. Scorecard synthesized for human hiring committee review.`;
    }

    saveDb(db);
    return NextResponse.json({
      success: true,
      scorecard,
      wisprMoM: (interview as any).wisprMoM || null,
      wisprIntelligence: (interview as any).wisprIntelligence || null,
    });
  } catch (error: any) {
    console.error('Final Evaluation error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
