import { createHash } from 'node:crypto';
import {
  buildSafeAiUsageLog,
  containsSensitiveBusinessData,
  isTrialProviderAllowed,
  sanitizeTextForAi,
  type SafeAiUsageLogEntry,
} from './ai-privacy-guard.ts';

export type AiProviderCategory = 'free_forever' | 'free_trial' | 'gateway_router' | 'agent_bridge';
export type AiProviderProtocol = 'gemini' | 'openai' | 'anthropic' | 'cloudflare';
export type FourAgentQuotaStatus = 'ok' | 'cooldown' | 'exhausted' | 'disabled' | 'uncertain';

export type FourAgentProviderId =
  | 'openrouter'
  | 'groq'
  | 'gemini'
  | 'zai'
  | 'cloudflare'
  | 'sambanova'
  | 'cerebras'
  | 'nvidia_nim'
  | 'cohere'
  | 'omniroute'
  | 'agent_slot_1'
  | 'agent_slot_2'
  | 'agent_slot_3'
  | 'agent_slot_4';

export interface ProviderKeySlot {
  slotId: string; // slot_1, slot_2, ...
  apiKey: string; // in-memory only — NEVER persisted, logged, or returned
  keyFingerprint: string; // non-reversible SHA-256 label (e.g., gemini#slot_1:9a3f1c2e)
}

export interface FourAgentProviderConfig {
  id: FourAgentProviderId;
  displayName: string;
  providerCategory: AiProviderCategory;
  protocol: AiProviderProtocol;
  configured: boolean;
  keySlots: ProviderKeySlot[];
  accountId?: string | undefined;
  model: string;
  baseUrl: string;
  requestsLimitDaily: number;
  requestsLimitWeekly: number;
  requestsLimitMonthly: number;
  tokensLimitDaily: number;
  usageUnit: 'tokens' | 'neurons';
  supportsCommercialUse: boolean;
  dataTrainingWarning: boolean;
  devPrototypeOnly: boolean;
  freeOnlyEnforced: boolean;
  freeOnlyViolation: boolean;
  violationReason?: string | undefined;
}

export interface ProviderQuotaRecord {
  provider: FourAgentProviderId;
  slotId: string;
  keyFingerprint: string;
  providerCategory: AiProviderCategory;
  supportsCommercialUse: boolean;
  dataTrainingWarning: boolean;
  devPrototypeOnly: boolean;
  requestsUsedDaily: number;
  requestsLimitDaily: number;
  dailyResetAt: string;
  requestsUsedWeekly: number;
  requestsLimitWeekly: number;
  weeklyResetAt: string;
  requestsUsedMonthly: number;
  requestsLimitMonthly: number;
  monthlyResetAt: string;
  tokensUsedDaily: number;
  tokensLimitDaily: number;
  cooldownUntil: string | null;
  disabledReason: string | null;
  status: FourAgentQuotaStatus;
  lastError: string | null;
}

export interface QuotaStoreAdapter {
  readonly persisted: boolean;
  loadSlot(provider: FourAgentProviderId, slotId: string): Promise<ProviderQuotaRecord | null>;
  saveSlot(record: ProviderQuotaRecord): Promise<void>;
  logUsage(entry: SafeAiUsageLogEntry & { tokensUsed: number; slotId?: string; keyFingerprint?: string }): Promise<void>;
}

export interface PublicKeySlotStatus {
  slotId: string;
  keyFingerprint: string;
  status: FourAgentQuotaStatus;
  requestsUsedDaily: number;
  requestsLimitDaily: number;
  requestsRemainingDaily: number;
  dailyResetAt: string;
  requestsUsedWeekly: number;
  requestsLimitWeekly: number;
  requestsRemainingWeekly: number;
  weeklyResetAt: string;
  requestsUsedMonthly: number;
  requestsLimitMonthly: number;
  requestsRemainingMonthly: number;
  monthlyResetAt: string;
  tokensUsedDaily: number;
  tokensLimitDaily: number;
  tokensRemainingDaily: number;
  cooldownUntil: string | null;
  disabledReason: string | null;
  lastError: string | null;
}

export interface PublicAgentSlotStatus {
  id: FourAgentProviderId;
  displayName: string;
  providerCategory: AiProviderCategory;
  protocol: AiProviderProtocol;
  configured: boolean;
  keyCount: number;
  eligibleKeyCount: number;
  model: string;
  usageUnit: 'tokens' | 'neurons';
  supportsCommercialUse: boolean;
  dataTrainingWarning: boolean;
  devPrototypeOnly: boolean;
  freeOnlyEnforced: boolean;
  freeOnlyViolation: boolean;
  violationReason: string | null;
  status: FourAgentQuotaStatus | 'unconfigured' | 'blocked_non_free';
  requestsUsedDaily: number;
  requestsLimitDaily: number;
  requestsRemainingDaily: number;
  dailyResetAt: string;
  requestsUsedWeekly: number;
  requestsLimitWeekly: number;
  requestsRemainingWeekly: number;
  weeklyResetAt: string;
  requestsUsedMonthly: number;
  requestsLimitMonthly: number;
  requestsRemainingMonthly: number;
  monthlyResetAt: string;
  tokensUsedDaily: number;
  tokensLimitDaily: number;
  tokensRemainingDaily: number;
  lastError: string | null;
  quotaPersisted: boolean;
  slots: PublicKeySlotStatus[];
}

export interface FourAgentAdvisoryResult {
  ok: boolean;
  advisoryOnly: true;
  paused?: boolean | undefined;
  code?: 'AI_NOT_CONFIGURED' | 'AI_PAUSED_FREE_QUOTA' | 'INVALID_PROMPT' | undefined;
  message?: string | undefined;
  earliestResetAt?: string | null | undefined;
  provider?: FourAgentProviderId | undefined;
  slotId?: string | undefined;
  keyFingerprint?: string | undefined;
  displayName?: string | undefined;
  providerCategory?: AiProviderCategory | undefined;
  model?: string | undefined;
  dataTrainingWarning?: boolean | undefined;
  devPrototypeOnly?: boolean | undefined;
  text?: string | undefined;
  tokensUsed?: number | undefined;
  usageUnit?: 'tokens' | 'neurons' | undefined;
  latencyMs?: number | undefined;
  redactionCount: number;
  quotaPersisted: boolean;
  providersAttempted: Array<{
    provider: FourAgentProviderId;
    slotId: string;
    keyFingerprint: string;
    category: AiProviderCategory;
    outcome: 'ok' | 'cooldown' | 'exhausted' | 'disabled' | 'uncertain' | 'skipped';
    reason: string;
  }>;
}

export const EXCLUDED_DISCONTINUED_PROVIDERS = [
  'GitHub Models (discontinued free API tier)',
  'Mistral API (free tier without billing discontinued/restricted)',
  'Chutes (discontinued free tier)',
] as const;

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';
const DEFAULT_OPENROUTER_MODEL = 'openrouter/free';
const DEFAULT_ZAI_MODEL = 'glm-4.7-flash';
const DEFAULT_OMNIROUTE_MODEL = 'auto';
const DEFAULT_CEREBRAS_MODEL = 'gpt-oss-120b';
const DEFAULT_CLOUDFLARE_MODEL = '@cf/meta/llama-3.1-8b-instruct';
const DEFAULT_SAMBANOVA_MODEL = 'gpt-oss-120b';
const DEFAULT_COHERE_MODEL = 'command-a-03-2025';
const DEFAULT_NVIDIA_MODEL = 'nvidia/nemotron-3.5-lightning-30b-a3b';

const DEFAULT_COOLDOWN_MS = 60_000;
const DEFAULT_QUOTA_COOLDOWN_MS = 300_000;
const MAX_COOLDOWN_MS = 86_400_000;

const ADVISORY_SYSTEM_GUARD =
  'You are an advisory-only assistant for KARM OS. Never claim to execute Zoho Books writes, payments, deletions, or financial approvals. Provide concise operational analysis based only on the sanitized prompt.';

const CATEGORY_PRIORITY: Record<AiProviderCategory, number> = {
  free_forever: 0,
  gateway_router: 1,
  agent_bridge: 2,
  free_trial: 3,
};

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const n = Number.parseInt((raw ?? '').trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function parseProtocol(raw: string | undefined, fallback: 'openai' | 'anthropic' = 'openai'): 'openai' | 'anthropic' {
  return (raw ?? '').trim().toLowerCase() === 'anthropic' ? 'anthropic' : fallback;
}

/**
 * Parses comma-separated multi-key env var (falling back to singular env var),
 * trimming whitespace, ignoring empty segments, and deduplicating in order.
 */
export function parseMultiKeyEnv(...rawValues: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of rawValues) {
    if (!raw) continue;
    for (const part of raw.split(',')) {
      const cleaned = part.trim();
      if (!cleaned || seen.has(cleaned)) continue;
      seen.add(cleaned);
      result.push(cleaned);
    }
  }
  return result;
}

/**
 * Non-reversible masked fingerprint safe for PostgreSQL, logs, and status responses.
 * Contains zero raw characters from the secret API key.
 */
export function buildKeyFingerprint(providerId: FourAgentProviderId, slotId: string, rawKey: string): string {
  const hash8 = createHash('sha256').update(rawKey).digest('hex').slice(0, 8);
  return `${providerId}#${slotId}:${hash8}`;
}

function buildKeySlots(providerId: FourAgentProviderId, keys: string[]): ProviderKeySlot[] {
  return keys.map((apiKey, index) => {
    const slotId = `slot_${index + 1}`;
    return {
      slotId,
      apiKey,
      keyFingerprint: buildKeyFingerprint(providerId, slotId, apiKey),
    };
  });
}

export function isOpenRouterFreeModel(model: string): boolean {
  const normalized = model.trim().toLowerCase();
  if (!normalized) return false;
  return normalized.endsWith(':free') || normalized === 'openrouter/free';
}

export function isDisallowedGeminiModel(model: string): boolean {
  const normalized = model.trim().toLowerCase();
  if (!normalized) return true;
  return /(imagen|veo|lyria|image-generation|gemini-ultra|paid|tts|embedding)/i.test(normalized);
}

export function isSafeProviderBaseUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function parseRetryAfterMs(headerValue: string | null, fallbackMs: number, nowMs: number = Date.now()): number {
  if (!headerValue) return fallbackMs;
  const trimmed = headerValue.trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(MAX_COOLDOWN_MS, Math.max(5_000, Math.round(seconds * 1000)));
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs) && dateMs > nowMs) {
    return Math.min(MAX_COOLDOWN_MS, Math.max(5_000, dateMs - nowMs));
  }
  return fallbackMs;
}

export function getUtcQuotaResets(now: Date = new Date()): {
  dailyResetAt: string;
  weeklyResetAt: string;
  monthlyResetAt: string;
} {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  const dayOfWeek = now.getUTCDay();
  const daysUntilNextMonday = ((8 - dayOfWeek) % 7) || 7;

  return {
    dailyResetAt: new Date(Date.UTC(y, m, d + 1, 0, 0, 0, 0)).toISOString(),
    weeklyResetAt: new Date(Date.UTC(y, m, d + daysUntilNextMonday, 0, 0, 0, 0)).toISOString(),
    monthlyResetAt: new Date(Date.UTC(y, m + 1, 1, 0, 0, 0, 0)).toISOString(),
  };
}

function buildAgentBridgeSlot(
  slotNumber: 1 | 2 | 3 | 4,
  env: Record<string, string | undefined>,
): FourAgentProviderConfig {
  const id = `agent_slot_${slotNumber}` as FourAgentProviderId;
  const prefix = `AI_AGENT_SLOT_${slotNumber}_`;

  const baseUrl = (
    env[`${prefix}BASE_URL`] ??
    (slotNumber === 4 ? env.AI_PROVIDER_4_BASE_URL : undefined) ??
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const keys = parseMultiKeyEnv(
    env[`${prefix}API_KEYS`],
    env[`${prefix}API_KEY`],
    slotNumber === 4 ? env.AI_PROVIDER_4_API_KEYS : undefined,
    slotNumber === 4 ? env.AI_PROVIDER_4_API_KEY : undefined,
  );
  const model = (
    env[`${prefix}MODEL`] ??
    (slotNumber === 4 ? env.AI_PROVIDER_4_MODEL : undefined) ??
    ''
  ).trim();
  const displayName = (
    env[`${prefix}NAME`] ??
    (slotNumber === 4 ? env.AI_PROVIDER_4_NAME : undefined) ??
    ''
  ).trim() || `Custom Agent Bridge #${slotNumber}`;
  const protocol = parseProtocol(env[`${prefix}PROTOCOL`], 'openai');
  const urlSafe = !baseUrl || isSafeProviderBaseUrl(baseUrl);
  const configured = Boolean(baseUrl && keys.length > 0 && model && urlSafe);

  const rpd = parsePositiveInt(
    env[`${prefix}FREE_RPD`] ?? (slotNumber === 4 ? env.AI_PROVIDER_4_FREE_RPD : undefined),
    50,
  );
  const rpw = parsePositiveInt(env[`${prefix}FREE_RPW`], rpd * 7);
  const rpmo = parsePositiveInt(env[`${prefix}FREE_RPMO`], rpd * 30);
  const tpd = parsePositiveInt(
    env[`${prefix}FREE_TPD`] ?? (slotNumber === 4 ? env.AI_PROVIDER_4_FREE_TPD : undefined),
    100_000,
  );

  return {
    id,
    displayName,
    providerCategory: 'agent_bridge',
    protocol,
    configured,
    keySlots: buildKeySlots(id, keys),
    model,
    baseUrl,
    requestsLimitDaily: rpd,
    requestsLimitWeekly: rpw,
    requestsLimitMonthly: rpmo,
    tokensLimitDaily: tpd,
    usageUnit: 'tokens',
    supportsCommercialUse: true,
    dataTrainingWarning: false,
    devPrototypeOnly: false,
    freeOnlyEnforced: true,
    freeOnlyViolation: Boolean(baseUrl && !urlSafe),
    violationReason:
      baseUrl && !urlSafe
        ? `${prefix}BASE_URL must use HTTPS (or http://localhost for local testing).`
        : undefined,
  };
}

export function loadFourAgentConfigs(
  env: Record<string, string | undefined> = process.env,
): FourAgentProviderConfig[] {
  const geminiKeys = parseMultiKeyEnv(env.GEMINI_API_KEYS, env.GEMINI_API_KEY);
  const geminiModel = (env.GEMINI_MODEL ?? DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;
  const geminiDisallowed = isDisallowedGeminiModel(geminiModel);
  const geminiRpd = parsePositiveInt(env.GEMINI_FREE_RPD, 100);

  const groqKeys = parseMultiKeyEnv(env.GROQ_API_KEYS, env.GROQ_API_KEY);
  const groqRpd = parsePositiveInt(env.GROQ_FREE_RPD, 100);

  const openRouterKeys = parseMultiKeyEnv(env.OPENROUTER_API_KEYS, env.OPENROUTER_API_KEY);
  const openRouterModel = (env.OPENROUTER_MODEL ?? DEFAULT_OPENROUTER_MODEL).trim() || DEFAULT_OPENROUTER_MODEL;
  const openRouterAllowed = isOpenRouterFreeModel(openRouterModel);
  const openRouterRpd = parsePositiveInt(env.OPENROUTER_FREE_RPD, 50);

  const zaiKeys = parseMultiKeyEnv(env.ZAI_API_KEYS, env.ZAI_API_KEY);
  const zaiRpd = parsePositiveInt(env.ZAI_FREE_RPD, 100);

  const omniBaseUrl = (env.OMNIROUTE_BASE_URL ?? '').trim().replace(/\/+$/, '');
  const omniKeys = parseMultiKeyEnv(env.OMNIROUTE_API_KEYS, env.OMNIROUTE_API_KEY);
  const omniModel = (env.OMNIROUTE_MODEL ?? DEFAULT_OMNIROUTE_MODEL).trim() || DEFAULT_OMNIROUTE_MODEL;
  const omniProtocol = parseProtocol(env.OMNIROUTE_PROTOCOL, 'openai');
  const omniUrlSafe = !omniBaseUrl || isSafeProviderBaseUrl(omniBaseUrl);
  const omniRpd = parsePositiveInt(env.OMNIROUTE_FREE_RPD, 200);

  const cerebrasKeys = parseMultiKeyEnv(env.CEREBRAS_API_KEYS, env.CEREBRAS_API_KEY);
  const cerebrasRpd = parsePositiveInt(env.CEREBRAS_FREE_RPD, 100);

  const cfAccountId = (env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  const cfKeys = parseMultiKeyEnv(env.CLOUDFLARE_API_TOKENS, env.CLOUDFLARE_API_TOKEN);
  const cfRpd = parsePositiveInt(env.CLOUDFLARE_FREE_RPD, 250);
  const cfNeuronsDaily = parsePositiveInt(env.CLOUDFLARE_FREE_NEURONS_DAILY, 10_000);

  const sambaKeys = parseMultiKeyEnv(env.SAMBANOVA_API_KEYS, env.SAMBANOVA_API_KEY);
  const sambaRpd = parsePositiveInt(env.SAMBANOVA_FREE_RPD, 100);

  const cohereKeys = parseMultiKeyEnv(env.COHERE_API_KEYS, env.COHERE_API_KEY);
  const cohereRpd = parsePositiveInt(env.COHERE_FREE_RPD, 100);

  const nvidiaKeys = parseMultiKeyEnv(env.NVIDIA_NIM_API_KEYS, env.NVIDIA_NIM_API_KEY);
  const nvidiaRpd = parsePositiveInt(env.NVIDIA_NIM_FREE_RPD, 100);

  return [
    {
      id: 'gemini',
      displayName: 'Google Gemini API (Free Tier)',
      providerCategory: 'free_forever',
      protocol: 'gemini',
      configured: Boolean(geminiKeys.length > 0 && !geminiDisallowed),
      keySlots: buildKeySlots('gemini', geminiKeys),
      model: geminiModel,
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      requestsLimitDaily: geminiRpd,
      requestsLimitWeekly: parsePositiveInt(env.GEMINI_FREE_RPW, geminiRpd * 7),
      requestsLimitMonthly: parsePositiveInt(env.GEMINI_FREE_RPMO, geminiRpd * 30),
      tokensLimitDaily: parsePositiveInt(env.GEMINI_FREE_TPD, 200_000),
      usageUnit: 'tokens',
      supportsCommercialUse: false,
      dataTrainingWarning: true,
      devPrototypeOnly: false,
      freeOnlyEnforced: true,
      freeOnlyViolation: Boolean(geminiKeys.length > 0 && geminiDisallowed),
      violationReason:
        geminiKeys.length > 0 && geminiDisallowed
          ? `Gemini model "${geminiModel}" is blocked because image/paid-only models are disabled under the $0 text/multimodal free-tier policy.`
          : undefined,
    },
    {
      id: 'groq',
      displayName: 'Groq (Free Plan)',
      providerCategory: 'free_forever',
      protocol: 'openai',
      configured: groqKeys.length > 0,
      keySlots: buildKeySlots('groq', groqKeys),
      model: (env.GROQ_MODEL ?? DEFAULT_GROQ_MODEL).trim() || DEFAULT_GROQ_MODEL,
      baseUrl: 'https://api.groq.com/openai/v1',
      requestsLimitDaily: groqRpd,
      requestsLimitWeekly: parsePositiveInt(env.GROQ_FREE_RPW, groqRpd * 7),
      requestsLimitMonthly: parsePositiveInt(env.GROQ_FREE_RPMO, groqRpd * 30),
      tokensLimitDaily: parsePositiveInt(env.GROQ_FREE_TPD, 200_000),
      usageUnit: 'tokens',
      supportsCommercialUse: true,
      dataTrainingWarning: false,
      devPrototypeOnly: false,
      freeOnlyEnforced: true,
      freeOnlyViolation: false,
    },
    {
      id: 'openrouter',
      displayName: 'OpenRouter (:free Only)',
      providerCategory: 'free_forever',
      protocol: 'openai',
      configured: Boolean(openRouterKeys.length > 0 && openRouterAllowed),
      keySlots: buildKeySlots('openrouter', openRouterKeys),
      model: openRouterModel,
      baseUrl: 'https://openrouter.ai/api/v1',
      requestsLimitDaily: openRouterRpd,
      requestsLimitWeekly: parsePositiveInt(env.OPENROUTER_FREE_RPW, openRouterRpd * 7),
      requestsLimitMonthly: parsePositiveInt(env.OPENROUTER_FREE_RPMO, openRouterRpd * 30),
      tokensLimitDaily: parsePositiveInt(env.OPENROUTER_FREE_TPD, 100_000),
      usageUnit: 'tokens',
      supportsCommercialUse: true,
      dataTrainingWarning: false,
      devPrototypeOnly: false,
      freeOnlyEnforced: true,
      freeOnlyViolation: Boolean(openRouterKeys.length > 0 && !openRouterAllowed),
      violationReason:
        openRouterKeys.length > 0 && !openRouterAllowed
          ? `OpenRouter model "${openRouterModel}" is blocked because only :free zero-cost models are allowed.`
          : undefined,
    },
    {
      id: 'zai',
      displayName: 'Z.ai (GLM-4.7-Flash)',
      providerCategory: 'free_forever',
      protocol: 'openai',
      configured: zaiKeys.length > 0,
      keySlots: buildKeySlots('zai', zaiKeys),
      model: (env.ZAI_MODEL ?? DEFAULT_ZAI_MODEL).trim() || DEFAULT_ZAI_MODEL,
      baseUrl: 'https://api.z.ai/api/paas/v4',
      requestsLimitDaily: zaiRpd,
      requestsLimitWeekly: parsePositiveInt(env.ZAI_FREE_RPW, zaiRpd * 7),
      requestsLimitMonthly: parsePositiveInt(env.ZAI_FREE_RPMO, zaiRpd * 30),
      tokensLimitDaily: parsePositiveInt(env.ZAI_FREE_TPD, 200_000),
      usageUnit: 'tokens',
      supportsCommercialUse: true,
      dataTrainingWarning: false,
      devPrototypeOnly: false,
      freeOnlyEnforced: true,
      freeOnlyViolation: false,
    },
    {
      id: 'omniroute',
      displayName: 'OmniRoute Gateway',
      providerCategory: 'gateway_router',
      protocol: omniProtocol,
      configured: Boolean(omniBaseUrl && omniKeys.length > 0 && omniModel && omniUrlSafe),
      keySlots: buildKeySlots('omniroute', omniKeys),
      model: omniModel,
      baseUrl: omniBaseUrl,
      requestsLimitDaily: omniRpd,
      requestsLimitWeekly: parsePositiveInt(env.OMNIROUTE_FREE_RPW, omniRpd * 7),
      requestsLimitMonthly: parsePositiveInt(env.OMNIROUTE_FREE_RPMO, omniRpd * 30),
      tokensLimitDaily: parsePositiveInt(env.OMNIROUTE_FREE_TPD, 400_000),
      usageUnit: 'tokens',
      supportsCommercialUse: true,
      dataTrainingWarning: true,
      devPrototypeOnly: false,
      freeOnlyEnforced: true,
      freeOnlyViolation: Boolean(omniBaseUrl && !omniUrlSafe),
      violationReason:
        omniBaseUrl && !omniUrlSafe
          ? 'OMNIROUTE_BASE_URL must use HTTPS (or http://localhost for local testing).'
          : undefined,
    },
    {
      id: 'cerebras',
      displayName: 'Cerebras (Free Trial)',
      providerCategory: 'free_trial',
      protocol: 'openai',
      configured: cerebrasKeys.length > 0,
      keySlots: buildKeySlots('cerebras', cerebrasKeys),
      model: (env.CEREBRAS_MODEL ?? DEFAULT_CEREBRAS_MODEL).trim() || DEFAULT_CEREBRAS_MODEL,
      baseUrl: 'https://api.cerebras.ai/v1',
      requestsLimitDaily: cerebrasRpd,
      requestsLimitWeekly: parsePositiveInt(env.CEREBRAS_FREE_RPW, cerebrasRpd * 7),
      requestsLimitMonthly: parsePositiveInt(env.CEREBRAS_FREE_RPMO, cerebrasRpd * 30),
      tokensLimitDaily: parsePositiveInt(env.CEREBRAS_FREE_TPD, 200_000),
      usageUnit: 'tokens',
      supportsCommercialUse: true,
      dataTrainingWarning: false,
      devPrototypeOnly: false,
      freeOnlyEnforced: true,
      freeOnlyViolation: false,
    },
    {
      id: 'cloudflare',
      displayName: 'Cloudflare Workers AI (10k Neurons/day)',
      providerCategory: 'free_forever',
      protocol: 'cloudflare',
      configured: Boolean(cfAccountId && cfKeys.length > 0),
      keySlots: buildKeySlots('cloudflare', cfKeys),
      accountId: cfAccountId,
      model: (env.CLOUDFLARE_AI_MODEL ?? DEFAULT_CLOUDFLARE_MODEL).trim() || DEFAULT_CLOUDFLARE_MODEL,
      baseUrl: cfAccountId
        ? `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfAccountId)}/ai/v1`
        : '',
      requestsLimitDaily: cfRpd,
      requestsLimitWeekly: parsePositiveInt(env.CLOUDFLARE_FREE_RPW, cfRpd * 7),
      requestsLimitMonthly: parsePositiveInt(env.CLOUDFLARE_FREE_RPMO, cfRpd * 30),
      tokensLimitDaily: cfNeuronsDaily,
      usageUnit: 'neurons',
      supportsCommercialUse: true,
      dataTrainingWarning: false,
      devPrototypeOnly: false,
      freeOnlyEnforced: true,
      freeOnlyViolation: false,
    },
    {
      id: 'sambanova',
      displayName: 'SambaNova Cloud (Free Tier)',
      providerCategory: 'free_forever',
      protocol: 'openai',
      configured: sambaKeys.length > 0,
      keySlots: buildKeySlots('sambanova', sambaKeys),
      model: (env.SAMBANOVA_MODEL ?? DEFAULT_SAMBANOVA_MODEL).trim() || DEFAULT_SAMBANOVA_MODEL,
      baseUrl: 'https://api.sambanova.ai/v1',
      requestsLimitDaily: sambaRpd,
      requestsLimitWeekly: parsePositiveInt(env.SAMBANOVA_FREE_RPW, sambaRpd * 7),
      requestsLimitMonthly: parsePositiveInt(env.SAMBANOVA_FREE_RPMO, sambaRpd * 30),
      tokensLimitDaily: parsePositiveInt(env.SAMBANOVA_FREE_TPD, 150_000),
      usageUnit: 'tokens',
      supportsCommercialUse: true,
      dataTrainingWarning: false,
      devPrototypeOnly: false,
      freeOnlyEnforced: true,
      freeOnlyViolation: false,
    },
    {
      id: 'cohere',
      displayName: 'Cohere Trial (1,000 calls/month)',
      providerCategory: 'free_trial',
      protocol: 'openai',
      configured: cohereKeys.length > 0,
      keySlots: buildKeySlots('cohere', cohereKeys),
      model: (env.COHERE_MODEL ?? DEFAULT_COHERE_MODEL).trim() || DEFAULT_COHERE_MODEL,
      baseUrl: 'https://api.cohere.ai/compatibility/v1',
      requestsLimitDaily: cohereRpd,
      requestsLimitWeekly: parsePositiveInt(env.COHERE_FREE_RPW, 500),
      requestsLimitMonthly: parsePositiveInt(env.COHERE_FREE_RPMO, 1_000),
      tokensLimitDaily: parsePositiveInt(env.COHERE_FREE_TPD, 100_000),
      usageUnit: 'tokens',
      supportsCommercialUse: false,
      dataTrainingWarning: true,
      devPrototypeOnly: false,
      freeOnlyEnforced: true,
      freeOnlyViolation: false,
    },
    {
      id: 'nvidia_nim',
      displayName: 'NVIDIA NIM (Dev Prototype Only)',
      providerCategory: 'free_trial',
      protocol: 'openai',
      configured: nvidiaKeys.length > 0,
      keySlots: buildKeySlots('nvidia_nim', nvidiaKeys),
      model: (env.NVIDIA_NIM_MODEL ?? DEFAULT_NVIDIA_MODEL).trim() || DEFAULT_NVIDIA_MODEL,
      baseUrl: 'https://integrate.api.nvidia.com/v1',
      requestsLimitDaily: nvidiaRpd,
      requestsLimitWeekly: parsePositiveInt(env.NVIDIA_NIM_FREE_RPW, nvidiaRpd * 7),
      requestsLimitMonthly: parsePositiveInt(env.NVIDIA_NIM_FREE_RPMO, 1_000),
      tokensLimitDaily: parsePositiveInt(env.NVIDIA_NIM_FREE_TPD, 150_000),
      usageUnit: 'tokens',
      supportsCommercialUse: false,
      dataTrainingWarning: true,
      devPrototypeOnly: true,
      freeOnlyEnforced: true,
      freeOnlyViolation: false,
    },
    buildAgentBridgeSlot(1, env),
    buildAgentBridgeSlot(2, env),
    buildAgentBridgeSlot(3, env),
    buildAgentBridgeSlot(4, env),
  ];
}

export function createInMemoryQuotaStore(): QuotaStoreAdapter {
  const store = new Map<string, ProviderQuotaRecord>();
  return {
    persisted: false,
    async loadSlot(provider, slotId) {
      return store.get(`${provider}:${slotId}`) ?? null;
    },
    async saveSlot(record) {
      store.set(`${record.provider}:${record.slotId}`, { ...record });
    },
    async logUsage() {
      // No-op when PostgreSQL is unconfigured; metadata-only contract preserved.
    },
  };
}

interface InFlightSlotGuard {
  disabledReason?: string;
  cooldownUntilMs?: number;
  lastError?: string;
}

const inFlightGuardsByStore = new WeakMap<QuotaStoreAdapter, Map<string, InFlightSlotGuard>>();
const slotSaveMutexByStore = new WeakMap<QuotaStoreAdapter, Map<string, Promise<void>>>();

function getStoreGuardMap(quotaStore: QuotaStoreAdapter): Map<string, InFlightSlotGuard> {
  let map = inFlightGuardsByStore.get(quotaStore);
  if (!map) {
    map = new Map<string, InFlightSlotGuard>();
    inFlightGuardsByStore.set(quotaStore, map);
  }
  return map;
}

function makeGuardKey(provider: string, slotId: string, keyFingerprint: string): string {
  return `${provider}:${slotId}:${keyFingerprint}`;
}

function getActiveInFlightGuard(
  quotaStore: QuotaStoreAdapter,
  provider: string,
  slotId: string,
  keyFingerprint: string,
  nowMs: number,
): InFlightSlotGuard | null {
  const map = inFlightGuardsByStore.get(quotaStore);
  if (!map) return null;
  const gKey = makeGuardKey(provider, slotId, keyFingerprint);
  const entry = map.get(gKey);
  if (!entry) return null;
  if (entry.disabledReason) return entry;
  if (entry.cooldownUntilMs && nowMs < entry.cooldownUntilMs) return entry;
  // Guard cooldown expired — prune it cleanly.
  map.delete(gKey);
  return null;
}

function setInFlightGuard(
  quotaStore: QuotaStoreAdapter,
  provider: string,
  slotId: string,
  keyFingerprint: string,
  guard: InFlightSlotGuard,
): void {
  const map = getStoreGuardMap(quotaStore);
  map.set(makeGuardKey(provider, slotId, keyFingerprint), guard);
}

function clearInFlightGuard(
  quotaStore: QuotaStoreAdapter,
  provider: string,
  slotId: string,
  keyFingerprint: string,
): void {
  const map = inFlightGuardsByStore.get(quotaStore);
  if (!map) return;
  map.delete(makeGuardKey(provider, slotId, keyFingerprint));
}

function applyInFlightGuard(
  record: ProviderQuotaRecord,
  guard: InFlightSlotGuard | null,
): ProviderQuotaRecord {
  if (!guard) return record;
  if (guard.disabledReason) {
    return {
      ...record,
      disabledReason: guard.disabledReason,
      status: 'disabled',
      lastError: guard.lastError ?? record.lastError,
    };
  }
  if (guard.cooldownUntilMs) {
    const guardIso = new Date(guard.cooldownUntilMs).toISOString();
    const existingMs = record.cooldownUntil ? Date.parse(record.cooldownUntil) : 0;
    const effectiveIso = existingMs >= guard.cooldownUntilMs && record.cooldownUntil ? record.cooldownUntil : guardIso;
    return {
      ...record,
      cooldownUntil: effectiveIso,
      status: record.disabledReason ? 'disabled' : 'cooldown',
      lastError: guard.lastError ?? record.lastError,
    };
  }
  return record;
}

async function withSlotMutex<T>(
  quotaStore: QuotaStoreAdapter,
  mutexKey: string,
  fn: () => Promise<T>,
): Promise<T> {
  let map = slotSaveMutexByStore.get(quotaStore);
  if (!map) {
    map = new Map<string, Promise<void>>();
    slotSaveMutexByStore.set(quotaStore, map);
  }
  const previous = map.get(mutexKey) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => gate);
  map.set(mutexKey, chained);

  await previous;
  try {
    return await fn();
  } finally {
    release();
    if (map.get(mutexKey) === chained) {
      map.delete(mutexKey);
    }
  }
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function estimateCloudflareNeurons(tokensUsed: number): number {
  return Math.max(1, Math.ceil(tokensUsed * 1.25));
}

function isQuotaExhaustedHttpStatus(status: number, bodyText: string): boolean {
  if (status === 429 || status === 402) return true;
  return /(quota|rate[_\s-]?limit|resource[_\s-]?exhausted|insufficient[_\s-]?(credits|quota|balance)|exceeded|neurons)/i.test(
    bodyText,
  );
}

function sanitizeUpstreamReason(status: number, fallback: string): string {
  if (status === 429) return 'HTTP 429 free-tier rate/quota cap reached';
  if (status === 402) return 'HTTP 402 payment/credit required (blocked under $0 policy)';
  if (status === 401 || status === 403) return `HTTP ${status} authentication rejected (key disabled)`;
  if (status >= 500) return `HTTP ${status} upstream error (temporary cooldown)`;
  return fallback;
}

function buildInitialQuotaRecord(
  cfg: FourAgentProviderConfig,
  slot: ProviderKeySlot,
  now: Date,
): ProviderQuotaRecord {
  const resets = getUtcQuotaResets(now);
  return {
    provider: cfg.id,
    slotId: slot.slotId,
    keyFingerprint: slot.keyFingerprint,
    providerCategory: cfg.providerCategory,
    supportsCommercialUse: cfg.supportsCommercialUse,
    dataTrainingWarning: cfg.dataTrainingWarning,
    devPrototypeOnly: cfg.devPrototypeOnly,
    requestsUsedDaily: 0,
    requestsLimitDaily: cfg.requestsLimitDaily,
    dailyResetAt: resets.dailyResetAt,
    requestsUsedWeekly: 0,
    requestsLimitWeekly: cfg.requestsLimitWeekly,
    weeklyResetAt: resets.weeklyResetAt,
    requestsUsedMonthly: 0,
    requestsLimitMonthly: cfg.requestsLimitMonthly,
    monthlyResetAt: resets.monthlyResetAt,
    tokensUsedDaily: 0,
    tokensLimitDaily: cfg.tokensLimitDaily,
    cooldownUntil: null,
    disabledReason: null,
    status: 'ok',
    lastError: null,
  };
}

export function rollQuotaWindows(
  record: ProviderQuotaRecord,
  cfg: FourAgentProviderConfig,
  now: Date,
  slot?: ProviderKeySlot,
): ProviderQuotaRecord {
  const nowMs = now.getTime();
  const nextResets = getUtcQuotaResets(now);
  const keyChanged = slot && record.keyFingerprint !== slot.keyFingerprint;

  const next: ProviderQuotaRecord = keyChanged
    ? buildInitialQuotaRecord(cfg, slot, now)
    : {
        ...record,
        providerCategory: cfg.providerCategory,
        supportsCommercialUse: cfg.supportsCommercialUse,
        dataTrainingWarning: cfg.dataTrainingWarning,
        devPrototypeOnly: cfg.devPrototypeOnly,
        requestsLimitDaily: cfg.requestsLimitDaily,
        requestsLimitWeekly: cfg.requestsLimitWeekly,
        requestsLimitMonthly: cfg.requestsLimitMonthly,
        tokensLimitDaily: cfg.tokensLimitDaily,
      };

  let rolledWindow = false;
  if (nowMs >= Date.parse(next.dailyResetAt)) {
    next.requestsUsedDaily = 0;
    next.tokensUsedDaily = 0;
    next.dailyResetAt = nextResets.dailyResetAt;
    rolledWindow = true;
  }
  if (nowMs >= Date.parse(next.weeklyResetAt)) {
    next.requestsUsedWeekly = 0;
    next.weeklyResetAt = nextResets.weeklyResetAt;
    rolledWindow = true;
  }
  if (nowMs >= Date.parse(next.monthlyResetAt)) {
    next.requestsUsedMonthly = 0;
    next.monthlyResetAt = nextResets.monthlyResetAt;
    rolledWindow = true;
  }

  // Expire cooldown automatically once cooldownUntil passes
  if (next.cooldownUntil && nowMs >= Date.parse(next.cooldownUntil)) {
    next.cooldownUntil = null;
    if (next.status === 'cooldown' && !next.disabledReason) {
      next.status = 'ok';
      next.lastError = null;
    }
  }

  if (
    rolledWindow &&
    !next.disabledReason &&
    !next.cooldownUntil &&
    next.requestsUsedDaily < next.requestsLimitDaily &&
    next.tokensUsedDaily < next.tokensLimitDaily &&
    next.requestsUsedWeekly < next.requestsLimitWeekly &&
    next.requestsUsedMonthly < next.requestsLimitMonthly
  ) {
    next.status = 'ok';
    next.lastError = null;
  }

  return next;
}

function getBlockingResetAt(record: ProviderQuotaRecord): string | null {
  if (record.disabledReason) return null;
  if (record.cooldownUntil) return record.cooldownUntil;
  if (record.requestsUsedMonthly >= record.requestsLimitMonthly) return record.monthlyResetAt;
  if (record.requestsUsedWeekly >= record.requestsLimitWeekly) return record.weeklyResetAt;
  return record.dailyResetAt;
}

function getEffectiveSlotStatus(
  record: ProviderQuotaRecord,
  cfg: FourAgentProviderConfig,
  nowMs: number,
): { status: FourAgentQuotaStatus; reason: string | null } {
  if (record.disabledReason) {
    return { status: 'disabled', reason: `Disabled: ${record.disabledReason}` };
  }
  if (record.cooldownUntil && nowMs < Date.parse(record.cooldownUntil)) {
    return { status: 'cooldown', reason: record.lastError ?? 'Key is cooling down after rate limit.' };
  }
  if (record.requestsUsedMonthly >= cfg.requestsLimitMonthly) {
    return { status: 'exhausted', reason: 'Monthly free-tier request cap reached.' };
  }
  if (record.requestsUsedWeekly >= cfg.requestsLimitWeekly) {
    return { status: 'exhausted', reason: 'Weekly free-tier request cap reached.' };
  }
  if (record.requestsUsedDaily >= cfg.requestsLimitDaily) {
    return { status: 'exhausted', reason: 'Daily free-tier request cap reached.' };
  }
  if (record.tokensUsedDaily >= cfg.tokensLimitDaily) {
    return {
      status: 'exhausted',
      reason: cfg.usageUnit === 'neurons'
        ? 'Daily Cloudflare 10,000 Neurons free allowance reached.'
        : 'Daily free-tier token allowance reached.',
    };
  }
  if (record.status === 'exhausted') {
    return { status: 'exhausted', reason: record.lastError ?? 'Quota exhausted for current window.' };
  }
  if (record.status === 'uncertain') {
    return { status: 'uncertain', reason: record.lastError ?? 'Allowance uncertain after previous error.' };
  }
  return { status: 'ok', reason: null };
}

function computeEarliestReset(timestamps: Array<string | null>): string | null {
  const valid = timestamps
    .filter((ts): ts is string => Boolean(ts))
    .map((ts) => ({ ts, ms: Date.parse(ts) }))
    .filter((item) => Number.isFinite(item.ms))
    .sort((a, b) => a.ms - b.ms);
  return valid[0]?.ts ?? null;
}

export async function getFourAgentStatusSnapshot(options?: {
  quotaStore?: QuotaStoreAdapter | undefined;
  env?: Record<string, string | undefined> | undefined;
  now?: Date | undefined;
}): Promise<{
  code: 'OK' | 'AI_NOT_CONFIGURED' | 'AI_PAUSED_FREE_QUOTA';
  configured: boolean;
  dailyResetAt: string;
  weeklyResetAt: string;
  monthlyResetAt: string;
  quotaPersisted: boolean;
  totalSlots: number;
  configuredCount: number;
  totalKeyCount: number;
  eligibleCount: number;
  eligibleKeyCount: number;
  paused: boolean;
  earliestResetAt: string | null;
  excludedDiscontinuedProviders: readonly string[];
  agents: PublicAgentSlotStatus[];
}> {
  const now = options?.now ?? new Date();
  const nowMs = now.getTime();
  const resets = getUtcQuotaResets(now);
  const configs = loadFourAgentConfigs(options?.env);
  const quotaStore = options?.quotaStore ?? createInMemoryQuotaStore();

  const agents: PublicAgentSlotStatus[] = [];
  const blockingResets: Array<string | null> = [];
  let configuredCount = 0;
  let totalKeyCount = 0;
  let eligibleCount = 0;
  let eligibleKeyCount = 0;

  for (const cfg of configs) {
    const publicSlots: PublicKeySlotStatus[] = [];
    let providerEligibleKeys = 0;
    let usedDaily = 0;
    let usedWeekly = 0;
    let usedMonthly = 0;
    let usedTokensDaily = 0;
    let lastError: string | null = null;

    if (cfg.configured) {
      configuredCount += 1;
      totalKeyCount += cfg.keySlots.length;
    }

    for (const slot of cfg.keySlots) {
      const stored = await quotaStore.loadSlot(cfg.id, slot.slotId);
      const baseRecord = stored ? rollQuotaWindows(stored, cfg, now, slot) : buildInitialQuotaRecord(cfg, slot, now);
      const activeGuard = getActiveInFlightGuard(quotaStore, cfg.id, slot.slotId, slot.keyFingerprint, nowMs);
      const record = applyInFlightGuard(baseRecord, activeGuard);
      const eff = getEffectiveSlotStatus(record, cfg, nowMs);

      usedDaily += record.requestsUsedDaily;
      usedWeekly += record.requestsUsedWeekly;
      usedMonthly += record.requestsUsedMonthly;
      usedTokensDaily += record.tokensUsedDaily;
      if (record.lastError) lastError = record.lastError;

      if (cfg.configured) {
        if (eff.status === 'ok') {
          providerEligibleKeys += 1;
          eligibleKeyCount += 1;
        } else {
          blockingResets.push(getBlockingResetAt(record));
        }
      }

      publicSlots.push({
        slotId: slot.slotId,
        keyFingerprint: slot.keyFingerprint,
        status: eff.status,
        requestsUsedDaily: record.requestsUsedDaily,
        requestsLimitDaily: cfg.requestsLimitDaily,
        requestsRemainingDaily: Math.max(0, cfg.requestsLimitDaily - record.requestsUsedDaily),
        dailyResetAt: record.dailyResetAt,
        requestsUsedWeekly: record.requestsUsedWeekly,
        requestsLimitWeekly: cfg.requestsLimitWeekly,
        requestsRemainingWeekly: Math.max(0, cfg.requestsLimitWeekly - record.requestsUsedWeekly),
        weeklyResetAt: record.weeklyResetAt,
        requestsUsedMonthly: record.requestsUsedMonthly,
        requestsLimitMonthly: cfg.requestsLimitMonthly,
        requestsRemainingMonthly: Math.max(0, cfg.requestsLimitMonthly - record.requestsUsedMonthly),
        monthlyResetAt: record.monthlyResetAt,
        tokensUsedDaily: record.tokensUsedDaily,
        tokensLimitDaily: cfg.tokensLimitDaily,
        tokensRemainingDaily: Math.max(0, cfg.tokensLimitDaily - record.tokensUsedDaily),
        cooldownUntil: record.cooldownUntil,
        disabledReason: record.disabledReason,
        lastError: record.lastError,
      });
    }

    const limitMultiplier = Math.max(1, cfg.keySlots.length);
    const totalLimitDaily = cfg.requestsLimitDaily * limitMultiplier;
    const totalLimitWeekly = cfg.requestsLimitWeekly * limitMultiplier;
    const totalLimitMonthly = cfg.requestsLimitMonthly * limitMultiplier;
    const totalTokensLimitDaily = cfg.tokensLimitDaily * limitMultiplier;

    let status: PublicAgentSlotStatus['status'];
    if (cfg.freeOnlyViolation) {
      status = 'blocked_non_free';
    } else if (!cfg.configured) {
      status = 'unconfigured';
    } else if (providerEligibleKeys > 0) {
      status = 'ok';
      eligibleCount += 1;
    } else if (publicSlots.every((s) => s.status === 'disabled')) {
      status = 'disabled';
    } else if (publicSlots.some((s) => s.status === 'cooldown')) {
      status = 'cooldown';
    } else {
      status = 'exhausted';
    }

    agents.push({
      id: cfg.id,
      displayName: cfg.displayName,
      providerCategory: cfg.providerCategory,
      protocol: cfg.protocol,
      configured: cfg.configured,
      keyCount: cfg.keySlots.length,
      eligibleKeyCount: providerEligibleKeys,
      model: cfg.model || 'unconfigured',
      usageUnit: cfg.usageUnit,
      supportsCommercialUse: cfg.supportsCommercialUse,
      dataTrainingWarning: cfg.dataTrainingWarning,
      devPrototypeOnly: cfg.devPrototypeOnly,
      freeOnlyEnforced: cfg.freeOnlyEnforced,
      freeOnlyViolation: cfg.freeOnlyViolation,
      violationReason: cfg.violationReason ?? null,
      status,
      requestsUsedDaily: usedDaily,
      requestsLimitDaily: totalLimitDaily,
      requestsRemainingDaily: Math.max(0, totalLimitDaily - usedDaily),
      dailyResetAt: resets.dailyResetAt,
      requestsUsedWeekly: usedWeekly,
      requestsLimitWeekly: totalLimitWeekly,
      requestsRemainingWeekly: Math.max(0, totalLimitWeekly - usedWeekly),
      weeklyResetAt: resets.weeklyResetAt,
      requestsUsedMonthly: usedMonthly,
      requestsLimitMonthly: totalLimitMonthly,
      requestsRemainingMonthly: Math.max(0, totalLimitMonthly - usedMonthly),
      monthlyResetAt: resets.monthlyResetAt,
      tokensUsedDaily: usedTokensDaily,
      tokensLimitDaily: totalTokensLimitDaily,
      tokensRemainingDaily: Math.max(0, totalTokensLimitDaily - usedTokensDaily),
      lastError,
      quotaPersisted: quotaStore.persisted,
      slots: publicSlots,
    });
  }

  const anyConfigured = configuredCount > 0;
  const code = !anyConfigured
    ? 'AI_NOT_CONFIGURED'
    : eligibleKeyCount === 0
      ? 'AI_PAUSED_FREE_QUOTA'
      : 'OK';

  return {
    code,
    configured: anyConfigured,
    dailyResetAt: resets.dailyResetAt,
    weeklyResetAt: resets.weeklyResetAt,
    monthlyResetAt: resets.monthlyResetAt,
    quotaPersisted: quotaStore.persisted,
    totalSlots: agents.length,
    configuredCount,
    totalKeyCount,
    eligibleCount,
    eligibleKeyCount,
    paused: eligibleKeyCount === 0,
    earliestResetAt: anyConfigured && eligibleKeyCount === 0 ? computeEarliestReset(blockingResets) : null,
    excludedDiscontinuedProviders: EXCLUDED_DISCONTINUED_PROVIDERS,
    agents,
  };
}

type ProviderCallOutcome =
  | { ok: true; text: string; usageUnits: number }
  | {
      ok: false;
      outcome: 'cooldown' | 'disabled' | 'uncertain';
      reason: string;
      cooldownMs?: number;
      disabledReason?: string;
    };

async function callSingleProviderKey(params: {
  cfg: FourAgentProviderConfig;
  slot: ProviderKeySlot;
  sanitizedPrompt: string;
  sanitizedSystem: string;
  maxTokens: number;
  fetchImpl: typeof fetch;
}): Promise<ProviderCallOutcome> {
  const { cfg, slot, sanitizedPrompt, sanitizedSystem, maxTokens, fetchImpl } = params;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);

  try {
    let response: Response;
    if (cfg.protocol === 'gemini') {
      const url = `${cfg.baseUrl}/models/${encodeURIComponent(cfg.model)}:generateContent`;
      response = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': slot.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sanitizedSystem }] },
          contents: [{ role: 'user', parts: [{ text: sanitizedPrompt }] }],
          generationConfig: { maxOutputTokens: maxTokens, temperature: 0.2 },
        }),
        signal: controller.signal,
      });
    } else if (cfg.protocol === 'anthropic') {
      const endpoint = cfg.baseUrl.endsWith('/messages')
        ? cfg.baseUrl
        : `${cfg.baseUrl}/messages`;
      response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': slot.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: cfg.model,
          system: sanitizedSystem,
          messages: [{ role: 'user', content: sanitizedPrompt }],
          max_tokens: maxTokens,
          temperature: 0.2,
        }),
        signal: controller.signal,
      });
    } else {
      const endpoint = cfg.baseUrl.endsWith('/chat/completions')
        ? cfg.baseUrl
        : `${cfg.baseUrl}/chat/completions`;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${slot.apiKey}`,
      };
      if (cfg.id === 'openrouter') {
        headers['X-Title'] = 'KARM OS Free Advisory';
      }
      response = await fetchImpl(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: cfg.model,
          messages: [
            { role: 'system', content: sanitizedSystem },
            { role: 'user', content: sanitizedPrompt },
          ],
          max_tokens: maxTokens,
          temperature: 0.2,
        }),
        signal: controller.signal,
      });
    }

    const rawText = await response.text();
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        return {
          ok: false,
          outcome: 'disabled',
          disabledReason: 'INVALID_KEY',
          reason: sanitizeUpstreamReason(response.status, `HTTP ${response.status} authentication rejected`),
        };
      }
      if (isQuotaExhaustedHttpStatus(response.status, rawText)) {
        const retryMs = parseRetryAfterMs(
          response.headers.get('retry-after'),
          response.status === 402 ? DEFAULT_QUOTA_COOLDOWN_MS : DEFAULT_COOLDOWN_MS,
        );
        return {
          ok: false,
          outcome: 'cooldown',
          cooldownMs: retryMs,
          reason: sanitizeUpstreamReason(response.status, `HTTP ${response.status} quota/rate limit`),
        };
      }
      return {
        ok: false,
        outcome: 'cooldown',
        cooldownMs: DEFAULT_COOLDOWN_MS,
        reason: sanitizeUpstreamReason(response.status, `HTTP ${response.status} from ${cfg.displayName}`),
      };
    }

    if (cfg.protocol === 'gemini') {
      const data = JSON.parse(rawText) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: { totalTokenCount?: number };
      };
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ?? '';
      if (!text) {
        return { ok: false, outcome: 'cooldown', cooldownMs: DEFAULT_COOLDOWN_MS, reason: 'Empty response from Gemini' };
      }
      const usageUnits =
        typeof data.usageMetadata?.totalTokenCount === 'number' && data.usageMetadata.totalTokenCount > 0
          ? data.usageMetadata.totalTokenCount
          : estimateTokens(sanitizedSystem + sanitizedPrompt + text);
      return { ok: true, text, usageUnits };
    }

    if (cfg.protocol === 'anthropic') {
      const data = JSON.parse(rawText) as {
        content?: Array<{ type?: string; text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const text = data.content
        ?.filter((c) => c.type === 'text' || typeof c.text === 'string')
        .map((c) => c.text ?? '')
        .join('')
        .trim() ?? '';
      if (!text) {
        return { ok: false, outcome: 'cooldown', cooldownMs: DEFAULT_COOLDOWN_MS, reason: `Empty response from ${cfg.displayName}` };
      }
      const total = (data.usage?.input_tokens ?? 0) + (data.usage?.output_tokens ?? 0);
      const usageUnits = total > 0 ? total : estimateTokens(sanitizedSystem + sanitizedPrompt + text);
      return { ok: true, text, usageUnits };
    }

    const data = JSON.parse(rawText) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { total_tokens?: number; neurons?: number };
    };
    const text = data.choices?.[0]?.message?.content?.trim() ?? '';
    if (!text) {
      return { ok: false, outcome: 'cooldown', cooldownMs: DEFAULT_COOLDOWN_MS, reason: `Empty response from ${cfg.displayName}` };
    }
    const tokens =
      typeof data.usage?.total_tokens === 'number' && data.usage.total_tokens > 0
        ? data.usage.total_tokens
        : estimateTokens(sanitizedSystem + sanitizedPrompt + text);
    const usageUnits =
      cfg.usageUnit === 'neurons'
        ? typeof data.usage?.neurons === 'number' && data.usage.neurons > 0
          ? Math.ceil(data.usage.neurons)
          : estimateCloudflareNeurons(tokens)
        : tokens;
    return { ok: true, text, usageUnits };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      outcome: 'cooldown',
      cooldownMs: DEFAULT_COOLDOWN_MS,
      reason: isAbort ? 'Upstream request timed out (key cooldown)' : 'Network error (key cooldown)',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function runFourAgentAdvisoryCompletion(params: {
  prompt: string;
  systemPrompt?: string | undefined;
  maxTokens?: number | undefined;
  quotaStore?: QuotaStoreAdapter | undefined;
  env?: Record<string, string | undefined> | undefined;
  fetchImpl?: typeof fetch | undefined;
  now?: Date | undefined;
}): Promise<FourAgentAdvisoryResult> {
  const rawPrompt = params.prompt.trim();
  if (!rawPrompt) {
    return {
      ok: false,
      advisoryOnly: true,
      code: 'INVALID_PROMPT',
      message: 'Prompt cannot be empty.',
      redactionCount: 0,
      quotaPersisted: Boolean(params.quotaStore?.persisted),
      providersAttempted: [],
    };
  }

  // Mandatory privacy sanitization gate BEFORE calling ANY provider or key slot
  const promptSanitized = sanitizeTextForAi(rawPrompt);
  const systemSanitized = sanitizeTextForAi(
    params.systemPrompt?.trim()
      ? `${ADVISORY_SYSTEM_GUARD}\n${params.systemPrompt.trim()}`
      : ADVISORY_SYSTEM_GUARD,
  );
  const totalRedactions = promptSanitized.redactionCount + systemSanitized.redactionCount;

  const now = params.now ?? new Date();
  const nowMs = now.getTime();
  const quotaStore = params.quotaStore ?? createInMemoryQuotaStore();
  const configs = loadFourAgentConfigs(params.env);
  const fetchImpl = params.fetchImpl ?? fetch;
  const maxTokens = Math.min(2048, Math.max(64, Math.floor(params.maxTokens ?? 512)));

  const providersAttempted: FourAgentAdvisoryResult['providersAttempted'] = [];
  const blockingResets: Array<string | null> = [];
  let anyConfigured = false;

  const allowTrial = isTrialProviderAllowed(params.env);
  const sensitiveData = containsSensitiveBusinessData(`${params.systemPrompt ?? ''}\n${rawPrompt}`);
  const orderedConfigs = [...configs].sort(
    (a, b) => CATEGORY_PRIORITY[a.providerCategory] - CATEGORY_PRIORITY[b.providerCategory],
  );

  for (const cfg of orderedConfigs) {
    if (cfg.freeOnlyViolation) {
      providersAttempted.push({
        provider: cfg.id,
        slotId: 'policy_guard',
        keyFingerprint: `${cfg.id}#blocked`,
        category: cfg.providerCategory,
        outcome: 'skipped',
        reason: cfg.violationReason ?? 'Blocked by free-only allowlist.',
      });
      continue;
    }
    if (!cfg.configured) continue;
    if ((cfg.id === 'nvidia_nim' || cfg.id === 'cohere') && !allowTrial) {
      providersAttempted.push({
        provider: cfg.id,
        slotId: 'policy_guard',
        keyFingerprint: `${cfg.id}#trial_disabled`,
        category: cfg.providerCategory,
        outcome: 'skipped',
        reason: 'Disabled in production unless ALLOW_TRIAL_PROVIDERS=true.',
      });
      continue;
    }
    if (sensitiveData && cfg.dataTrainingWarning) {
      providersAttempted.push({
        provider: cfg.id,
        slotId: 'privacy_guard',
        keyFingerprint: `${cfg.id}#privacy_blocked`,
        category: cfg.providerCategory,
        outcome: 'skipped',
        reason: 'Skipped to avoid sending customer/GST/financial data to a provider that may train on prompts.',
      });
      continue;
    }
    anyConfigured = true;

    const healthySlots: Array<{ slot: ProviderKeySlot; record: ProviderQuotaRecord }> = [];
    for (const slot of cfg.keySlots) {
      const stored = await quotaStore.loadSlot(cfg.id, slot.slotId);
      const baseRecord = stored ? rollQuotaWindows(stored, cfg, now, slot) : buildInitialQuotaRecord(cfg, slot, now);
      const activeGuard = getActiveInFlightGuard(quotaStore, cfg.id, slot.slotId, slot.keyFingerprint, nowMs);
      const record = applyInFlightGuard(baseRecord, activeGuard);
      const eff = getEffectiveSlotStatus(record, cfg, nowMs);
      if (eff.status !== 'ok') {
        blockingResets.push(getBlockingResetAt(record));
        providersAttempted.push({
          provider: cfg.id,
          slotId: slot.slotId,
          keyFingerprint: slot.keyFingerprint,
          category: cfg.providerCategory,
          outcome: 'skipped',
          reason: eff.reason ?? 'Key unavailable.',
        });
        continue;
      }
      healthySlots.push({ slot, record });
    }

    // Least-used healthy key first inside the same provider pool (round-robin effect across calls)
    healthySlots.sort((a, b) => a.record.requestsUsedDaily - b.record.requestsUsedDaily);

    for (const { slot, record } of healthySlots) {
      // Re-check synchronous in-flight guard right before sending the upstream HTTP call
      const preCallGuard = getActiveInFlightGuard(quotaStore, cfg.id, slot.slotId, slot.keyFingerprint, nowMs);
      if (preCallGuard) {
        const guardedRecord = applyInFlightGuard(record, preCallGuard);
        const eff = getEffectiveSlotStatus(guardedRecord, cfg, nowMs);
        blockingResets.push(getBlockingResetAt(guardedRecord));
        providersAttempted.push({
          provider: cfg.id,
          slotId: slot.slotId,
          keyFingerprint: slot.keyFingerprint,
          category: cfg.providerCategory,
          outcome: 'skipped',
          reason: eff.reason ?? 'Key skipped by in-flight failure guard.',
        });
        continue;
      }

      const startMs = Date.now();
      const result = await callSingleProviderKey({
        cfg,
        slot,
        sanitizedPrompt: promptSanitized.sanitizedText,
        sanitizedSystem: systemSanitized.sanitizedText,
        maxTokens,
        fetchImpl,
      });
      const latencyMs = Date.now() - startMs;

      if (result.ok) {
        await withSlotMutex(quotaStore, `${cfg.id}:${slot.slotId}`, async () => {
          const latestStored = await quotaStore.loadSlot(cfg.id, slot.slotId);
          const baseRecord = latestStored ? rollQuotaWindows(latestStored, cfg, now, slot) : record;
          const nextDaily = baseRecord.requestsUsedDaily + 1;
          const nextWeekly = baseRecord.requestsUsedWeekly + 1;
          const nextMonthly = baseRecord.requestsUsedMonthly + 1;
          const nextTokens = baseRecord.tokensUsedDaily + result.usageUnits;
          const hitCap =
            nextDaily >= cfg.requestsLimitDaily ||
            nextWeekly >= cfg.requestsLimitWeekly ||
            nextMonthly >= cfg.requestsLimitMonthly ||
            nextTokens >= cfg.tokensLimitDaily;

          const updatedRecord: ProviderQuotaRecord = {
            ...baseRecord,
            requestsUsedDaily: nextDaily,
            requestsUsedWeekly: nextWeekly,
            requestsUsedMonthly: nextMonthly,
            tokensUsedDaily: nextTokens,
            cooldownUntil: null,
            status: hitCap ? 'exhausted' : 'ok',
            lastError: null,
          };
          await quotaStore.saveSlot(updatedRecord);
        });
        clearInFlightGuard(quotaStore, cfg.id, slot.slotId, slot.keyFingerprint);

        const safeLog = buildSafeAiUsageLog({
          provider: cfg.id,
          model: cfg.model,
          costTier: cfg.providerCategory === 'free_trial' ? 'credits' : 'free',
          latencyMs,
          redactionCount: totalRedactions,
          promptLength: promptSanitized.sanitizedText.length,
          succeeded: true,
        });
        await quotaStore.logUsage({
          ...safeLog,
          tokensUsed: result.usageUnits,
          slotId: slot.slotId,
          keyFingerprint: slot.keyFingerprint,
        });

        providersAttempted.push({
          provider: cfg.id,
          slotId: slot.slotId,
          keyFingerprint: slot.keyFingerprint,
          category: cfg.providerCategory,
          outcome: 'ok',
          reason: `Completed within ${cfg.providerCategory} quota.`,
        });

        return {
          ok: true,
          advisoryOnly: true,
          provider: cfg.id,
          slotId: slot.slotId,
          keyFingerprint: slot.keyFingerprint,
          displayName: cfg.displayName,
          providerCategory: cfg.providerCategory,
          model: cfg.model,
          dataTrainingWarning: cfg.dataTrainingWarning,
          devPrototypeOnly: cfg.devPrototypeOnly,
          text: result.text,
          tokensUsed: result.usageUnits,
          usageUnit: cfg.usageUnit,
          latencyMs,
          redactionCount: totalRedactions,
          quotaPersisted: quotaStore.persisted,
          providersAttempted,
        };
      }

      if (result.outcome === 'disabled') {
        const disabledReason = result.disabledReason ?? 'INVALID_KEY';
        const safeErr = result.reason.slice(0, 240);
        // Set synchronous in-flight guard BEFORE awaiting DB write so concurrent bursts stop hammering the bad key
        setInFlightGuard(quotaStore, cfg.id, slot.slotId, slot.keyFingerprint, {
          disabledReason,
          lastError: safeErr,
        });
        await withSlotMutex(quotaStore, `${cfg.id}:${slot.slotId}`, async () => {
          const latestStored = await quotaStore.loadSlot(cfg.id, slot.slotId);
          const baseRecord = latestStored ? rollQuotaWindows(latestStored, cfg, now, slot) : record;
          const updatedRecord: ProviderQuotaRecord = {
            ...baseRecord,
            disabledReason,
            status: 'disabled',
            lastError: safeErr,
          };
          await quotaStore.saveSlot(updatedRecord);
        });
        providersAttempted.push({
          provider: cfg.id,
          slotId: slot.slotId,
          keyFingerprint: slot.keyFingerprint,
          category: cfg.providerCategory,
          outcome: 'disabled',
          reason: result.reason,
        });
      } else {
        const cooldownMs = result.cooldownMs ?? DEFAULT_COOLDOWN_MS;
        const cooldownUntilMs = nowMs + cooldownMs;
        const cooldownUntil = new Date(cooldownUntilMs).toISOString();
        const safeErr = result.reason.slice(0, 240);
        // Set synchronous in-flight guard BEFORE awaiting DB write
        setInFlightGuard(quotaStore, cfg.id, slot.slotId, slot.keyFingerprint, {
          cooldownUntilMs,
          lastError: safeErr,
        });
        await withSlotMutex(quotaStore, `${cfg.id}:${slot.slotId}`, async () => {
          const latestStored = await quotaStore.loadSlot(cfg.id, slot.slotId);
          const baseRecord = latestStored ? rollQuotaWindows(latestStored, cfg, now, slot) : record;
          const updatedRecord: ProviderQuotaRecord = {
            ...baseRecord,
            cooldownUntil,
            status: baseRecord.disabledReason ? 'disabled' : 'cooldown',
            lastError: safeErr,
          };
          await quotaStore.saveSlot(updatedRecord);
        });
        blockingResets.push(cooldownUntil);
        providersAttempted.push({
          provider: cfg.id,
          slotId: slot.slotId,
          keyFingerprint: slot.keyFingerprint,
          category: cfg.providerCategory,
          outcome: 'cooldown',
          reason: result.reason,
        });
      }

      const safeLog = buildSafeAiUsageLog({
        provider: cfg.id,
        model: cfg.model,
        costTier: cfg.providerCategory === 'free_trial' ? 'credits' : 'free',
        latencyMs,
        redactionCount: totalRedactions,
        promptLength: promptSanitized.sanitizedText.length,
        succeeded: false,
      });
      await quotaStore.logUsage({
        ...safeLog,
        tokensUsed: 0,
        slotId: slot.slotId,
        keyFingerprint: slot.keyFingerprint,
      });
    }
  }

  if (!anyConfigured) {
    return {
      ok: false,
      advisoryOnly: true,
      paused: true,
      code: 'AI_NOT_CONFIGURED',
      message: 'No free-tier AI API keys are configured in Render environment variables. Set *_API_KEYS (or *_API_KEY) when deploying to enable advisory AI.',
      earliestResetAt: null,
      redactionCount: totalRedactions,
      quotaPersisted: quotaStore.persisted,
      providersAttempted,
    };
  }

  return {
    ok: false,
    advisoryOnly: true,
    paused: true,
    code: 'AI_PAUSED_FREE_QUOTA',
    message: 'All configured free-tier AI keys across all providers are exhausted, cooling down, or disabled. Paid fallback is strictly disabled.',
    earliestResetAt: computeEarliestReset(blockingResets),
    redactionCount: totalRedactions,
    quotaPersisted: quotaStore.persisted,
    providersAttempted,
  };
}
