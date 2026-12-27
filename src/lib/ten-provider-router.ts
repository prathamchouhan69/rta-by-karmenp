/**
 * Canonical 10-provider AI routing layer.
 *
 * Providers are tried in the fixed priority order below. Each provider supports
 * comma-separated multi-key rotation (falling back to the singular env var), and
 * a failed key/provider automatically fails over on 429 / rate-limit / 413 / 5xx.
 * Providers without credentials are skipped cleanly so boot never fails because
 * an optional provider key is blank. Keys stay in memory only — never logged.
 */
import { createHash, createHmac } from 'node:crypto';
import { containsSensitiveBusinessData, isTrialProviderAllowed } from './ai-privacy-guard.ts';

export type TenProviderId =
  | 'openrouter'
  | 'groq'
  | 'gemini'
  | 'cerebras'
  | 'cloudflare'
  | 'nvidia'
  | 'sambanova'
  | 'mistral'
  | 'anthropic'
  | 'bedrock';

export type UnifiedProviderId = TenProviderId | 'zai' | 'cohere' | 'omniroute';

export type TenProviderProtocol = 'openai' | 'gemini' | 'anthropic' | 'bedrock';

export interface TenProviderSpec<TId extends string = TenProviderId> {
  readonly id: TId;
  readonly priority: number;
  readonly name: string;
  readonly protocol: TenProviderProtocol;
  readonly baseUrl: string;
  readonly keyEnvVars: readonly string[];
  readonly modelEnvVar: string;
  readonly defaultModel: string;
  readonly requiredEnvVars: readonly string[];
  readonly isTrialOnlyInProd?: boolean;
  readonly mayTrainOnPrompts?: boolean;
}

export const TEN_PROVIDER_SPECS: readonly TenProviderSpec[] = [
  {
    id: 'openrouter',
    priority: 1,
    name: 'OpenRouter',
    protocol: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    keyEnvVars: ['OPENROUTER_API_KEYS', 'OPENROUTER_API_KEY'],
    modelEnvVar: 'OPENROUTER_MODEL',
    defaultModel: 'openrouter/free',
    requiredEnvVars: [],
  },
  {
    id: 'groq',
    priority: 2,
    name: 'Groq',
    protocol: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyEnvVars: ['GROQ_API_KEYS', 'GROQ_API_KEY'],
    modelEnvVar: 'GROQ_MODEL',
    defaultModel: 'openai/gpt-oss-120b',
    requiredEnvVars: [],
  },
  {
    id: 'gemini',
    priority: 3,
    name: 'Google Gemini',
    protocol: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    keyEnvVars: ['GEMINI_API_KEYS', 'GEMINI_API_KEY'],
    modelEnvVar: 'GEMINI_MODEL',
    defaultModel: 'gemini-2.5-flash',
    requiredEnvVars: [],
  },
  {
    id: 'cerebras',
    priority: 4,
    name: 'Cerebras',
    protocol: 'openai',
    baseUrl: 'https://api.cerebras.ai/v1',
    keyEnvVars: ['CEREBRAS_API_KEYS', 'CEREBRAS_API_KEY'],
    modelEnvVar: 'CEREBRAS_MODEL',
    defaultModel: 'gpt-oss-120b',
    requiredEnvVars: [],
  },
  {
    id: 'cloudflare',
    priority: 5,
    name: 'Cloudflare Workers AI',
    protocol: 'openai',
    baseUrl: 'https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/ai/v1',
    keyEnvVars: ['CLOUDFLARE_API_TOKENS', 'CLOUDFLARE_API_TOKEN'],
    modelEnvVar: 'CLOUDFLARE_AI_MODEL',
    defaultModel: '@cf/meta/llama-3.1-8b-instruct',
    requiredEnvVars: ['CLOUDFLARE_ACCOUNT_ID'],
  },
  {
    id: 'nvidia',
    priority: 6,
    name: 'NVIDIA NIM',
    protocol: 'openai',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    keyEnvVars: ['NVIDIA_API_KEYS', 'NVIDIA_API_KEY', 'NVIDIA_NIM_API_KEYS', 'NVIDIA_NIM_API_KEY'],
    modelEnvVar: 'NVIDIA_MODEL',
    defaultModel: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    requiredEnvVars: [],
  },
  {
    id: 'sambanova',
    priority: 7,
    name: 'SambaNova Cloud',
    protocol: 'openai',
    baseUrl: 'https://api.sambanova.ai/v1',
    keyEnvVars: ['SAMBANOVA_API_KEYS', 'SAMBANOVA_API_KEY'],
    modelEnvVar: 'SAMBANOVA_MODEL',
    defaultModel: 'Meta-Llama-3.3-70B-Instruct',
    requiredEnvVars: [],
  },
  {
    id: 'mistral',
    priority: 8,
    name: 'Mistral AI',
    protocol: 'openai',
    baseUrl: 'https://api.mistral.ai/v1',
    keyEnvVars: ['MISTRAL_API_KEYS', 'MISTRAL_API_KEY'],
    modelEnvVar: 'MISTRAL_MODEL',
    defaultModel: 'mistral-small-latest',
    requiredEnvVars: [],
  },
  {
    id: 'anthropic',
    priority: 9,
    name: 'Anthropic Claude',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    keyEnvVars: ['ANTHROPIC_API_KEYS', 'ANTHROPIC_API_KEY'],
    modelEnvVar: 'ANTHROPIC_MODEL',
    defaultModel: 'claude-3-5-sonnet-latest',
    requiredEnvVars: [],
  },
  {
    id: 'bedrock',
    priority: 10,
    name: 'Amazon Bedrock',
    protocol: 'bedrock',
    baseUrl: 'https://bedrock-runtime.${AWS_REGION}.amazonaws.com',
    keyEnvVars: ['AWS_SECRET_ACCESS_KEY'],
    modelEnvVar: 'BEDROCK_MODEL',
    defaultModel: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
    requiredEnvVars: ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION'],
  },
];

export const TEN_PROVIDER_ENV_VARS: readonly string[] = Object.freeze(
  [...new Set(TEN_PROVIDER_SPECS.flatMap((p) => [...p.keyEnvVars, ...p.requiredEnvVars, p.modelEnvVar]))].sort(),
);

/**
 * Full 13-provider priority order combining the canonical 10 providers with
 * Z.ai, Cohere, and OmniRoute plus production trial and training-risk guards.
 */
export const THIRTEEN_PROVIDER_SPECS: readonly TenProviderSpec<UnifiedProviderId>[] = [
  { ...TEN_PROVIDER_SPECS[0]!, priority: 1 }, // openrouter
  { ...TEN_PROVIDER_SPECS[1]!, priority: 2 }, // groq
  {
    ...TEN_PROVIDER_SPECS[2]!,
    priority: 3,
    defaultModel: 'gemini-3.8-flash',
    mayTrainOnPrompts: true,
  }, // gemini
  {
    id: 'zai',
    priority: 4,
    name: 'Z.ai',
    protocol: 'openai',
    baseUrl: 'https://api.z.ai/api/paas/v4',
    keyEnvVars: ['ZAI_API_KEYS', 'ZAI_API_KEY'],
    modelEnvVar: 'ZAI_MODEL',
    defaultModel: 'glm-4.7-flash',
    requiredEnvVars: [],
  },
  { ...TEN_PROVIDER_SPECS[4]!, priority: 5 }, // cloudflare
  { ...TEN_PROVIDER_SPECS[6]!, priority: 6 }, // sambanova
  { ...TEN_PROVIDER_SPECS[3]!, priority: 7 }, // cerebras
  {
    ...TEN_PROVIDER_SPECS[5]!,
    priority: 8,
    isTrialOnlyInProd: true,
    mayTrainOnPrompts: true,
  }, // nvidia
  {
    id: 'cohere',
    priority: 9,
    name: 'Cohere (Trial)',
    protocol: 'openai',
    baseUrl: 'https://api.cohere.ai/compatibility/v1',
    keyEnvVars: ['COHERE_API_KEYS', 'COHERE_API_KEY'],
    modelEnvVar: 'COHERE_MODEL',
    defaultModel: 'command-a-03-2025',
    requiredEnvVars: [],
    isTrialOnlyInProd: true,
    mayTrainOnPrompts: true,
  },
  { ...TEN_PROVIDER_SPECS[7]!, priority: 10 }, // mistral
  { ...TEN_PROVIDER_SPECS[8]!, priority: 11 }, // anthropic
  { ...TEN_PROVIDER_SPECS[9]!, priority: 12 }, // bedrock
  {
    id: 'omniroute',
    priority: 13,
    name: 'OmniRoute Gateway',
    protocol: 'openai',
    baseUrl: '${OMNIROUTE_BASE_URL}',
    keyEnvVars: ['OMNIROUTE_API_KEYS', 'OMNIROUTE_API_KEY'],
    modelEnvVar: 'OMNIROUTE_MODEL',
    defaultModel: 'auto',
    requiredEnvVars: ['OMNIROUTE_BASE_URL'],
    mayTrainOnPrompts: true,
  },
];

export const THIRTEEN_PROVIDER_PRIORITY: readonly UnifiedProviderId[] = Object.freeze(
  THIRTEEN_PROVIDER_SPECS.map((p) => p.id),
);

export const THIRTEEN_PROVIDER_ENV_VARS: readonly string[] = Object.freeze(
  [...new Set(THIRTEEN_PROVIDER_SPECS.flatMap((p) => [...p.keyEnvVars, ...p.requiredEnvVars, p.modelEnvVar]))].sort(),
);

export interface TenProviderConfig {
  readonly id: TenProviderId;
  readonly priority: number;
  readonly name: string;
  readonly protocol: TenProviderProtocol;
  readonly baseUrl: string;
  readonly model: string;
  readonly keys: readonly string[];
  readonly accessKeyId?: string;
  readonly region?: string;
}

export interface TenProviderDescriptor {
  readonly id: TenProviderId;
  readonly priority: number;
  readonly name: string;
  readonly model: string;
  readonly baseUrl: string;
  readonly keyCount: number;
  readonly configured: boolean;
}

export interface TenProviderAttempt {
  readonly provider: TenProviderId;
  readonly model: string;
  readonly keyIndex: number;
  readonly ok: boolean;
  readonly status?: number;
  readonly reason?: string;
}

export interface TenProviderCompletionResult {
  readonly text: string;
  readonly provider: TenProviderId;
  readonly model: string;
  readonly keyIndex: number;
  readonly fallbackUsed: boolean;
  readonly attempted: readonly TenProviderAttempt[];
}

export class TenProviderRouterError extends Error {
  readonly code: string;
  readonly status: number;
  readonly attempted: readonly TenProviderAttempt[];

  constructor(code: string, message: string, attempted: readonly TenProviderAttempt[] = []) {
    super(message);
    this.name = 'TenProviderRouterError';
    this.code = code;
    this.status = code === 'NO_PROVIDER' ? 503 : 502;
    this.attempted = attempted;
  }
}

export function isPlaceholderEnvValue(raw: string | undefined, envKey = ''): boolean {
  const value = String(raw ?? '').trim();
  return !value || value.startsWith('replace-') || (envKey ? value === `MY_${envKey}` || value.startsWith(`MY_${envKey}_`) : false);
}

/** Comma-separated key lists in priority order, deduplicated; singular env vars act as fallback. */
export function parseRotatingKeys(env: Record<string, string | undefined>, envVars: readonly string[]): string[] {
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const envKey of envVars) {
    const raw = env[envKey];
    if (isPlaceholderEnvValue(raw, envKey)) continue;
    for (const part of String(raw).split(/[,\r\n]+/)) {
      const key = part.trim();
      if (!key || isPlaceholderEnvValue(key, envKey) || seen.has(key)) continue;
      seen.add(key);
      keys.push(key);
    }
  }
  return keys;
}

function resolveProviderConfigs<TId extends string>(
  specs: readonly TenProviderSpec<TId>[],
  env: Record<string, string | undefined>,
  options?: { enforceGuards?: boolean; sensitiveData?: boolean },
): Array<Omit<TenProviderConfig, 'id'> & { id: TId }> {
  const allowTrial = !options?.enforceGuards || isTrialProviderAllowed(env);
  const sensitive = Boolean(options?.sensitiveData);
  const configs: Array<Omit<TenProviderConfig, 'id'> & { id: TId }> = [];
  for (const spec of specs) {
    if (options?.enforceGuards && spec.isTrialOnlyInProd && !allowTrial) continue;
    if (options?.enforceGuards && sensitive && spec.mayTrainOnPrompts) continue;
    if (spec.requiredEnvVars.some((k) => isPlaceholderEnvValue(env[k], k))) continue;
    const keys = parseRotatingKeys(env, spec.keyEnvVars);
    if (keys.length === 0 && spec.protocol !== 'bedrock') continue;
    const model = String(env[spec.modelEnvVar] ?? '').trim() || spec.defaultModel;
    const rawBase = spec.baseUrl.replace(/\$\{([A-Z0-9_]+)\}/g, (_, name: string) => String(env[name] ?? '').trim());
    const baseUrl = rawBase.replace(/\/+$/, '');
    if (!baseUrl || baseUrl.includes('${')) continue;
    if (spec.requiredEnvVars.includes('OMNIROUTE_BASE_URL')) {
      try {
        const parsed = new URL(baseUrl);
        const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
        if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) continue;
      } catch {
        continue;
      }
    }
    const accessKeyId = spec.protocol === 'bedrock' ? String(env.AWS_ACCESS_KEY_ID ?? '').trim() : undefined;
    const region = spec.protocol === 'bedrock' ? String(env.AWS_REGION ?? '').trim() : undefined;
    configs.push({
      id: spec.id,
      priority: spec.priority,
      name: spec.name,
      protocol: spec.protocol,
      baseUrl,
      model,
      keys,
      ...(accessKeyId !== undefined ? { accessKeyId } : {}),
      ...(region !== undefined ? { region } : {}),
    });
  }
  return configs;
}

export function loadTenProviderConfigs(env: Record<string, string | undefined> = process.env): TenProviderConfig[] {
  return resolveProviderConfigs(TEN_PROVIDER_SPECS, env);
}

export function loadUnifiedProviderConfigs(
  env: Record<string, string | undefined> = process.env,
  options?: { sensitiveData?: boolean },
): Array<Omit<TenProviderConfig, 'id'> & { id: UnifiedProviderId }> {
  return resolveProviderConfigs(THIRTEEN_PROVIDER_SPECS, env, {
    enforceGuards: true,
    ...(options?.sensitiveData !== undefined ? { sensitiveData: options.sensitiveData } : {}),
  });
}

/** Safe, secret-free snapshot of the configured 10-provider pool. */
export function describeTenProviders(env: Record<string, string | undefined> = process.env): TenProviderDescriptor[] {
  const byId = new Map(loadTenProviderConfigs(env).map((c) => [c.id, c]));
  return TEN_PROVIDER_SPECS.map((spec) => {
    const config = byId.get(spec.id);
    return {
      id: spec.id,
      priority: spec.priority,
      name: spec.name,
      model: config?.model ?? spec.defaultModel,
      baseUrl: config?.baseUrl ?? '',
      keyCount: config?.keys.length ?? 0,
      configured: Boolean(config),
    };
  });
}

/** Safe, secret-free snapshot of the unified 13-provider pool. */
export function describeUnifiedProviders(
  env: Record<string, string | undefined> = process.env,
): Array<Omit<TenProviderDescriptor, 'id'> & { id: UnifiedProviderId; isTrialOnlyInProd: boolean; mayTrainOnPrompts: boolean }> {
  const allowTrial = isTrialProviderAllowed(env);
  const byId = new Map(resolveProviderConfigs(THIRTEEN_PROVIDER_SPECS, env).map((c) => [c.id, c]));
  return THIRTEEN_PROVIDER_SPECS.map((spec) => {
    const config = byId.get(spec.id);
    const trialBlocked = Boolean(spec.isTrialOnlyInProd && !allowTrial);
    return {
      id: spec.id,
      priority: spec.priority,
      name: spec.name,
      model: config?.model ?? spec.defaultModel,
      baseUrl: config?.baseUrl ?? '',
      keyCount: config?.keys.length ?? 0,
      configured: Boolean(config) && !trialBlocked,
      isTrialOnlyInProd: Boolean(spec.isTrialOnlyInProd),
      mayTrainOnPrompts: Boolean(spec.mayTrainOnPrompts),
    };
  });
}

/** Automatic failover status: 429/rate-limit, 413 payload-too-large, or any 5xx. */
export function isFailoverStatus(status: number, bodyText = ''): boolean {
  if (status === 429 || status === 413 || status >= 500) return true;
  return /(rate[_\s-]?limit|too many requests|payload too large|request entity too large|quota|overloaded|server error)/i.test(
    bodyText.slice(0, 2048),
  );
}

export interface TenProviderCompletionOptions {
  messages?: ReadonlyArray<{ role: string; content: string }>;
  prompt?: string;
  maxTokens?: number;
  temperature?: number;
  env?: Record<string, string | undefined>;
  fetchFn?: typeof fetch;
  signal?: AbortSignal;
}

async function readFailure(response: Response): Promise<{ status: number; body: string }> {
  const body = await response.text().catch(() => '');
  return { status: response.status, body: body.slice(0, 2048) };
}

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as JsonRecord) : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function extractOpenAiText(parsed: unknown): string {
  const choice = asRecord(asArray(asRecord(parsed).choices)[0]);
  const message = asRecord(choice.message);
  return String(message.content ?? choice.text ?? '').trim();
}

function extractGeminiText(parsed: unknown): string {
  const candidate = asRecord(asArray(asRecord(parsed).candidates)[0]);
  const content = asRecord(candidate.content);
  return asArray(content.parts).map((part) => String(asRecord(part).text ?? '')).join('').trim();
}

function extractAnthropicText(parsed: unknown): string {
  return asArray(asRecord(parsed).content).map((block) => String(asRecord(block).text ?? '')).join('').trim();
}

function extractBedrockText(parsed: unknown): string {
  const response = asRecord(parsed);
  if (Array.isArray(response.content)) return extractAnthropicText(response);
  const output = asRecord(response.output);
  const message = asRecord(output.message);
  const firstBlock = asRecord(asArray(message.content)[0]);
  return String(firstBlock.text ?? response.generation ?? response.completion ?? '').trim();
}

function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data: string): string {
  return createHash('sha256').update(data, 'utf8').digest('hex');
}

function awsSigV4Headers(options: {
  method: string;
  url: URL;
  body: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  service: string;
  now: Date;
}): Record<string, string> {
  const { method, url, body, accessKeyId, secretAccessKey, region, service, now } = options;
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body);
  const headers: Record<string, string> = {
    host: url.host,
    'x-amz-date': amzDate,
    'x-amz-content-sha256': payloadHash,
  };
  const canonicalHeaders = Object.keys(headers).sort().map((k) => `${k}:${headers[k]!.trim()}\n`).join('');
  const signedHeaders = Object.keys(headers).sort().join(';');
  const canonicalRequest = [method, url.pathname, url.search, canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  return headers;
}

async function callProvider(
  config: TenProviderConfig,
  key: string,
  messages: Array<{ role: string; content: string }>,
  options: TenProviderCompletionOptions,
  fetchFn: typeof fetch,
): Promise<{ text: string; status: number }> {
  const maxTokens = options.maxTokens ?? 1024;
  const temperature = options.temperature ?? 0.2;

  if (config.protocol === 'gemini') {
    const url = new URL(`${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent`);
    url.searchParams.set('key', key);
    const body = JSON.stringify({
      contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      generationConfig: { maxOutputTokens: maxTokens, temperature },
    });
    const res = await fetchFn(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: options.signal ?? null });
    if (!res.ok) {
      const failure = await readFailure(res);
      return { text: '', status: failure.status };
    }
    const parsed: unknown = await res.json();
    return { text: extractGeminiText(parsed), status: res.status };
  }

  if (config.protocol === 'anthropic') {
    const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n');
    const chatMessages = messages.filter((m) => m.role !== 'system');
    const body = JSON.stringify({ model: config.model, max_tokens: maxTokens, temperature, ...(system ? { system } : {}), messages: chatMessages });
    const res = await fetchFn(`${config.baseUrl}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body,
      signal: options.signal ?? null,
    });
    if (!res.ok) {
      const failure = await readFailure(res);
      return { text: '', status: failure.status };
    }
    const parsed: unknown = await res.json();
    return { text: extractAnthropicText(parsed), status: res.status };
  }

  if (config.protocol === 'bedrock') {
    const url = new URL(`${config.baseUrl}/model/${encodeURIComponent(config.model)}/invoke`);
    const body = JSON.stringify({
      anthropic_version: 'bedrock-2023-05-31',
      max_tokens: maxTokens,
      temperature,
      messages: messages.filter((m) => m.role !== 'system'),
    });
    const now = new Date();
    const headers = awsSigV4Headers({
      method: 'POST',
      url,
      body,
      accessKeyId: config.accessKeyId ?? '',
      secretAccessKey: key,
      region: config.region ?? '',
      service: 'bedrock',
      now,
    });
    headers['content-type'] = 'application/json';
    const res = await fetchFn(url, { method: 'POST', headers, body, signal: options.signal ?? null });
    if (!res.ok) {
      const failure = await readFailure(res);
      return { text: '', status: failure.status };
    }
    const parsed: unknown = await res.json();
    return { text: extractBedrockText(parsed), status: res.status };
  }

  const body = JSON.stringify({ model: config.model, messages, max_tokens: maxTokens, temperature });
  const headers: Record<string, string> = { 'content-type': 'application/json', authorization: `Bearer ${key}` };
  if (config.id === 'openrouter') {
    headers['HTTP-Referer'] = 'https://karm-os.onrender.com';
    headers['X-Title'] = 'KARM OS';
  }
  const res = await fetchFn(`${config.baseUrl}/chat/completions`, { method: 'POST', headers, body, signal: options.signal ?? null });
  if (!res.ok) {
    const failure = await readFailure(res);
    return { text: '', status: failure.status };
  }
  const parsed: unknown = await res.json();
  return { text: extractOpenAiText(parsed), status: res.status };
}

export interface UnifiedPoolCompletionResult<TId extends string = UnifiedProviderId> {
  readonly text: string;
  readonly provider: TId;
  readonly providerName: string;
  readonly model: string;
  readonly keyIndex: number;
  readonly fallbackUsed: boolean;
  readonly attempted: ReadonlyArray<Omit<TenProviderAttempt, 'provider'> & { provider: TId }>;
}

async function runPoolCompletion<TId extends string>(
  configs: ReadonlyArray<Omit<TenProviderConfig, 'id'> & { id: TId }>,
  messages: Array<{ role: string; content: string }>,
  options: TenProviderCompletionOptions,
  fetchFn: typeof fetch,
): Promise<UnifiedPoolCompletionResult<TId>> {
  if (configs.length === 0) {
    throw new TenProviderRouterError('NO_PROVIDER', 'No AI provider credentials are configured.');
  }
  const attempted: Array<Omit<TenProviderAttempt, 'provider'> & { provider: TId }> = [];
  for (const config of configs) {
    const keys = config.protocol === 'bedrock' ? [config.keys[0] ?? ''] : config.keys;
    for (let keyIndex = 0; keyIndex < keys.length; keyIndex++) {
      try {
        const result = await callProvider(
          config as TenProviderConfig,
          keys[keyIndex]!,
          messages,
          options,
          fetchFn,
        );
        if (result.text) {
          return {
            text: result.text,
            provider: config.id,
            providerName: config.name,
            model: config.model,
            keyIndex,
            fallbackUsed: attempted.length > 0,
            attempted: [
              ...attempted,
              { provider: config.id, model: config.model, keyIndex, ok: true, status: result.status },
            ],
          };
        }
        attempted.push({
          provider: config.id,
          model: config.model,
          keyIndex,
          ok: false,
          status: result.status,
          reason: 'Empty response',
        });
      } catch (error) {
        const reason = error instanceof Error ? error.message.slice(0, 200) : 'Unknown transport error';
        attempted.push({ provider: config.id, model: config.model, keyIndex, ok: false, reason });
      }
    }
  }
  throw new TenProviderRouterError(
    'ALL_FAILED',
    'Every configured AI provider failed.',
    attempted as TenProviderAttempt[],
  );
}

/**
 * Executes one chat completion across the canonical 10-provider pool.
 * Keys rotate on 429/rate-limit, 413, 401/403, and 5xx; then falls through in priority order.
 */
export async function runTenProviderCompletion(
  options: TenProviderCompletionOptions,
): Promise<TenProviderCompletionResult> {
  const env = options.env ?? process.env;
  const fetchFn = options.fetchFn ?? fetch;
  const messages = options.messages?.length
    ? options.messages.map((m) => ({ role: m.role, content: m.content }))
    : [{ role: 'user', content: options.prompt ?? '' }];
  const configs = loadTenProviderConfigs(env);
  const res = await runPoolCompletion(configs, messages, options, fetchFn);
  return {
    text: res.text,
    provider: res.provider,
    model: res.model,
    keyIndex: res.keyIndex,
    fallbackUsed: res.fallbackUsed,
    attempted: res.attempted,
  };
}

/**
 * Executes one chat completion across the unified 13-provider pool (canonical 10 + Z.ai,
 * Cohere, and OmniRoute), enforcing ALLOW_TRIAL_PROVIDERS in production and skipping
 * training-risk providers when prompts contain sensitive customer/GST/financial data.
 */
export async function runThirteenProviderCompletion(
  options: TenProviderCompletionOptions & { sensitiveData?: boolean },
): Promise<UnifiedPoolCompletionResult<UnifiedProviderId>> {
  const env = options.env ?? process.env;
  const fetchFn = options.fetchFn ?? fetch;
  const messages = options.messages?.length
    ? options.messages.map((m) => ({ role: m.role, content: m.content }))
    : [{ role: 'user', content: options.prompt ?? '' }];
  const combinedText = messages.map((m) => m.content).join('\n');
  const sensitiveData = options.sensitiveData ?? containsSensitiveBusinessData(combinedText);
  const configs = loadUnifiedProviderConfigs(env, { sensitiveData });
  return runPoolCompletion(configs, messages, options, fetchFn);
}
