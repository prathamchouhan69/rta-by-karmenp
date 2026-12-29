import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  AiFailoverEngine,
  DEFAULT_FAILOVER_POLICY,
  fingerprintKey,
  parseRetryAfterMs,
  sanitizeFailoverPolicy,
  type FailoverEvent,
  type FailoverPolicy,
  type ProviderFailoverSnapshot,
  type ProviderPolicyOverride,
  type RotationStrategy,
} from './ai-failover.ts';
import { getSecretsVault, VaultError, type SecretsVault } from './secrets-vault.ts';
import {
  getModelAutopilot,
  type ModelAutopilotEngine,
  type ModelBadge,
  type ModelRole,
} from './model-autopilot.ts';
import { getReliabilityEngine, type ReliabilityEngine } from './reliability-engine.ts';
import {
  containsSensitiveBusinessData,
  evaluateAiCostPolicy,
  isTrialProviderAllowed,
  sanitizeTextForAi,
  shouldAllowAccountRotation,
} from './ai-privacy-guard.ts';

export type {
  CircuitState,
  FailoverEvent,
  FailoverPolicy,
  KeySlotTelemetry,
  ProviderFailoverSnapshot,
  ProviderPolicyOverride,
  RateLimitQuotaSnapshot,
  RotationStrategy,
} from './ai-failover.ts';

export type AiCostTier = 'free' | 'credits' | 'paid';

export interface AiProviderSpec {
  id: string;
  name: string;
  envKey: string;
  protocol: 'openai' | 'anthropic' | 'gemini';
  baseUrl: string;
  defaultModel: string;
  fallbackModels?: readonly string[];
  costTier: AiCostTier;
  mayTrainOnPrompts?: boolean;
  isTrialOnlyInProd?: boolean;
  strengths: string;
  consoleUrl: string;
  probeUrl: string;
  probeHeaders: (key: string) => Record<string, string>;
}

export interface AiRoutingConfig extends FailoverPolicy {
  priorityOrder: string[];
  disabledProviders: string[];
  preferFreeFirst: boolean;
  updatedAt: string;
}

export interface AiCompletionResult {
  text: string;
  provider: string;
  providerName: string;
  model: string;
  latencyMs: number;
  fallbackUsed: boolean;
  keySlot?: number;
  hedged?: boolean;
  keySource?: 'vault' | 'env';
  autopilotBadge?: ModelBadge;
  attempted: Array<{
    provider: string;
    ok: boolean;
    status?: number;
    reason?: string;
    keySlot?: number;
    cooldownSec?: number;
    skippedReason?: string;
  }>;
}

export const AI_PROVIDER_SPECS: readonly AiProviderSpec[] = [
  {
    id: 'groq',
    name: 'Groq',
    envKey: 'GROQ_API_KEY',
    protocol: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'openai/gpt-oss-120b',
    fallbackModels: ['openai/gpt-oss-20b'],
    costTier: 'free',
    strengths: 'Ultra-fast · Free tier',
    consoleUrl: 'https://console.groq.com/keys',
    probeUrl: 'https://api.groq.com/openai/v1/models',
    probeHeaders: (k) => ({ Authorization: `Bearer ${k}` }),
  },
  {
    id: 'cerebras',
    name: 'Cerebras',
    envKey: 'CEREBRAS_API_KEY',
    protocol: 'openai',
    baseUrl: 'https://api.cerebras.ai/v1',
    defaultModel: 'llama3.1-8b',
    costTier: 'credits',
    strengths: 'Wafer-scale speed · Trial credits',
    consoleUrl: 'https://cloud.cerebras.ai/',
    probeUrl: 'https://api.cerebras.ai/v1/models',
    probeHeaders: (k) => ({ Authorization: `Bearer ${k}` }),
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    envKey: 'OPENROUTER_API_KEY',
    protocol: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openrouter/free',
    fallbackModels: ['nvidia/nemotron-3.5-lightning:free', 'prime-intellect/intellect-4:free'],
    costTier: 'free',
    strengths: 'Multi-model gateway · :free routes',
    consoleUrl: 'https://openrouter.ai/keys',
    probeUrl: 'https://openrouter.ai/api/v1/auth/key',
    probeHeaders: (k) => ({ Authorization: `Bearer ${k}` }),
  },
  {
    id: 'mistral',
    name: 'Mistral',
    envKey: 'MISTRAL_API_KEY',
    protocol: 'openai',
    baseUrl: 'https://api.mistral.ai/v1',
    defaultModel: 'mistral-small-latest',
    fallbackModels: ['open-mistral-nemo'],
    costTier: 'free',
    strengths: 'Structured JSON · Free experiment tier',
    consoleUrl: 'https://console.mistral.ai/api-keys/',
    probeUrl: 'https://api.mistral.ai/v1/models',
    probeHeaders: (k) => ({ Authorization: `Bearer ${k}` }),
  },
  {
    id: 'cohere',
    name: 'Cohere',
    envKey: 'COHERE_API_KEY',
    protocol: 'openai',
    baseUrl: 'https://api.cohere.ai/compatibility/v1',
    defaultModel: 'command-a-03-2025',
    costTier: 'free',
    mayTrainOnPrompts: true,
    isTrialOnlyInProd: true,
    strengths: 'Business writing & RAG · Free trial key',
    consoleUrl: 'https://dashboard.cohere.com/api-keys',
    probeUrl: 'https://api.cohere.com/v1/models',
    probeHeaders: (k) => ({ Authorization: `Bearer ${k}` }),
  },
  {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    envKey: 'NVIDIA_API_KEY',
    protocol: 'openai',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    defaultModel: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    costTier: 'free',
    mayTrainOnPrompts: true,
    isTrialOnlyInProd: true,
    strengths: '100+ open models · Dev credits',
    consoleUrl: 'https://build.nvidia.com/',
    probeUrl: 'https://integrate.api.nvidia.com/v1/models',
    probeHeaders: (k) => ({ Authorization: `Bearer ${k}` }),
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    envKey: 'GEMINI_API_KEY',
    protocol: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-flash',
    fallbackModels: ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest'],
    costTier: 'free',
    mayTrainOnPrompts: true,
    strengths: 'Long context & vision · AI Studio free tier',
    consoleUrl: 'https://aistudio.google.com/apikey',
    probeUrl: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1',
    probeHeaders: (k) => ({ 'x-goog-api-key': k }),
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    envKey: 'DEEPSEEK_API_KEY',
    protocol: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    costTier: 'paid',
    strengths: 'Deep reasoning & GST logic · Low cost',
    consoleUrl: 'https://platform.deepseek.com/api_keys',
    probeUrl: 'https://api.deepseek.com/v1/models',
    probeHeaders: (k) => ({ Authorization: `Bearer ${k}` }),
  },
  {
    id: 'openai',
    name: 'OpenAI',
    envKey: 'OPENAI_API_KEY',
    protocol: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    fallbackModels: ['gpt-3.5-turbo'],
    costTier: 'paid',
    strengths: 'Reliable JSON & tools · Paid tier',
    consoleUrl: 'https://platform.openai.com/api-keys',
    probeUrl: 'https://api.openai.com/v1/models',
    probeHeaders: (k) => ({ Authorization: `Bearer ${k}` }),
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    envKey: 'ANTHROPIC_API_KEY',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-3-5-sonnet-latest',
    fallbackModels: ['claude-3-5-haiku-latest'],
    costTier: 'paid',
    strengths: 'Executive prose & analysis · Paid tier',
    consoleUrl: 'https://console.anthropic.com/settings/keys',
    probeUrl: 'https://api.anthropic.com/v1/models',
    probeHeaders: (k) => ({ 'x-api-key': k, 'anthropic-version': '2023-06-01' }),
  },
  {
    id: 'together',
    name: 'Together AI',
    envKey: 'TOGETHER_AI_API_KEY',
    protocol: 'openai',
    baseUrl: 'https://api.together.xyz/v1',
    defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    costTier: 'paid',
    strengths: 'Open-weight hosting · Prepaid',
    consoleUrl: 'https://api.together.ai/settings/api-keys',
    probeUrl: 'https://api.together.xyz/v1/models',
    probeHeaders: (k) => ({ Authorization: `Bearer ${k}` }),
  },
  {
    id: 'sarvam',
    name: 'Sarvam AI',
    envKey: 'SARVAM_API_KEY',
    protocol: 'openai',
    baseUrl: 'https://api.sarvam.ai/v1',
    defaultModel: 'sarvam-105b',
    costTier: 'credits',
    strengths: 'India Hindi/Hinglish · ₹1,000 free credits',
    consoleUrl: 'https://dashboard.sarvam.ai/',
    probeUrl: 'https://api.sarvam.ai/v1/models',
    probeHeaders: (k) => ({ 'api-subscription-key': k, Authorization: `Bearer ${k}` }),
  },
  {
    id: 'fireworks',
    name: 'Fireworks AI',
    envKey: 'FIREWORKS_API_KEY',
    protocol: 'openai',
    baseUrl: 'https://api.fireworks.ai/inference/v1',
    defaultModel: 'accounts/fireworks/models/llama-v3p3-70b-instruct',
    costTier: 'credits',
    strengths: 'Fast open models · $1 starter credit',
    consoleUrl: 'https://fireworks.ai/account/api-keys',
    probeUrl: 'https://api.fireworks.ai/inference/v1/models',
    probeHeaders: (k) => ({ Authorization: `Bearer ${k}` }),
  },
  {
    id: 'sambanova',
    name: 'SambaNova',
    envKey: 'SAMBANOVA_API_KEY',
    protocol: 'openai',
    baseUrl: 'https://api.sambanova.ai/v1',
    defaultModel: 'Meta-Llama-3.3-70B-Instruct',
    costTier: 'credits',
    strengths: 'High-speed Llama · Trial credits',
    consoleUrl: 'https://cloud.sambanova.ai/apis',
    probeUrl: 'https://api.sambanova.ai/v1/models',
    probeHeaders: (k) => ({ Authorization: `Bearer ${k}` }),
  },
  {
    id: 'siliconflow',
    name: 'SiliconFlow',
    envKey: 'SILICONFLOW_API_KEY',
    protocol: 'openai',
    baseUrl: 'https://api.siliconflow.com/v1',
    defaultModel: 'Qwen/Qwen2.5-7B-Instruct',
    costTier: 'free',
    strengths: 'Select free models · $1 signup credit',
    consoleUrl: 'https://cloud.siliconflow.com/account/ak',
    probeUrl: 'https://api.siliconflow.com/v1/models',
    probeHeaders: (k) => ({ Authorization: `Bearer ${k}` }),
  },
  {
    id: 'novita',
    name: 'Novita AI',
    envKey: 'NOVITA_API_KEY',
    protocol: 'openai',
    baseUrl: 'https://api.novita.ai/v3/openai',
    defaultModel: 'meta-llama/llama-3.1-8b-instruct',
    costTier: 'credits',
    strengths: 'Open models · Signup trial credits',
    consoleUrl: 'https://novita.ai/settings/key-management',
    probeUrl: 'https://api.novita.ai/v3/openai/models',
    probeHeaders: (k) => ({ Authorization: `Bearer ${k}` }),
  },
  {
    id: 'deepinfra',
    name: 'DeepInfra',
    envKey: 'DEEPINFRA_API_KEY',
    protocol: 'openai',
    baseUrl: 'https://api.deepinfra.com/v1/openai',
    defaultModel: 'meta-llama/Meta-Llama-3.1-8B-Instruct',
    costTier: 'credits',
    strengths: 'Low-cost open models',
    consoleUrl: 'https://deepinfra.com/dash/api_keys',
    probeUrl: 'https://api.deepinfra.com/v1/openai/models',
    probeHeaders: (k) => ({ Authorization: `Bearer ${k}` }),
  },
  {
    id: 'xai',
    name: 'xAI (Grok)',
    envKey: 'XAI_API_KEY',
    protocol: 'openai',
    baseUrl: 'https://api.x.ai/v1',
    defaultModel: 'grok-2-latest',
    costTier: 'paid',
    strengths: 'Grok models · Paid tier',
    consoleUrl: 'https://console.x.ai/',
    probeUrl: 'https://api.x.ai/v1/models',
    probeHeaders: (k) => ({ Authorization: `Bearer ${k}` }),
  },
];

const ROUTING_FILE = resolve(process.cwd(), 'data', 'ai-routing.json');
const FAILOVER_STATE_FILE = resolve(process.cwd(), 'data', 'ai-failover-state.json');

const DEFAULT_ORDER = AI_PROVIDER_SPECS.map((p) => p.id);

let persistTimer: ReturnType<typeof setTimeout> | null = null;

function flushFailoverStateToDisk(engine: AiFailoverEngine): void {
  try {
    const dir = dirname(FAILOVER_STATE_FILE);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const tmpPath = `${FAILOVER_STATE_FILE}.${process.pid}.tmp`;
    const serialized = JSON.stringify(engine.exportState());
    writeFileSync(tmpPath, serialized, 'utf8');
    renameSync(tmpPath, FAILOVER_STATE_FILE);
  } catch {
    /* ignore read-only or ephemeral filesystem failures */
  }
}

function schedulePersistFailoverState(engine: AiFailoverEngine): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    flushFailoverStateToDisk(engine);
  }, 400);
  if (typeof persistTimer.unref === 'function') {
    persistTimer.unref();
  }
}

export const failoverEngine = new AiFailoverEngine({
  onMutate: () => schedulePersistFailoverState(failoverEngine),
});

try {
  if (existsSync(FAILOVER_STATE_FILE)) {
    const raw = JSON.parse(readFileSync(FAILOVER_STATE_FILE, 'utf8')) as unknown;
    failoverEngine.importState(raw);
  }
} catch {
  /* ignore corrupt or unreadable persisted state */
}

export function isPlaceholderEnvValue(raw: string | undefined, envKey: string): boolean {
  const trimmed = raw?.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('replace-')) return true;
  if (trimmed === `MY_${envKey}` || trimmed.startsWith(`MY_${envKey}_`)) return true;
  return false;
}

export function getProviderKeys(spec: AiProviderSpec): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();

  const pushIfValid = (raw: string | undefined, envKey: string) => {
    const trimmed = raw?.trim();
    if (!trimmed || isPlaceholderEnvValue(trimmed, envKey)) return;
    if (seen.has(trimmed)) return;
    seen.add(trimmed);
    keys.push(trimmed);
  };

  pushIfValid(process.env[spec.envKey], spec.envKey);

  // Support numbered rotation slots (e.g. GEMINI_API_KEY_2 .. GEMINI_API_KEY_10)
  for (let i = 2; i <= 10; i += 1) {
    const slotEnv = `${spec.envKey}_${i}`;
    pushIfValid(process.env[slotEnv], slotEnv);
  }

  // Support comma/newline/whitespace-separated key list (e.g. GEMINI_API_KEYS)
  const listEnv = `${spec.envKey}S`;
  const rawList = process.env[listEnv];
  if (rawList) {
    for (const part of rawList.split(/[,\s]+/)) {
      pushIfValid(part, spec.envKey);
    }
  }

  // Mirror GOOGLE_AI_API_KEY for Gemini without duplicating values
  if (spec.id === 'gemini') {
    pushIfValid(process.env.GOOGLE_AI_API_KEY, 'GOOGLE_AI_API_KEY');
  }

  return keys;
}

export function getProviderKey(spec: AiProviderSpec): string | null {
  return getProviderKeys(spec)[0] ?? null;
}

export interface VaultKeyCandidateMeta {
  source: 'vault' | 'env';
  id: string;
  envValue?: string;
  fingerprintHint: string;
  quarantined?: boolean;
}

/**
 * Lists eligible vault credentials first (skipping disabled, compromised, expired,
 * and billing-quarantined keys when freeOnly is active), then env fallback keys.
 * Never decrypts vault material — decryption happens strictly inside resolveForUse().
 */
export function listProviderCandidateMeta(
  spec: AiProviderSpec,
  options?: { freeOnly?: boolean; vault?: SecretsVault; useVault?: boolean },
): VaultKeyCandidateMeta[] {
  const freeOnly = options?.freeOnly ?? false;
  const out: VaultKeyCandidateMeta[] = [];

  let activeVault: SecretsVault | null = null;
  const includedVaultIds = new Set<string>();

  if (options?.useVault !== false) {
    try {
      const vault = options?.vault ?? getSecretsVault();
      if (!vault.isFailClosed()) {
        activeVault = vault;
        const secrets = vault.listSecrets({ provider: spec.id });
        for (const s of secrets) {
          if (s.state === 'disabled' || s.state === 'compromised' || s.state === 'expired') continue;
          if (freeOnly && (s.quarantined || s.billingStatus !== 'free')) continue;
          includedVaultIds.add(s.id);
          out.push({
            source: 'vault',
            id: s.id,
            fingerprintHint: `vault:${s.id}:v${s.versionNumber}`,
            quarantined: s.quarantined,
          });
        }
      }
    } catch {
      /* gracefully fall back to env if vault unavailable */
    }
  }

  const envKeys = getProviderKeys(spec);
  for (let i = 0; i < envKeys.length; i += 1) {
    const val = envKeys[i]!;
    if (activeVault) {
      const dup = activeVault.findDuplicateByFingerprint(val);
      if (dup && includedVaultIds.has(dup.id)) continue;
    }
    out.push({
      source: 'env',
      id: `env:${spec.id}:${i + 1}`,
      envValue: val,
      fingerprintHint: fingerprintKey(val),
    });
  }

  return out;
}

export function hasEligibleProviderKey(
  spec: AiProviderSpec,
  options?: { freeOnly?: boolean; vault?: SecretsVault; useVault?: boolean },
): boolean {
  return listProviderCandidateMeta(spec, options).length > 0;
}

export function loadAiRoutingConfig(): AiRoutingConfig {
  const fallback: AiRoutingConfig = {
    priorityOrder: [...DEFAULT_ORDER],
    disabledProviders: [],
    preferFreeFirst: true,
    ...DEFAULT_FAILOVER_POLICY,
    updatedAt: new Date().toISOString(),
  };
  try {
    if (!existsSync(ROUTING_FILE)) return fallback;
    const raw = JSON.parse(readFileSync(ROUTING_FILE, 'utf8')) as Partial<AiRoutingConfig>;
    const validIds = new Set(DEFAULT_ORDER);
    const savedOrder = Array.isArray(raw.priorityOrder)
      ? raw.priorityOrder.filter((id): id is string => typeof id === 'string' && validIds.has(id))
      : [];
    const seen = new Set(savedOrder);
    const mergedOrder = [...savedOrder, ...DEFAULT_ORDER.filter((id) => !seen.has(id))];
    const disabledProviders = Array.isArray(raw.disabledProviders)
      ? [...new Set(raw.disabledProviders.filter((id): id is string => typeof id === 'string' && validIds.has(id)))]
      : [];
    const policy = sanitizeFailoverPolicy(raw, DEFAULT_FAILOVER_POLICY);
    return {
      priorityOrder: mergedOrder,
      disabledProviders,
      preferFreeFirst: typeof raw.preferFreeFirst === 'boolean' ? raw.preferFreeFirst : true,
      ...policy,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : fallback.updatedAt,
    };
  } catch {
    return fallback;
  }
}

export function saveAiRoutingConfig(
  patch: Partial<
    Pick<
      AiRoutingConfig,
      | 'priorityOrder'
      | 'disabledProviders'
      | 'preferFreeFirst'
      | 'rotationStrategy'
      | 'defaultCooldownSec'
      | 'maxCooldownSec'
      | 'circuitBreakerThreshold'
      | 'circuitBreakerOpenSec'
      | 'allowStaleKeyFallback'
      | 'hedgeTimeoutMs'
      | 'proactiveRotateThresholdPct'
    >
  >,
): AiRoutingConfig {
  const current = loadAiRoutingConfig();
  const validIds = new Set(DEFAULT_ORDER);
  const nextOrderInput = Array.isArray(patch.priorityOrder)
    ? patch.priorityOrder.filter((id): id is string => typeof id === 'string' && validIds.has(id))
    : current.priorityOrder;
  const seen = new Set(nextOrderInput);
  const priorityOrder = [...nextOrderInput, ...DEFAULT_ORDER.filter((id) => !seen.has(id))];
  const disabledProviders = Array.isArray(patch.disabledProviders)
    ? [...new Set(patch.disabledProviders.filter((id): id is string => typeof id === 'string' && validIds.has(id)))]
    : current.disabledProviders;
  const policy = sanitizeFailoverPolicy(patch, current);
  const next: AiRoutingConfig = {
    priorityOrder,
    disabledProviders,
    preferFreeFirst: typeof patch.preferFreeFirst === 'boolean' ? patch.preferFreeFirst : current.preferFreeFirst,
    ...policy,
    updatedAt: new Date().toISOString(),
  };
  try {
    const dir = dirname(ROUTING_FILE);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(ROUTING_FILE, JSON.stringify(next, null, 2), 'utf8');
  } catch {
    /* read-only fallback */
  }
  return next;
}

export function rankProvidersForCall(options?: {
  config?: AiRoutingConfig;
  preferredProvider?: string | undefined;
  configuredOnly?: boolean;
  skipOpenCircuits?: boolean;
  sensitiveData?: boolean;
  engine?: AiFailoverEngine;
  nowMs?: number;
  vault?: SecretsVault;
  useVault?: boolean;
}): AiProviderSpec[] {
  const cfg = options?.config ?? loadAiRoutingConfig();
  const disabled = new Set(cfg.disabledProviders);
  const byId = new Map(AI_PROVIDER_SPECS.map((p) => [p.id, p]));
  const ordered = cfg.priorityOrder
    .map((id) => byId.get(id))
    .filter((p): p is AiProviderSpec => Boolean(p));

  const tierScore = (p: AiProviderSpec) => (p.costTier === 'free' ? 0 : p.costTier === 'credits' ? 1 : 2);
  let ranked = [...ordered];
  if (cfg.preferFreeFirst) {
    ranked.sort((a, b) => {
      const diff = tierScore(a) - tierScore(b);
      if (diff !== 0) return diff;
      return cfg.priorityOrder.indexOf(a.id) - cfg.priorityOrder.indexOf(b.id);
    });
  }
  if (options?.preferredProvider) {
    const hit = ranked.find((p) => p.id === options.preferredProvider);
    if (hit) ranked = [hit, ...ranked.filter((p) => p.id !== hit.id)];
  }
  const allowTrial = isTrialProviderAllowed(process.env);
  const engine = options?.engine ?? failoverEngine;
  return ranked.filter((p) => {
    if (disabled.has(p.id)) return false;
    if (p.isTrialOnlyInProd && !allowTrial) return false;
    if (options?.sensitiveData && p.mayTrainOnPrompts) return false;
    if (!evaluateAiCostPolicy(p.costTier).allowed) return false;
    if (
      options?.configuredOnly !== false &&
      !hasEligibleProviderKey(p, {
        freeOnly: cfg.preferFreeFirst && p.costTier === 'free',
        ...(options?.vault ? { vault: options.vault } : {}),
        ...(options?.useVault !== undefined ? { useVault: options.useVault } : {}),
      })
    ) {
      return false;
    }
    if (options?.skipOpenCircuits && !engine.isProviderAvailable(p.id, options.nowMs)) return false;
    return true;
  });
}

export function getPublicRoutingSnapshot(engine: AiFailoverEngine = failoverEngine) {
  const config = loadAiRoutingConfig();
  const disabled = new Set(config.disabledProviders);
  const byId = new Map(AI_PROVIDER_SPECS.map((p) => [p.id, p]));
  const nowMs = Date.now();
  const providers = config.priorityOrder
    .map((id) => byId.get(id))
    .filter((p): p is AiProviderSpec => Boolean(p))
    .map((p, idx) => {
      const keys = getProviderKeys(p);
      const fingerprints = keys.map(fingerprintKey);
      const failover = engine.getProviderSnapshot(p.id, fingerprints, nowMs);
      return {
        id: p.id,
        name: p.name,
        envKey: p.envKey,
        configured: keys.length > 0,
        keyCount: keys.length,
        enabled: !disabled.has(p.id),
        priorityRank: idx + 1,
        costTier: p.costTier,
        strengths: p.strengths,
        defaultModel: p.defaultModel,
        consoleUrl: p.consoleUrl,
        failover,
      };
    });

  const configuredProviders = providers.filter((p) => p.configured);
  const totals = {
    healthySlots: configuredProviders.reduce((acc, p) => acc + p.failover.healthySlots, 0),
    coolingSlots: configuredProviders.reduce((acc, p) => acc + p.failover.coolingSlots, 0),
    quarantinedSlots: configuredProviders.reduce((acc, p) => acc + p.failover.quarantinedSlots, 0),
    openCircuits: configuredProviders.filter((p) => p.failover.circuitState === 'open').length,
    totalRateLimits: configuredProviders.reduce((acc, p) => acc + p.failover.rateLimits, 0),
    totalFailovers: configuredProviders.reduce((acc, p) => acc + p.failover.failovers, 0),
    totalRequests: configuredProviders.reduce((acc, p) => acc + p.failover.requests, 0),
  };

  return {
    ok: true,
    preferFreeFirst: config.preferFreeFirst,
    policy: {
      rotationStrategy: config.rotationStrategy,
      defaultCooldownSec: config.defaultCooldownSec,
      maxCooldownSec: config.maxCooldownSec,
      circuitBreakerThreshold: config.circuitBreakerThreshold,
      circuitBreakerOpenSec: config.circuitBreakerOpenSec,
      allowStaleKeyFallback: config.allowStaleKeyFallback,
      hedgeTimeoutMs: config.hedgeTimeoutMs,
      proactiveRotateThresholdPct: config.proactiveRotateThresholdPct,
    } satisfies FailoverPolicy,
    updatedAt: config.updatedAt,
    configuredCount: configuredProviders.length,
    enabledLiveCount: configuredProviders.filter((p) => p.enabled).length,
    totals,
    events: engine.getEvents(30),
    providers,
  };
}

export function getAiFailoverHealth(engine: AiFailoverEngine = failoverEngine) {
  const snap = getPublicRoutingSnapshot(engine);
  const providerHealth: Record<string, ProviderFailoverSnapshot> = {};
  for (const p of snap.providers) {
    if (p.configured || p.failover.requests > 0 || p.failover.circuitState !== 'closed') {
      providerHealth[p.id] = p.failover;
    }
  }
  return {
    ok: true,
    checkedAt: new Date().toISOString(),
    policy: snap.policy,
    totals: snap.totals,
    events: snap.events,
    providerHealth,
  };
}

export function resetAiCooldowns(providerId?: string, engine: AiFailoverEngine = failoverEngine) {
  const cleared = engine.resetCooldowns(providerId);
  if (engine === failoverEngine) flushFailoverStateToDisk(engine);
  return { ...getPublicRoutingSnapshot(engine), cleared };
}

export function clearFailoverEvents(engine: AiFailoverEngine = failoverEngine) {
  engine.clearEvents();
  if (engine === failoverEngine) flushFailoverStateToDisk(engine);
  return { ok: true, events: [] as FailoverEvent[] };
}

export function drainAiProvider(
  providerId: string,
  drained: boolean,
  engine: AiFailoverEngine = failoverEngine,
) {
  const valid = AI_PROVIDER_SPECS.some((p) => p.id === providerId);
  if (!valid) return null;
  engine.setProviderDrained(providerId, drained);
  if (engine === failoverEngine) flushFailoverStateToDisk(engine);
  return getPublicRoutingSnapshot(engine);
}

export function updateProviderFailoverOverride(
  providerId: string,
  override: ProviderPolicyOverride | null,
  engine: AiFailoverEngine = failoverEngine,
) {
  const valid = AI_PROVIDER_SPECS.some((p) => p.id === providerId);
  if (!valid) return null;
  engine.setProviderPolicyOverride(providerId, override);
  if (engine === failoverEngine) flushFailoverStateToDisk(engine);
  return getPublicRoutingSnapshot(engine);
}

/**
 * Generates a secret-free JSON audit report of current failover health, slot telemetry,
 * policies, and recent rotation events (zero raw API keys or env values).
 */
export function exportFailoverReport(engine: AiFailoverEngine = failoverEngine) {
  const snap = getPublicRoutingSnapshot(engine);
  return {
    schema: 'rta-ai-failover-report/v1',
    exportedAt: new Date().toISOString(),
    preferFreeFirst: snap.preferFreeFirst,
    policy: snap.policy,
    totals: snap.totals,
    providers: snap.providers.map((p) => ({
      id: p.id,
      name: p.name,
      configured: p.configured,
      keyCount: p.keyCount,
      enabled: p.enabled,
      costTier: p.costTier,
      priorityRank: p.priorityRank,
      defaultModel: p.defaultModel,
      failover: p.failover,
    })),
    events: engine.getEvents(100),
  };
}

/**
 * Runs an async @google/genai SDK operation across ALL configured Gemini API key slots
 * with automatic 429/RESOURCE_EXHAUSTED/403/503 failover rotation and shared telemetry.
 */
export async function runGeminiWithFailover<T>(
  operationName: string,
  fn: (apiKey: string, slotNumber: number) => Promise<T>,
  options?: { engine?: AiFailoverEngine; config?: AiRoutingConfig },
): Promise<T> {
  const geminiSpec = AI_PROVIDER_SPECS.find((p) => p.id === 'gemini')!;
  const keys = getProviderKeys(geminiSpec);
  // Fall back to process.env.API_KEY if injected by runtime without GEMINI_API_KEY
  if (keys.length === 0) {
    const runtimeKey = process.env.API_KEY?.trim();
    if (runtimeKey && !isPlaceholderEnvValue(runtimeKey, 'API_KEY')) {
      keys.push(runtimeKey);
    }
  }
  if (keys.length === 0) {
    throw new Error('GEMINI_API_KEY is not configured on the server. Add a Gemini API key in Settings > Secrets.');
  }

  const engine = options?.engine ?? failoverEngine;
  const config = options?.config ?? loadAiRoutingConfig();
  const fingerprints = keys.map(fingerprintKey);
  const rawSlotIndices = engine.selectOrderedSlotIndices('gemini', fingerprints, config.rotationStrategy, {
    allowStaleFallback: config.allowStaleKeyFallback,
  });
  const slotIndices = shouldAllowAccountRotation() ? rawSlotIndices : rawSlotIndices.slice(0, 1);

  if (slotIndices.length === 0) {
    throw new Error('All Gemini API key slots are cooling down or quarantined. Reset cooldowns in Settings → Secrets.');
  }

  let lastErr: unknown = null;
  for (let orderIdx = 0; orderIdx < slotIndices.length; orderIdx += 1) {
    const keyIdx = slotIndices[orderIdx]!;
    const key = keys[keyIdx]!;
    const fp = fingerprints[keyIdx]!;
    const slotNum = keyIdx + 1;
    const t0 = Date.now();
    try {
      const result = await fn(key, slotNum);
      engine.recordSuccess('gemini', fp, slotNum, Date.now() - t0, {
        wasFallback: orderIdx > 0,
        status: 200,
      });
      return result;
    } catch (err) {
      lastErr = err;
      const errObj = err as { status?: number; code?: number | string; message?: string } | undefined;
      const rawMsg = errObj?.message || (err instanceof Error ? err.message : String(err));
      const status =
        typeof errObj?.status === 'number'
          ? errObj.status
          : /RESOURCE_EXHAUSTED|429/i.test(rawMsg)
            ? 429
            : /PERMISSION_DENIED|403/i.test(rawMsg)
              ? 403
              : /UNAUTHENTICATED|API_KEY_INVALID|401/i.test(rawMsg)
                ? 401
                : /503|UNAVAILABLE|OVERLOADED/i.test(rawMsg)
                  ? 503
                  : 0;
      const nextSlotIdx = slotIndices[orderIdx + 1];
      const cls = engine.recordFailure('gemini', fp, slotNum, status, config, {
        errorBodyText: rawMsg.slice(0, 1024),
        nextSlotNumber: nextSlotIdx !== undefined ? nextSlotIdx + 1 : undefined,
        allSlotsExhausted: orderIdx === slotIndices.length - 1,
      });
      if (!cls.rotateKey) {
        throw err;
      }
      if (orderIdx < slotIndices.length - 1) {
        console.warn(
          `[Gemini failover] ${operationName} slot #${slotNum} hit ${cls.reason}; rotating to slot #${(nextSlotIdx ?? 0) + 1}`,
        );
      }
    }
  }
  throw lastErr ?? new Error(`Gemini ${operationName} failed across all key slots.`);
}

/**
 * Runs a zero-cost, local dry-run 429 failover rotation simulation using synthetic
 * slot fingerprints so operators can verify rotation, cooldowns, and telemetry
 * without sending live requests or touching real API keys.
 */
export function simulateFailoverScenario(
  providerId?: string,
  engine: AiFailoverEngine = failoverEngine,
) {
  const config = loadAiRoutingConfig();
  const target =
    AI_PROVIDER_SPECS.find((p) => p.id === providerId) ??
    rankProvidersForCall({ config, configuredOnly: true, engine })[0] ??
    AI_PROVIDER_SPECS[0]!;
  const backup =
    rankProvidersForCall({ config, configuredOnly: true, engine }).find((p) => p.id !== target.id) ??
    AI_PROVIDER_SPECS.find((p) => p.id !== target.id)!;

  const keys = getProviderKeys(target);
  const simFingerprints =
    keys.length > 0 ? keys.map(fingerprintKey) : [fingerprintKey(`sim-${target.id}-slot-1`), fingerprintKey(`sim-${target.id}-slot-2`)];

  const primaryFp = simFingerprints[0]!;
  const nextSlotNum = simFingerprints.length > 1 ? 2 : undefined;

  const cls = engine.recordFailure(target.id, primaryFp, 1, 429, config, {
    retryAfterMs: Math.min(config.defaultCooldownSec, 25) * 1000,
    nextSlotNumber: nextSlotNum,
    allSlotsExhausted: simFingerprints.length === 1,
    simulated: true,
  });

  if (simFingerprints.length > 1) {
    engine.recordSuccess(target.id, simFingerprints[1]!, 2, 184, { wasFallback: true, status: 200 });
  } else {
    engine.recordProviderFailover(target.id, backup.id, 'simulated HTTP 429');
  }

  return {
    ok: true,
    simulated: true,
    providerId: target.id,
    providerName: target.name,
    rotatedToProvider: simFingerprints.length > 1 ? target.id : backup.id,
    rotatedToSlot: simFingerprints.length > 1 ? 2 : 1,
    cooldownSec: Math.ceil(cls.cooldownMs / 1000),
    snapshot: getPublicRoutingSnapshot(engine),
  };
}

export function extractJsonObjectFromText(raw: string): Record<string, unknown> | null {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    const parsed = JSON.parse(cleaned) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    const first = cleaned.indexOf('{');
    const last = cleaned.lastIndexOf('}');
    if (first >= 0 && last > first) {
      try {
        const parsed = JSON.parse(cleaned.slice(first, last + 1)) as unknown;
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

const discoveredModelCache = new Map<string, string>();

async function discoverOpenAiModel(spec: AiProviderSpec, apiKey: string): Promise<string | null> {
  const cached = discoveredModelCache.get(spec.id);
  if (cached) return cached;
  try {
    const res = await fetch(`${spec.baseUrl}/models`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => ({}))) as { data?: Array<{ id?: string }> };
    const ids = (json.data ?? []).map((m) => String(m.id || '')).filter(Boolean);
    const nonChat = /(whisper|embed|tts|rerank|guard|moderation|audio|image|flux|dall|sora|ocr)/i;
    const preferred =
      spec.id === 'openrouter'
        ? ids.find((id) => /:free$/i.test(id) && !nonChat.test(id))
        : ids.find((id) => /(llama|qwen|gemma|mixtral|mistral|command|deepseek|gpt-4o-mini|gpt-4)/i.test(id) && !nonChat.test(id));
    const chosen = preferred || ids.find((id) => !nonChat.test(id)) || null;
    if (chosen) discoveredModelCache.set(spec.id, chosen);
    return chosen;
  } catch {
    return null;
  }
}

async function readBoundedErrorBody(res: Response): Promise<string> {
  try {
    const text = await res.text();
    return text.slice(0, 2048);
  } catch {
    return '';
  }
}

function buildCombinedSignal(timeoutMs: number, external?: AbortSignal): AbortSignal {
  const timeoutSig = AbortSignal.timeout(timeoutMs);
  if (!external) return timeoutSig;
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([timeoutSig, external]);
  }
  const ctl = new AbortController();
  const abort = () => ctl.abort();
  timeoutSig.addEventListener('abort', abort, { once: true });
  external.addEventListener('abort', abort, { once: true });
  if (timeoutSig.aborted || external.aborted) ctl.abort();
  return ctl.signal;
}

type SingleCallResult =
  | { ok: true; text: string; model: string; headers: Headers; fallbackFromModel?: string; fallbackStatus?: number }
  | { ok: false; status: number; reason: string; retryAfterMs: number | null; headers?: Headers; errorBody?: string };

async function callSingleProvider(
  spec: AiProviderSpec,
  apiKey: string,
  params: {
    system?: string | undefined;
    prompt: string;
    json?: boolean;
    maxTokens?: number;
    temperature?: number;
    timeoutMs?: number;
    maxCooldownMs?: number;
    signal?: AbortSignal;
    allowModelFallbackOnRateLimit?: boolean;
  },
): Promise<SingleCallResult> {
  const timeoutMs = params.timeoutMs ?? 12_000;
  const maxTokens = params.maxTokens ?? 1000;
  const temperature = params.temperature ?? 0.2;
  const maxCooldownMs = params.maxCooldownMs ?? DEFAULT_FAILOVER_POLICY.maxCooldownSec * 1000;

  try {
    if (spec.protocol === 'openai') {
      const messages = [
        ...(params.system ? [{ role: 'system', content: params.system }] : []),
        { role: 'user', content: params.prompt },
      ];
      const runOpenAi = async (modelId: string) => {
        const body: Record<string, unknown> = {
          model: modelId,
          messages,
          max_tokens: maxTokens,
          temperature,
        };
        if (params.json) {
          body.response_format = { type: 'json_object' };
        }
        return fetch(`${spec.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(body),
          signal: buildCombinedSignal(timeoutMs, params.signal),
        });
      };

      const initialModel = discoveredModelCache.get(spec.id) || spec.defaultModel;
      let res = await runOpenAi(initialModel);
      let usedModel = initialModel;
      let fallbackFromModel: string | undefined;
      let fallbackStatus: number | undefined;

      if (
        res.status === 404 ||
        res.status === 400 ||
        (res.status === 429 && params.allowModelFallbackOnRateLimit)
      ) {
        const prevStatus = res.status;
        if (prevStatus === 404 || prevStatus === 400) {
          discoveredModelCache.delete(spec.id);
        }
        const altModel =
          (spec.fallbackModels ?? []).find((m) => m !== initialModel) ??
          (prevStatus === 404 || prevStatus === 400 ? await discoverOpenAiModel(spec, apiKey) : null);
        if (altModel && altModel !== initialModel && !params.signal?.aborted) {
          fallbackFromModel = initialModel;
          fallbackStatus = prevStatus;
          res = await runOpenAi(altModel);
          usedModel = altModel;
        }
      }

      if (!res.ok) {
        const errorBody = await readBoundedErrorBody(res);
        return {
          ok: false,
          status: res.status,
          reason: `HTTP ${res.status}`,
          retryAfterMs: parseRetryAfterMs(res.headers, Date.now(), maxCooldownMs),
          headers: res.headers,
          errorBody,
        };
      }
      const data = (await res.json().catch(() => ({}))) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text) return { ok: false, status: 502, reason: 'Empty response', retryAfterMs: null, headers: res.headers };
      return {
        ok: true,
        text,
        model: data.model || usedModel,
        headers: res.headers,
        ...(fallbackFromModel ? { fallbackFromModel, fallbackStatus: fallbackStatus ?? 404 } : {}),
      };
    }

    if (spec.protocol === 'anthropic') {
      const runAnthropic = (modelId: string) =>
        fetch(`${spec.baseUrl}/messages`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: modelId,
            max_tokens: maxTokens,
            ...(params.system ? { system: params.system } : {}),
            messages: [{ role: 'user', content: params.prompt }],
          }),
          signal: buildCombinedSignal(timeoutMs, params.signal),
        });

      let usedModel = spec.defaultModel;
      let res = await runAnthropic(usedModel);
      let fallbackFromModel: string | undefined;
      let fallbackStatus: number | undefined;
      if (
        (res.status === 404 ||
          ((res.status === 429 || res.status === 529) && params.allowModelFallbackOnRateLimit)) &&
        spec.fallbackModels?.[0] &&
        !params.signal?.aborted
      ) {
        fallbackFromModel = usedModel;
        fallbackStatus = res.status;
        usedModel = spec.fallbackModels[0];
        res = await runAnthropic(usedModel);
      }

      if (!res.ok) {
        const errorBody = await readBoundedErrorBody(res);
        return {
          ok: false,
          status: res.status,
          reason: `HTTP ${res.status}`,
          retryAfterMs: parseRetryAfterMs(res.headers, Date.now(), maxCooldownMs),
          headers: res.headers,
          errorBody,
        };
      }
      const data = (await res.json().catch(() => ({}))) as {
        model?: string;
        content?: Array<{ text?: string }>;
      };
      const text = data.content?.[0]?.text?.trim();
      if (!text) return { ok: false, status: 502, reason: 'Empty response', retryAfterMs: null, headers: res.headers };
      return {
        ok: true,
        text,
        model: data.model || usedModel,
        headers: res.headers,
        ...(fallbackFromModel ? { fallbackFromModel, fallbackStatus: fallbackStatus ?? 404 } : {}),
      };
    }

    // Gemini REST fallback with per-model fallback
    const runGemini = (modelId: string) =>
      fetch(`${spec.baseUrl}/models/${modelId}:generateContent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          ...(params.system ? { system_instruction: { parts: [{ text: params.system }] } } : {}),
          contents: [{ parts: [{ text: params.prompt }] }],
          generationConfig: {
            maxOutputTokens: maxTokens,
            temperature,
            ...(params.json ? { responseMimeType: 'application/json' } : {}),
          },
        }),
        signal: buildCombinedSignal(timeoutMs, params.signal),
      });

    let usedModel = spec.defaultModel;
    let res = await runGemini(usedModel);
    let fallbackFromModel: string | undefined;
    let fallbackStatus: number | undefined;
    if (
      (res.status === 404 || (res.status === 429 && params.allowModelFallbackOnRateLimit)) &&
      spec.fallbackModels?.[0] &&
      !params.signal?.aborted
    ) {
      fallbackFromModel = usedModel;
      fallbackStatus = res.status;
      usedModel = spec.fallbackModels[0];
      res = await runGemini(usedModel);
    }

    if (!res.ok) {
      const errorBody = await readBoundedErrorBody(res);
      return {
        ok: false,
        status: res.status,
        reason: `HTTP ${res.status}`,
        retryAfterMs: parseRetryAfterMs(res.headers, Date.now(), maxCooldownMs),
        headers: res.headers,
        errorBody,
      };
    }
    const data = (await res.json().catch(() => ({}))) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) return { ok: false, status: 502, reason: 'Empty response', retryAfterMs: null, headers: res.headers };
    return {
      ok: true,
      text,
      model: usedModel,
      headers: res.headers,
      ...(fallbackFromModel ? { fallbackFromModel, fallbackStatus: fallbackStatus ?? 404 } : {}),
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      reason: err instanceof Error ? err.name || 'Network error' : 'Network error',
      retryAfterMs: null,
    };
  }
}

async function runProviderSlots(
  spec: AiProviderSpec,
  params: {
    system?: string | undefined;
    prompt: string;
    json?: boolean;
    maxTokens?: number;
    temperature?: number;
    timeoutMs?: number;
    signal?: AbortSignal;
    role?: ModelRole;
    vault?: SecretsVault;
    useVault?: boolean;
    autopilot?: ModelAutopilotEngine;
  },
  config: AiRoutingConfig,
  engine: AiFailoverEngine,
  isFallbackProvider: boolean,
  attempted: AiCompletionResult['attempted'],
): Promise<Omit<AiCompletionResult, 'attempted'> | null> {
  if (params.signal?.aborted) return null;
  const freeOnly = config.preferFreeFirst && spec.costTier === 'free';
  const slots = listProviderCandidateMeta(spec, {
    freeOnly,
    ...(params.vault ? { vault: params.vault } : {}),
    ...(params.useVault !== undefined ? { useVault: params.useVault } : {}),
  });
  if (slots.length === 0) return null;

  const vault = params.useVault === false ? null : (params.vault ?? getSecretsVault());
  const autopilot = params.autopilot ?? getModelAutopilot();
  const role: ModelRole = params.role ?? (params.json ? 'structured' : 'fast');

  const fingerprints = slots.map((s) => s.fingerprintHint);
  const rawSlotIndices = engine.selectOrderedSlotIndices(spec.id, fingerprints, config.rotationStrategy, {
    allowStaleFallback: config.allowStaleKeyFallback,
  });
  const slotIndices = shouldAllowAccountRotation() ? rawSlotIndices : rawSlotIndices.slice(0, 1);

  if (slotIndices.length === 0) {
    attempted.push({
      provider: spec.id,
      ok: false,
      skippedReason: 'all_slots_cooling_or_quarantined',
      reason: 'All key slots cooling or quarantined',
    });
    return null;
  }

  for (let orderIdx = 0; orderIdx < slotIndices.length; orderIdx += 1) {
    if (params.signal?.aborted) return null;
    const keyIdx = slotIndices[orderIdx]!;
    const slot = slots[keyIdx]!;
    const fp = fingerprints[keyIdx]!;
    const slotNum = keyIdx + 1;
    const t0 = Date.now();
    const callOpts = {
      ...params,
      maxCooldownMs: config.maxCooldownSec * 1000,
      allowModelFallbackOnRateLimit: orderIdx === slotIndices.length - 1,
    };

    let res: Awaited<ReturnType<typeof callSingleProvider>>;
    try {
      if (slot.source === 'vault' && vault) {
        res = await vault.resolveForUse(
          slot.id,
          { purpose: `ai_router:${role}`, freeOnly },
          async (plaintext) => callSingleProvider(spec, plaintext, callOpts),
        );
      } else if (slot.envValue) {
        res = await callSingleProvider(spec, slot.envValue, callOpts);
      } else {
        continue;
      }
    } catch (err) {
      if (err instanceof VaultError && (err.code === 'BILLING_QUARANTINE' || err.code === 'SECRET_UNAVAILABLE')) {
        attempted.push({
          provider: spec.id,
          ok: false,
          skippedReason: err.code.toLowerCase(),
          reason: err.message,
        });
        continue;
      }
      throw err;
    }

    if (params.signal?.aborted) return null;
    const latencyMs = Date.now() - t0;
    const slotMeta = slots.length > 1 ? { keySlot: slotNum } : {};

    if (res.ok) {
      if (res.fallbackFromModel) {
        engine.recordModelFallback(spec.id, slotNum, res.fallbackFromModel, res.model, res.fallbackStatus ?? 404);
      }
      engine.recordSuccess(spec.id, fp, slotNum, latencyMs, {
        wasFallback: isFallbackProvider || orderIdx > 0,
        status: 200,
      });
      // Proactive pre-rotation when remaining quota drops below configured threshold
      engine.recordRateLimitHeaders(spec.id, fp, slotNum, res.headers, config, {
        totalSlots: slots.length,
      });
      try {
        autopilot.recordQuotaSpend(spec.id, 1);
      } catch {
        /* non-fatal quota tracking */
      }
      const fallbackUsed = isFallbackProvider || orderIdx > 0 || Boolean(res.fallbackFromModel);
      const roleBadge = autopilot.getBadgeForRole(role, fallbackUsed);
      const autopilotBadge: ModelBadge = roleBadge
        ? { ...roleBadge, provider: spec.id, modelId: res.model, fallbackUsed }
        : {
            modelId: res.model,
            provider: spec.id,
            costLabel: spec.id === 'ollama' || spec.id === 'local' ? 'Local' : 'Free',
            role,
            fallbackUsed,
            scoreDate: null,
            compositeScore: null,
            dataClass: role === 'fast' ? 'D1' : 'D2',
          };

      attempted.push({ provider: spec.id, ok: true, ...slotMeta });
      return {
        text: res.text,
        provider: spec.id,
        providerName: spec.name,
        model: res.model,
        latencyMs,
        fallbackUsed,
        keySource: slot.source,
        autopilotBadge,
        ...(slots.length > 1 ? { keySlot: slotNum } : {}),
      };
    }

    if (res.headers) {
      engine.recordRateLimitHeaders(spec.id, fp, slotNum, res.headers, config, {
        totalSlots: slots.length,
      });
    }
    const nextSlotIdx = slotIndices[orderIdx + 1];
    const nextSlotNum = nextSlotIdx !== undefined ? nextSlotIdx + 1 : undefined;
    const cls = engine.recordFailure(spec.id, fp, slotNum, res.status, config, {
      retryAfterMs: res.retryAfterMs,
      errorBodyText: res.errorBody ?? null,
      nextSlotNumber: nextSlotNum,
      allSlotsExhausted: orderIdx === slotIndices.length - 1,
    });
    const cooldownSec = cls.cooldownMs > 0 ? Math.ceil(cls.cooldownMs / 1000) : undefined;
    attempted.push({
      provider: spec.id,
      ok: false,
      status: res.status,
      reason: res.reason,
      ...slotMeta,
      ...(cooldownSec ? { cooldownSec } : {}),
    });

    // Fatal 4xx errors other than 401/402/403/408/429 won't succeed on another key of the same provider
    if (!cls.rotateKey) break;
  }

  return null;
}

export async function runUnifiedAiCompletion(params: {
  system?: string | undefined;
  prompt: string;
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  preferredProvider?: string | undefined;
  maxAttempts?: number;
  engine?: AiFailoverEngine;
  config?: AiRoutingConfig;
  rotationStrategy?: RotationStrategy;
  role?: ModelRole;
  vault?: SecretsVault;
  useVault?: boolean;
  autopilot?: ModelAutopilotEngine;
  reliability?: ReliabilityEngine;
  sensitiveData?: boolean;
}): Promise<AiCompletionResult | null> {
  const sanitizedPrompt = sanitizeTextForAi(params.prompt);
  const sanitizedSystem = params.system !== undefined ? sanitizeTextForAi(params.system) : undefined;
  const sensitiveData =
    params.sensitiveData ?? containsSensitiveBusinessData(`${params.system ?? ''}\n${params.prompt}`);
  const safeParams = {
    ...params,
    prompt: sanitizedPrompt.sanitizedText,
    ...(sanitizedSystem ? { system: sanitizedSystem.sanitizedText } : {}),
  };
  const baseConfig = safeParams.config ?? loadAiRoutingConfig();
  const config: AiRoutingConfig = safeParams.rotationStrategy
    ? { ...baseConfig, rotationStrategy: safeParams.rotationStrategy }
    : baseConfig;
  const engine = safeParams.engine ?? failoverEngine;
  const reliability = safeParams.reliability ?? (safeParams.engine ? null : getReliabilityEngine());

  const recordOutcome = (res: AiCompletionResult | null) => {
    if (!reliability) return;
    try {
      if (res) {
        reliability.recordSloSample(true, res.latencyMs, true);
        if (res.fallbackUsed) {
          reliability.setLevel(1, `Served via fallback ${res.providerName} (${res.model}).`, 'ai_router');
        } else {
          reliability.setLevel(0, 'Primary AI route healthy.', 'ai_router');
        }
      } else {
        reliability.recordSloSample(false, 0, true);
        reliability.setLevel(2, 'All configured AI providers unavailable; cached/fallback mode active.', 'ai_router', true);
      }
    } catch {
      /* never fail AI response due to telemetry */
    }
  };

  const allCandidates = rankProvidersForCall({
    config,
    preferredProvider: params.preferredProvider,
    configuredOnly: true,
    skipOpenCircuits: false,
    sensitiveData,
    engine,
    ...(params.vault ? { vault: params.vault } : {}),
    ...(params.useVault !== undefined ? { useVault: params.useVault } : {}),
  });

  const attempted: AiCompletionResult['attempted'] = [];
  const candidates = allCandidates
    .filter((spec) => {
      if (engine.isProviderDrained(spec.id)) {
        attempted.push({
          provider: spec.id,
          ok: false,
          skippedReason: 'provider_drained',
          reason: 'Provider in maintenance drain mode',
        });
        return false;
      }
      if (!engine.isProviderAvailable(spec.id)) {
        attempted.push({
          provider: spec.id,
          ok: false,
          skippedReason: 'circuit_open',
          reason: 'Circuit breaker open',
        });
        return false;
      }
      return true;
    })
    .slice(0, params.maxAttempts ?? 6);

  if (candidates.length === 0) return null;

  // Optional hedged execution with AbortController cancellation for the losing branch
  if (config.hedgeTimeoutMs > 0 && candidates.length >= 2) {
    const primary = candidates[0]!;
    const secondary = candidates[1]!;
    const primaryCtl = new AbortController();
    const secondaryCtl = new AbortController();
    const primaryAttempts: AiCompletionResult['attempted'] = [];
    const secondaryAttempts: AiCompletionResult['attempted'] = [];

    const hedgeResult = await new Promise<AiCompletionResult | null>((resolvePromise) => {
      let settled = false;
      let primaryDone = false;
      let secondaryStarted = false;
      let secondaryDone = false;

      const buildAttempted = () => [...attempted, ...primaryAttempts, ...secondaryAttempts];

      const finish = (val: AiCompletionResult | null, cancelOther?: AbortController) => {
        if (settled) return;
        settled = true;
        clearTimeout(hedgeTimer);
        if (cancelOther) {
          try {
            cancelOther.abort();
          } catch {
            /* ignore abort errors */
          }
        }
        resolvePromise(val);
      };

      const startSecondary = (asFallback = false) => {
        if (secondaryStarted || settled) return;
        secondaryStarted = true;
        void runProviderSlots(
          secondary,
          { ...safeParams, signal: secondaryCtl.signal },
          config,
          engine,
          true,
          secondaryAttempts,
        ).then((res) => {
          secondaryDone = true;
          if (settled) return;
          if (res) {
            if (!asFallback && !primaryDone) {
              engine.recordHedgeWinner(secondary.id, res.latencyMs, primary.id);
              finish({ ...res, hedged: true, attempted: buildAttempted() }, primaryCtl);
            } else {
              engine.recordProviderFailover(primary.id, secondary.id, 'primary failed');
              finish({ ...res, attempted: buildAttempted() }, primaryCtl);
            }
          } else if (primaryDone) {
            finish(null);
          }
        });
      };

      const hedgeTimer = setTimeout(() => startSecondary(false), config.hedgeTimeoutMs);

      void runProviderSlots(
        primary,
        { ...safeParams, signal: primaryCtl.signal },
        config,
        engine,
        false,
        primaryAttempts,
      ).then((res) => {
        primaryDone = true;
        if (settled) return;
        if (res) {
          clearTimeout(hedgeTimer);
          finish({ ...res, attempted: buildAttempted() }, secondaryCtl);
        } else if (secondaryStarted) {
          if (secondaryDone) finish(null);
        } else {
          clearTimeout(hedgeTimer);
          startSecondary(true);
        }
      });
    });

    attempted.push(...primaryAttempts, ...secondaryAttempts);
    if (hedgeResult) {
      recordOutcome(hedgeResult);
      return hedgeResult;
    }
    // Continue through any remaining candidates (index >= 2)
    for (let i = 2; i < candidates.length; i += 1) {
      const spec = candidates[i]!;
      const res = await runProviderSlots(spec, safeParams, config, engine, true, attempted);
      if (res) {
        engine.recordProviderFailover(candidates[i - 1]!.id, spec.id, 'hedge fallback');
        const full = { ...res, attempted };
        recordOutcome(full);
        return full;
      }
    }
    recordOutcome(null);
    return null;
  }

  for (let i = 0; i < candidates.length; i += 1) {
    const spec = candidates[i]!;
    const res = await runProviderSlots(spec, safeParams, config, engine, i > 0, attempted);
    if (res) {
      if (i > 0) {
        const prev = candidates[i - 1]!;
        engine.recordProviderFailover(prev.id, spec.id, 'automatic failover');
      }
      const full = { ...res, attempted };
      recordOutcome(full);
      return full;
    }
  }

  recordOutcome(null);
  return null;
}

export interface AiProviderProbeResult {
  key: string;
  id: string;
  name: string;
  costTier: AiCostTier;
  status: 'ok' | 'rejected' | 'limited' | 'error' | 'unreachable' | 'missing';
  httpStatus: number;
  latencyMs: number;
  message: string;
  checkedAt: string;
  keyCount?: number;
  workingKeys?: number;
}

async function probeKeyAgainstSpec(
  s: AiProviderSpec,
  apiKey: string,
  maxCooldownMs: number,
  fetchFn: typeof fetch = fetch,
): Promise<{
  status: AiProviderProbeResult['status'];
  httpStatus: number;
  latencyMs: number;
  retryAfterMs: number | null;
}> {
  const t0 = Date.now();
  try {
    const response = await fetchFn(s.probeUrl, {
      method: 'GET',
      headers: s.probeHeaders(apiKey),
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Date.now() - t0;
    const retryAfterMs = parseRetryAfterMs(response.headers, Date.now(), maxCooldownMs);
    if (response.ok) return { status: 'ok', httpStatus: response.status, latencyMs, retryAfterMs: null };
    if (response.status === 401 || response.status === 403) {
      return { status: 'rejected', httpStatus: response.status, latencyMs, retryAfterMs };
    }
    if (response.status === 402 || response.status === 429) {
      return { status: 'limited', httpStatus: response.status, latencyMs, retryAfterMs };
    }
    return { status: 'error', httpStatus: response.status, latencyMs, retryAfterMs };
  } catch {
    return { status: 'unreachable', httpStatus: 0, latencyMs: Date.now() - t0, retryAfterMs: null };
  }
}

/** Verify one vault-held provider credential without returning or logging its value. */
export async function probeStoredAiCredential(providerId: string, apiKey: string, fetchFn: typeof fetch = fetch): Promise<{
  status: AiProviderProbeResult['status'];
  httpStatus: number;
  latencyMs: number;
  message: string;
} | null> {
  const spec = AI_PROVIDER_SPECS.find((provider) => provider.id === providerId);
  if (!spec) return null;
  const result = await probeKeyAgainstSpec(spec, apiKey, loadAiRoutingConfig().maxCooldownSec * 1000, fetchFn);
  const message = result.status === 'ok'
    ? `Live key responding (${result.latencyMs} ms).`
    : result.status === 'rejected'
      ? `Provider rejected this key (HTTP ${result.httpStatus}).`
      : result.status === 'limited'
        ? `Key was accepted but is rate-limited or out of credits (HTTP ${result.httpStatus}).`
        : result.status === 'error'
          ? `Provider returned HTTP ${result.httpStatus}.`
          : 'Provider endpoint could not be reached.';
  return { status: result.status, httpStatus: result.httpStatus, latencyMs: result.latencyMs, message };
}

export async function probeSingleAiProvider(providerIdOrKey: string): Promise<AiProviderProbeResult | null> {
  const s = AI_PROVIDER_SPECS.find(
    (p) => p.id === providerIdOrKey || p.envKey === providerIdOrKey,
  );
  if (!s) return null;
  const keys = getProviderKeys(s);
  const checkedAt = new Date().toISOString();
  if (keys.length === 0) {
    return {
      key: s.envKey,
      id: s.id,
      name: s.name,
      costTier: s.costTier,
      status: 'missing',
      httpStatus: 0,
      latencyMs: 0,
      keyCount: 0,
      workingKeys: 0,
      message: `Not configured in AI Studio → Settings → Secrets (${s.envKey})`,
      checkedAt,
    };
  }

  const config = loadAiRoutingConfig();
  const maxCooldownMs = config.maxCooldownSec * 1000;
  const probes = await Promise.all(keys.map((k) => probeKeyAgainstSpec(s, k, maxCooldownMs)));
  // Sync live probe outcomes into failover slot telemetry (never stores raw keys)
  probes.forEach((p, idx) => {
    const fp = fingerprintKey(keys[idx]!);
    if (p.status === 'ok') {
      failoverEngine.recordSuccess(s.id, fp, idx + 1, p.latencyMs, { status: p.httpStatus });
    } else if (p.status === 'limited' || p.status === 'rejected') {
      failoverEngine.recordFailure(s.id, fp, idx + 1, p.httpStatus, config, {
        retryAfterMs: p.retryAfterMs,
        allSlotsExhausted: false,
      });
    }
  });

  const working = probes.filter((p) => p.status === 'ok');
  const limited = probes.filter((p) => p.status === 'limited');
  const rejected = probes.filter((p) => p.status === 'rejected');
  const errors = probes.filter((p) => p.status === 'error');
  const latencyMs = Math.min(...probes.map((p) => p.latencyMs));

  if (keys.length === 1) {
    const single = probes[0]!;
    const msg =
      single.status === 'ok'
        ? `Live key responding (${single.latencyMs} ms)`
        : single.status === 'rejected'
          ? `Key rejected (HTTP ${single.httpStatus}) — rotate in AI Studio → Settings → Secrets`
          : single.status === 'limited'
            ? `Accepted, rate-limited or out of credits (HTTP ${single.httpStatus})`
            : single.status === 'error'
              ? `Provider returned HTTP ${single.httpStatus}`
              : 'Request timed out or endpoint unreachable';
    return {
      key: s.envKey,
      id: s.id,
      name: s.name,
      costTier: s.costTier,
      status: single.status,
      httpStatus: single.httpStatus,
      latencyMs: single.latencyMs,
      keyCount: 1,
      workingKeys: working.length,
      message: msg,
      checkedAt,
    };
  }

  if (working.length > 0) {
    const detailParts: string[] = [];
    if (limited.length > 0) detailParts.push(`${limited.length} rate-limited`);
    if (rejected.length > 0) detailParts.push(`${rejected.length} rejected`);
    const suffix = detailParts.length > 0 ? ` · ${detailParts.join(', ')}` : '';
    return {
      key: s.envKey,
      id: s.id,
      name: s.name,
      costTier: s.costTier,
      status: 'ok',
      httpStatus: working[0]!.httpStatus,
      latencyMs: Math.min(...working.map((p) => p.latencyMs)),
      keyCount: keys.length,
      workingKeys: working.length,
      message: `${working.length}/${keys.length} live keys responding (${Math.min(...working.map((p) => p.latencyMs))} ms)${suffix}`,
      checkedAt,
    };
  }

  if (limited.length > 0) {
    return {
      key: s.envKey,
      id: s.id,
      name: s.name,
      costTier: s.costTier,
      status: 'limited',
      httpStatus: limited[0]!.httpStatus,
      latencyMs,
      keyCount: keys.length,
      workingKeys: 0,
      message: `0/${keys.length} live keys ready (${limited.length} rate-limited, ${rejected.length} rejected)`,
      checkedAt,
    };
  }

  if (rejected.length > 0) {
    return {
      key: s.envKey,
      id: s.id,
      name: s.name,
      costTier: s.costTier,
      status: 'rejected',
      httpStatus: rejected[0]!.httpStatus,
      latencyMs,
      keyCount: keys.length,
      workingKeys: 0,
      message: `${rejected.length}/${keys.length} keys rejected (HTTP ${rejected[0]!.httpStatus}) — rotate in AI Studio → Settings → Secrets`,
      checkedAt,
    };
  }

  if (errors.length > 0) {
    return {
      key: s.envKey,
      id: s.id,
      name: s.name,
      costTier: s.costTier,
      status: 'error',
      httpStatus: errors[0]!.httpStatus,
      latencyMs,
      keyCount: keys.length,
      workingKeys: 0,
      message: `All ${keys.length} keys returned errors (HTTP ${errors[0]!.httpStatus})`,
      checkedAt,
    };
  }

  return {
    key: s.envKey,
    id: s.id,
    name: s.name,
    costTier: s.costTier,
    status: 'unreachable',
    httpStatus: 0,
    latencyMs,
    keyCount: keys.length,
    workingKeys: 0,
    message: `All ${keys.length} key probes timed out or endpoint unreachable`,
    checkedAt,
  };
}

export async function probeAllConfiguredAiProviders() {
  const configuredSpecs = AI_PROVIDER_SPECS.filter((s) => Boolean(getProviderKey(s)));
  const results = (
    await Promise.all(configuredSpecs.map((s) => probeSingleAiProvider(s.id)))
  ).filter((r): r is AiProviderProbeResult => Boolean(r));

  return {
    ok: true,
    testedCount: results.length,
    workingCount: results.filter((r) => r.status === 'ok').length,
    rejectedCount: results.filter((r) => r.status === 'rejected').length,
    results,
    testedAt: new Date().toISOString(),
  };
}
