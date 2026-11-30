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

export function buildWisprMeetingProvenance(params: {
  meetingId: string;
  title?: string;
  date: string;
  content: string;
  classification?: 'WISPR_MEETING' | 'PANEL_DISCUSSION';
  candidateId?: string;
  jobId?: string;
  isUntrustedExternalContext?: boolean;
}): ProvenanceEvidenceItem {
  const classification = params.classification || 'WISPR_MEETING';
  return {
    id: `ev_wm_${params.meetingId}`,
    classification,
    content: params.content,
    isUntrustedExternalContext: params.isUntrustedExternalContext ?? true,
    provenance: {
      sourceSystem: 'WISPR_MCP',
      sourceRecordId: params.meetingId,
      sourceDate: params.date,
      timestamp: params.date,
      sourceType: classification,
      retrievedAt: new Date().toISOString(),
      candidateId: params.candidateId,
      jobId: params.jobId,
    },
  };
}

export function buildWisprTranscriptProvenance(params: {
  meetingId: string;
  segmentId?: string;
  speaker?: string;
  timestamp?: string;
  date: string;
  content: string;
  candidateId?: string;
  jobId?: string;
}): ProvenanceEvidenceItem {
  const recId = params.segmentId
    ? `wispr_tx_${params.meetingId}#${params.segmentId}`
    : `wispr_tx_${params.meetingId}`;
  return {
    id: `ev_${recId}`,
    classification: 'WISPR_TRANSCRIPT',
    content: params.content,
    isUntrustedExternalContext: true,
    provenance: {
      sourceSystem: 'WISPR_MCP',
      sourceRecordId: recId,
      sourceDate: params.date,
      speaker: params.speaker,
      timestamp: params.timestamp || params.date,
      sourceType: 'WISPR_TRANSCRIPT',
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
    wisprMeetings: items.filter((i) => i.classification === 'WISPR_MEETING'),
    wisprTranscripts: items.filter((i) => i.classification === 'WISPR_TRANSCRIPT'),
    recruiterContext: items.filter((i) => i.classification === 'RECRUITER_CONTEXT'),
    jobRequirements: items.filter((i) => i.classification === 'JOB_REQUIREMENT'),
    aiInferences: items.filter((i) => i.classification === 'AI_INFERENCE'),
  };
}
