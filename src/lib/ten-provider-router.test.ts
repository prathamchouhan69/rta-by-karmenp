import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TEN_PROVIDER_SPECS,
  THIRTEEN_PROVIDER_SPECS,
  describeTenProviders,
  describeUnifiedProviders,
  isFailoverStatus,
  loadTenProviderConfigs,
  parseRotatingKeys,
  runTenProviderCompletion,
  runThirteenProviderCompletion,
  TenProviderRouterError,
} from './ten-provider-router.ts';

const BASE_ENV = {
  FLUX_AUTH_SECRET: 'a'.repeat(40),
  FLUX_APPROVAL_SECRET: 'b'.repeat(40),
  FLUX_AUDIT_KEY: 'c'.repeat(40),
};

test('10 providers follow the exact required priority order', () => {
  assert.deepEqual(
    TEN_PROVIDER_SPECS.map((p) => p.id),
    ['openrouter', 'groq', 'gemini', 'cerebras', 'cloudflare', 'nvidia', 'sambanova', 'mistral', 'anthropic', 'bedrock'],
  );
  assert.equal(TEN_PROVIDER_SPECS.find((p) => p.id === 'openrouter')?.defaultModel, 'openrouter/free');
  assert.equal(TEN_PROVIDER_SPECS.find((p) => p.id === 'groq')?.defaultModel, 'openai/gpt-oss-120b');
  assert.equal(TEN_PROVIDER_SPECS.find((p) => p.id === 'gemini')?.defaultModel, 'gemini-2.5-flash');
});

test('multi-key rotation parses comma-separated lists and falls back to singular vars', () => {
  const env = {
    GROQ_API_KEYS: ' key-1 , key-2,key-1 ',
    GROQ_API_KEY: 'key-3',
    OPENROUTER_API_KEY: 'or-key',
  };
  assert.deepEqual(parseRotatingKeys(env, ['GROQ_API_KEYS', 'GROQ_API_KEY']), ['key-1', 'key-2', 'key-3']);
  assert.deepEqual(parseRotatingKeys({}, ['GROQ_API_KEYS', 'GROQ_API_KEY']), []);
  assert.deepEqual(parseRotatingKeys({ GROQ_API_KEY: 'replace-with-key' }, ['GROQ_API_KEY']), []);
});

test('unset optional provider keys are skipped cleanly; Cloudflare/Bedrock require extra vars', () => {
  const configs = loadTenProviderConfigs({
    ...BASE_ENV,
    GROQ_API_KEY: 'gsk-test',
    OPENROUTER_API_KEYS: 'or-1, or-2',
    CLOUDFLARE_API_TOKENS: 'cf-token',
    AWS_ACCESS_KEY_ID: 'AKIAEXAMPLE',
    AWS_SECRET_ACCESS_KEY: 'secret',
    AWS_REGION: 'us-east-1',
  });
  assert.deepEqual(configs.map((c) => c.id), ['openrouter', 'groq', 'bedrock']);
  assert.deepEqual(configs[0]!.keys, ['or-1', 'or-2']);
  assert.equal(configs[2]!.baseUrl, 'https://bedrock-runtime.us-east-1.amazonaws.com');
  assert.deepEqual(loadTenProviderConfigs({ ...BASE_ENV }), []);
});

test('describeTenProviders never exposes secret values', () => {
  const described = describeTenProviders({ ...BASE_ENV, GROQ_API_KEYS: 'super-secret-key-1,super-secret-key-2' });
  const groq = described.find((p) => p.id === 'groq')!;
  assert.equal(groq.configured, true);
  assert.equal(groq.keyCount, 2);
  assert.ok(!JSON.stringify(described).includes('super-secret'));
});

test('isFailoverStatus covers 429, rate-limit bodies, 413 and 5xx', () => {
  for (const status of [429, 413, 500, 502, 503, 529]) assert.equal(isFailoverStatus(status), true);
  assert.equal(isFailoverStatus(400), false);
  assert.equal(isFailoverStatus(400, 'You have exceeded your rate limit'), true);
});

test('runTenProviderCompletion rotates keys and falls over on 429, 413 and 5xx in priority order', async () => {
  const seen: string[] = [];
  const fetchFn: typeof fetch = (async (input, init) => {
    const url = String(input);
    seen.push(url);
    if (url.includes('openrouter.ai')) {
      return new Response(JSON.stringify({ error: 'rate limit' }), { status: 429 });
    }
    if (url.includes('api.groq.com')) {
      const auth = String((init?.headers as Record<string, string>).authorization);
      if (auth === 'Bearer gsk-key-1') return new Response(JSON.stringify({ error: 'payload too large' }), { status: 413 });
      if (auth === 'Bearer gsk-key-2') return new Response('upstream failure', { status: 503 });
      return new Response(JSON.stringify({ choices: [{ message: { content: 'groq answered' } }] }), { status: 200 });
    }
    return new Response('unexpected', { status: 500 });
  }) as typeof fetch;

  const result = await runTenProviderCompletion({
    prompt: 'hello',
    env: {
      ...BASE_ENV,
      OPENROUTER_API_KEY: 'or-key',
      GROQ_API_KEYS: 'gsk-key-1, gsk-key-2, gsk-key-3',
      GEMINI_API_KEY: 'gemini-key',
    },
    fetchFn,
  });
  assert.equal(result.text, 'groq answered');
  assert.equal(result.provider, 'groq');
  assert.equal(result.keyIndex, 2);
  assert.equal(result.fallbackUsed, true);
  assert.deepEqual(result.attempted.map((a) => `${a.provider}:${a.keyIndex}:${a.status}`), [
    'openrouter:0:429',
    'groq:0:413',
    'groq:1:503',
    'groq:2:200',
  ]);
  assert.equal(seen.length, 4);
});

test('runTenProviderCompletion throws a clean error when no providers are configured', async () => {
  await assert.rejects(
    runTenProviderCompletion({ prompt: 'hello', env: { ...BASE_ENV }, fetchFn: (async () => new Response('', { status: 200 })) as typeof fetch }),
    (err: unknown) => err instanceof TenProviderRouterError && err.code === 'NO_PROVIDER',
  );
});

test('THIRTEEN_PROVIDER_SPECS keeps all 10 providers plus Z.ai, Cohere, and OmniRoute in exact priority order', () => {
  assert.deepEqual(
    THIRTEEN_PROVIDER_SPECS.map((p) => p.id),
    [
      'openrouter', 'groq', 'gemini', 'zai', 'cloudflare', 'sambanova',
      'cerebras', 'nvidia', 'cohere', 'mistral', 'anthropic', 'bedrock', 'omniroute',
    ],
  );
  assert.equal(THIRTEEN_PROVIDER_SPECS.find((p) => p.id === 'gemini')?.defaultModel, 'gemini-3.8-flash');
  assert.equal(THIRTEEN_PROVIDER_SPECS.find((p) => p.id === 'zai')?.defaultModel, 'glm-4.7-flash');
  assert.equal(THIRTEEN_PROVIDER_SPECS.find((p) => p.id === 'omniroute')?.defaultModel, 'auto');
});

test('runThirteenProviderCompletion gates trial providers in prod and skips training-risk providers for GST prompts', async () => {
  const env = {
    ...BASE_ENV,
    NODE_ENV: 'production',
    ALLOW_TRIAL_PROVIDERS: 'false',
    GEMINI_API_KEYS: 'gem_k',
    NVIDIA_API_KEYS: 'nv_k',
    COHERE_API_KEYS: 'co_k',
    OMNIROUTE_BASE_URL: 'https://omni.example.org/v1',
    OMNIROUTE_API_KEYS: 'om_k',
    ZAI_API_KEYS: 'zai_k',
  };
  const snap = describeUnifiedProviders(env);
  assert.equal(snap.find((p) => p.id === 'nvidia')?.configured, false);
  assert.equal(snap.find((p) => p.id === 'cohere')?.configured, false);
  assert.equal(snap.find((p) => p.id === 'zai')?.configured, true);

  const hosts: string[] = [];
  const result = await runThirteenProviderCompletion({
    prompt: 'Draft GSTIN 27ABCDE1234F1Z5 summary note',
    env,
    fetchFn: (async (input: string | URL | Request) => {
      hosts.push(new URL(String(input)).host);
      return new Response(
        JSON.stringify({ choices: [{ message: { content: 'Routed safely to Z.ai' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch,
  });
  assert.equal(result.provider, 'zai');
  assert.equal(result.text, 'Routed safely to Z.ai');
  assert.deepEqual(hosts, ['api.z.ai']);
});
