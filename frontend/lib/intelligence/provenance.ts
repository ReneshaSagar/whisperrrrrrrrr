import {
  EvidenceClassificationType,
  SourceProvenance,
  TranscriptSegmentRecord,
} from '@/lib/db';

export interface ProvenanceEvidenceItem {
  id: string;
  classification: EvidenceClassificationType;
  content: string;
  provenance: SourceProvenance;
  isUntrustedExternalContext?: boolean;
}

/**
 * Wraps a candidate transcript segment strictly as CANDIDATE_DIRECT_EVIDENCE
 * without fabricating timestamps, confidence, or speakers.
 */
export function buildCandidateTranscriptProvenance(
  seg: TranscriptSegmentRecord,
  candidateId?: string,
  jobId?: string
): ProvenanceEvidenceItem {
  return {
    id: `ev_${seg.id}`,
    classification:
      seg.speakerRole === 'CANDIDATE' ? 'CANDIDATE_DIRECT_EVIDENCE' : 'INTERVIEWER_OBSERVATION',
    content: seg.text,
    provenance: {
      sourceSystem: 'AGORA_GEMINI_LIVE',
      sourceRecordId: seg.id,
      sourceDate: seg.startTimestamp || seg.createdAt,
      speaker: seg.speaker,
      timestamp: seg.startTimestamp,
      sourceType:
        seg.speakerRole === 'CANDIDATE' ? 'CANDIDATE_DIRECT_EVIDENCE' : 'INTERVIEWER_OBSERVATION',
      retrievedAt: new Date().toISOString(),
      candidateId,
      jobId,
      confidence: seg.confidence,
    },
  };
}

export function buildJobRequirementProvenance(params: {
  jobId: string;
  jobTitle: string;
  requirements: string;
}): ProvenanceEvidenceItem {
  const now = new Date().toISOString();
  return {
    id: `ev_job_${params.jobId}`,
    classification: 'JOB_REQUIREMENT',
    content: `Role: ${params.jobTitle}\n${params.requirements}`,
    provenance: {
      sourceSystem: 'OMNIPANEL_ATS',
      sourceRecordId: params.jobId,
      sourceDate: now,
      sourceType: 'JOB_REQUIREMENT',
      retrievedAt: now,
      jobId: params.jobId,
    },
  };
}

export function buildEvaluationObservationProvenance(params: {
  interviewId: string;
  candidateId?: string;
  jobId?: string;
  summary: string;
  date: string;
}): ProvenanceEvidenceItem {
  return {
    id: `ev_eval_${params.interviewId}`,
    classification: 'INTERVIEWER_OBSERVATION',
    content: params.summary,
    provenance: {
      sourceSystem: 'OMNIPANEL_ATS',
      sourceRecordId: params.interviewId,
      sourceDate: params.date,
      sourceType: 'INTERVIEWER_OBSERVATION',
      retrievedAt: new Date().toISOString(),
      candidateId: params.candidateId,
      jobId: params.jobId,
    },
  };
}

/**
 * Separates mixed evidence items into distinct epistemic buckets so recruiter discussions
 * or AI inferences NEVER contaminate direct candidate interview evidence.
 */
export function partitionEvidenceByClassification(items: ProvenanceEvidenceItem[]) {
  return {
    candidateDirectEvidence: items.filter((i) => i.classification === 'CANDIDATE_DIRECT_EVIDENCE'),
    interviewerObservations: items.filter((i) => i.classification === 'INTERVIEWER_OBSERVATION'),
    panelDiscussions: items.filter((i) => i.classification === 'PANEL_DISCUSSION'),
    recruiterContext: items.filter((i) => i.classification === 'RECRUITER_CONTEXT'),
    jobRequirements: items.filter((i) => i.classification === 'JOB_REQUIREMENT'),
    aiInferences: items.filter((i) => i.classification === 'AI_INFERENCE'),
  };
}
