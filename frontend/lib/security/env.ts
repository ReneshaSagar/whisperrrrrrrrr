export interface EnvValidationReport {
  valid: boolean;
  environment: string;
  coreInterviewReady: boolean;
  llmReady: boolean;
  wisprOAuthMode: 'DYNAMIC_CLIENT_REGISTRATION' | 'PRE_REGISTERED_CLIENT';
  wisprEndpoint: string;
  encryptionConfigured: boolean;
  authSecretConfigured: boolean;
  optionalServices: {
    agora: boolean;
    gemini: boolean;
    github: boolean;
    linkedin: boolean;
    email: boolean;
  };
  warnings: string[];
  errors: string[];
}

let loggedStartupReport = false;

/**
 * Validates environment configuration at server runtime.
 * Distinguishes required production security parameters from optional external integrations
 * so the application never crashes on unconfigured optional integrations while failing fast
 * if critical security posture is misconfigured in production.
 */
export function validateServerEnv(forceLog = false): EnvValidationReport {
  const isProd = process.env.NODE_ENV === 'production';
  const warnings: string[] = [];
  const errors: string[] = [];

  const wisprEndpoint = (process.env.WISPR_MCP_ENDPOINT || 'https://api.wisprflow.ai/connect/mcp').replace(/\/+$/, '');
  const encryptionConfigured = Boolean(process.env.WISPR_TOKEN_ENCRYPTION_KEY || process.env.WISPR_ENCRYPTION_KEY);
  const authSecretConfigured = Boolean(process.env.AUTH_SECRET);

  const agoraReady = Boolean(
    process.env.AGORA_APP_ID &&
      process.env.AGORA_APP_CERTIFICATE &&
      process.env.AGORA_CUSTOMER_ID &&
      process.env.AGORA_CUSTOMER_SECRET
  );

  const geminiReady = Boolean(
    process.env.GEMINI_API_KEY ||
      process.env.GEMINI_DIRECT_API_KEY ||
      process.env.REQUESTY_API_KEY ||
      process.env.OPENAI_API_KEY
  );

  if (!encryptionConfigured) {
    if (isProd) {
      errors.push('Missing WISPR_TOKEN_ENCRYPTION_KEY in production environment.');
    } else {
      warnings.push('WISPR_TOKEN_ENCRYPTION_KEY not set — using local development fallback key.');
    }
  }

  if (!authSecretConfigured) {
    if (isProd) {
      errors.push('Missing AUTH_SECRET in production environment.');
    } else {
      warnings.push('AUTH_SECRET not set — using development session signing key.');
    }
  }

  if (!agoraReady) {
    warnings.push('Agora credentials incomplete — live WebRTC agent interviews require AGORA_APP_ID, AGORA_APP_CERTIFICATE, AGORA_CUSTOMER_ID, AGORA_CUSTOMER_SECRET.');
  }

  if (!geminiReady) {
    warnings.push('No LLM key configured (GEMINI_API_KEY / REQUESTY_API_KEY / OPENAI_API_KEY) — AI synthesis will return deterministic heuristic evaluation only.');
  }

  const report: EnvValidationReport = {
    valid: errors.length === 0,
    environment: process.env.NODE_ENV || 'development',
    coreInterviewReady: agoraReady && geminiReady,
    llmReady: geminiReady,
    wisprOAuthMode: process.env.WISPR_CLIENT_ID ? 'PRE_REGISTERED_CLIENT' : 'DYNAMIC_CLIENT_REGISTRATION',
    wisprEndpoint,
    encryptionConfigured,
    authSecretConfigured,
    optionalServices: {
      agora: agoraReady,
      gemini: geminiReady,
      github: Boolean(process.env.GITHUB_TOKEN || process.env.GH_TOKEN),
      linkedin: Boolean(process.env.BRIGHTDATA_API_TOKEN),
      email: Boolean(process.env.RESEND_API_KEY || (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD)),
    },
    warnings,
    errors,
  };

  if (!loggedStartupReport || forceLog) {
    loggedStartupReport = true;
    if (errors.length > 0) {
      console.error('[EnvValidation] Configuration errors:', errors);
    }
    if (warnings.length > 0 && process.env.NODE_ENV !== 'test') {
      console.info('[EnvValidation] Optional/dev notices:', warnings.length, 'warning(s)');
    }
  }

  return report;
}
