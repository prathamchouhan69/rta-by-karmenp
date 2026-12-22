export type ZohoSyncLevel = 'live' | 'practice' | 'disconnected' | 'degraded' | 'offline';
export type GoogleSyncLevel = 'connected' | 'expiring' | 'expired' | 'not_connected' | 'offline';

export interface ZohoSyncSummary {
  level: ZohoSyncLevel;
  label: string;
  detail: string;
  tone: 'cyan' | 'violet' | 'amber' | 'rose' | 'neutral';
  actionLabel: string;
}

export interface GoogleSyncSummary {
  level: GoogleSyncLevel;
  label: string;
  detail: string;
  tone: 'cyan' | 'amber' | 'rose' | 'neutral';
  actionLabel: string;
}

export function formatRelativeSyncAge(iso: string | null | undefined, nowMs = Date.now()): string {
  if (!iso) return 'Not synced yet';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 15) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function evaluateZohoSyncState(params: {
  isOnline: boolean;
  source: 'live' | 'practice' | 'demo' | string;
  ledgerConnected: boolean;
  zohoError4xx?: number | undefined;
  dc?: string | null | undefined;
  writeEnabled?: boolean | undefined;
  errorMessage?: string | null | undefined;
}): ZohoSyncSummary {
  if (!params.isOnline) {
    return {
      level: 'offline',
      label: 'Offline cache',
      detail: 'Showing cached ledger until connectivity returns.',
      tone: 'amber',
      actionLabel: 'Review queue',
    };
  }
  if ((params.zohoError4xx ?? 0) > 0) {
    return {
      level: 'degraded',
      label: 'Needs review',
      detail: `${params.zohoError4xx} draft(s) rejected by Zoho Books (4xx).`,
      tone: 'rose',
      actionLabel: 'Inspect queue',
    };
  }
  if (params.source === 'live' && params.ledgerConnected) {
    const region = params.dc ? ` · DC ${params.dc.toUpperCase()}` : '';
    const mode = params.writeEnabled === false ? ' · Read-only' : '';
    return {
      level: 'live',
      label: 'Connected live',
      detail: `Verbatim Zoho Books${region}${mode}`,
      tone: 'cyan',
      actionLabel: 'Open Money',
    };
  }
  if (params.source === 'practice') {
    return {
      level: 'practice',
      label: 'Practice mode',
      detail: 'Local practice ledger active — connect Zoho for live books.',
      tone: 'violet',
      actionLabel: 'Connect Zoho',
    };
  }
  return {
    level: 'disconnected',
    label: 'Disconnected',
    detail: params.errorMessage || 'Add Zoho Books credentials to sync live records.',
    tone: 'neutral',
    actionLabel: 'Configure Zoho',
  };
}

export function evaluateGoogleSyncState(params: {
  isOnline: boolean;
  hasToken: boolean;
  userEmail?: string | null;
  lastSyncedAt?: string | null;
  expiresAtMs?: number | null;
  nowMs?: number;
}): GoogleSyncSummary {
  const nowMs = params.nowMs ?? Date.now();
  if (!params.isOnline) {
    return {
      level: 'offline',
      label: 'Offline',
      detail: 'Google Workspace calls paused while offline.',
      tone: 'amber',
      actionLabel: 'Open Workspace',
    };
  }
  if (!params.hasToken) {
    return {
      level: params.userEmail ? 'expired' : 'not_connected',
      label: params.userEmail ? 'Reconnect needed' : 'Not connected',
      detail: params.userEmail
        ? `Session for ${params.userEmail} needs fresh OAuth token.`
        : 'Sign in with Google to sync Drive, Gmail, Calendar & Sheets.',
      tone: params.userEmail ? 'amber' : 'neutral',
      actionLabel: params.userEmail ? 'Reconnect' : 'Connect Google',
    };
  }
  if (typeof params.expiresAtMs === 'number' && Number.isFinite(params.expiresAtMs)) {
    const remainingMs = params.expiresAtMs - nowMs;
    if (remainingMs <= 0) {
      return {
        level: 'expired',
        label: 'Token expired',
        detail: 'Re-authenticate to continue live Google Workspace sync.',
        tone: 'rose',
        actionLabel: 'Reconnect',
      };
    }
    if (remainingMs <= 5 * 60 * 1000) {
      return {
        level: 'expiring',
        label: 'Expiring soon',
        detail: `Refresh needed in ${Math.max(1, Math.ceil(remainingMs / 60_000))}m.`,
        tone: 'amber',
        actionLabel: 'Refresh token',
      };
    }
  }
  const syncAge = params.lastSyncedAt ? ` · synced ${formatRelativeSyncAge(params.lastSyncedAt, nowMs)}` : '';
  return {
    level: 'connected',
    label: 'Connected',
    detail: `${params.userEmail || 'Google account active'}${syncAge}`,
    tone: 'cyan',
    actionLabel: 'Open Workspace',
  };
}
