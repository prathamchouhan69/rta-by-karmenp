import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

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

export interface AiRoutingConfig {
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
  attempted: Array<{ provider: string; ok: boolean; status?: number; reason?: string }>;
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

export function getProviderKey(spec: AiProviderSpec): string | null {
  const raw = process.env[spec.envKey]?.trim();
  if (!raw || raw.startsWith('replace-') || raw === `MY_${spec.envKey}`) return null;
  return raw;
}

export function loadAiRoutingConfig(): AiRoutingConfig {
  const fallback: AiRoutingConfig = {
    priorityOrder: [...DEFAULT_ORDER],
    disabledProviders: [],
    preferFreeFirst: true,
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
    return {
      priorityOrder: mergedOrder,
      disabledProviders,
      preferFreeFirst: typeof raw.preferFreeFirst === 'boolean' ? raw.preferFreeFirst : true,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : fallback.updatedAt,
    };
  } catch {
    return fallback;
  }
}

export function saveAiRoutingConfig(patch: Partial<Pick<AiRoutingConfig, 'priorityOrder' | 'disabledProviders' | 'preferFreeFirst'>>): AiRoutingConfig {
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
  const next: AiRoutingConfig = {
    priorityOrder,
    disabledProviders,
    preferFreeFirst: typeof patch.preferFreeFirst === 'boolean' ? patch.preferFreeFirst : current.preferFreeFirst,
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
  return ranked.filter((p) => {
    if (disabled.has(p.id)) return false;
    if (options?.configuredOnly !== false && !getProviderKey(p)) return false;
    return true;
  });
}

export function getPublicRoutingSnapshot() {
  const config = loadAiRoutingConfig();
  const disabled = new Set(config.disabledProviders);
  const byId = new Map(AI_PROVIDER_SPECS.map((p) => [p.id, p]));
  const providers = config.priorityOrder
    .map((id) => byId.get(id))
    .filter((p): p is AiProviderSpec => Boolean(p))
    .map((p, idx) => ({
      id: p.id,
      name: p.name,
      envKey: p.envKey,
      configured: Boolean(getProviderKey(p)),
      enabled: !disabled.has(p.id),
      priorityRank: idx + 1,
      costTier: p.costTier,
      strengths: p.strengths,
      defaultModel: p.defaultModel,
      consoleUrl: p.consoleUrl,
    }));

  return {
    ok: true,
    preferFreeFirst: config.preferFreeFirst,
    updatedAt: config.updatedAt,
    configuredCount: providers.filter((p) => p.configured).length,
    enabledLiveCount: providers.filter((p) => p.configured && p.enabled).length,
    providers,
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

async function callSingleProvider(
  spec: AiProviderSpec,
  apiKey: string,
  params: { system?: string | undefined; prompt: string; json?: boolean; maxTokens?: number; temperature?: number; timeoutMs?: number },
): Promise<{ ok: true; text: string; model: string } | { ok: false; status: number; reason: string }> {
  const timeoutMs = params.timeoutMs ?? 12_000;
  const maxTokens = params.maxTokens ?? 1000;
  const temperature = params.temperature ?? 0.2;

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
        return { ok: false, status: res.status, reason: `HTTP ${res.status}` };
      }
      const data = (await res.json().catch(() => ({}))) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text) return { ok: false, status: 502, reason: 'Empty response' };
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
      if (!res.ok) return { ok: false, status: res.status, reason: `HTTP ${res.status}` };
      const data = (await res.json().catch(() => ({}))) as {
        model?: string;
        content?: Array<{ text?: string }>;
      };
      const text = data.content?.[0]?.text?.trim();
      if (!text) return { ok: false, status: 502, reason: 'Empty response' };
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
    if (!res.ok) return { ok: false, status: res.status, reason: `HTTP ${res.status}` };
    const data = (await res.json().catch(() => ({}))) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) return { ok: false, status: 502, reason: 'Empty response' };
    return { ok: true, text, model: spec.defaultModel };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      reason: err instanceof Error ? err.name || 'Network error' : 'Network error',
    };
  }
}

export async function runUnifiedAiCompletion(params: {
  system?: string | undefined;
  prompt: string;
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
  preferredProvider?: string | undefined;
  maxAttempts?: number;
}): Promise<AiCompletionResult | null> {
  const candidates = rankProvidersForCall({
    preferredProvider: params.preferredProvider,
    configuredOnly: true,
  }).slice(0, params.maxAttempts ?? 6);

  const attempted: AiCompletionResult['attempted'] = [];

  for (let i = 0; i < candidates.length; i += 1) {
    const spec = candidates[i]!;
    const key = getProviderKey(spec);
    if (!key) continue;
    const t0 = Date.now();
    const res = await callSingleProvider(spec, key, params);
    if (res.ok) {
      attempted.push({ provider: spec.id, ok: true });
      return {
        text: res.text,
        provider: spec.id,
        providerName: spec.name,
        model: res.model,
        latencyMs: Date.now() - t0,
        fallbackUsed: i > 0,
        attempted,
      };
    }
    attempted.push({ provider: spec.id, ok: false, status: res.status, reason: res.reason });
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
}

export async function probeSingleAiProvider(providerIdOrKey: string): Promise<AiProviderProbeResult | null> {
  const s = AI_PROVIDER_SPECS.find(
    (p) => p.id === providerIdOrKey || p.envKey === providerIdOrKey,
  );
  if (!s) return null;
  const val = getProviderKey(s);
  const checkedAt = new Date().toISOString();
  if (!val) {
    return {
      key: s.envKey,
      id: s.id,
      name: s.name,
      costTier: s.costTier,
      status: 'missing',
      httpStatus: 0,
      latencyMs: 0,
      message: `Not configured in AI Studio → Settings → Secrets (${s.envKey})`,
      checkedAt,
    };
  }
  const t0 = Date.now();
  try {
    const response = await fetch(s.probeUrl, {
      method: 'GET',
      headers: s.probeHeaders(val),
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Date.now() - t0;
    if (response.ok) {
      return {
        key: s.envKey,
        id: s.id,
        name: s.name,
        costTier: s.costTier,
        status: 'ok',
        httpStatus: response.status,
        latencyMs,
        message: `Live key responding (${latencyMs} ms)`,
        checkedAt,
      };
    }
    if (response.status === 401 || response.status === 403) {
      return {
        key: s.envKey,
        id: s.id,
        name: s.name,
        costTier: s.costTier,
        status: 'rejected',
        httpStatus: response.status,
        latencyMs,
        message: `Key rejected (HTTP ${response.status}) — rotate in AI Studio → Settings → Secrets`,
        checkedAt,
      };
    }
    if (response.status === 402 || response.status === 429) {
      return {
        key: s.envKey,
        id: s.id,
        name: s.name,
        costTier: s.costTier,
        status: 'limited',
        httpStatus: response.status,
        latencyMs,
        message: `Accepted, rate-limited or out of credits (HTTP ${response.status})`,
        checkedAt,
      };
    }
    return {
      key: s.envKey,
      id: s.id,
      name: s.name,
      costTier: s.costTier,
      status: 'error',
      httpStatus: response.status,
      latencyMs,
      message: `Provider returned HTTP ${response.status}`,
      checkedAt,
    };
  } catch {
    return {
      key: s.envKey,
      id: s.id,
      name: s.name,
      costTier: s.costTier,
      status: 'unreachable',
      httpStatus: 0,
      latencyMs: Date.now() - t0,
      message: 'Request timed out or endpoint unreachable',
      checkedAt,
    };
  }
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
