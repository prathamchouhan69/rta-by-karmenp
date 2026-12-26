import assert from 'node:assert/strict';
import test from 'node:test';
import { AiFailoverEngine } from './ai-failover.ts';
import {
  AI_PROVIDER_SPECS,
  exportFailoverReport,
  extractJsonObjectFromText,
  getProviderKey,
  getProviderKeys,
  isPlaceholderEnvValue,
  probeStoredAiCredential,
  rankProvidersForCall,
  runGeminiWithFailover,
  runUnifiedAiCompletion,
  simulateFailoverScenario,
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

test('vault credential probe verifies configured AI providers without returning the credential', async () => {
  let requestedUrl = '';
  const secret = 'synthetic-test-credential-only';
  const result = await probeStoredAiCredential('groq', secret, (async (input, init) => {
    requestedUrl = String(input);
    assert.equal((init?.headers as Record<string, string>).Authorization, `Bearer ${secret}`);
    return new Response(JSON.stringify({ data: [] }), { status: 200 });
  }) as typeof fetch);
  assert.equal(requestedUrl, 'https://api.groq.com/openai/v1/models');
  assert.equal(result?.status, 'ok');
  assert.equal(result?.httpStatus, 200);
  assert.ok(!JSON.stringify(result).includes(secret));
  assert.equal(await probeStoredAiCredential('unknown-provider', secret), null);
});

test('rankProvidersForCall respects preferFreeFirst, strict $0 free default, and disabledProviders', () => {
  withEnv(
    { GROQ_API_KEY: 'test-groq-key', CEREBRAS_API_KEY: 'test-cerebras-key', OPENAI_API_KEY: 'test-openai-key' },
    () => {
      const strictDefault = rankProvidersForCall({
        configuredOnly: true,
        config: {
          priorityOrder: ['openai', 'cerebras', 'groq'],
          disabledProviders: [],
          preferFreeFirst: true,
          rotationStrategy: 'priority',
          defaultCooldownSec: 60,
          maxCooldownSec: 900,
          circuitBreakerThreshold: 3,
          circuitBreakerOpenSec: 90,
          allowStaleKeyFallback: true,
          hedgeTimeoutMs: 0,
          proactiveRotateThresholdPct: 5,
          updatedAt: new Date().toISOString(),
        },
      });
      assert.deepEqual(
        strictDefault.map((p) => p.id),
        ['groq'],
      );
    },
  );

  withEnv(
    {
      GROQ_API_KEY: 'test-groq-key',
      CEREBRAS_API_KEY: 'test-cerebras-key',
      OPENAI_API_KEY: 'test-openai-key',
      AI_ALLOW_TRIAL_CREDITS: 'true',
    },
    () => {
      const ranked = rankProvidersForCall({
        configuredOnly: true,
        config: {
          priorityOrder: ['openai', 'cerebras', 'groq'],
          disabledProviders: [],
          preferFreeFirst: true,
          rotationStrategy: 'priority',
          defaultCooldownSec: 60,
          maxCooldownSec: 900,
          circuitBreakerThreshold: 3,
          circuitBreakerOpenSec: 90,
          allowStaleKeyFallback: true,
          hedgeTimeoutMs: 0,
          proactiveRotateThresholdPct: 5,
          updatedAt: new Date().toISOString(),
        },
      });
      // Paid provider (openai) stays unconditionally blocked; free (groq) beats trial credits (cerebras).
      assert.deepEqual(
        ranked.map((p) => p.id),
        ['groq', 'cerebras'],
      );

      const withDisabled = rankProvidersForCall({
        configuredOnly: true,
        config: {
          priorityOrder: ['openai', 'cerebras', 'groq'],
          disabledProviders: ['groq'],
          preferFreeFirst: true,
          rotationStrategy: 'priority',
          defaultCooldownSec: 60,
          maxCooldownSec: 900,
          circuitBreakerThreshold: 3,
          circuitBreakerOpenSec: 90,
          allowStaleKeyFallback: true,
          hedgeTimeoutMs: 0,
          proactiveRotateThresholdPct: 5,
          updatedAt: new Date().toISOString(),
        },
      });
      assert.deepEqual(
        withDisabled.map((p) => p.id),
        ['cerebras'],
      );
    },
  );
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

test('runUnifiedAiCompletion rotates across Gemini key slots on HTTP 429/403 and skips cooling slots next call', async () => {
  const originalFetch = globalThis.fetch;
  const seenKeyHeaders: string[] = [];
  const engine = new AiFailoverEngine({ rng: () => 0.5 });

  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    const headers = init?.headers as Record<string, string> | undefined;
    const keyHeader = headers?.['x-goog-api-key'] ?? '';
    seenKeyHeaders.push(keyHeader);
    if (keyHeader === 'fake-key-1') {
      return new Response('{}', { status: 429, headers: { 'Retry-After': '45' } });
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
        AI_ALLOW_KEY_ROTATION: 'true',
      },
      async () => {
        const result = await runUnifiedAiCompletion({
          prompt: 'hello',
          preferredProvider: 'gemini',
          maxAttempts: 1,
          engine,
          useVault: false,
        });
        assert.ok(result);
        assert.equal(result.provider, 'gemini');
        assert.equal(result.text, 'Rotated OK');
        assert.equal(result.fallbackUsed, true);
        assert.equal(result.keySlot, 3);
        assert.deepEqual(seenKeyHeaders, ['fake-key-1', 'fake-key-2', 'fake-key-3']);
        assert.equal(result.attempted[0]?.status, 429);
        assert.equal(result.attempted[0]?.cooldownSec, 45);
        assert.equal(result.attempted[1]?.status, 403);
        assert.equal(result.attempted[2]?.ok, true);

        // Next call skips cooling slot 1 & quarantined slot 2 and goes directly to slot 3
        const second = await runUnifiedAiCompletion({
          prompt: 'hello again',
          preferredProvider: 'gemini',
          maxAttempts: 1,
          engine,
          useVault: false,
        });
        assert.ok(second);
        assert.equal(second.keySlot, 3);
        assert.equal(second.fallbackUsed, false);
        assert.deepEqual(seenKeyHeaders, ['fake-key-1', 'fake-key-2', 'fake-key-3', 'fake-key-3']);
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('simulateFailoverScenario produces a secret-free dry-run trace', () => {
  const engine = new AiFailoverEngine({ rng: () => 0.5 });
  const sim = simulateFailoverScenario('groq', engine);
  assert.equal(sim.ok, true);
  assert.equal(sim.simulated, true);
  assert.equal(sim.providerId, 'groq');
  assert.ok(sim.cooldownSec >= 1);
  assert.ok(sim.snapshot.events.some((e) => e.simulated === true));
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

test('runGeminiWithFailover rotates SDK calls across Gemini slots on RESOURCE_EXHAUSTED 429', async () => {
  const engine = new AiFailoverEngine({ rng: () => 0.5 });
  const seenKeys: string[] = [];
  await withEnv(
    {
      GEMINI_API_KEY: 'gem-slot-1',
      GEMINI_API_KEY_2: 'gem-slot-2',
      GEMINI_API_KEY_3: undefined,
      GEMINI_API_KEY_4: undefined,
      GEMINI_API_KEYS: undefined,
      GOOGLE_AI_API_KEY: undefined,
      AI_ALLOW_KEY_ROTATION: 'true',
    },
    async () => {
      const value = await runGeminiWithFailover(
        'testOp',
        async (apiKey) => {
          seenKeys.push(apiKey);
          if (apiKey === 'gem-slot-1') {
            throw Object.assign(new Error('RESOURCE_EXHAUSTED: please retry in 10s'), { status: 429 });
          }
          return 'ok-from-slot-2';
        },
        { engine },
      );
      assert.equal(value, 'ok-from-slot-2');
      assert.deepEqual(seenKeys, ['gem-slot-1', 'gem-slot-2']);
      const report = exportFailoverReport(engine);
      assert.equal(report.schema, 'rta-ai-failover-report/v1');
      assert.ok(!JSON.stringify(report).includes('gem-slot-1'));
      assert.ok(!JSON.stringify(report).includes('gem-slot-2'));
    },
  );
});

test('runUnifiedAiCompletion skips drained providers and falls back to alternate model on 429', async () => {
  const originalFetch = globalThis.fetch;
  const engine = new AiFailoverEngine({ rng: () => 0.5 });
  engine.setProviderDrained('groq', true);
  const seenModels: string[] = [];

  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { model?: string };
    seenModels.push(body.model ?? '');
    if (body.model === 'openrouter/free') {
      return new Response('{"error":{"message":"Model temporarily rate-limited"}}', { status: 429 });
    }
    return new Response(
      JSON.stringify({
        model: body.model,
        choices: [{ message: { content: 'Fallback model OK' } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    await withEnv(
      {
        GROQ_API_KEY: 'drained-groq-key',
        OPENROUTER_API_KEY: 'or-test-key',
      },
      async () => {
        const result = await runUnifiedAiCompletion({
          prompt: 'hi',
          engine,
          config: {
            priorityOrder: ['groq', 'openrouter'],
            disabledProviders: [],
            preferFreeFirst: true,
            rotationStrategy: 'priority',
            defaultCooldownSec: 30,
            maxCooldownSec: 300,
            circuitBreakerThreshold: 3,
            circuitBreakerOpenSec: 60,
            allowStaleKeyFallback: true,
            hedgeTimeoutMs: 0,
            proactiveRotateThresholdPct: 5,
            updatedAt: new Date().toISOString(),
          },
        });
        assert.ok(result);
        assert.equal(result.provider, 'openrouter');
        assert.equal(result.text, 'Fallback model OK');
        assert.equal(result.fallbackUsed, true);
        assert.ok(result.attempted.some((a) => a.provider === 'groq' && a.skippedReason === 'provider_drained'));
        assert.deepEqual(seenModels, ['openrouter/free', 'nvidia/nemotron-3.5-lightning:free']);
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('runUnifiedAiCompletion aborts slower primary request when hedged secondary wins', async () => {
  const originalFetch = globalThis.fetch;
  const engine = new AiFailoverEngine({ rng: () => 0.5 });
  let primaryAborted = false;

  globalThis.fetch = ((url: string | URL | Request, init?: RequestInit) => {
    const urlStr = String(url);
    if (urlStr.includes('groq.com')) {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          primaryAborted = true;
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    }
    return Promise.resolve(
      new Response(
        JSON.stringify({
          model: 'mistral-small-latest',
          choices: [{ message: { content: 'Fast hedged winner' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
  }) as typeof fetch;

  try {
    await withEnv(
      {
        GROQ_API_KEY: 'slow-groq-key',
        MISTRAL_API_KEY: 'fast-mistral-key',
      },
      async () => {
        const result = await runUnifiedAiCompletion({
          prompt: 'race',
          engine,
          config: {
            priorityOrder: ['groq', 'mistral'],
            disabledProviders: [],
            preferFreeFirst: true,
            rotationStrategy: 'priority',
            defaultCooldownSec: 30,
            maxCooldownSec: 300,
            circuitBreakerThreshold: 3,
            circuitBreakerOpenSec: 60,
            allowStaleKeyFallback: true,
            hedgeTimeoutMs: 25,
            proactiveRotateThresholdPct: 5,
            updatedAt: new Date().toISOString(),
          },
        });
        assert.ok(result);
        assert.equal(result.provider, 'mistral');
        assert.equal(result.hedged, true);
        assert.equal(primaryAborted, true);
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('runUnifiedAiCompletion resolves vault keys first, enforces billing quarantine, and falls back to env', async () => {
  const { SecretsVault } = await import('./secrets-vault.ts');
  const { ReliabilityEngine } = await import('./reliability-engine.ts');
  const originalFetch = globalThis.fetch;
  const engine = new AiFailoverEngine({ rng: () => 0.5 });
  const vault = new SecretsVault({ filePath: null, masterKey: 'test-router-vault-master-key-32b!' });
  const reliability = new ReliabilityEngine({ filePath: null });

  const freeVaultKey = ['gsk', 'vaultfree', '0123456789abcdef'].join('_');
  const billingVaultKey = ['gsk', 'vaultpaid', '0123456789abcdef'].join('_');
  const envFallbackKey = ['gsk', 'envfallback', '0123456789abcdef'].join('_');

  vault.addSecret({
    label: 'Groq Free Vault',
    provider: 'groq',
    category: 'ai_models',
    purpose: 'test free route',
    billingStatus: 'free',
    value: freeVaultKey,
    actor: 'test',
  });
  vault.addSecret({
    label: 'Groq Paid Vault',
    provider: 'groq',
    category: 'ai_models',
    purpose: 'test quarantine',
    billingStatus: 'billing_enabled',
    value: billingVaultKey,
    actor: 'test',
  });

  const seenAuths: string[] = [];
  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    const h = init?.headers as Record<string, string> | undefined;
    seenAuths.push(h?.Authorization ?? '');
    return new Response(
      JSON.stringify({
        model: 'openai/gpt-oss-120b',
        choices: [{ message: { content: 'Vault served OK' } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    await withEnv({ GROQ_API_KEY: envFallbackKey }, async () => {
      const res = await runUnifiedAiCompletion({
        prompt: 'hello vault',
        preferredProvider: 'groq',
        maxAttempts: 1,
        engine,
        vault,
        reliability,
        config: {
          priorityOrder: ['groq'],
          disabledProviders: [],
          preferFreeFirst: true,
          rotationStrategy: 'priority',
          defaultCooldownSec: 30,
          maxCooldownSec: 300,
          circuitBreakerThreshold: 3,
          circuitBreakerOpenSec: 60,
          allowStaleKeyFallback: true,
          hedgeTimeoutMs: 0,
          proactiveRotateThresholdPct: 5,
          updatedAt: new Date().toISOString(),
        },
      });
      assert.ok(res);
      assert.equal(res.keySource, 'vault');
      assert.equal(res.autopilotBadge?.costLabel, 'Free');
      assert.deepEqual(seenAuths, [`Bearer ${freeVaultKey}`]);
      assert.equal(reliability.getSnapshot().level, 0);
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('runUnifiedAiCompletion escalates ReliabilityEngine to L2 when all providers fail', async () => {
  const { ReliabilityEngine } = await import('./reliability-engine.ts');
  const originalFetch = globalThis.fetch;
  const engine = new AiFailoverEngine({ rng: () => 0.5 });
  const reliability = new ReliabilityEngine({ filePath: null });

  globalThis.fetch = (async () => new Response('{}', { status: 503 })) as typeof fetch;
  try {
    await withEnv({ GROQ_API_KEY: 'down-key-1' }, async () => {
      const res = await runUnifiedAiCompletion({
        prompt: 'fail test',
        preferredProvider: 'groq',
        maxAttempts: 1,
        engine,
        useVault: false,
        reliability,
        config: {
          priorityOrder: ['groq'],
          disabledProviders: [],
          preferFreeFirst: true,
          rotationStrategy: 'priority',
          defaultCooldownSec: 30,
          maxCooldownSec: 300,
          circuitBreakerThreshold: 3,
          circuitBreakerOpenSec: 60,
          allowStaleKeyFallback: true,
          hedgeTimeoutMs: 0,
          proactiveRotateThresholdPct: 5,
          updatedAt: new Date().toISOString(),
        },
      });
      assert.equal(res, null);
      assert.equal(reliability.getSnapshot().level, 2);
      const sched = reliability.getBriefingScheduleStatus();
      assert.equal(sched.prewarmTargetIst, '07:55 IST');
      assert.equal(sched.briefingTargetIst, '08:00 IST');
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

