import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AI_PROVIDER_SPECS,
  extractJsonObjectFromText,
  getProviderKey,
  getProviderKeys,
  isPlaceholderEnvValue,
  rankProvidersForCall,
  runUnifiedAiCompletion,
} from './ai-router.ts';

function withEnv(vars: Record<string, string | undefined>, fn: () => void | Promise<void>) {
  const prev: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(vars)) {
    prev[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  const restore = () => {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };
  try {
    const out = fn();
    if (out && typeof (out as Promise<void>).finally === 'function') {
      return (out as Promise<void>).finally(restore);
    }
    restore();
    return undefined;
  } catch (err) {
    restore();
    throw err;
  }
}

test('rankProvidersForCall respects preferFreeFirst and disabledProviders', () => {
  withEnv({ GROQ_API_KEY: 'test-groq-key', OPENAI_API_KEY: 'test-openai-key' }, () => {
    const ranked = rankProvidersForCall({
      configuredOnly: true,
      config: {
        priorityOrder: ['openai', 'groq'],
        disabledProviders: [],
        preferFreeFirst: true,
        updatedAt: new Date().toISOString(),
      },
    });
    assert.equal(ranked[0]?.id, 'groq');
    assert.equal(ranked[1]?.id, 'openai');

    const withDisabled = rankProvidersForCall({
      configuredOnly: true,
      config: {
        priorityOrder: ['openai', 'groq'],
        disabledProviders: ['groq'],
        preferFreeFirst: true,
        updatedAt: new Date().toISOString(),
      },
    });
    assert.equal(withDisabled.length, 1);
    assert.equal(withDisabled[0]?.id, 'openai');
  });
});

test('isPlaceholderEnvValue rejects empty, replace-*, and MY_<KEY> placeholders', () => {
  assert.equal(isPlaceholderEnvValue(undefined, 'GEMINI_API_KEY'), true);
  assert.equal(isPlaceholderEnvValue('   ', 'GEMINI_API_KEY'), true);
  assert.equal(isPlaceholderEnvValue('replace-with-key', 'GEMINI_API_KEY'), true);
  assert.equal(isPlaceholderEnvValue('MY_GEMINI_API_KEY', 'GEMINI_API_KEY'), true);
  assert.equal(isPlaceholderEnvValue('MY_GEMINI_API_KEY_2', 'GEMINI_API_KEY'), true);
  assert.equal(isPlaceholderEnvValue('fake-test-value-123', 'GEMINI_API_KEY'), false);
});

test('getProviderKeys collects numbered slots and comma-separated list while deduplicating and ignoring placeholders', () => {
  const geminiSpec = AI_PROVIDER_SPECS.find((p) => p.id === 'gemini')!;
  withEnv(
    {
      GEMINI_API_KEY: 'MY_GEMINI_API_KEY',
      GEMINI_API_KEY_2: 'test-slot-2',
      GEMINI_API_KEY_3: 'replace-me',
      GEMINI_API_KEY_4: 'test-slot-4',
      GEMINI_API_KEYS: 'test-slot-2, test-slot-5 , MY_GEMINI_API_KEY',
      GOOGLE_AI_API_KEY: 'test-slot-4',
    },
    () => {
      const keys = getProviderKeys(geminiSpec);
      assert.deepEqual(keys, ['test-slot-2', 'test-slot-4', 'test-slot-5']);
      assert.equal(getProviderKey(geminiSpec), 'test-slot-2');
    },
  );
});

test('runUnifiedAiCompletion rotates across Gemini key slots on HTTP 429/403', async () => {
  const originalFetch = globalThis.fetch;
  const seenKeyHeaders: string[] = [];
  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    const headers = init?.headers as Record<string, string> | undefined;
    const keyHeader = headers?.['x-goog-api-key'] ?? '';
    seenKeyHeaders.push(keyHeader);
    if (keyHeader === 'fake-key-1') {
      return new Response('{}', { status: 429 });
    }
    if (keyHeader === 'fake-key-2') {
      return new Response('{}', { status: 403 });
    }
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: 'Rotated OK' }] } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    await withEnv(
      {
        GEMINI_API_KEY: 'fake-key-1',
        GEMINI_API_KEY_2: 'fake-key-2',
        GEMINI_API_KEY_3: 'fake-key-3',
        GEMINI_API_KEY_4: undefined,
        GEMINI_API_KEYS: undefined,
        GOOGLE_AI_API_KEY: undefined,
      },
      async () => {
        const result = await runUnifiedAiCompletion({
          prompt: 'hello',
          preferredProvider: 'gemini',
          maxAttempts: 1,
        });
        assert.ok(result);
        assert.equal(result.provider, 'gemini');
        assert.equal(result.text, 'Rotated OK');
        assert.equal(result.fallbackUsed, true);
        assert.deepEqual(seenKeyHeaders, ['fake-key-1', 'fake-key-2', 'fake-key-3']);
        assert.deepEqual(result.attempted, [
          { provider: 'gemini', ok: false, status: 429, reason: 'HTTP 429', keySlot: 1 },
          { provider: 'gemini', ok: false, status: 403, reason: 'HTTP 403', keySlot: 2 },
          { provider: 'gemini', ok: true, keySlot: 3 },
        ]);
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('extractJsonObjectFromText handles markdown fences and surrounding prose', () => {
  const fenced = '```json\n{"answer":"All good","confidenceScore":88}\n```';
  const parsed = extractJsonObjectFromText(fenced);
  assert.equal(parsed?.answer, 'All good');
  assert.equal(parsed?.confidenceScore, 88);

  const embedded = 'Here is the summary:\n{"narrative":"Steady growth","keyDrivers":["Pipeline"]}\nThanks!';
  const parsed2 = extractJsonObjectFromText(embedded);
  assert.equal(parsed2?.narrative, 'Steady growth');
  assert.equal(extractJsonObjectFromText('not json at all'), null);
});
