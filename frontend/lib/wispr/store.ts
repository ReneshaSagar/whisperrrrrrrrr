import { getDb, saveDb, Database } from '@/lib/db';
import {
  WisprSettingsConfig,
  WisprNotetakerMeeting,
  WisprScratchpadNote,
  WisprCalendarEvent,
  WisprRecruiterNote,
  WisprAuditLogEntry,
} from './types';

export const OFFICIAL_WISPR_MCP_ENDPOINT =
  (process.env.WISPR_MCP_ENDPOINT || 'https://api.wisprflow.ai/connect/mcp').replace(/\/+$/, '');

export interface WisprDatabaseSlice {
  wisprSettings: WisprSettingsConfig;
  wisprNotetakerMeetings: WisprNotetakerMeeting[];
  wisprScratchpadNotes: WisprScratchpadNote[];
  wisprCalendarEvents: WisprCalendarEvent[];
  wisprRecruiterNotes: WisprRecruiterNote[];
  wisprAuditLogs: WisprAuditLogEntry[];
}

export function getDefaultWisprSettings(): WisprSettingsConfig {
  const hasEmail = Boolean(process.env.RESEND_API_KEY || (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD));
  const hasGitHub = Boolean(process.env.GITHUB_TOKEN || process.env.GH_TOKEN);
  const hasLinkedIn = Boolean(process.env.BRIGHTDATA_API_TOKEN);

  return {
    mcpEndpoint: OFFICIAL_WISPR_MCP_ENDPOINT,
    mcpConnected: false,
    mcpAuthStatus: 'NOT_CONNECTED' as any,
    mcpLastSyncedAt: '',
    notetakerEnabled: false,
    voiceDictationEnabled: true,
    multilingualCodeSwitching: true,
    defaultLanguage: 'hi-en',
    preserveTechnicalVocabulary: true,
    requireExplicitConsent: true,
    encryptTranscriptsAtRest: true,
    encryptionAlgorithm: 'AES-256-GCM',
    retentionPolicyDays: 90,
    separateAccountBoundaries: true,
    neverUsePreliminaryForDecisions: true,
    activeRole: 'LEAD_RECRUITER_ADMIN',
    omnipanelIntegrations: {
      gmail: {
        connected: hasEmail,
        authMethod: 'OAuth 2.0 / Gmail SMTP + Resend Gateway',
        account: process.env.GMAIL_USER || 'Not configured',
        capabilities: [
          'Retrieve authorised email context',
          'Track candidate replies',
          'Draft invitations',
          'Send reminders and follow-ups',
        ],
      },
      googleCalendar: {
        connected: false,
        authMethod: 'Google Calendar OAuth 2.0 & ICS / Wispr Calendar MCP',
        account: 'Connect Wispr MCP or Google Calendar',
        capabilities: [
          'Retrieve availability',
          'Coordinate interview schedules',
          'Create events',
          'Reschedule and send invitations',
        ],
      },
      github: {
        connected: hasGitHub,
        authMethod: 'GitHub REST API v3 (Authorised PAT)',
        account: hasGitHub ? 'Configured via GITHUB_TOKEN' : 'Not configured',
        capabilities: [
          'Retrieve accessible candidate repositories',
          'Analyse projects, technologies and contributions',
        ],
      },
      linkedin: {
        connected: hasLinkedIn,
        authMethod: 'Permitted Partner API & Authorised Enrichment',
        account: hasLinkedIn ? 'Configured via BRIGHTDATA_API_TOKEN' : 'Not configured',
        capabilities: [
          'Enrich candidate profiles using permitted APIs and authorised access',
        ],
        partnerRestrictionNote:
          'LinkedIn data access is strictly governed by official API permissions and partner restrictions; never exposed as an automatic Wispr MCP feature.',
      },
    },
  };
}

/**
 * Ensures the database has initialized Wispr Flow slices without injecting fake seed meetings or mock OAuth status.
 */
export function ensureWisprStore(): { db: Database & WisprDatabaseSlice; mutated: boolean } {
  const db = getDb() as Database & WisprDatabaseSlice;
  let mutated = false;

  if (!db.wisprSettings) {
    db.wisprSettings = getDefaultWisprSettings();
    mutated = true;
  }
  if (!Array.isArray(db.wisprNotetakerMeetings)) {
    db.wisprNotetakerMeetings = [];
    mutated = true;
  }
  if (!Array.isArray(db.wisprScratchpadNotes)) {
    db.wisprScratchpadNotes = [];
    mutated = true;
  }
  if (!Array.isArray(db.wisprCalendarEvents)) {
    db.wisprCalendarEvents = [];
    mutated = true;
  }
  if (!Array.isArray(db.wisprRecruiterNotes)) {
    db.wisprRecruiterNotes = [];
    mutated = true;
  }
  if (!Array.isArray(db.wisprAuditLogs)) {
    db.wisprAuditLogs = [];
    mutated = true;
  }

  if (mutated) {
    saveDb(db);
  }
  return { db, mutated };
}

/**
 * Appends an immutable audit log entry for security and compliance tracking.
 */
export function appendWisprAuditLog(
  db: Database & Partial<WisprDatabaseSlice>,
  entry: Omit<WisprAuditLogEntry, 'id' | 'timestamp'> & { organizationId?: string; userId?: string }
): WisprAuditLogEntry {
  if (!db.wisprAuditLogs) db.wisprAuditLogs = [];
  if (!db.auditLogs) db.auditLogs = [];

  const timestamp = new Date().toISOString();
  const id = `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const fullEntry: WisprAuditLogEntry = {
    id,
    timestamp,
    actorName: entry.actorName,
    actorRole: entry.actorRole,
    accountBoundary: entry.accountBoundary,
    action: entry.action,
    resourceType: entry.resourceType,
    resourceId: entry.resourceId,
    details: entry.details,
    encryptedAtRest: entry.encryptedAtRest,
  };

  db.wisprAuditLogs.unshift(fullEntry);
  if (db.wisprAuditLogs.length > 250) {
    db.wisprAuditLogs = db.wisprAuditLogs.slice(0, 250);
  }

  db.auditLogs.unshift({
    id,
    organizationId: entry.organizationId || 'org_plantra_default',
    userId: entry.userId || 'usr_recruiter_default',
    actorName: entry.actorName,
    actorRole: entry.actorRole,
    action: entry.action,
    resourceType: entry.resourceType,
    resourceId: entry.resourceId,
    details: entry.details,
    timestamp,
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }

  return fullEntry;
}
