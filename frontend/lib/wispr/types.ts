export type SpeakerRole =
  | 'CANDIDATE'
  | 'PRIYA_LEAD'
  | 'ARJUN_CHALLENGER'
  | 'HR_EVALUATOR'
  | 'RECRUITER'
  | 'SYSTEM';

export type SupportedLanguageMode = 'en-US' | 'en-IN' | 'hi-en';

export interface WisprTranscriptStatement {
  id: string;
  speaker: string;
  speakerRole: SpeakerRole;
  round: string;
  text: string;
  originalText?: string;
  timestamp: string; // ISO 8601 UTC or formatted
  displayTime: string; // e.g. "01:24" or "14:32:10 IST"
  language: SupportedLanguageMode;
  technicalTerms: string[];
  isPreliminary: boolean;
  isReviewed: boolean;
  reviewedBy?: string;
  reviewedAt?: string;
  topic?: string;
  confidence?: number;
}

export interface WisprQuestionExtract {
  id: string;
  interviewer: 'Priya Sharma' | 'Arjun Mehta' | string;
  interviewerRole: string;
  round: string;
  question: string;
  timestamp: string;
  candidateAnswerSummary: string;
  candidateVerbatimQuote?: string;
  answerQuality: 'COMPLETE' | 'PARTIAL' | 'UNANSWERED';
}

export interface WisprTechnicalConcept {
  concept: string;
  category: 'Language' | 'Architecture' | 'Algorithm' | 'Infrastructure' | 'Database' | 'AI/ML' | 'Concurrency';
  depthDemonstrated: 'DEEP' | 'WORKING' | 'SURFACE';
  context: string;
  mentionedBy: string;
}

export interface WisprActionItem {
  id: string;
  task: string;
  owner: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  status: 'PENDING' | 'COMPLETED';
  linkedTopic?: string;
  dueDate?: string;
}

export interface WisprMinutesOfMeeting {
  id: string;
  interviewId: string;
  applicationId: string;
  candidateId?: string;
  candidateName: string;
  jobTitle: string;
  generatedAt: string;
  isPreliminarySource: boolean;
  entireInterviewSummary: string;
  conciseSummary: string;
  detailedSummary: string;
  priyaQuestions: WisprQuestionExtract[];
  arjunQuestions: WisprQuestionExtract[];
  candidateAnswersSummary: Array<{
    questionAskedBy: string;
    question: string;
    answerSummary: string;
    keyQuote?: string;
    timestamp: string;
  }>;
  technicalConceptsDiscussed: WisprTechnicalConcept[];
  keyDecisionsAndDiscussionPoints: string[];
  actionItemsAndFollowUps: WisprActionItem[];
}

export interface WisprInterviewIntelligence {
  interviewId: string;
  applicationId: string;
  generatedAt: string;
  topicsCovered: Array<{
    topic: string;
    importance: 'CRITICAL' | 'HIGH' | 'MEDIUM';
    statementCount: number;
    summary: string;
  }>;
  topicWiseTranscript: Array<{
    topic: string;
    keyTakeaway: string;
    statements: WisprTranscriptStatement[];
  }>;
  candidateExplanations: {
    projects: Array<{
      title: string;
      candidateExplanation: string;
      architectureDetails: string;
      timestamp: string;
      statementId?: string;
    }>;
    architectures: Array<{
      system: string;
      explanation: string;
      tradeOffsMentioned: string[];
      timestamp: string;
      statementId?: string;
    }>;
    algorithms: Array<{
      algorithm: string;
      explanation: string;
      complexityMentioned: string;
      timestamp: string;
      statementId?: string;
    }>;
  };
  highlightedTechnicalAnswers: Array<{
    statementId: string;
    speaker: string;
    questionContext: string;
    answerQuote: string;
    timestamp: string;
    whyImportant: string;
    concepts: string[];
  }>;
  unansweredAndIncomplete: Array<{
    questionAskedBy: string;
    question: string;
    timestamp: string;
    status: 'UNANSWERED' | 'INCOMPLETE';
    whatWasMissing: string;
  }>;
  evidenceLinkedSummaries: Array<{
    claimOrFinding: string;
    category: 'STRENGTH' | 'FURTHER_EVALUATION' | 'TECHNICAL_DEPTH';
    linkedEvidenceQuote: string;
    timestamp: string;
    speaker: string;
    round: string;
  }>;
  candidateStrengths: string[];
  areasRequiringFurtherEvaluation: string[];
  suggestedFollowUpQuestions: Array<{
    question: string;
    targetTopic: string;
    rationale: string;
    suggestedInterviewer: 'Priya Sharma' | 'Arjun Mehta' | 'Hiring Committee';
  }>;
  scoringBoundaryNotice: string;
}

export interface WisprRecruiterNote {
  id: string;
  applicationId: string;
  candidateId?: string;
  authorName: string;
  authorRole: string;
  category:
    | 'CANDIDATE_FEEDBACK'
    | 'EVALUATION_NOTE'
    | 'HIRING_UPDATE'
    | 'INTERNAL_COMMENT'
    | 'ASSESSMENT_INSTRUCTION';
  text: string;
  dictatedViaWispr: boolean;
  language: SupportedLanguageMode;
  technicalTermsPreserved: string[];
  createdAt: string;
}

export interface WisprNotetakerMeeting {
  id: string;
  title: string;
  meetingType: 'HIRING_DEBRIEF' | 'RECRUITER_SYNC' | 'INTAKE_MEETING' | 'CANDIDATE_CHECKIN' | 'OFFER_CALIBRATION';
  startTime: string;
  endTime: string;
  participants: Array<{
    name: string;
    email: string;
    role: string;
    consentGranted: boolean;
  }>;
  consentGranted: boolean;
  consentTimestamp: string;
  linkedApplicationId?: string;
  linkedJobId?: string;
  linkedCandidateName?: string;
  linkedJobTitle?: string;
  summary: string;
  conciseSummary?: string;
  keyDecisions: string[];
  actionItems: WisprActionItem[];
  transcript: Array<{
    id: string;
    speaker: string;
    timestamp: string;
    text: string;
  }>;
  folders: Array<{ id: string; name: string }>;
  shareLink?: string;
  source: 'WISPR_NOTETAKER' | 'WISPR_MCP';
  shared?: boolean;
  ownerName?: string;
}

export interface WisprScratchpadNote {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
  linkedApplicationId?: string;
  linkedJobId?: string;
  tags: string[];
  source: 'WISPR_MCP' | 'WISPR_VOICE_DICTATION';
}

export interface WisprCalendarEvent {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  conferenceUrl?: string;
  attendees: Array<{ name: string; email: string; role?: string }>;
  preread?: string;
  linkedApplicationId?: string;
  linkedJobId?: string;
}

export interface WisprCommunicationIntelligence {
  applicationId: string;
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
  generatedAt: string;
  emailThreadSummary: string;
  pendingCommunicationTasks: Array<{
    id: string;
    task: string;
    urgency: 'HIGH' | 'MEDIUM' | 'LOW';
    dueBy: string;
    status: 'PENDING' | 'DONE';
  }>;
  unansweredInvitations: Array<{
    emailId: string;
    subject: string;
    sentAt: string;
    hoursElapsed: number;
    status: 'AWAITING_CANDIDATE_REPLY' | 'REMINDER_RECOMMENDED' | 'RESPONDED';
  }>;
  contextualEmailDrafts: Array<{
    id: string;
    type: 'FOLLOW_UP_REMINDER' | 'INTERVIEW_INVITATION' | 'TECHNICAL_CLARIFICATION' | 'OFFER_DISCUSSION';
    subject: string;
    body: string;
  }>;
  preMeetingHiringBrief: string;
  communicationHistory: Array<{
    id: string;
    direction: 'OUTBOUND' | 'INBOUND' | 'INTERNAL_WISPR_NOTE';
    subject: string;
    snippet: string;
    timestamp: string;
    actor: string;
  }>;
}

export type RecruiterRole =
  | 'LEAD_RECRUITER_ADMIN'
  | 'HIRING_MANAGER'
  | 'TECHNICAL_INTERVIEWER'
  | 'READ_ONLY_AUDITOR';

export type WisprConnectionState =
  | 'NOT_CONNECTED'
  | 'AUTHORIZATION_REQUIRED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'DEGRADED'
  | 'EXPIRED'
  | 'DISCONNECTED'
  | 'ERROR';

export interface WisprSettingsConfig {
  mcpEndpoint: string;
  mcpConnected: boolean;
  mcpAuthStatus: WisprConnectionState | 'AUTHORIZED' | 'FALLBACK_LOCAL';
  mcpLastSyncedAt: string;
  notetakerEnabled: boolean;
  voiceDictationEnabled: boolean;
  multilingualCodeSwitching: boolean;
  defaultLanguage: SupportedLanguageMode;
  preserveTechnicalVocabulary: boolean;
  requireExplicitConsent: boolean;
  encryptTranscriptsAtRest: boolean;
  encryptionAlgorithm: 'AES-256-GCM';
  retentionPolicyDays: 30 | 60 | 90 | 180 | 365;
  separateAccountBoundaries: boolean;
  neverUsePreliminaryForDecisions: boolean;
  activeRole: RecruiterRole;
  omnipanelIntegrations: {
    gmail: {
      connected: boolean;
      authMethod: string;
      account: string;
      capabilities: string[];
    };
    googleCalendar: {
      connected: boolean;
      authMethod: string;
      account: string;
      capabilities: string[];
    };
    github: {
      connected: boolean;
      authMethod: string;
      account: string;
      capabilities: string[];
    };
    linkedin: {
      connected: boolean;
      authMethod: string;
      account: string;
      capabilities: string[];
      partnerRestrictionNote: string;
    };
  };
}

export interface WisprAuditLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: RecruiterRole | 'CANDIDATE';
  accountBoundary: 'RECRUITER_ACCOUNT' | 'CANDIDATE_SESSION';
  action:
    | 'CONSENT_GRANTED'
    | 'CONSENT_DECLINED'
    | 'TRANSCRIPT_CAPTURED'
    | 'TRANSCRIPT_REVIEWED_EDITED'
    | 'TRANSCRIPT_FINAL_REFINED'
    | 'TRANSCRIPT_EXPORTED'
    | 'TRANSCRIPT_DELETED'
    | 'MOM_GENERATED'
    | 'INTELLIGENCE_GENERATED'
    | 'MCP_CONTEXT_RETRIEVED'
    | 'NOTETAKER_MEETING_CAPTURED'
    | 'VOICE_COMMAND_EXECUTED'
    | 'VOICE_DICTATION_SAVED'
    | 'SECURITY_SETTINGS_UPDATED'
    | 'WISPR_OAUTH_INITIATED'
    | 'WISPR_OAUTH_CONNECTED'
    | 'WISPR_OAUTH_DISCONNECTED'
    | 'WISPR_OAUTH_ERROR'
    | 'ORCHESTRATOR_QUERY';
  resourceType: 'INTERVIEW' | 'APPLICATION' | 'MEETING' | 'MCP' | 'JOB' | 'SETTINGS' | 'OAUTH' | 'ORCHESTRATOR';
  resourceId: string;
  details: string;
  encryptedAtRest: boolean;
}

export interface WisprToolDescriptor {
  name: string;
  description?: string;
  inputSchema?: Record<string, any>;
  category: 'MEETINGS' | 'TRANSCRIPTS' | 'NOTES' | 'CALENDAR' | 'OTHER';
  readOnly: boolean;
}

export interface WisprConnectionSummary {
  connectionId: string;
  organizationId: string;
  userId: string;
  status: WisprConnectionState;
  authenticated: boolean;
  mcpEndpoint: string;
  accountIdentity?: string;
  accountDisplayLabel: string;
  issuer?: string;
  discoveredToolCount: number;
  discoveredTools: WisprToolDescriptor[];
  capabilities: {
    meetings: boolean;
    transcripts: boolean;
    notes: boolean;
    calendar: boolean;
  };
  lastConnectedAt?: string;
  lastSyncedAt?: string;
  lastError?: string;
  updatedAt: string;
}

export interface WisprToolInvocationResult<T = any> {
  ok: boolean;
  state: WisprConnectionState;
  endpoint: string;
  toolName: string;
  data?: T;
  rawText?: string;
  structuredContent?: any;
  injectionWarning?: boolean;
  error?: string;
}
