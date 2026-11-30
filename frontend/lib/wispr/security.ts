import crypto from 'crypto';
import { RecruiterRole, SpeakerRole, SupportedLanguageMode } from './types';

const ENCRYPTION_KEY_HEX =
  process.env.WISPR_ENCRYPTION_KEY ||
  crypto.createHash('sha256').update('omnipanel-wisprflow-aes256-gcm-secret-key-2026').digest('hex');

/**
 * Encrypts sensitive transcript or credential strings using AES-256-GCM.
 */
export function encryptWisprData(plaintext: string): {
  ciphertext: string;
  iv: string;
  authTag: string;
  algorithm: 'AES-256-GCM';
} {
  const key = Buffer.from(ENCRYPTION_KEY_HEX, 'hex');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return {
    ciphertext: encrypted,
    iv: iv.toString('hex'),
    authTag,
    algorithm: 'AES-256-GCM',
  };
}

/**
 * Decrypts AES-256-GCM encrypted transcript or credential payload.
 */
export function decryptWisprData(payload: {
  ciphertext: string;
  iv: string;
  authTag: string;
}): string {
  try {
    const key = Buffer.from(ENCRYPTION_KEY_HEX, 'hex');
    const iv = Buffer.from(payload.iv, 'hex');
    const authTag = Buffer.from(payload.authTag, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(payload.ciphertext, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (e) {
    return '[Encrypted Transcript Payload - Decryption Key Required]';
  }
}

export type WisprPermissionAction =
  | 'VIEW_TRANSCRIPT'
  | 'EDIT_TRANSCRIPT'
  | 'DELETE_TRANSCRIPT'
  | 'EXPORT_TRANSCRIPT'
  | 'GENERATE_MOM'
  | 'ACCESS_MCP'
  | 'DICTATE_FEEDBACK'
  | 'MANAGE_SECURITY_SETTINGS';

/**
 * Role-Based Access Control (RBAC) matrix for Wispr Flow & Omnipanel operations.
 * Keeps recruiter and candidate account boundaries strictly separated.
 */
export function checkWisprPermission(
  role: RecruiterRole | 'CANDIDATE',
  action: WisprPermissionAction
): { allowed: boolean; reason?: string } {
  if (role === 'CANDIDATE') {
    if (action === 'VIEW_TRANSCRIPT') {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: 'Candidate sessions are strictly isolated from recruiter Wispr MCP, feedback dictation, and retention controls.',
    };
  }

  const permissions: Record<RecruiterRole, string[]> = {
    LEAD_RECRUITER_ADMIN: [
      'VIEW_TRANSCRIPT',
      'EDIT_TRANSCRIPT',
      'DELETE_TRANSCRIPT',
      'EXPORT_TRANSCRIPT',
      'GENERATE_MOM',
      'ACCESS_MCP',
      'DICTATE_FEEDBACK',
      'MANAGE_SECURITY_SETTINGS',
    ],
    HIRING_MANAGER: [
      'VIEW_TRANSCRIPT',
      'EDIT_TRANSCRIPT',
      'EXPORT_TRANSCRIPT',
      'GENERATE_MOM',
      'ACCESS_MCP',
      'DICTATE_FEEDBACK',
    ],
    TECHNICAL_INTERVIEWER: [
      'VIEW_TRANSCRIPT',
      'EDIT_TRANSCRIPT',
      'GENERATE_MOM',
      'DICTATE_FEEDBACK',
    ],
    READ_ONLY_AUDITOR: ['VIEW_TRANSCRIPT'],
  };

  const allowedList = permissions[role] || [];
  if (allowedList.includes(action)) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: `Role ${role} does not have permission to perform ${action}.`,
  };
}

/**
 * Dictionary of phonetically misheard technical terms -> exact canonical programming / system terms.
 */
const TECHNICAL_LEXICON_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bkube\s*ernetes\b|\bkuber\s*netes\b|\bk\s*8\s*s\b/gi, 'Kubernetes'],
  [/\bpost\s*gress\b|\bpost\s*gre\s*sql\b|\bpostgres\s*q\s*l\b/gi, 'PostgreSQL'],
  [/\btype\s*script\b/gi, 'TypeScript'],
  [/\bjava\s*script\b/gi, 'JavaScript'],
  [/\bnext\s*j\s*s\b|\bnext\s*dot\s*js\b/gi, 'Next.js'],
  [/\bnode\s*j\s*s\b|\bnode\s*dot\s*js\b/gi, 'Node.js'],
  [/\breact\s*j\s*s\b/gi, 'React'],
  [/\bweb\s*r\s*t\s*c\b/gi, 'WebRTC'],
  [/\bweb\s*sockets?\b/gi, 'WebSocket'],
  [/\bg\s*r\s*p\s*c\b/gi, 'gRPC'],
  [/\bopen\s*telemetry\b/gi, 'OpenTelemetry'],
  [/\bred\s*is\b|\bree\s*dis\b/gi, 'Redis'],
  [/\bapache\s*kafka\b|\bkafka\b/gi, 'Apache Kafka'],
  [/\braft\s*consensus\b/gi, 'Raft Consensus'],
  [/\bpaxos\b/gi, 'Paxos'],
  [/\bv\s*l\s*l\s*m\b/gi, 'vLLM'],
  [/\btensor\s*r\s*t\b/gi, 'TensorRT-LLM'],
  [/\bpy\s*torch\b/gi, 'PyTorch'],
  [/\bexcali\s*draw\b/gi, 'Excalidraw'],
  [/\bmedia\s*pipe\b/gi, 'MediaPipe'],
  [/\bmonaco\s*editor\b/gi, 'Monaco Editor'],
  [/\bo\s*of\s*1\b|\bbig\s*o\s*of\s*1\b|\bo\(1\)/gi, 'O(1)'],
  [/\bo\s*of\s*n\b|\bbig\s*o\s*of\s*n\b|\bo\(n\)/gi, 'O(N)'],
  [/\bo\s*of\s*log\s*n\b|\bo\(log\s*n\)/gi, 'O(log N)'],
  [/\bp\s*99\b|\bp\s*ninety\s*nine\b/gi, 'p99'],
  [/\bc\s*a\s*p\s*theorem\b/gi, 'CAP Theorem'],
  [/\ba\s*c\s*i\s*d\b/gi, 'ACID'],
  [/\bs\s*l\s*a\b/gi, 'SLA'],
  [/\bl\s*l\s*m\b/gi, 'LLM'],
  [/\br\s*a\s*g\b/gi, 'RAG'],
  [/\bm\s*c\s*p\b/gi, 'MCP'],
  [/\bwispr\s*flow\b|\bwhisper\s*flow\b/gi, 'Wispr Flow'],
  [/\bomni\s*panel\b/gi, 'Omnipanel AI'],
];

const TECHNICAL_VOCAB_PATTERNS: Array<{ term: string; regex: RegExp; category: string }> = [
  { term: 'TypeScript', regex: /\btypescript\b/i, category: 'Language' },
  { term: 'JavaScript', regex: /\bjavascript\b/i, category: 'Language' },
  { term: 'Python', regex: /\bpython\b/i, category: 'Language' },
  { term: 'Go', regex: /\b(golang|go\s+routines?|goroutines?|\bgo\b)\b/i, category: 'Language' },
  { term: 'Rust', regex: /\brust\b/i, category: 'Language' },
  { term: 'Kubernetes', regex: /\b(kubernetes|k8s|eks|gke)\b/i, category: 'Infrastructure' },
  { term: 'Apache Kafka', regex: /\b(kafka|event\s+streaming)\b/i, category: 'Architecture' },
  { term: 'Redis', regex: /\b(redis|pub\/?sub|cache\s+invalidation)\b/i, category: 'Database' },
  { term: 'PostgreSQL', regex: /\b(postgresql|postgres|connection\s+pooling|pgvector)\b/i, category: 'Database' },
  { term: 'WebRTC', regex: /\b(webrtc|agora|stun|turn)\b/i, category: 'Infrastructure' },
  { term: 'WebSocket', regex: /\bwebsockets?\b/i, category: 'Architecture' },
  { term: 'gRPC', regex: /\bgrpc\b/i, category: 'Architecture' },
  { term: 'Raft Consensus', regex: /\b(raft|paxos|consensus|split-brain)\b/i, category: 'Architecture' },
  { term: 'Sliding Window Rate Limiter', regex: /\b(sliding\s+window|rate\s+limiter|throttl(er|ing))\b/i, category: 'Algorithm' },
  { term: 'O(1) Time Complexity', regex: /\b(o\(1\)|o\(log\s*n\)|o\(n\)|time\s+complexity|space\s+complexity)\b/i, category: 'Algorithm' },
  { term: 'Concurrency & Mutex', regex: /\b(concurrency|mutex|deadlock|lock-free|atomic|thread|async)\b/i, category: 'Concurrency' },
  { term: 'CAP Theorem & Consistency', regex: /\b(cap\s+theorem|eventual\s+consistency|partition\s+tolerance|idempoten(t|cy))\b/i, category: 'Architecture' },
  { term: 'OpenTelemetry', regex: /\b(opentelemetry|distributed\s+tracing|prometheus|grafana)\b/i, category: 'Infrastructure' },
  { term: 'vLLM / LLM Inference', regex: /\b(vllm|tensorrt|llm|rag|embeddings?|vector\s+search|pytorch)\b/i, category: 'AI/ML' },
  { term: 'Next.js & React', regex: /\b(next\.?js|react|tailwind)\b/i, category: 'Language' },
];

/**
 * Preserves and normalizes technical terminology, programming languages, and industry-specific vocabulary.
 */
export function normalizeTechnicalTranscript(rawText: string): {
  normalizedText: string;
  technicalTerms: string[];
  detectedLanguage: SupportedLanguageMode;
} {
  let text = (rawText || '').trim();
  for (const [pattern, replacement] of TECHNICAL_LEXICON_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }

  // Capitalize start of sentence cleanly
  if (text.length > 0) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }

  const technicalTerms: string[] = [];
  for (const item of TECHNICAL_VOCAB_PATTERNS) {
    if (item.regex.test(text) && !technicalTerms.includes(item.term)) {
      technicalTerms.push(item.term);
    }
  }

  const detectedLanguage = detectLanguageMode(text);

  return {
    normalizedText: text,
    technicalTerms,
    detectedLanguage,
  };
}

/**
 * Detects English vs Hindi-English (Hinglish) code-switching or Devanagari script.
 */
export function detectLanguageMode(text: string): SupportedLanguageMode {
  // Check Devanagari Unicode range
  if (/[\u0900-\u097F]/.test(text)) {
    return 'hi-en';
  }
  // Check common Romanized Hindi / Hinglish conversational tokens used in Indian technical interviews
  const hinglishPattern =
    /\b(matlab|basically\s+kya|hum\s+log|karna|karte|hota\s+hai|kyunki|agar|lekin|accha|samajh|dekho|yahan\s+pe|iske\s+liye|thik\s+hai|aur\s+phir|jaise\s+ki)\b/i;
  if (hinglishPattern.test(text)) {
    return 'hi-en';
  }
  return 'en-US';
}

/**
 * Identifies and labels speaker roles across Priya Sharma (Lead), Arjun Mehta (Challenger), HR, and Candidate.
 */
export function identifySpeakerRole(speakerName: string, roundName?: string): {
  canonicalSpeaker: string;
  speakerRole: SpeakerRole;
} {
  const s = (speakerName || '').toLowerCase();
  if (s.includes('priya') || s.includes('primary') || s.includes('emily') || s.includes('lead')) {
    return {
      canonicalSpeaker: speakerName.includes('Priya') ? speakerName : 'Priya Sharma (Lead Interviewer)',
      speakerRole: 'PRIYA_LEAD',
    };
  }
  if (
    s.includes('arjun') ||
    s.includes('challenger') ||
    s.includes('vikram') ||
    s.includes('marcus') ||
    s.includes('specialist')
  ) {
    return {
      canonicalSpeaker: speakerName.includes('Arjun') ? speakerName : 'Arjun Mehta (Technical Challenger)',
      speakerRole: 'ARJUN_CHALLENGER',
    };
  }
  if (s.includes('sarah') || s.includes('hr') || s.includes('Elena') || (roundName || '').toLowerCase().includes('hr')) {
    if (!s.includes('candidate') && (s.includes('sarah') || s.includes('hr') || s.includes('interviewer'))) {
      return {
        canonicalSpeaker: speakerName,
        speakerRole: 'HR_EVALUATOR',
      };
    }
  }
  if (s.includes('system')) {
    return {
      canonicalSpeaker: 'System Telemetry',
      speakerRole: 'SYSTEM',
    };
  }
  if (s.includes('recruiter') || s.includes('madhav')) {
    return {
      canonicalSpeaker: speakerName,
      speakerRole: 'RECRUITER',
    };
  }
  return {
    canonicalSpeaker: speakerName || 'Candidate',
    speakerRole: 'CANDIDATE',
  };
}
