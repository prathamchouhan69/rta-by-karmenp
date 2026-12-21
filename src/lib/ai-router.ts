import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
  type RotationStrategy,
} from './ai-failover.ts';

export type {
  CircuitState,
  FailoverEvent,
  FailoverPolicy,
  KeySlotTelemetry,
  ProviderFailoverSnapshot,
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
  costTier: AiCostTier;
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
    defaultModel: 'llama-3.3-70b-versatile',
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
    defaultModel: 'meta-llama/llama-3.3-70b-instruct:free',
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
    defaultModel: 'meta/llama-3.1-70b-instruct',
    costTier: 'free',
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
    costTier: 'free',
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
    defaultModel: 'sarvam-m',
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

const DEFAULT_ORDER = AI_PROVIDER_SPECS.map((p) => p.id);

export const failoverEngine = new AiFailoverEngine();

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
  engine?: AiFailoverEngine;
  nowMs?: number;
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
  const engine = options?.engine ?? failoverEngine;
  return ranked.filter((p) => {
    if (disabled.has(p.id)) return false;
    if (options?.configuredOnly !== false && !getProviderKey(p)) return false;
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
  return { ok: true, cleared, ...getPublicRoutingSnapshot(engine) };
}

export function clearFailoverEvents(engine: AiFailoverEngine = failoverEngine) {
  engine.clearEvents();
  return { ok: true, events: [] as FailoverEvent[] };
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

type SingleCallResult =
  | { ok: true; text: string; model: string }
  | { ok: false; status: number; reason: string; retryAfterMs: number | null };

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
          signal: AbortSignal.timeout(timeoutMs),
        });
      };

      const initialModel = discoveredModelCache.get(spec.id) || spec.defaultModel;
      let res = await runOpenAi(initialModel);
      let usedModel = initialModel;

      if (res.status === 404 || res.status === 400) {
        discoveredModelCache.delete(spec.id);
        const liveModel = await discoverOpenAiModel(spec, apiKey);
        if (liveModel && liveModel !== initialModel) {
          res = await runOpenAi(liveModel);
          usedModel = liveModel;
        }
      }

      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          reason: `HTTP ${res.status}`,
          retryAfterMs: parseRetryAfterMs(res.headers, Date.now(), maxCooldownMs),
        };
      }
      const data = (await res.json().catch(() => ({}))) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text) return { ok: false, status: 502, reason: 'Empty response', retryAfterMs: null };
      return { ok: true, text, model: data.model || usedModel };
    }

    if (spec.protocol === 'anthropic') {
      const res = await fetch(`${spec.baseUrl}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: spec.defaultModel,
          max_tokens: maxTokens,
          ...(params.system ? { system: params.system } : {}),
          messages: [{ role: 'user', content: params.prompt }],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          reason: `HTTP ${res.status}`,
          retryAfterMs: parseRetryAfterMs(res.headers, Date.now(), maxCooldownMs),
        };
      }
      const data = (await res.json().catch(() => ({}))) as {
        model?: string;
        content?: Array<{ text?: string }>;
      };
      const text = data.content?.[0]?.text?.trim();
      if (!text) return { ok: false, status: 502, reason: 'Empty response', retryAfterMs: null };
      return { ok: true, text, model: data.model || spec.defaultModel };
    }

    // Gemini REST fallback
    const url = `${spec.baseUrl}/models/${spec.defaultModel}:generateContent`;
    const res = await fetch(url, {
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
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        reason: `HTTP ${res.status}`,
        retryAfterMs: parseRetryAfterMs(res.headers, Date.now(), maxCooldownMs),
      };
    }
    const data = (await res.json().catch(() => ({}))) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) return { ok: false, status: 502, reason: 'Empty response', retryAfterMs: null };
    return { ok: true, text, model: spec.defaultModel };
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
  },
  config: AiRoutingConfig,
  engine: AiFailoverEngine,
  isFallbackProvider: boolean,
  attempted: AiCompletionResult['attempted'],
): Promise<Omit<AiCompletionResult, 'attempted'> | null> {
  const keys = getProviderKeys(spec);
  if (keys.length === 0) return null;

  const fingerprints = keys.map(fingerprintKey);
  const slotIndices = engine.selectOrderedSlotIndices(spec.id, fingerprints, config.rotationStrategy, {
    allowStaleFallback: config.allowStaleKeyFallback,
  });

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
    const keyIdx = slotIndices[orderIdx]!;
    const key = keys[keyIdx]!;
    const fp = fingerprints[keyIdx]!;
    const slotNum = keyIdx + 1;
    const t0 = Date.now();
    const res = await callSingleProvider(spec, key, {
      ...params,
      maxCooldownMs: config.maxCooldownSec * 1000,
    });
    const latencyMs = Date.now() - t0;
    const slotMeta = keys.length > 1 ? { keySlot: slotNum } : {};

    if (res.ok) {
      engine.recordSuccess(spec.id, fp, slotNum, latencyMs, {
        wasFallback: isFallbackProvider || orderIdx > 0,
        status: 200,
      });
      attempted.push({ provider: spec.id, ok: true, ...slotMeta });
      return {
        text: res.text,
        provider: spec.id,
        providerName: spec.name,
        model: res.model,
        latencyMs,
        fallbackUsed: isFallbackProvider || orderIdx > 0,
        ...(keys.length > 1 ? { keySlot: slotNum } : {}),
      };
    }

    const nextSlotIdx = slotIndices[orderIdx + 1];
    const nextSlotNum = nextSlotIdx !== undefined ? nextSlotIdx + 1 : undefined;
    const cls = engine.recordFailure(spec.id, fp, slotNum, res.status, config, {
      retryAfterMs: res.retryAfterMs,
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
}): Promise<AiCompletionResult | null> {
  const baseConfig = params.config ?? loadAiRoutingConfig();
  const config: AiRoutingConfig = params.rotationStrategy
    ? { ...baseConfig, rotationStrategy: params.rotationStrategy }
    : baseConfig;
  const engine = params.engine ?? failoverEngine;

  const allCandidates = rankProvidersForCall({
    config,
    preferredProvider: params.preferredProvider,
    configuredOnly: true,
    skipOpenCircuits: false,
    engine,
  });

  const attempted: AiCompletionResult['attempted'] = [];
  const candidates = allCandidates
    .filter((spec) => {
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

  // Optional hedged execution: if primary is slower than hedgeTimeoutMs, launch secondary in parallel
  if (config.hedgeTimeoutMs > 0 && candidates.length >= 2) {
    const primary = candidates[0]!;
    const secondary = candidates[1]!;
    const hedgeResult = await new Promise<AiCompletionResult | null>((resolvePromise) => {
      let settled = false;
      let primaryDone = false;
      let secondaryStarted = false;
      let secondaryDone = false;

      const finish = (val: AiCompletionResult | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(hedgeTimer);
        resolvePromise(val);
      };

      const startSecondary = (asFallback = false) => {
        if (secondaryStarted || settled) return;
        secondaryStarted = true;
        void runProviderSlots(secondary, params, config, engine, true, attempted).then((res) => {
          secondaryDone = true;
          if (res) {
            if (!asFallback && !primaryDone) {
              engine.recordHedgeWinner(secondary.id, res.latencyMs, primary.id);
              finish({ ...res, hedged: true, attempted });
            } else {
              engine.recordProviderFailover(primary.id, secondary.id, 'primary failed');
              finish({ ...res, attempted });
            }
          } else if (primaryDone) {
            finish(null);
          }
        });
      };

      const hedgeTimer = setTimeout(() => startSecondary(false), config.hedgeTimeoutMs);

      void runProviderSlots(primary, params, config, engine, false, attempted).then((res) => {
        primaryDone = true;
        if (res) {
          clearTimeout(hedgeTimer);
          finish({ ...res, attempted });
        } else if (secondaryStarted) {
          if (secondaryDone) finish(null);
        } else {
          // Primary failed before the hedge timer fired — immediately fail over to secondary
          clearTimeout(hedgeTimer);
          startSecondary(true);
        }
      });
    });

    if (hedgeResult) return hedgeResult;
    // Continue through any remaining candidates (index >= 2)
    for (let i = 2; i < candidates.length; i += 1) {
      const spec = candidates[i]!;
      const res = await runProviderSlots(spec, params, config, engine, true, attempted);
      if (res) {
        engine.recordProviderFailover(candidates[i - 1]!.id, spec.id, 'hedge fallback');
        return { ...res, attempted };
      }
    }
    return null;
  }

  for (let i = 0; i < candidates.length; i += 1) {
    const spec = candidates[i]!;
    const res = await runProviderSlots(spec, params, config, engine, i > 0, attempted);
    if (res) {
      if (i > 0) {
        const prev = candidates[i - 1]!;
        engine.recordProviderFailover(prev.id, spec.id, 'automatic failover');
      }
      return { ...res, attempted };
    }
  }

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
): Promise<{
  status: AiProviderProbeResult['status'];
  httpStatus: number;
  latencyMs: number;
  retryAfterMs: number | null;
}> {
  const t0 = Date.now();
  try {
    const response = await fetch(s.probeUrl, {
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
