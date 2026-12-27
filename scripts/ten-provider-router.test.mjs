import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEN_PROVIDER_SPECS,
  describeTenProviders,
  isFailoverStatus,
  isPlaceholderEnvValue,
  loadTenProviderConfigs,
  parseRotatingKeys,
} from '../src/lib/ten-provider-router.ts';

test('canonical router declares 10 providers in strict priority order with HTTPS endpoints', () => {
  assert.equal(TEN_PROVIDER_SPECS.length, 10);
  assert.deepEqual(
    TEN_PROVIDER_SPECS.map((s) => s.id),
    ['openrouter', 'groq', 'gemini', 'cerebras', 'cloudflare', 'nvidia', 'sambanova', 'mistral', 'anthropic', 'bedrock'],
  );
  assert.deepEqual(TEN_PROVIDER_SPECS.map((s) => s.priority), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (const spec of TEN_PROVIDER_SPECS) {
    assert.ok(spec.baseUrl.startsWith('https://'), `${spec.id} must use HTTPS`);
  }
  assert.equal(TEN_PROVIDER_SPECS.find((s) => s.id === 'gemini')?.defaultModel, 'gemini-2.5-flash');
});

test('empty or placeholder provider keys are skipped cleanly', () => {
  const configs = loadTenProviderConfigs({});
  assert.equal(configs.length, 0);
  assert.equal(describeTenProviders({}).filter((d) => d.configured).length, 0);
  assert.equal(isPlaceholderEnvValue('replace-me'), true);
  assert.equal(isPlaceholderEnvValue('MY_GEMINI_API_KEY', 'GEMINI_API_KEY'), true);
  assert.equal(isPlaceholderEnvValue('real-looking-value'), false);
});

test('multi-key rotation deduplicates keys and falls back to singular env vars', () => {
  const keys = parseRotatingKeys(
    {
      GROQ_API_KEYS: 'k1, k2, , replace-me, k1',
      GROQ_API_KEY: 'k2, k3',
    },
    ['GROQ_API_KEYS', 'GROQ_API_KEY'],
  );
  assert.deepEqual(keys, ['k1', 'k2', 'k3']);
});

test('configured providers rotate keys and descriptors never expose key material', () => {
  const env = {
    GEMINI_API_KEYS: 'secret-gemini-1, secret-gemini-2',
    GROQ_API_KEY: 'secret-groq',
    CLOUDFLARE_API_TOKEN: '',
  };
  const configs = loadTenProviderConfigs(env);
  assert.deepEqual(configs.map((c) => c.id), ['groq', 'gemini']);
  assert.deepEqual(configs.find((c) => c.id === 'gemini')?.keys, ['secret-gemini-1', 'secret-gemini-2']);
  const descriptors = describeTenProviders(env);
  assert.equal(descriptors.length, 10);
  assert.equal(JSON.stringify(descriptors).includes('secret-gemini-1'), false);
  assert.equal(descriptors.find((d) => d.id === 'gemini')?.keyCount, 2);
  assert.equal(descriptors.find((d) => d.id === 'cloudflare')?.configured, false);
});

test('failover triggers on 429, 413, 5xx, and rate-limit/quota bodies only', () => {
  for (const code of [429, 413, 500, 502, 503, 504]) assert.equal(isFailoverStatus(code), true);
  for (const body of ['RATE_LIMIT_EXCEEDED', 'Too Many Requests', 'payload too large', 'quota exceeded']) {
    assert.equal(isFailoverStatus(400, body), true, body);
  }
  for (const code of [200, 400, 401, 403, 404, 422]) assert.equal(isFailoverStatus(code, 'invalid request'), false);
});
