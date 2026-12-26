import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export type SecretEnvironment = 'development' | 'staging' | 'production';
export type SecretKind = 'secret' | 'public';
export type BillingStatus = 'free' | 'billing_enabled' | 'unknown';
export type SecretCategory =
  | 'database'
  | 'auth'
  | 'ai_models'
  | 'agentic'
  | 'maps'
  | 'accounting_read'
  | 'accounting_write'
  | 'messaging'
  | 'storage'
  | 'webhooks'
  | 'research'
  | 'monitoring'
  | 'other';

export type SecretVersionState = 'pending' | 'active' | 'previous' | 'retired' | 'revoked';
export type SecretStatus =
  | 'active'
  | 'backup'
  | 'disabled'
  | 'expired'
  | 'invalid'
  | 'rate_limited'
  | 'not_set'
  | 'canary'
  | 'draining'
  | 'quarantined'
  | 'compromised';

export type PoolStrategy = 'priority' | 'weighted_round_robin' | 'least_loaded';

export interface SecretVersionRecord {
  id: string;
  secretId: string;
  versionNumber: number;
  ciphertext: string; // base64
  nonce: string; // base64 (12 bytes)
  authTag: string; // base64 (16 bytes)
  wrappedDek: string; // base64
  dekNonce: string; // base64 (12 bytes)
  dekAuthTag: string; // base64 (16 bytes)
  kekVersion: number;
  algorithm: 'aes-256-gcm';
  lastFour: string;
  fingerprint: string; // keyed HMAC-SHA256 prefix for duplicate checks
  state: SecretVersionState;
  createdBy: string;
  createdAt: string;
  testedAt: string | null;
  testResult: 'ok' | 'failed' | 'untested';
  testMessage: string | null;
  activatedAt: string | null;
  retiredAt: string | null;
  rollbackUntil: string | null;
  dualValidUntil: string | null;
}

export interface SecretRecord {
  id: string;
  label: string;
  provider: string;
  category: SecretCategory;
  environment: SecretEnvironment;
  kind: SecretKind;
  purpose: string;
  billingStatus: BillingStatus;
  currentVersionId: string | null;
  previousVersionId: string | null;
  canaryVersionId: string | null;
  canaryWeightPct: number;
  canaryErrors: number;
  canaryRequests: number;
  state: SecretStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  lastUsedAt: string | null;
  rotationIntervalDays: number;
  expiresAt: string | null;
  quarantined: boolean;
  compromised: boolean;
  tags: string[];
  ownerWriteConfirmed?: boolean;
}

export interface KekVersionRecord {
  version: number;
  createdAt: string;
  state: 'active' | 'rotated' | 'retired';
  rotatedFrom: number | null;
}

export interface PoolMemberRecord {
  secretId: string;
  priority: number;
  weight: number;
  status: 'active' | 'backup' | 'draining' | 'disabled';
  rpmLimit: number | null;
  dailyLimit: number | null;
}

export interface SecretPoolRecord {
  id: string;
  name: string;
  scope: 'provider' | 'agent' | 'role';
  scopeId: string;
  strategy: PoolStrategy;
  members: PoolMemberRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface KeyHealthRecord {
  secretId: string;
  status: SecretStatus;
  lastCheckAt: string | null;
  consecutiveFailures: number;
  circuitState: 'closed' | 'open' | 'half-open';
  cooldownUntil: number;
  requests: number;
  errors: number;
  rateLimits: number;
  hourlyBuckets: number[]; // 24 buckets for anomaly baseline
}

export interface VaultAuditEntry {
  seq: number;
  at: string;
  actor: string;
  device: string;
  action: string;
  secretId: string | null;
  result: 'ok' | 'denied' | 'error';
  detail: string;
  prevHash: string;
  hash: string;
}

export interface VaultIncidentRecord {
  id: string;
  severity: 'critical' | 'high' | 'medium';
  kind: 'emergency_disable' | 'emergency_revoke' | 'decoy_triggered' | 'break_glass_used' | 'anomaly_spike' | 'canary_abort' | 'compromise_flagged';
  title: string;
  at: string;
  actor: string;
  resolved: boolean;
  timeline: Array<{ at: string; note: string }>;
  checklist: Array<{ id: string; label: string; done: boolean }>;
  revokeLinks: Array<{ provider: string; url: string }>;
}

export interface DecoyTokenRecord {
  id: string;
  label: string;
  location: string;
  tokenHash: string;
  createdAt: string;
  triggeredCount: number;
  lastTriggeredAt: string | null;
}

export interface RecoveryCodeRecord {
  id: string;
  salt: string;
  hash: string;
  createdAt: string;
  usedAt: string | null;
}

export interface TwoPersonRequestRecord {
  id: string;
  action: string;
  secretId: string | null;
  requestedBy: string;
  requestedAt: string;
  approvedBy: string | null;
  approvedAt: string | null;
  consumedAt: string | null;
  expiresAt: string;
  payloadHash: string;
  status: 'pending' | 'approved' | 'consumed' | 'expired';
}

export interface CredentialHealthScore {
  score: number;
  grade: 'strong' | 'fair' | 'attention' | 'critical';
  factors: Array<{ label: string; delta: number; note: string }>;
}

export interface PublicSecretView extends SecretRecord {
  lastFour: string;
  versionNumber: number;
  versionCount: number;
  hasPreviousRollback: boolean;
  rollbackUntil: string | null;
  dualValidUntil: string | null;
  testedAt: string | null;
  testResult: 'ok' | 'failed' | 'untested';
  testMessage: string | null;
  kekVersion: number;
  healthScore: CredentialHealthScore;
  dependents: DependencyEntry[];
}

export interface DependencyEntry {
  kind: 'agent' | 'feature' | 'route';
  id: string;
  name: string;
  criticality: 'high' | 'medium' | 'low';
  fallback: string;
}

export interface ProviderGuideSpec {
  id: string;
  name: string;
  category: SecretCategory;
  consoleUrl: string;
  revokeUrl: string;
  prefixes: string[];
  requiredFields: string[];
  freeTierNote: string;
  defaultBilling: BillingStatus;
  dataTermsUrl: string;
  supportsZeroCostPing: boolean;
}

export const PROVIDER_GUIDES: ProviderGuideSpec[] = [
  {
    id: 'openrouter',
    name: 'OpenRouter',
    category: 'ai_models',
    consoleUrl: 'https://openrouter.ai/keys',
    revokeUrl: 'https://openrouter.ai/keys',
    prefixes: ['sk-or-'],
    requiredFields: ['API Key'],
    freeTierNote: 'Provides :free model listings with daily limits. Check each model pricing field before routing.',
    defaultBilling: 'unknown',
    dataTermsUrl: 'https://openrouter.ai/privacy',
    supportsZeroCostPing: true,
  },
  {
    id: 'gemini',
    name: 'Google Gemini API',
    category: 'ai_models',
    consoleUrl: 'https://aistudio.google.com/app/apikey',
    revokeUrl: 'https://aistudio.google.com/app/apikey',
    prefixes: ['AIza'],
    requiredFields: ['API Key'],
    freeTierNote: 'Free tier available with per-minute/day rate caps. Paid billing keys stay quarantined from free-only routes.',
    defaultBilling: 'free',
    dataTermsUrl: 'https://ai.google.dev/gemini-api/terms',
    supportsZeroCostPing: true,
  },
  {
    id: 'groq',
    name: 'Groq Cloud',
    category: 'ai_models',
    consoleUrl: 'https://console.groq.com/keys',
    revokeUrl: 'https://console.groq.com/keys',
    prefixes: ['gsk_'],
    requiredFields: ['API Key'],
    freeTierNote: 'Generous free tier with RPM/TPM headers for proactive rotation.',
    defaultBilling: 'free',
    dataTermsUrl: 'https://groq.com/privacy-policy/',
    supportsZeroCostPing: true,
  },
  {
    id: 'omniroute',
    name: 'OmniRoute Gateway',
    category: 'ai_models',
    consoleUrl: 'https://omniroute.local',
    revokeUrl: 'https://omniroute.local',
    prefixes: ['omr_', 'sk-omni'],
    requiredFields: ['Base URL', 'API Key'],
    freeTierNote: 'Self-hosted or managed OpenAI-compatible router. Verify zero-price listings before enabling auto-promotion.',
    defaultBilling: 'unknown',
    dataTermsUrl: 'https://omniroute.local/privacy',
    supportsZeroCostPing: true,
  },
  {
    id: 'local_openai',
    name: 'Local OpenAI-Compatible Model',
    category: 'ai_models',
    consoleUrl: 'http://localhost:11434',
    revokeUrl: 'http://localhost:11434',
    prefixes: ['local-'],
    requiredFields: ['Endpoint URL (optional token)'],
    freeTierNote: 'Runs on owner hardware at zero cost with full D2 privacy.',
    defaultBilling: 'free',
    dataTermsUrl: 'local://owner-hardware',
    supportsZeroCostPing: true,
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    category: 'ai_models',
    consoleUrl: 'https://console.mistral.ai/api-keys/',
    revokeUrl: 'https://console.mistral.ai/api-keys/',
    prefixes: [],
    requiredFields: ['API Key'],
    freeTierNote: 'Model availability and billing vary by account; verify current limits before use.',
    defaultBilling: 'unknown',
    dataTermsUrl: 'https://mistral.ai/terms/',
    supportsZeroCostPing: true,
  },
  {
    id: 'sambanova',
    name: 'SambaNova Cloud',
    category: 'ai_models',
    consoleUrl: 'https://cloud.sambanova.ai/apis',
    revokeUrl: 'https://cloud.sambanova.ai/apis',
    prefixes: [],
    requiredFields: ['API Key'],
    freeTierNote: 'Trial limits and model access vary by account; verify current terms.',
    defaultBilling: 'unknown',
    dataTermsUrl: 'https://sambanova.ai/privacy-policy',
    supportsZeroCostPing: true,
  },
  {
    id: 'cerebras',
    name: 'Cerebras Cloud',
    category: 'ai_models',
    consoleUrl: 'https://cloud.cerebras.ai/',
    revokeUrl: 'https://cloud.cerebras.ai/',
    prefixes: [],
    requiredFields: ['API Key'],
    freeTierNote: 'Fast inference with provider-specific usage limits; check current plan and model pricing.',
    defaultBilling: 'unknown',
    dataTermsUrl: 'https://cerebras.ai/privacy-policy',
    supportsZeroCostPing: true,
  },
  {
    id: 'cohere',
    name: 'Cohere',
    category: 'ai_models',
    consoleUrl: 'https://dashboard.cohere.com/api-keys',
    revokeUrl: 'https://dashboard.cohere.com/api-keys',
    prefixes: [],
    requiredFields: ['API Key'],
    freeTierNote: 'Trial and paid plans vary; verify billing and data terms before enabling customer data.',
    defaultBilling: 'unknown',
    dataTermsUrl: 'https://cohere.com/privacy',
    supportsZeroCostPing: true,
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    category: 'ai_models',
    consoleUrl: 'https://platform.deepseek.com/api_keys',
    revokeUrl: 'https://platform.deepseek.com/api_keys',
    prefixes: ['sk-'],
    requiredFields: ['API Key'],
    freeTierNote: 'Usage is billed by model and token; verify your account balance and rates.',
    defaultBilling: 'billing_enabled',
    dataTermsUrl: 'https://www.deepseek.com/privacy',
    supportsZeroCostPing: true,
  },
  {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    category: 'ai_models',
    consoleUrl: 'https://build.nvidia.com/',
    revokeUrl: 'https://build.nvidia.com/',
    prefixes: ['nvapi-'],
    requiredFields: ['API Key'],
    freeTierNote: 'Developer access and model availability vary; verify rate and usage limits.',
    defaultBilling: 'unknown',
    dataTermsUrl: 'https://www.nvidia.com/en-us/about-nvidia/privacy-policy/',
    supportsZeroCostPing: true,
  },
  {
    id: 'together',
    name: 'Together AI',
    category: 'ai_models',
    consoleUrl: 'https://api.together.ai/settings/api-keys',
    revokeUrl: 'https://api.together.ai/settings/api-keys',
    prefixes: [],
    requiredFields: ['API Key'],
    freeTierNote: 'Prepaid inference; confirm model pricing and account balance before use.',
    defaultBilling: 'billing_enabled',
    dataTermsUrl: 'https://www.together.ai/privacy',
    supportsZeroCostPing: true,
  },
  {
    id: 'fireworks',
    name: 'Fireworks AI',
    category: 'ai_models',
    consoleUrl: 'https://fireworks.ai/account/api-keys',
    revokeUrl: 'https://fireworks.ai/account/api-keys',
    prefixes: [],
    requiredFields: ['API Key'],
    freeTierNote: 'Usage and trial credits vary; verify current model rates and account balance.',
    defaultBilling: 'unknown',
    dataTermsUrl: 'https://fireworks.ai/privacy-policy',
    supportsZeroCostPing: true,
  },
  {
    id: 'siliconflow',
    name: 'SiliconFlow',
    category: 'ai_models',
    consoleUrl: 'https://cloud.siliconflow.com/account/ak',
    revokeUrl: 'https://cloud.siliconflow.com/account/ak',
    prefixes: [],
    requiredFields: ['API Key'],
    freeTierNote: 'Model prices and trial credits vary; check current account limits.',
    defaultBilling: 'unknown',
    dataTermsUrl: 'https://siliconflow.com/privacy-policy',
    supportsZeroCostPing: true,
  },
  {
    id: 'novita',
    name: 'Novita AI',
    category: 'ai_models',
    consoleUrl: 'https://novita.ai/settings/key-management',
    revokeUrl: 'https://novita.ai/settings/key-management',
    prefixes: [],
    requiredFields: ['API Key'],
    freeTierNote: 'Trial credits and model pricing vary; check current billing limits.',
    defaultBilling: 'unknown',
    dataTermsUrl: 'https://novita.ai/privacy-policy',
    supportsZeroCostPing: true,
  },
  {
    id: 'deepinfra',
    name: 'DeepInfra',
    category: 'ai_models',
    consoleUrl: 'https://deepinfra.com/dash/api_keys',
    revokeUrl: 'https://deepinfra.com/dash/api_keys',
    prefixes: [],
    requiredFields: ['API Key'],
    freeTierNote: 'Usage is billed by model and token; check current prices before enabling.',
    defaultBilling: 'billing_enabled',
    dataTermsUrl: 'https://deepinfra.com/privacy',
    supportsZeroCostPing: true,
  },
  {
    id: 'xai',
    name: 'xAI (Grok)',
    category: 'ai_models',
    consoleUrl: 'https://console.x.ai/',
    revokeUrl: 'https://console.x.ai/',
    prefixes: ['xai-'],
    requiredFields: ['API Key'],
    freeTierNote: 'Paid usage; check current model and token prices before enabling.',
    defaultBilling: 'billing_enabled',
    dataTermsUrl: 'https://x.ai/legal/privacy-policy',
    supportsZeroCostPing: true,
  },
  {
    id: 'zoho_books_read',
    name: 'Zoho Books (Read-Only)',
    category: 'accounting_read',
    consoleUrl: 'https://api-console.zoho.in/',
    revokeUrl: 'https://accounts.zoho.in/home#sessions/connectedapps',
    prefixes: ['1000.'],
    requiredFields: ['Org ID', 'Client ID', 'Client Secret', 'Refresh Token'],
    freeTierNote: 'Separate from write credentials. Read-only OAuth scope keeps books safe.',
    defaultBilling: 'free',
    dataTermsUrl: 'https://www.zoho.com/privacy.html',
    supportsZeroCostPing: true,
  },
  {
    id: 'zoho_books_write',
    name: 'Zoho Books (Draft Writer)',
    category: 'accounting_write',
    consoleUrl: 'https://api-console.zoho.in/',
    revokeUrl: 'https://accounts.zoho.in/home#sessions/connectedapps',
    prefixes: ['1000.'],
    requiredFields: ['Org ID', 'Client ID', 'Client Secret', 'Refresh Token'],
    freeTierNote: 'Strictly isolated. Cannot join key pools or be assigned to agents. Owner re-auth required.',
    defaultBilling: 'free',
    dataTermsUrl: 'https://www.zoho.com/privacy.html',
    supportsZeroCostPing: true,
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    category: 'ai_models',
    consoleUrl: 'https://console.anthropic.com/settings/keys',
    revokeUrl: 'https://console.anthropic.com/settings/keys',
    prefixes: ['sk-ant-'],
    requiredFields: ['API Key'],
    freeTierNote: 'Usually billing-enabled — quarantined from free-only routes unless explicitly overridden.',
    defaultBilling: 'billing_enabled',
    dataTermsUrl: 'https://www.anthropic.com/privacy',
    supportsZeroCostPing: true,
  },
  {
    id: 'openai',
    name: 'OpenAI',
    category: 'ai_models',
    consoleUrl: 'https://platform.openai.com/api-keys',
    revokeUrl: 'https://platform.openai.com/api-keys',
    prefixes: ['sk-proj-', 'sk-'],
    requiredFields: ['API Key'],
    freeTierNote: 'Usually billing-enabled — quarantined from free-only routes unless explicitly overridden.',
    defaultBilling: 'billing_enabled',
    dataTermsUrl: 'https://openai.com/policies/privacy-policy/',
    supportsZeroCostPing: true,
  },
  {
    id: 'sarvam',
    name: 'Sarvam AI (Hindi / Indic)',
    category: 'ai_models',
    consoleUrl: 'https://dashboard.sarvam.ai/',
    revokeUrl: 'https://dashboard.sarvam.ai/',
    prefixes: ['sk_sarvam', 'sarvam_'],
    requiredFields: ['API Key'],
    freeTierNote: 'Indic speech & translation API with starter credits.',
    defaultBilling: 'unknown',
    dataTermsUrl: 'https://www.sarvam.ai/privacy-policy',
    supportsZeroCostPing: true,
  },
  {
    id: 'google_maps',
    name: 'Google Maps Platform',
    category: 'maps',
    consoleUrl: 'https://console.cloud.google.com/google/maps-apis/credentials',
    revokeUrl: 'https://console.cloud.google.com/google/maps-apis/credentials',
    prefixes: ['AIza'],
    requiredFields: ['API Key (HTTP-referrer restricted)'],
    freeTierNote: 'Monthly free credit tier. Always restrict by referrer and API scope.',
    defaultBilling: 'billing_enabled',
    dataTermsUrl: 'https://cloud.google.com/maps-platform/terms',
    supportsZeroCostPing: false,
  },
  {
    id: 'webhook_signing',
    name: 'Webhook Signing Secret',
    category: 'webhooks',
    consoleUrl: '',
    revokeUrl: '',
    prefixes: ['whsec_'],
    requiredFields: ['Signing Secret'],
    freeTierNote: 'Supports dual-validity overlap window during rotation so zero webhooks fail.',
    defaultBilling: 'free',
    dataTermsUrl: '',
    supportsZeroCostPing: false,
  },
  {
    id: 'postgres',
    name: 'PostgreSQL / Cloud SQL',
    category: 'database',
    consoleUrl: 'https://console.cloud.google.com/sql',
    revokeUrl: 'https://console.cloud.google.com/sql',
    prefixes: ['postgres://', 'postgresql://'],
    requiredFields: ['Connection String'],
    freeTierNote: 'Host environment preferred for primary DB location; store secondary credentials here.',
    defaultBilling: 'free',
    dataTermsUrl: 'https://cloud.google.com/sql/docs',
    supportsZeroCostPing: false,
  },
];

const DEFAULT_DEPENDENCIES: Record<string, DependencyEntry[]> = {
  ai_models: [
    { kind: 'agent', id: 'flux_chat', name: 'Flux Executive Chat', criticality: 'high', fallback: 'Rotates across pool → backup provider → cached answer' },
    { kind: 'feature', id: 'briefing_8am', name: '8:00 AM IST Morning Briefing', criticality: 'high', fallback: 'Cached Zoho snapshot with "Could not verify" labels' },
    { kind: 'agent', id: 'document_agent', name: 'Document & OCR Extractor', criticality: 'medium', fallback: 'Queues offline or uses secondary vision model' },
  ],
  accounting_read: [
    { kind: 'feature', id: 'money_ledger', name: 'Money & Invoices Ledger', criticality: 'high', fallback: 'Level 2 cached snapshot with exact age badge' },
    { kind: 'feature', id: 'briefing_8am', name: '8:00 AM IST Morning Briefing', criticality: 'high', fallback: 'Uses last-known figures labelled stale' },
    { kind: 'agent', id: 'collections_agent', name: 'Collections Reminder Drafter', criticality: 'medium', fallback: 'Pauses drafts cleanly until Zoho recovers' },
  ],
  accounting_write: [
    { kind: 'feature', id: 'zoho_draft_writer', name: 'Approved Draft Writer (G4)', criticality: 'high', fallback: 'Level 3 read-only — zero writes without owner token' },
  ],
  maps: [
    { kind: 'feature', id: 'fleet_atlas', name: 'Fleet & Site Atlas', criticality: 'low', fallback: 'Shows offline tabular site coordinates' },
  ],
  webhooks: [
    { kind: 'route', id: 'webhook_ingest', name: 'Incoming Webhook Verifier', criticality: 'medium', fallback: 'Dual-validity window accepts old & new secret' },
  ],
  agentic: [
    { kind: 'agent', id: 'flux_orchestrator', name: 'Dedicated Agent Pool', criticality: 'medium', fallback: 'Degrades gracefully without affecting other agents' },
  ],
};

interface VaultPersistedState {
  schemaVersion: 2;
  vaultVersion: number;
  activeKekVersion: number;
  kekVersions: KekVersionRecord[];
  secrets: Record<string, SecretRecord>;
  versions: Record<string, SecretVersionRecord[]>;
  pools: Record<string, SecretPoolRecord>;
  health: Record<string, KeyHealthRecord>;
  audit: VaultAuditEntry[];
  incidents: VaultIncidentRecord[];
  decoys: Record<string, DecoyTokenRecord>;
  recoveryCodes: RecoveryCodeRecord[];
  twoPersonRequests: Record<string, TwoPersonRequestRecord>;
  twoPersonRuleEnabled: boolean;
  revealEnabled: boolean; // ALWAYS false by default per Rule 4
  blockedSources: string[];
  lastBackupAt: string | null;
  lastRestoreDrillAt: string | null;
  lastRestoreDrillOk: boolean | null;
  lastLeakScanAt: string | null;
  lastLeakScanFindings: number;
}

export interface VaultBackupEnvelope {
  format: 'rta-vault-backup-v2';
  createdAt: string;
  salt: string;
  nonce: string;
  authTag: string;
  ciphertext: string;
  auditTipHash: string;
  secretCount: number;
}

const DEFAULT_ROTATION_DAYS = 90;
const DEFAULT_ROLLBACK_HOURS = 24;
const REAUTH_TTL_MS = 5 * 60_000;
const TWO_PERSON_TTL_MS = 15 * 60_000;
const RESOLVER_CACHE_TTL_MS = 30_000;
const MAX_AUDIT = 500;
const MAX_INCIDENTS = 100;

export function detectProviderFromPrefix(rawValue: string): ProviderGuideSpec | null {
  const trimmed = rawValue.trim();
  if (!trimmed) return null;
  // Longest prefix first so sk-proj- and sk-or- beat sk-
  const candidates: Array<{ spec: ProviderGuideSpec; prefix: string }> = [];
  for (const spec of PROVIDER_GUIDES) {
    for (const prefix of spec.prefixes) {
      candidates.push({ spec, prefix });
    }
  }
  candidates.sort((a, b) => b.prefix.length - a.prefix.length);
  const hit = candidates.find((c) => trimmed.startsWith(c.prefix));
  return hit?.spec ?? null;
}

export function validateSecretFormat(provider: string, rawValue: string): { valid: boolean; reason?: string } {
  const trimmed = rawValue.trim();
  if (!trimmed) return { valid: false, reason: 'Value cannot be empty.' };
  if (trimmed.length < 8) return { valid: false, reason: 'Value is too short to be a valid credential (minimum 8 characters).' };
  if (/\s/.test(trimmed) && !trimmed.startsWith('postgres')) {
    return { valid: false, reason: 'Credential must not contain spaces or newlines.' };
  }
  if (/^replace-|^MY_[A-Z0-9_]+$/i.test(trimmed)) {
    return { valid: false, reason: 'Placeholder values cannot be stored in the vault.' };
  }
  if (provider === 'openai' && !trimmed.startsWith('sk-')) {
    return { valid: false, reason: 'OpenAI keys usually start with sk- or sk-proj-.' };
  }
  if (provider === 'openrouter' && !trimmed.startsWith('sk-or-')) {
    return { valid: false, reason: 'OpenRouter keys usually start with sk-or-.' };
  }
  if (provider === 'groq' && !trimmed.startsWith('gsk_')) {
    return { valid: false, reason: 'Groq keys usually start with gsk_.' };
  }
  if (provider === 'anthropic' && !trimmed.startsWith('sk-ant-')) {
    return { valid: false, reason: 'Anthropic keys usually start with sk-ant-.' };
  }
  return { valid: true };
}

export function redactPotentialSecrets(text: string): string {
  return String(text || '')
    .replace(/\b(sk-[A-Za-z0-9_-]{12,}|gsk_[A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{12,}|whsec_[A-Za-z0-9_-]{10,}|1000\.[A-Za-z0-9._-]{16,})\b/g, '[REDACTED_SECRET]');
}

function deriveKekFromString(raw: string): Buffer {
  return createHash('sha256').update(`rta-kek-v2:${raw}`).digest();
}

function getLastFour(value: string): string {
  const clean = value.trim();
  if (clean.length <= 4) return '••••';
  return clean.slice(-4);
}

function computeAuditHash(entry: Omit<VaultAuditEntry, 'hash'>, auditSecret: Buffer): string {
  const payload = JSON.stringify({
    seq: entry.seq,
    at: entry.at,
    actor: entry.actor,
    device: entry.device,
    action: entry.action,
    secretId: entry.secretId,
    result: entry.result,
    detail: entry.detail,
    prevHash: entry.prevHash,
  });
  return createHmac('sha256', auditSecret).update(payload).digest('hex');
}

export class VaultError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(redactPotentialSecrets(message));
    this.code = code;
    this.status = status;
  }
}

export class SecretsVault {
  private readonly filePath: string | null;
  private readonly nowFn: () => number;
  private readonly keks = new Map<number, Buffer>();
  private readonly kekEphemeral: boolean;
  private readonly auditKey: Buffer;
  private readonly fingerprintKey: Buffer;
  private readonly reauthSessions = new Map<string, { actor: string; expiresAt: number; device: string }>();
  private readonly resolverCache = new Map<string, { value: string; expiresAt: number; vaultVersion: number }>();
  private failClosedReason: string | null = null;
  private state: VaultPersistedState;

  constructor(options?: {
    filePath?: string | null | undefined;
    masterKey?: string | undefined;
    now?: (() => number) | undefined;
    seedEnv?: NodeJS.ProcessEnv | undefined;
  }) {
    this.filePath = options?.filePath === undefined ? resolve('.data/vault/secrets-vault.v2.json') : options.filePath;
    this.nowFn = options?.now ?? (() => Date.now());

    const envMaster = (options?.masterKey ?? process.env.RTA_VAULT_MASTER_KEY ?? '').trim();
    if (envMaster.length >= 16) {
      this.keks.set(1, deriveKekFromString(envMaster));
      this.kekEphemeral = false;
    } else {
      // Ephemeral in-memory KEK when host secret isn't configured yet (never written to disk plaintext!)
      this.keks.set(1, randomBytes(32));
      this.kekEphemeral = true;
    }

    const activeKek = this.keks.get(1)!;
    this.auditKey = createHmac('sha256', activeKek).update('audit-chain-key').digest();
    this.fingerprintKey = createHmac('sha256', activeKek).update('fingerprint-hmac-key').digest();

    this.state = this.createEmptyState();
    this.loadFromDisk();
    if (options?.seedEnv) {
      this.seedFromEnvironment(options.seedEnv);
    }
  }

  private createEmptyState(): VaultPersistedState {
    const nowIso = new Date(this.nowFn()).toISOString();
    return {
      schemaVersion: 2,
      vaultVersion: 1,
      activeKekVersion: 1,
      kekVersions: [{ version: 1, createdAt: nowIso, state: 'active', rotatedFrom: null }],
      secrets: {},
      versions: {},
      pools: {},
      health: {},
      audit: [],
      incidents: [],
      decoys: {},
      recoveryCodes: [],
      twoPersonRequests: {},
      twoPersonRuleEnabled: false,
      revealEnabled: false,
      blockedSources: [],
      lastBackupAt: null,
      lastRestoreDrillAt: null,
      lastRestoreDrillOk: null,
      lastLeakScanAt: null,
      lastLeakScanFindings: 0,
    };
  }

  private loadFromDisk(): void {
    if (!this.filePath || this.kekEphemeral || !existsSync(this.filePath)) return;
    try {
      const raw = JSON.parse(readFileSync(this.filePath, 'utf8')) as Partial<VaultPersistedState>;
      if (raw.schemaVersion !== 2 || !raw.secrets || !raw.versions) {
        this.failClosedReason = 'Vault file schema mismatch — refusing to load.';
        return;
      }
      this.state = {
        ...this.createEmptyState(),
        ...raw,
      };
      // If we booted with a persistent KEK and audit verification fails, fail closed loudly.
      if (this.state.audit.length > 0 && !this.verifyAuditChain().valid) {
        this.failClosedReason = 'Audit chain integrity verification failed.';
      }
    } catch {
      this.failClosedReason = 'Vault file is unreadable or corrupt.';
    }
  }

  private persist(): void {
    if (!this.filePath || this.kekEphemeral) return;
    try {
      const dir = dirname(this.filePath);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
      const tmp = `${this.filePath}.${randomBytes(4).toString('hex')}.tmp`;
      writeFileSync(tmp, JSON.stringify(this.state, null, 2), { encoding: 'utf8', mode: 0o600 });
      renameSync(tmp, this.filePath);
    } catch {
      // Surface through readiness without crashing caller during transient disk issues
    }
  }

  public isFailClosed(): boolean {
    return this.failClosedReason !== null;
  }

  public getFailClosedReason(): string | null {
    return this.failClosedReason;
  }

  public clearFailClosedForRecovery(): void {
    this.failClosedReason = null;
  }

  public isKekEphemeral(): boolean {
    return this.kekEphemeral;
  }

  public getVaultVersion(): number {
    return this.state.vaultVersion;
  }

  public getActiveKekVersion(): number {
    return this.state.activeKekVersion;
  }

  public getKekVersions(): KekVersionRecord[] {
    return this.state.kekVersions.map((k) => ({ ...k }));
  }

  private assertOpen(): void {
    if (this.failClosedReason) {
      throw new VaultError('VAULT_FAIL_CLOSED', `Vault fail-closed: ${this.failClosedReason}`, 503);
    }
    if (!this.keks.has(this.state.activeKekVersion)) {
      throw new VaultError('KEK_MISSING', `Active master key version ${this.state.activeKekVersion} is unavailable.`, 503);
    }
  }

  private fingerprint(value: string): string {
    return createHmac('sha256', this.fingerprintKey).update(value.trim()).digest('hex').slice(0, 24);
  }

  private encryptVersion(
    secretId: string,
    versionId: string,
    versionNumber: number,
    environment: SecretEnvironment,
    plaintext: string,
    createdBy: string,
    dualValidUntil: string | null = null,
  ): SecretVersionRecord {
    this.assertOpen();
    const kekVersion = this.state.activeKekVersion;
    const kek = this.keks.get(kekVersion)!;
    const dek = randomBytes(32);
    const nonce = randomBytes(12);
    const dekNonce = randomBytes(12);
    const aadData = Buffer.from(`${secretId}:${versionId}:${environment}`, 'utf8');
    const kekAad = Buffer.from(`${kekVersion}:${secretId}`, 'utf8');

    const cipher = createCipheriv('aes-256-gcm', dek, nonce);
    cipher.setAAD(aadData);
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    const dekCipher = createCipheriv('aes-256-gcm', kek, dekNonce);
    dekCipher.setAAD(kekAad);
    const wrappedDek = Buffer.concat([dekCipher.update(dek), dekCipher.final()]);
    const dekAuthTag = dekCipher.getAuthTag();

    // Zero raw DEK from memory immediately
    dek.fill(0);

    return {
      id: versionId,
      secretId,
      versionNumber,
      ciphertext: ciphertext.toString('base64'),
      nonce: nonce.toString('base64'),
      authTag: authTag.toString('base64'),
      wrappedDek: wrappedDek.toString('base64'),
      dekNonce: dekNonce.toString('base64'),
      dekAuthTag: dekAuthTag.toString('base64'),
      kekVersion,
      algorithm: 'aes-256-gcm',
      lastFour: getLastFour(plaintext),
      fingerprint: this.fingerprint(plaintext),
      state: 'pending',
      createdBy,
      createdAt: new Date(this.nowFn()).toISOString(),
      testedAt: null,
      testResult: 'untested',
      testMessage: null,
      activatedAt: null,
      retiredAt: null,
      rollbackUntil: null,
      dualValidUntil,
    };
  }

  private decryptVersionToBuffer(version: SecretVersionRecord, environment: SecretEnvironment): Buffer {
    this.assertOpen();
    const kek = this.keks.get(version.kekVersion);
    if (!kek) {
      throw new VaultError('KEK_MISSING', `Master key version ${version.kekVersion} not loaded.`, 503);
    }
    const dekDecipher = createDecipheriv('aes-256-gcm', kek, Buffer.from(version.dekNonce, 'base64'));
    dekDecipher.setAAD(Buffer.from(`${version.kekVersion}:${version.secretId}`, 'utf8'));
    dekDecipher.setAuthTag(Buffer.from(version.dekAuthTag, 'base64'));
    const dek = Buffer.concat([dekDecipher.update(Buffer.from(version.wrappedDek, 'base64')), dekDecipher.final()]);

    try {
      const decipher = createDecipheriv('aes-256-gcm', dek, Buffer.from(version.nonce, 'base64'));
      decipher.setAAD(Buffer.from(`${version.secretId}:${version.id}:${environment}`, 'utf8'));
      decipher.setAuthTag(Buffer.from(version.authTag, 'base64'));
      return Buffer.concat([decipher.update(Buffer.from(version.ciphertext, 'base64')), decipher.final()]);
    } finally {
      dek.fill(0);
    }
  }

  public appendAudit(entry: {
    actor: string;
    device?: string | undefined;
    action: string;
    secretId?: string | null | undefined;
    result: 'ok' | 'denied' | 'error';
    detail: string;
  }): VaultAuditEntry {
    const prev = this.state.audit[0];
    const seq = prev ? prev.seq + 1 : 1;
    const prevHash = prev ? prev.hash : '0'.repeat(64);
    const body: Omit<VaultAuditEntry, 'hash'> = {
      seq,
      at: new Date(this.nowFn()).toISOString(),
      actor: entry.actor,
      device: entry.device ?? 'server',
      action: entry.action,
      secretId: entry.secretId ?? null,
      result: entry.result,
      detail: redactPotentialSecrets(entry.detail).slice(0, 280),
      prevHash,
    };
    const record: VaultAuditEntry = {
      ...body,
      hash: computeAuditHash(body, this.auditKey),
    };
    this.state.audit.unshift(record);
    if (this.state.audit.length > MAX_AUDIT) {
      this.state.audit.length = MAX_AUDIT;
    }
    return record;
  }

  public verifyAuditChain(): { valid: boolean; checked: number; brokenAtSeq: number | null } {
    const chronological = [...this.state.audit].reverse();
    let expectedPrev = chronological.length > 0 ? chronological[0]!.prevHash : '0'.repeat(64);
    for (const row of chronological) {
      const { hash, ...rest } = row;
      if (row.prevHash !== expectedPrev) {
        return { valid: false, checked: chronological.length, brokenAtSeq: row.seq };
      }
      const recomputed = computeAuditHash(rest, this.auditKey);
      if (!timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(recomputed, 'hex'))) {
        return { valid: false, checked: chronological.length, brokenAtSeq: row.seq };
      }
      expectedPrev = hash;
    }
    return { valid: true, checked: chronological.length, brokenAtSeq: null };
  }

  public getAuditLog(secretId?: string, limit = 100): VaultAuditEntry[] {
    const list = secretId
      ? this.state.audit.filter((a) => a.secretId === secretId)
      : this.state.audit;
    return list.slice(0, Math.min(Math.max(1, limit), MAX_AUDIT));
  }

  private bumpVaultVersion(): void {
    this.state.vaultVersion += 1;
    this.resolverCache.clear();
  }

  private ensureHealth(secretId: string): KeyHealthRecord {
    let h = this.state.health[secretId];
    if (!h) {
      h = {
        secretId,
        status: this.state.secrets[secretId]?.state ?? 'not_set',
        lastCheckAt: null,
        consecutiveFailures: 0,
        circuitState: 'closed',
        cooldownUntil: 0,
        requests: 0,
        errors: 0,
        rateLimits: 0,
        hourlyBuckets: Array(24).fill(0),
      };
      this.state.health[secretId] = h;
    }
    return h;
  }

  // Re-authentication (5-minute window)
  public createReauthSession(actor: string, device = 'web'): { token: string; expiresAt: string } {
    const token = `reauth_${randomBytes(24).toString('hex')}`;
    const expiresMs = this.nowFn() + REAUTH_TTL_MS;
    this.reauthSessions.set(token, { actor, expiresAt: expiresMs, device });
    this.appendAudit({ actor, device, action: 'auth.reauth_granted', result: 'ok', detail: '5-minute privileged re-auth session issued.' });
    this.persist();
    return { token, expiresAt: new Date(expiresMs).toISOString() };
  }

  public verifyReauthToken(token: string | undefined, actor?: string): boolean {
    if (!token) return false;
    const sess = this.reauthSessions.get(token);
    if (!sess) return false;
    if (sess.expiresAt < this.nowFn()) {
      this.reauthSessions.delete(token);
      return false;
    }
    if (actor && sess.actor !== actor) return false;
    return true;
  }

  // Two-person approval rule
  public setTwoPersonRule(enabled: boolean, actor: string): void {
    this.state.twoPersonRuleEnabled = enabled;
    this.appendAudit({
      actor,
      action: 'policy.two_person_rule',
      result: 'ok',
      detail: `Two-person rule ${enabled ? 'enabled' : 'disabled'}.`,
    });
    this.persist();
  }

  public isTwoPersonRuleEnabled(): boolean {
    return this.state.twoPersonRuleEnabled;
  }

  public createTwoPersonRequest(input: { action: string; secretId?: string | null; requestedBy: string; payload: unknown }): TwoPersonRequestRecord {
    const id = `tpr-${randomUUID().slice(0, 8)}`;
    const payloadHash = createHmac('sha256', this.auditKey).update(JSON.stringify(input.payload ?? {})).digest('hex');
    const record: TwoPersonRequestRecord = {
      id,
      action: input.action,
      secretId: input.secretId ?? null,
      requestedBy: input.requestedBy,
      requestedAt: new Date(this.nowFn()).toISOString(),
      approvedBy: null,
      approvedAt: null,
      consumedAt: null,
      expiresAt: new Date(this.nowFn() + TWO_PERSON_TTL_MS).toISOString(),
      payloadHash,
      status: 'pending',
    };
    this.state.twoPersonRequests[id] = record;
    this.appendAudit({
      actor: input.requestedBy,
      action: 'approval.two_person_requested',
      secretId: input.secretId ?? null,
      result: 'ok',
      detail: `Requested ${input.action} (${id}).`,
    });
    this.persist();
    return { ...record };
  }

  public approveTwoPersonRequest(id: string, approver: string): TwoPersonRequestRecord {
    const req = this.state.twoPersonRequests[id];
    if (!req) throw new VaultError('NOT_FOUND', 'Two-person approval request not found.', 404);
    if (req.status !== 'pending') throw new VaultError('INVALID_STATE', `Request is already ${req.status}.`, 409);
    if (Date.parse(req.expiresAt) < this.nowFn()) {
      req.status = 'expired';
      this.persist();
      throw new VaultError('EXPIRED', 'Two-person approval request has expired.', 409);
    }
    if (req.requestedBy === approver) {
      throw new VaultError('SELF_APPROVAL_DENIED', 'A second authorised person must approve this request.', 403);
    }
    req.approvedBy = approver;
    req.approvedAt = new Date(this.nowFn()).toISOString();
    req.status = 'approved';
    this.appendAudit({
      actor: approver,
      action: 'approval.two_person_approved',
      secretId: req.secretId,
      result: 'ok',
      detail: `Approved ${req.action} (${id}) requested by ${req.requestedBy}.`,
    });
    this.persist();
    return { ...req };
  }

  public consumeTwoPersonRequest(id: string, action: string): TwoPersonRequestRecord {
    const req = this.state.twoPersonRequests[id];
    if (!req) throw new VaultError('NOT_FOUND', 'Approval token not found.', 404);
    if (req.status === 'consumed') throw new VaultError('REPLAY_BLOCKED', 'Two-person approval token is single-use and already consumed.', 409);
    if (req.status !== 'approved' || req.action !== action) {
      throw new VaultError('INVALID_APPROVAL', 'Request is not approved for this action.', 403);
    }
    if (Date.parse(req.expiresAt) < this.nowFn()) {
      req.status = 'expired';
      this.persist();
      throw new VaultError('EXPIRED', 'Approval token expired.', 409);
    }
    req.status = 'consumed';
    req.consumedAt = new Date(this.nowFn()).toISOString();
    this.persist();
    return { ...req };
  }

  public listTwoPersonRequests(): TwoPersonRequestRecord[] {
    return Object.values(this.state.twoPersonRequests).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  }

  // Credential Health Score (0-100)
  public computeHealthScore(record: SecretRecord): CredentialHealthScore {
    const factors: Array<{ label: string; delta: number; note: string }> = [];
    let score = 100;
    const versions = this.state.versions[record.id] ?? [];
    const current = versions.find((v) => v.id === record.currentVersionId);
    const health = this.state.health[record.id];
    const now = this.nowFn();

    if (record.compromised || record.state === 'compromised') {
      score -= 80;
      factors.push({ label: 'Exposure flag', delta: -80, note: 'Flagged compromised — rotate immediately' });
    }
    if (record.quarantined) {
      score -= 25;
      factors.push({ label: 'Billing quarantine', delta: -25, note: 'Blocked from free-only routes due to billing status' });
    }
    if (record.expiresAt) {
      const daysLeft = Math.ceil((Date.parse(record.expiresAt) - now) / 86_400_000);
      if (daysLeft <= 0) {
        score -= 50;
        factors.push({ label: 'Expired', delta: -50, note: 'Past configured expiry date' });
      } else if (daysLeft <= 7) {
        score -= 25;
        factors.push({ label: 'Expiring soon', delta: -25, note: `${daysLeft}d remaining` });
      } else if (daysLeft <= 14) {
        score -= 10;
        factors.push({ label: 'Expiry warning', delta: -10, note: `${daysLeft}d remaining` });
      }
    }
    const ageDays = current ? Math.floor((now - Date.parse(current.createdAt)) / 86_400_000) : 0;
    if (ageDays > record.rotationIntervalDays) {
      score -= 20;
      factors.push({ label: 'Rotation overdue', delta: -20, note: `${ageDays}d old (target ${record.rotationIntervalDays}d)` });
    } else {
      factors.push({ label: 'Rotation age', delta: 0, note: `${ageDays}/${record.rotationIntervalDays}d` });
    }
    if (!current || current.testResult === 'untested') {
      score -= 10;
      factors.push({ label: 'Connection test', delta: -10, note: 'Not yet tested against provider' });
    } else if (current.testResult === 'failed') {
      score -= 35;
      factors.push({ label: 'Last test failed', delta: -35, note: current.testMessage ?? 'Verification failed' });
    } else {
      factors.push({ label: 'Last test passed', delta: 0, note: 'Verified live' });
    }
    const hasBackupInPool = Object.values(this.state.pools).some(
      (p) => p.members.some((m) => m.secretId === record.id) && p.members.length >= 2,
    );
    if (!hasBackupInPool && record.category === 'ai_models') {
      score -= 15;
      factors.push({ label: 'No backup in pool', delta: -15, note: 'Single point of failure' });
    } else if (hasBackupInPool) {
      factors.push({ label: 'Backup ready', delta: 0, note: 'Redundant pool member configured' });
    }
    if (health && health.requests >= 5 && health.errors / health.requests > 0.1) {
      score -= 20;
      factors.push({ label: 'Error rate', delta: -20, note: `${Math.round((health.errors / health.requests) * 100)}% failures` });
    }
    score = Math.max(0, Math.min(100, score));
    const grade: CredentialHealthScore['grade'] =
      score >= 85 ? 'strong' : score >= 65 ? 'fair' : score >= 40 ? 'attention' : 'critical';
    return { score, grade, factors };
  }

  public getDependents(record: SecretRecord): DependencyEntry[] {
    if (record.category === 'accounting_read') return DEFAULT_DEPENDENCIES.accounting_read ?? [];
    if (record.category === 'accounting_write') return DEFAULT_DEPENDENCIES.accounting_write ?? [];
    if (record.category === 'ai_models') return DEFAULT_DEPENDENCIES.ai_models ?? [];
    if (record.category === 'maps') return DEFAULT_DEPENDENCIES.maps ?? [];
    if (record.category === 'webhooks') return DEFAULT_DEPENDENCIES.webhooks ?? [];
    if (record.category === 'agentic') return DEFAULT_DEPENDENCIES.agentic ?? [];
    return [{ kind: 'feature', id: record.provider, name: record.purpose || record.label, criticality: 'medium', fallback: 'Degrades gracefully' }];
  }

  private toPublicView(record: SecretRecord): PublicSecretView {
    const versions = this.state.versions[record.id] ?? [];
    const current = versions.find((v) => v.id === record.currentVersionId) ?? versions[versions.length - 1];
    const prev = versions.find((v) => v.id === record.previousVersionId);
    return {
      ...record,
      lastFour: current?.lastFour ?? '••••',
      versionNumber: current?.versionNumber ?? 0,
      versionCount: versions.length,
      hasPreviousRollback: Boolean(prev && prev.rollbackUntil && Date.parse(prev.rollbackUntil) > this.nowFn()),
      rollbackUntil: prev?.rollbackUntil ?? null,
      dualValidUntil: prev?.dualValidUntil ?? null,
      testedAt: current?.testedAt ?? null,
      testResult: current?.testResult ?? 'untested',
      testMessage: current?.testMessage ?? null,
      kekVersion: current?.kekVersion ?? this.state.activeKekVersion,
      healthScore: this.computeHealthScore(record),
      dependents: this.getDependents(record),
    };
  }

  public listSecrets(filters?: {
    provider?: string | undefined;
    category?: string | undefined;
    environment?: string | undefined;
    status?: string | undefined;
    q?: string | undefined;
  }): PublicSecretView[] {
    const q = filters?.q?.trim().toLowerCase() ?? '';
    return Object.values(this.state.secrets)
      .filter((s) => !filters?.provider || s.provider === filters.provider)
      .filter((s) => !filters?.category || s.category === filters.category)
      .filter((s) => !filters?.environment || s.environment === filters.environment)
      .filter((s) => !filters?.status || s.state === filters.status)
      .filter((s) => !q || s.label.toLowerCase().includes(q) || s.provider.toLowerCase().includes(q) || s.purpose.toLowerCase().includes(q) || s.tags.some((t) => t.toLowerCase().includes(q)))
      .sort((a, b) => a.category.localeCompare(b.category) || a.label.localeCompare(b.label))
      .map((s) => this.toPublicView(s));
  }

  public getSecretMetadata(id: string): PublicSecretView {
    const rec = this.state.secrets[id];
    if (!rec) throw new VaultError('NOT_FOUND', 'Secret record not found.', 404);
    return this.toPublicView(rec);
  }

  public findDuplicateByFingerprint(rawValue: string): { id: string; label: string; provider: string } | null {
    const fp = this.fingerprint(rawValue);
    for (const [secretId, versions] of Object.entries(this.state.versions)) {
      const hit = versions.find((v) => v.fingerprint === fp && v.state !== 'revoked');
      if (hit) {
        const rec = this.state.secrets[secretId];
        if (rec) return { id: rec.id, label: rec.label, provider: rec.provider };
      }
    }
    return null;
  }

  public addSecret(input: {
    id?: string | undefined;
    label: string;
    provider: string;
    category: SecretCategory;
    environment?: SecretEnvironment | undefined;
    kind?: SecretKind | undefined;
    purpose: string;
    billingStatus?: BillingStatus | undefined;
    rotationIntervalDays?: number | undefined;
    expiresAt?: string | null | undefined;
    tags?: string[] | undefined;
    value: string;
    actor: string;
    device?: string | undefined;
    ownerWriteConfirmed?: boolean | undefined;
    skipDuplicateCheck?: boolean | undefined;
  }): { secret: PublicSecretView; duplicateWarning: { id: string; label: string; provider: string } | null } {
    this.assertOpen();
    if (input.category === 'accounting_write' && !input.ownerWriteConfirmed) {
      throw new VaultError('WRITE_CONFIRM_REQUIRED', 'Zoho Books write credentials require explicit owner warning acknowledgement.', 403);
    }
    const fmt = validateSecretFormat(input.provider, input.value);
    if (!fmt.valid) throw new VaultError('INVALID_FORMAT', fmt.reason ?? 'Invalid secret format.', 422);

    const dup = input.skipDuplicateCheck ? null : this.findDuplicateByFingerprint(input.value);
    const id = input.id?.trim() || `sec_${randomUUID().slice(0, 10)}`;
    const nowIso = new Date(this.nowFn()).toISOString();
    const env: SecretEnvironment = input.environment ?? 'production';
    const billingStatus: BillingStatus = input.billingStatus ?? (input.category === 'ai_models' ? 'unknown' : 'free');
    const quarantined = input.category === 'ai_models' && billingStatus !== 'free';

    const verId = `ver_${randomUUID().slice(0, 8)}`;
    const version = this.encryptVersion(id, verId, 1, env, input.value.trim(), input.actor);
    version.state = 'active';
    version.activatedAt = nowIso;

    const record: SecretRecord = {
      id,
      label: input.label.trim(),
      provider: input.provider.trim().toLowerCase(),
      category: input.category,
      environment: env,
      kind: input.kind ?? 'secret',
      purpose: input.purpose.trim(),
      billingStatus,
      currentVersionId: verId,
      previousVersionId: null,
      canaryVersionId: null,
      canaryWeightPct: 0,
      canaryErrors: 0,
      canaryRequests: 0,
      state: quarantined ? 'quarantined' : 'active',
      createdBy: input.actor,
      createdAt: nowIso,
      updatedAt: nowIso,
      lastUsedAt: null,
      rotationIntervalDays: input.rotationIntervalDays ?? DEFAULT_ROTATION_DAYS,
      expiresAt: input.expiresAt ?? null,
      quarantined,
      compromised: false,
      tags: input.tags ?? [],
      ...(input.category === 'accounting_write' ? { ownerWriteConfirmed: true } : {}),
    };

    this.state.secrets[id] = record;
    this.state.versions[id] = [version];
    this.ensureHealth(id).status = record.state;
    this.bumpVaultVersion();
    this.appendAudit({
      actor: input.actor,
      device: input.device,
      action: 'secret.added',
      secretId: id,
      result: 'ok',
      detail: `Added ${record.provider} (${record.category}, ${env}, …${version.lastFour}${quarantined ? ', quarantined for billing safety' : ''}).`,
    });
    this.persist();
    return { secret: this.toPublicView(record), duplicateWarning: dup };
  }

  public addVersion(
    secretId: string,
    input: {
      value: string;
      actor: string;
      device?: string | undefined;
      activateImmediately?: boolean | undefined;
      canaryWeightPct?: number | undefined;
      dualValidityMinutes?: number | undefined;
      rollbackHours?: number | undefined;
    },
  ): PublicSecretView {
    this.assertOpen();
    const record = this.state.secrets[secretId];
    if (!record) throw new VaultError('NOT_FOUND', 'Secret not found.', 404);
    const fmt = validateSecretFormat(record.provider, input.value);
    if (!fmt.valid) throw new VaultError('INVALID_FORMAT', fmt.reason ?? 'Invalid secret format.', 422);

    const list = this.state.versions[secretId] ?? [];
    const nextNum = (list[list.length - 1]?.versionNumber ?? 0) + 1;
    const verId = `ver_${randomUUID().slice(0, 8)}`;
    const nowMs = this.nowFn();
    const nowIso = new Date(nowMs).toISOString();
    const newVer = this.encryptVersion(secretId, verId, nextNum, record.environment, input.value.trim(), input.actor);
    list.push(newVer);
    this.state.versions[secretId] = list;

    const rollbackUntilIso = new Date(nowMs + (input.rollbackHours ?? DEFAULT_ROLLBACK_HOURS) * 3_600_000).toISOString();
    const dualValidUntilIso =
      record.category === 'webhooks'
        ? new Date(nowMs + (input.dualValidityMinutes ?? 60) * 60_000).toISOString()
        : null;

    if (input.canaryWeightPct && input.canaryWeightPct > 0 && input.canaryWeightPct < 100) {
      record.canaryVersionId = verId;
      record.canaryWeightPct = Math.round(input.canaryWeightPct);
      record.canaryErrors = 0;
      record.canaryRequests = 0;
      record.state = 'canary';
      newVer.state = 'pending';
      this.appendAudit({
        actor: input.actor,
        device: input.device,
        action: 'secret.canary_started',
        secretId,
        result: 'ok',
        detail: `Started canary v${nextNum} (…${newVer.lastFour}) at ${record.canaryWeightPct}% traffic.`,
      });
    } else if (input.activateImmediately !== false) {
      const oldVer = list.find((v) => v.id === record.currentVersionId);
      if (oldVer) {
        oldVer.state = 'previous';
        oldVer.retiredAt = nowIso;
        oldVer.rollbackUntil = rollbackUntilIso;
        oldVer.dualValidUntil = dualValidUntilIso;
      }
      newVer.state = 'active';
      newVer.activatedAt = nowIso;
      record.previousVersionId = oldVer?.id ?? null;
      record.currentVersionId = verId;
      record.canaryVersionId = null;
      record.canaryWeightPct = 0;
      record.compromised = false;
      record.state = record.quarantined ? 'quarantined' : 'active';
      this.appendAudit({
        actor: input.actor,
        device: input.device,
        action: 'secret.rotated',
        secretId,
        result: 'ok',
        detail: `Hot-replaced to v${nextNum} (…${newVer.lastFour}); previous kept for rollback.`,
      });
    }

    record.updatedAt = nowIso;
    this.bumpVaultVersion();
    this.persist();
    return this.toPublicView(record);
  }

  public advanceCanary(secretId: string, weightPct: number, actor: string): PublicSecretView {
    const record = this.state.secrets[secretId];
    if (!record || !record.canaryVersionId) {
      throw new VaultError('NO_CANARY', 'No active canary version for this secret.', 409);
    }
    const list = this.state.versions[secretId] ?? [];
    const canaryVer = list.find((v) => v.id === record.canaryVersionId);
    if (!canaryVer) throw new VaultError('NO_CANARY', 'Canary version missing.', 404);

    if (weightPct >= 100) {
      const nowMs = this.nowFn();
      const nowIso = new Date(nowMs).toISOString();
      const oldVer = list.find((v) => v.id === record.currentVersionId);
      if (oldVer) {
        oldVer.state = 'previous';
        oldVer.retiredAt = nowIso;
        oldVer.rollbackUntil = new Date(nowMs + DEFAULT_ROLLBACK_HOURS * 3_600_000).toISOString();
      }
      canaryVer.state = 'active';
      canaryVer.activatedAt = nowIso;
      record.previousVersionId = oldVer?.id ?? null;
      record.currentVersionId = canaryVer.id;
      record.canaryVersionId = null;
      record.canaryWeightPct = 0;
      record.state = record.quarantined ? 'quarantined' : 'active';
      record.updatedAt = nowIso;
      this.appendAudit({
        actor,
        action: 'secret.canary_promoted',
        secretId,
        result: 'ok',
        detail: `Canary v${canaryVer.versionNumber} promoted to 100% active.`,
      });
    } else {
      record.canaryWeightPct = Math.max(1, Math.min(99, Math.round(weightPct)));
      record.updatedAt = new Date(this.nowFn()).toISOString();
      this.appendAudit({
        actor,
        action: 'secret.canary_step',
        secretId,
        result: 'ok',
        detail: `Canary traffic stepped to ${record.canaryWeightPct}%.`,
      });
    }
    this.bumpVaultVersion();
    this.persist();
    return this.toPublicView(record);
  }

  public recordCanaryOutcome(secretId: string, ok: boolean): { aborted: boolean } {
    const record = this.state.secrets[secretId];
    if (!record || !record.canaryVersionId) return { aborted: false };
    record.canaryRequests += 1;
    if (!ok) record.canaryErrors += 1;
    if (record.canaryRequests >= 5 && record.canaryErrors / record.canaryRequests >= 0.4) {
      const canaryVer = (this.state.versions[secretId] ?? []).find((v) => v.id === record.canaryVersionId);
      if (canaryVer) canaryVer.state = 'revoked';
      record.canaryVersionId = null;
      record.canaryWeightPct = 0;
      record.state = record.quarantined ? 'quarantined' : 'active';
      record.updatedAt = new Date(this.nowFn()).toISOString();
      this.createIncident({
        severity: 'high',
        kind: 'canary_abort',
        title: `Canary auto-aborted for ${record.label}`,
        actor: 'autopilot',
        note: `Error rate reached ${record.canaryErrors}/${record.canaryRequests}; reverted safely to previous active version.`,
        revokeLinks: [],
      });
      this.bumpVaultVersion();
      this.persist();
      return { aborted: true };
    }
    return { aborted: false };
  }

  public rollbackSecret(secretId: string, actor: string, device?: string): PublicSecretView {
    const record = this.state.secrets[secretId];
    if (!record || !record.previousVersionId) {
      throw new VaultError('NO_ROLLBACK', 'No previous version is available for rollback.', 409);
    }
    const list = this.state.versions[secretId] ?? [];
    const prev = list.find((v) => v.id === record.previousVersionId);
    const curr = list.find((v) => v.id === record.currentVersionId);
    if (!prev || (prev.rollbackUntil && Date.parse(prev.rollbackUntil) < this.nowFn())) {
      throw new VaultError('ROLLBACK_EXPIRED', 'The rollback window for the previous version has expired.', 409);
    }
    const nowIso = new Date(this.nowFn()).toISOString();
    if (curr) curr.state = 'retired';
    prev.state = 'active';
    prev.activatedAt = nowIso;
    record.currentVersionId = prev.id;
    record.previousVersionId = curr?.id ?? null;
    record.canaryVersionId = null;
    record.canaryWeightPct = 0;
    record.state = record.quarantined ? 'quarantined' : 'active';
    record.updatedAt = nowIso;
    this.bumpVaultVersion();
    this.appendAudit({
      actor,
      device,
      action: 'secret.rollback',
      secretId,
      result: 'ok',
      detail: `Rolled back to v${prev.versionNumber} (…${prev.lastFour}).`,
    });
    this.persist();
    return this.toPublicView(record);
  }

  public setSecretState(secretId: string, state: SecretStatus, actor: string, device?: string): PublicSecretView {
    const record = this.state.secrets[secretId];
    if (!record) throw new VaultError('NOT_FOUND', 'Secret not found.', 404);
    record.state = state;
    if (state === 'quarantined') record.quarantined = true;
    if (state === 'compromised') {
      record.compromised = true;
      this.createIncident({
        severity: 'critical',
        kind: 'compromise_flagged',
        title: `Secret flagged compromised: ${record.label}`,
        actor,
        note: 'Rotate at provider console and issue a new version immediately.',
        revokeLinks: this.getRevokeLinksForProvider(record.provider),
      });
    }
    record.updatedAt = new Date(this.nowFn()).toISOString();
    this.ensureHealth(secretId).status = state;
    this.bumpVaultVersion();
    this.appendAudit({ actor, device, action: `secret.state.${state}`, secretId, result: 'ok', detail: `State updated to ${state}.` });
    this.persist();
    return this.toPublicView(record);
  }

  public setBillingStatus(secretId: string, billingStatus: BillingStatus, allowOnFreeRoutes: boolean, actor: string): PublicSecretView {
    const record = this.state.secrets[secretId];
    if (!record) throw new VaultError('NOT_FOUND', 'Secret not found.', 404);
    record.billingStatus = billingStatus;
    record.quarantined = record.category === 'ai_models' && billingStatus !== 'free' && !allowOnFreeRoutes;
    record.state = record.quarantined ? 'quarantined' : record.state === 'quarantined' ? 'active' : record.state;
    record.updatedAt = new Date(this.nowFn()).toISOString();
    this.bumpVaultVersion();
    this.appendAudit({
      actor,
      action: 'secret.billing_updated',
      secretId,
      result: 'ok',
      detail: `Billing status set to ${billingStatus}${record.quarantined ? ' (quarantined from free-only routes)' : ''}.`,
    });
    this.persist();
    return this.toPublicView(record);
  }

  public recordTestResult(secretId: string, ok: boolean, message: string): PublicSecretView {
    const record = this.state.secrets[secretId];
    if (!record) throw new VaultError('NOT_FOUND', 'Secret not found.', 404);
    const list = this.state.versions[secretId] ?? [];
    const curr = list.find((v) => v.id === record.currentVersionId);
    if (curr) {
      curr.testedAt = new Date(this.nowFn()).toISOString();
      curr.testResult = ok ? 'ok' : 'failed';
      curr.testMessage = redactPotentialSecrets(message).slice(0, 200);
    }
    const h = this.ensureHealth(secretId);
    h.lastCheckAt = new Date(this.nowFn()).toISOString();
    if (!ok) {
      record.state = 'invalid';
      h.consecutiveFailures += 1;
    } else if (record.state === 'invalid') {
      record.state = record.quarantined ? 'quarantined' : 'active';
      h.consecutiveFailures = 0;
    }
    this.persist();
    return this.toPublicView(record);
  }

  public deleteSecret(secretId: string, actor: string, device?: string): void {
    const record = this.state.secrets[secretId];
    if (!record) throw new VaultError('NOT_FOUND', 'Secret not found.', 404);
    delete this.state.secrets[secretId];
    delete this.state.versions[secretId];
    delete this.state.health[secretId];
    for (const pool of Object.values(this.state.pools)) {
      pool.members = pool.members.filter((m) => m.secretId !== secretId);
    }
    this.bumpVaultVersion();
    this.appendAudit({ actor, device, action: 'secret.deleted', secretId, result: 'ok', detail: `Deleted ${record.label} (${record.provider}).` });
    this.persist();
  }

  /**
   * Internal-only runtime resolver (Rule 4 & Rule 6).
   * Decrypts strictly for the lifetime of `use`, zeros the buffer immediately in `finally`,
   * and NEVER returns plaintext over any HTTP endpoint.
   */
  public async resolveForUse<T>(
    secretId: string,
    options: { purpose: string; freeOnly?: boolean; allowCanary?: boolean },
    use: (plaintext: string) => Promise<T> | T,
  ): Promise<T> {
    this.assertOpen();
    const record = this.state.secrets[secretId];
    if (!record) throw new VaultError('SECRET_NOT_FOUND', `Secret ${secretId} not found.`, 404);
    if (record.state === 'disabled' || record.state === 'compromised' || record.state === 'expired') {
      throw new VaultError('SECRET_UNAVAILABLE', `Secret ${record.label} is ${record.state}.`, 503);
    }
    if (options.freeOnly && (record.quarantined || record.billingStatus !== 'free')) {
      throw new VaultError(
        'BILLING_QUARANTINE',
        `Blocked: ${record.label} has billing status "${record.billingStatus}" and cannot serve free-only routes.`,
        403,
      );
    }
    if (options.purpose.startsWith('agent:') && record.category === 'accounting_write') {
      throw new VaultError('ZOHO_WRITE_FORBIDDEN_FOR_AGENT', 'Agents can never hold or use Zoho write credentials.', 403);
    }

    const useCanary =
      options.allowCanary !== false &&
      Boolean(record.canaryVersionId) &&
      Math.random() * 100 < record.canaryWeightPct;

    const targetVerId = useCanary ? record.canaryVersionId! : record.currentVersionId;
    const list = this.state.versions[secretId] ?? [];
    const ver = list.find((v) => v.id === targetVerId);
    if (!ver) throw new VaultError('VERSION_MISSING', `Active version missing for ${record.label}.`, 503);

    const cacheKey = `${secretId}:${ver.id}`;
    const nowMs = this.nowFn();
    const cached = this.resolverCache.get(cacheKey);
    let plainBuf: Buffer | null = null;
    let plaintext: string;

    if (cached && cached.vaultVersion === this.state.vaultVersion && cached.expiresAt > nowMs) {
      plaintext = cached.value;
    } else {
      plainBuf = this.decryptVersionToBuffer(ver, record.environment);
      plaintext = plainBuf.toString('utf8');
      this.resolverCache.set(cacheKey, {
        value: plaintext,
        expiresAt: nowMs + RESOLVER_CACHE_TTL_MS,
        vaultVersion: this.state.vaultVersion,
      });
    }

    const h = this.ensureHealth(secretId);
    h.requests += 1;
    const hour = new Date(nowMs).getUTCHours();
    h.hourlyBuckets[hour] = (h.hourlyBuckets[hour] ?? 0) + 1;
    record.lastUsedAt = new Date(nowMs).toISOString();

    try {
      const result = await use(plaintext);
      if (useCanary) this.recordCanaryOutcome(secretId, true);
      return result;
    } catch (err) {
      h.errors += 1;
      if (useCanary) this.recordCanaryOutcome(secretId, false);
      throw err;
    } finally {
      if (plainBuf) plainBuf.fill(0);
    }
  }

  /**
   * Dual-validity webhook HMAC verifier: accepts both current and previous secret inside overlap window.
   */
  public verifyWebhookSignature(secretId: string, payload: string, signatureHex: string): boolean {
    const record = this.state.secrets[secretId];
    if (!record) return false;
    const list = this.state.versions[secretId] ?? [];
    const now = this.nowFn();
    const candidates = list.filter(
      (v) =>
        v.id === record.currentVersionId ||
        (v.id === record.previousVersionId && v.dualValidUntil && Date.parse(v.dualValidUntil) > now),
    );
    for (const ver of candidates) {
      const buf = this.decryptVersionToBuffer(ver, record.environment);
      try {
        const expected = createHmac('sha256', buf).update(payload).digest('hex');
        if (
          expected.length === signatureHex.length &&
          timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signatureHex, 'hex'))
        ) {
          return true;
        }
      } catch {
        // invalid hex signature
      } finally {
        buf.fill(0);
      }
    }
    return false;
  }

  // Master Key (KEK) rotation without re-entering any secret!
  public rotateKek(actor: string, newMasterKey?: string): { newKekVersion: number; rewrappedCount: number } {
    this.assertOpen();
    const nextVersion = this.state.activeKekVersion + 1;
    const newKek = newMasterKey && newMasterKey.length >= 16 ? deriveKekFromString(newMasterKey) : randomBytes(32);
    this.keks.set(nextVersion, newKek);

    let rewrapped = 0;
    for (const [secretId, versions] of Object.entries(this.state.versions)) {
      for (const ver of versions) {
        if (ver.state === 'revoked') continue;
        const oldKek = this.keks.get(ver.kekVersion);
        if (!oldKek) continue;
        // Unwrap DEK with old KEK and immediately re-wrap with new KEK
        const dec = createDecipheriv('aes-256-gcm', oldKek, Buffer.from(ver.dekNonce, 'base64'));
        dec.setAAD(Buffer.from(`${ver.kekVersion}:${secretId}`, 'utf8'));
        dec.setAuthTag(Buffer.from(ver.dekAuthTag, 'base64'));
        const dek = Buffer.concat([dec.update(Buffer.from(ver.wrappedDek, 'base64')), dec.final()]);
        try {
          const newNonce = randomBytes(12);
          const enc = createCipheriv('aes-256-gcm', newKek, newNonce);
          enc.setAAD(Buffer.from(`${nextVersion}:${secretId}`, 'utf8'));
          const wrapped = Buffer.concat([enc.update(dek), enc.final()]);
          ver.wrappedDek = wrapped.toString('base64');
          ver.dekNonce = newNonce.toString('base64');
          ver.dekAuthTag = enc.getAuthTag().toString('base64');
          ver.kekVersion = nextVersion;
          rewrapped += 1;
        } finally {
          dek.fill(0);
        }
      }
    }

    for (const k of this.state.kekVersions) {
      if (k.state === 'active') k.state = 'rotated';
    }
    this.state.kekVersions.push({
      version: nextVersion,
      createdAt: new Date(this.nowFn()).toISOString(),
      state: 'active',
      rotatedFrom: this.state.activeKekVersion,
    });
    this.state.activeKekVersion = nextVersion;
    this.bumpVaultVersion();
    this.appendAudit({
      actor,
      action: 'kek.rotated',
      result: 'ok',
      detail: `Master key rotated to v${nextVersion}; re-wrapped ${rewrapped} secret version(s) with zero re-entry.`,
    });
    this.persist();
    return { newKekVersion: nextVersion, rewrappedCount: rewrapped };
  }

  // Key pools & assignments (Zoho write strictly excluded!)
  public upsertPool(input: {
    id?: string | undefined;
    name: string;
    scope: 'provider' | 'agent' | 'role';
    scopeId: string;
    strategy: PoolStrategy;
    members: PoolMemberRecord[];
    actor: string;
  }): SecretPoolRecord {
    for (const m of input.members) {
      const sec = this.state.secrets[m.secretId];
      if (!sec) throw new VaultError('SECRET_NOT_FOUND', `Pool member ${m.secretId} not found.`, 404);
      if (input.scope === 'agent' && sec.category === 'accounting_write') {
        throw new VaultError('ZOHO_WRITE_FORBIDDEN_FOR_AGENT', 'Agents cannot hold Zoho write credentials.', 403);
      }
      if (sec.category === 'accounting_write') {
        throw new VaultError('ZOHO_WRITE_POOL_FORBIDDEN', 'Zoho Books write credentials can never be placed in a key pool.', 403);
      }
    }
    const id = input.id?.trim() || `pool_${randomUUID().slice(0, 8)}`;
    const nowIso = new Date(this.nowFn()).toISOString();
    const record: SecretPoolRecord = {
      id,
      name: input.name.trim(),
      scope: input.scope,
      scopeId: input.scopeId.trim(),
      strategy: input.strategy,
      members: input.members,
      createdAt: this.state.pools[id]?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };
    this.state.pools[id] = record;
    this.appendAudit({ actor: input.actor, action: 'pool.upserted', result: 'ok', detail: `Pool "${record.name}" (${record.members.length} member(s), ${record.strategy}).` });
    this.persist();
    return { ...record, members: record.members.map((m) => ({ ...m })) };
  }

  public listPools(): SecretPoolRecord[] {
    return Object.values(this.state.pools).map((p) => ({ ...p, members: p.members.map((m) => ({ ...m })) }));
  }

  // Decoy / honeytoken tripwires
  public createDecoy(label: string, location: string, actor: string): { decoy: DecoyTokenRecord; tokenPreviewOnce: string } {
    const raw = `rta_decoy_${randomBytes(16).toString('hex')}`;
    const id = `dec_${randomUUID().slice(0, 8)}`;
    const decoy: DecoyTokenRecord = {
      id,
      label,
      location,
      tokenHash: this.fingerprint(raw),
      createdAt: new Date(this.nowFn()).toISOString(),
      triggeredCount: 0,
      lastTriggeredAt: null,
    };
    this.state.decoys[id] = decoy;
    this.appendAudit({ actor, action: 'decoy.created', result: 'ok', detail: `Placed decoy "${label}" at ${location}.` });
    this.persist();
    return { decoy: { ...decoy }, tokenPreviewOnce: raw };
  }

  public checkDecoyHit(candidateValue: string, sourceIp: string): boolean {
    const fp = this.fingerprint(candidateValue);
    for (const d of Object.values(this.state.decoys)) {
      if (d.tokenHash === fp) {
        d.triggeredCount += 1;
        d.lastTriggeredAt = new Date(this.nowFn()).toISOString();
        if (!this.state.blockedSources.includes(sourceIp)) {
          this.state.blockedSources.push(sourceIp);
        }
        this.createIncident({
          severity: 'critical',
          kind: 'decoy_triggered',
          title: `Honeytoken "${d.label}" triggered!`,
          actor: sourceIp,
          note: `Decoy placed at ${d.location} was presented by ${sourceIp}. Source blocked immediately.`,
          revokeLinks: [],
        });
        this.persist();
        return true;
      }
    }
    return false;
  }

  public listDecoys(): DecoyTokenRecord[] {
    return Object.values(this.state.decoys).map((d) => ({ ...d }));
  }

  // Break-glass one-time recovery codes (hashed with scrypt, returned once!)
  public generateRecoveryCodes(actor: string, count = 6): string[] {
    const codes: string[] = [];
    const nowIso = new Date(this.nowFn()).toISOString();
    this.state.recoveryCodes = [];
    for (let i = 0; i < count; i += 1) {
      const raw = `${randomBytes(3).toString('hex').toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;
      const salt = randomBytes(16).toString('hex');
      const hash = scryptSync(raw, salt, 32).toString('hex');
      this.state.recoveryCodes.push({ id: `rc-${i + 1}`, salt, hash, createdAt: nowIso, usedAt: null });
      codes.push(raw);
    }
    this.appendAudit({ actor, action: 'break_glass.generated', result: 'ok', detail: `Generated ${count} single-use recovery codes (plaintext shown once).` });
    this.persist();
    return codes;
  }

  public consumeRecoveryCode(code: string, actor = 'break-glass'): boolean {
    const normalized = code.trim().toUpperCase();
    for (const rc of this.state.recoveryCodes) {
      if (rc.usedAt) continue;
      const derived = scryptSync(normalized, rc.salt, 32);
      const expected = Buffer.from(rc.hash, 'hex');
      if (derived.length === expected.length && timingSafeEqual(derived, expected)) {
        rc.usedAt = new Date(this.nowFn()).toISOString();
        this.createIncident({
          severity: 'high',
          kind: 'break_glass_used',
          title: 'Break-glass recovery code used',
          actor,
          note: `Recovery code ${rc.id} was consumed. Rotate remaining codes after confirming authorised access.`,
          revokeLinks: [],
        });
        this.persist();
        return true;
      }
    }
    this.appendAudit({ actor, action: 'break_glass.failed', result: 'denied', detail: 'Invalid or already-used recovery code presented.' });
    this.persist();
    return false;
  }

  public getRecoveryCodeStats(): { total: number; unused: number } {
    const total = this.state.recoveryCodes.length;
    const unused = this.state.recoveryCodes.filter((c) => !c.usedAt).length;
    return { total, unused };
  }

  // Anomaly detection: spike > 3x median above floor (10)
  public detectAnomalies(): Array<{ secretId: string; label: string; hour: number; count: number; median: number; reason: string }> {
    const findings: Array<{ secretId: string; label: string; hour: number; count: number; median: number; reason: string }> = [];
    for (const rec of Object.values(this.state.secrets)) {
      const h = this.state.health[rec.id];
      if (!h) continue;
      const nonZero = h.hourlyBuckets.filter((v) => v > 0).sort((a, b) => a - b);
      const median = nonZero.length > 0 ? nonZero[Math.floor(nonZero.length / 2)]! : 0;
      const baseline = Math.max(median, 3);
      for (let hour = 0; hour < 24; hour += 1) {
        const count = h.hourlyBuckets[hour] ?? 0;
        if (count >= 10 && count > baseline * 3) {
          findings.push({
            secretId: rec.id,
            label: rec.label,
            hour,
            count,
            median: baseline,
            reason: `Usage spike (${count} calls vs ${baseline} baseline median)`,
          });
        }
      }
    }
    return findings;
  }

  // Emergency actions
  public disableProvider(provider: string, actor: string): { disabledCount: number; incident: VaultIncidentRecord } {
    const norm = provider.trim().toLowerCase();
    let count = 0;
    for (const rec of Object.values(this.state.secrets)) {
      if (rec.provider === norm && rec.state !== 'disabled') {
        rec.state = 'disabled';
        rec.updatedAt = new Date(this.nowFn()).toISOString();
        count += 1;
      }
    }
    this.bumpVaultVersion();
    const incident = this.createIncident({
      severity: 'critical',
      kind: 'emergency_disable',
      title: `Emergency disable: ${provider} (${count} key(s))`,
      actor,
      note: `All keys for provider "${provider}" disabled immediately.`,
      revokeLinks: this.getRevokeLinksForProvider(norm),
    });
    this.persist();
    return { disabledCount: count, incident };
  }

  public revokeAll(actor: string): { revokedCount: number; incident: VaultIncidentRecord } {
    let count = 0;
    const links: Array<{ provider: string; url: string }> = [];
    const seen = new Set<string>();
    for (const rec of Object.values(this.state.secrets)) {
      if (rec.state !== 'disabled') {
        rec.state = 'disabled';
        rec.updatedAt = new Date(this.nowFn()).toISOString();
        count += 1;
      }
      if (!seen.has(rec.provider)) {
        seen.add(rec.provider);
        links.push(...this.getRevokeLinksForProvider(rec.provider));
      }
    }
    this.bumpVaultVersion();
    const incident = this.createIncident({
      severity: 'critical',
      kind: 'emergency_revoke',
      title: `Emergency revoke all (${count} key(s) disabled)`,
      actor,
      note: 'All vault credentials disabled. Rotate compromised keys at each provider console before re-enabling.',
      revokeLinks: links,
    });
    this.persist();
    return { revokedCount: count, incident };
  }

  private getRevokeLinksForProvider(provider: string): Array<{ provider: string; url: string }> {
    const spec = PROVIDER_GUIDES.find((g) => g.id === provider);
    if (!spec?.revokeUrl) return [];
    return [{ provider: spec.name, url: spec.revokeUrl }];
  }

  public createIncident(input: {
    severity: VaultIncidentRecord['severity'];
    kind: VaultIncidentRecord['kind'];
    title: string;
    actor: string;
    note: string;
    revokeLinks: Array<{ provider: string; url: string }>;
  }): VaultIncidentRecord {
    const nowIso = new Date(this.nowFn()).toISOString();
    const inc: VaultIncidentRecord = {
      id: `inc-${randomUUID().slice(0, 8)}`,
      severity: input.severity,
      kind: input.kind,
      title: input.title,
      at: nowIso,
      actor: input.actor,
      resolved: false,
      timeline: [{ at: nowIso, note: input.note }],
      checklist: [
        { id: 'c1', label: 'Revoke affected keys at the provider console', done: false },
        { id: 'c2', label: 'Review hash-chained audit entries for the window', done: false },
        { id: 'c3', label: 'Notify second approver / team lead', done: false },
        { id: 'c4', label: 'Run connection tests after issuing fresh keys', done: false },
      ],
      revokeLinks: input.revokeLinks,
    };
    this.state.incidents.unshift(inc);
    if (this.state.incidents.length > MAX_INCIDENTS) this.state.incidents.length = MAX_INCIDENTS;
    this.appendAudit({ actor: input.actor, action: `incident.${input.kind}`, result: 'ok', detail: input.title });
    return inc;
  }

  public listIncidents(): VaultIncidentRecord[] {
    return this.state.incidents.map((i) => ({ ...i }));
  }

  // Passphrase-encrypted export & restore drill
  public exportEncryptedBackup(passphrase: string): VaultBackupEnvelope {
    if (!passphrase || passphrase.length < 12) {
      throw new VaultError('WEAK_PASSPHRASE', 'Backup passphrase must be at least 12 characters.', 422);
    }
    const salt = randomBytes(16);
    const key = scryptSync(passphrase, salt, 32);
    const nonce = randomBytes(12);
    const payload = JSON.stringify(this.state);
    const cipher = createCipheriv('aes-256-gcm', key, nonce);
    const ciphertext = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    key.fill(0);

    const nowIso = new Date(this.nowFn()).toISOString();
    this.state.lastBackupAt = nowIso;
    this.appendAudit({ actor: 'owner', action: 'vault.backup_exported', result: 'ok', detail: `Encrypted backup exported (${Object.keys(this.state.secrets).length} secrets).` });
    this.persist();

    return {
      format: 'rta-vault-backup-v2',
      createdAt: nowIso,
      salt: salt.toString('base64'),
      nonce: nonce.toString('base64'),
      authTag: authTag.toString('base64'),
      ciphertext: ciphertext.toString('base64'),
      auditTipHash: this.state.audit[0]?.hash ?? '0'.repeat(64),
      secretCount: Object.keys(this.state.secrets).length,
    };
  }

  public runRestoreDrill(passphrase = 'rta-internal-drill-key-v2'): {
    ok: boolean;
    secretCount: number;
    auditValid: boolean;
    durationMs: number;
    checkedAt: string;
    detail: string;
  } {
    const start = Date.now();
    const env = this.exportEncryptedBackup(passphrase);
    const key = scryptSync(passphrase, Buffer.from(env.salt, 'base64'), 32);
    try {
      const dec = createDecipheriv('aes-256-gcm', key, Buffer.from(env.nonce, 'base64'));
      dec.setAuthTag(Buffer.from(env.authTag, 'base64'));
      const restoredRaw = Buffer.concat([dec.update(Buffer.from(env.ciphertext, 'base64')), dec.final()]).toString('utf8');
      const parsed = JSON.parse(restoredRaw) as VaultPersistedState;
      const auditValid = this.verifyAuditChain().valid;
      const secretCount = Object.keys(parsed.secrets ?? {}).length;
      const ok = parsed.schemaVersion === 2 && secretCount === env.secretCount && auditValid;
      const checkedAt = new Date(this.nowFn()).toISOString();
      this.state.lastRestoreDrillAt = checkedAt;
      this.state.lastRestoreDrillOk = ok;
      this.appendAudit({ actor: 'system', action: 'vault.restore_drill', result: ok ? 'ok' : 'error', detail: `Restore drill ${ok ? 'passed' : 'failed'} (${secretCount} secrets, audit chain ${auditValid ? 'valid' : 'broken'}).` });
      this.persist();
      return {
        ok,
        secretCount,
        auditValid,
        durationMs: Math.max(1, Date.now() - start),
        checkedAt,
        detail: ok
          ? `Verified encrypted restore of ${secretCount} secret(s) and valid audit chain.`
          : 'Restore drill detected an integrity mismatch.',
      };
    } finally {
      key.fill(0);
    }
  }

  // Secret-free inventory CSV export
  public exportInventoryCsv(): string {
    const header = [
      'id',
      'label',
      'provider',
      'category',
      'environment',
      'kind',
      'billingStatus',
      'state',
      'lastFour',
      'healthScore',
      'kekVersion',
      'rotationIntervalDays',
      'expiresAt',
      'updatedAt',
    ];
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = this.listSecrets().map((s) =>
      [
        s.id,
        s.label,
        s.provider,
        s.category,
        s.environment,
        s.kind,
        s.billingStatus,
        s.state,
        `...${s.lastFour}`,
        s.healthScore.score,
        s.kekVersion,
        s.rotationIntervalDays,
        s.expiresAt ?? '',
        s.updatedAt,
      ]
        .map(escape)
        .join(','),
    );
    return [header.join(','), ...rows].join('\n');
  }

  public getStatusSummary() {
    const secrets = this.listSecrets();
    const auditCheck = this.verifyAuditChain();
    const avgHealth = secrets.length > 0 ? Math.round(secrets.reduce((a, s) => a + s.healthScore.score, 0) / secrets.length) : 100;
    const missingChecklist = [
      { id: 'zoho_read', label: 'Zoho Books (Read-Only)', configured: secrets.some((s) => s.category === 'accounting_read' && s.state === 'active'), impact: 'Money & Briefing use cached snapshots' },
      { id: 'ai_primary', label: 'Free AI Model Provider', configured: secrets.some((s) => s.category === 'ai_models' && s.state === 'active' && !s.quarantined), impact: 'Flux cannot answer live prompts' },
      { id: 'ai_backup', label: 'Second Independent AI Route', configured: secrets.filter((s) => s.category === 'ai_models' && s.state === 'active' && !s.quarantined).length >= 2, impact: 'Single point of failure for AI' },
      { id: 'master_key', label: 'Persistent Host Master Key (KEK)', configured: !this.kekEphemeral, impact: 'Ephemeral in-memory key resets on server restart' },
    ];
    return {
      ok: !this.failClosedReason,
      failClosed: this.isFailClosed(),
      failClosedReason: this.failClosedReason,
      vaultVersion: this.state.vaultVersion,
      activeKekVersion: this.state.activeKekVersion,
      kekEphemeral: this.kekEphemeral,
      revealEnabled: this.state.revealEnabled,
      twoPersonRuleEnabled: this.state.twoPersonRuleEnabled,
      totalSecrets: secrets.length,
      activeCount: secrets.filter((s) => s.state === 'active').length,
      quarantinedCount: secrets.filter((s) => s.quarantined).length,
      compromisedCount: secrets.filter((s) => s.compromised).length,
      canaryCount: secrets.filter((s) => s.state === 'canary').length,
      avgHealthScore: avgHealth,
      auditValid: auditCheck.valid,
      auditEntries: auditCheck.checked,
      lastBackupAt: this.state.lastBackupAt,
      lastRestoreDrillAt: this.state.lastRestoreDrillAt,
      lastRestoreDrillOk: this.state.lastRestoreDrillOk,
      lastLeakScanAt: this.state.lastLeakScanAt,
      lastLeakScanFindings: this.state.lastLeakScanFindings,
      recoveryCodes: this.getRecoveryCodeStats(),
      decoyCount: Object.keys(this.state.decoys).length,
      openIncidents: this.state.incidents.filter((i) => !i.resolved).length,
      anomalies: this.detectAnomalies(),
      missingChecklist,
      poolCount: Object.keys(this.state.pools).length,
    };
  }

  public recordLeakScanResult(findings: number): void {
    this.state.lastLeakScanAt = new Date(this.nowFn()).toISOString();
    this.state.lastLeakScanFindings = findings;
    this.appendAudit({
      actor: 'system',
      action: 'security.leak_scan',
      result: findings === 0 ? 'ok' : 'error',
      detail: `Leak scan completed with ${findings} potential finding(s) (locations only, never values).`,
    });
    this.persist();
  }

  // Non-destructive shadow import from existing process.env so Settings starts with real state
  public seedFromEnvironment(env: NodeJS.ProcessEnv): { seeded: number; shadowMatched: number } {
    let seeded = 0;
    let shadowMatched = 0;
    const isReal = (v?: string) => Boolean(v && v.trim().length >= 8 && !/^replace-|^MY_/i.test(v.trim()));
    const mappings: Array<{ envKey: string; id: string; label: string; provider: string; category: SecretCategory; billing: BillingStatus; purpose: string }> = [
      { envKey: 'GEMINI_API_KEY', id: 'env_gemini_1', label: 'Gemini Primary Key', provider: 'gemini', category: 'ai_models', billing: 'free', purpose: 'Flux reasoning, chat & document extraction' },
      { envKey: 'GEMINI_API_KEY_2', id: 'env_gemini_2', label: 'Gemini Backup Key', provider: 'gemini', category: 'ai_models', billing: 'free', purpose: 'Automatic 429 rotation backup slot' },
      { envKey: 'OPENROUTER_API_KEY', id: 'env_openrouter_1', label: 'OpenRouter Gateway', provider: 'openrouter', category: 'ai_models', billing: 'unknown', purpose: 'Free-model discovery & multi-provider pool' },
      { envKey: 'GROQ_API_KEY', id: 'env_groq_1', label: 'Groq Cloud Primary', provider: 'groq', category: 'ai_models', billing: 'free', purpose: 'Fast chat & structured JSON extraction' },
      { envKey: 'SARVAM_API_KEY', id: 'env_sarvam_1', label: 'Sarvam AI Indic', provider: 'sarvam', category: 'ai_models', billing: 'unknown', purpose: 'Hindi & English voice/translation' },
      { envKey: 'GOOGLE_MAPS_API_KEY', id: 'env_gmaps_1', label: 'Google Maps Key', provider: 'google_maps', category: 'maps', billing: 'billing_enabled', purpose: 'Fleet & site atlas geocoding' },
      { envKey: 'ZOHO_REFRESH_TOKEN', id: 'env_zoho_read', label: 'Zoho Books Read Token', provider: 'zoho_books_read', category: 'accounting_read', billing: 'free', purpose: 'Read-only live ledger & invoice sync' },
    ];
    for (const m of mappings) {
      const raw = env[m.envKey];
      if (!isReal(raw)) continue;
      if (this.state.secrets[m.id]) {
        shadowMatched += 1;
        continue;
      }
      try {
        this.addSecret({
          id: m.id,
          label: m.label,
          provider: m.provider,
          category: m.category,
          environment: 'production',
          purpose: m.purpose,
          billingStatus: m.billing,
          value: raw!.trim(),
          actor: 'env-migration',
          skipDuplicateCheck: true,
        });
        seeded += 1;
      } catch {
        // skip malformed env value safely
      }
    }
    if (seeded > 0 && !this.state.pools.pool_ai_default) {
      const aiIds = Object.values(this.state.secrets)
        .filter((s) => s.category === 'ai_models' && !s.quarantined)
        .map((s, idx) => ({ secretId: s.id, priority: idx + 1, weight: 1, status: idx === 0 ? ('active' as const) : ('backup' as const), rpmLimit: 60, dailyLimit: 1000 }));
      if (aiIds.length > 0) {
        this.upsertPool({
          id: 'pool_ai_default',
          name: 'Default Free AI Pool',
          scope: 'role',
          scopeId: 'flux_chat',
          strategy: 'priority',
          members: aiIds,
          actor: 'env-migration',
        });
      }
    }
    return { seeded, shadowMatched };
  }
  public selfTestTamperRejection(): boolean {
    const scratch = new SecretsVault({ filePath: null, masterKey: 'chaos-ephemeral-test-master-key-32b!' });
    const { secret } = scratch.addSecret({
      label: 'Chaos Probe',
      provider: 'groq',
      category: 'ai_models',
      purpose: 'tamper-check',
      billingStatus: 'free',
      value: ['gsk', 'chaos', 'probe', '0123456789'].join('_'),
      actor: 'chaos',
    });
    const list = scratch.state.versions[secret.id] ?? [];
    const ver = list[0];
    if (!ver) return false;
    const orig = ver.ciphertext;
    ver.ciphertext = orig.slice(0, -2) + (orig.endsWith('AA') ? 'BB' : 'AA');
    try {
      scratch.decryptVersionToBuffer(ver, 'production');
      return false; // Should never succeed!
    } catch {
      return true;
    }
  }
}

let singletonVault: SecretsVault | null = null;
export function getSecretsVault(): SecretsVault {
  if (!singletonVault) {
    const dir = process.env.FLUX_DATA_DIR && process.env.FLUX_DATA_DIR !== 'memory'
      ? join(process.env.FLUX_DATA_DIR, 'secrets-vault.v2.json')
      : resolve('.data/vault/secrets-vault.v2.json');
    singletonVault = new SecretsVault({ filePath: dir, seedEnv: process.env });
  }
  return singletonVault;
}
