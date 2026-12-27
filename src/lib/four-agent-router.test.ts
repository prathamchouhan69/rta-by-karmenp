import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildKeyFingerprint,
  createInMemoryQuotaStore,
  getFourAgentStatusSnapshot,
  getUtcQuotaResets,
  isDisallowedGeminiModel,
  isOpenRouterFreeModel,
  loadFourAgentConfigs,
  parseMultiKeyEnv,
  rollQuotaWindows,
  runFourAgentAdvisoryCompletion,
  type ProviderQuotaRecord,
  type QuotaStoreAdapter,
} from './four-agent-router.ts';
import { sanitizeTextForAi, type SafeAiUsageLogEntry } from './ai-privacy-guard.ts';

function createSpyQuotaStore(): {
  store: QuotaStoreAdapter;
  savedRows: ProviderQuotaRecord[];
  logs: Array<SafeAiUsageLogEntry & { tokensUsed: number; slotId?: string; keyFingerprint?: string }>;
} {
  const base = createInMemoryQuotaStore();
  const savedRows: ProviderQuotaRecord[] = [];
  const logs: Array<SafeAiUsageLogEntry & { tokensUsed: number; slotId?: string; keyFingerprint?: string }> = [];
  return {
    savedRows,
    logs,
    store: {
      persisted: true,
      loadSlot: (p, s) => base.loadSlot(p, s),
      async saveSlot(record) {
        savedRows.push({ ...record });
        await base.saveSlot(record);
      },
      async logUsage(entry) {
        logs.push(entry);
      },
    },
  };
}

test('Clean boot with zero AI keys returns AI_NOT_CONFIGURED on status and advisory', async () => {
  const { store } = createSpyQuotaStore();
  const snap = await getFourAgentStatusSnapshot({ quotaStore: store, env: {} });
  assert.equal(snap.code, 'AI_NOT_CONFIGURED');
  assert.equal(snap.configured, false);
  assert.equal(snap.configuredCount, 0);
  assert.equal(snap.totalKeyCount, 0);
  assert.equal(snap.paused, true);
  assert.equal(snap.earliestResetAt, null);
  assert.equal(snap.totalSlots, 14);

  const res = await runFourAgentAdvisoryCompletion({
    prompt: 'Analyze weekly priorities',
    quotaStore: store,
    env: {},
    fetchImpl: async () => {
      throw new Error('Must never call fetch with zero keys');
    },
  });
  assert.equal(res.ok, false);
  assert.equal(res.paused, true);
  assert.equal(res.code, 'AI_NOT_CONFIGURED');
  assert.equal(res.advisoryOnly, true);
});

test('Comma-separated multi-key parsing trims whitespace, drops empties, deduplicates, and masks fingerprints', () => {
  const parsed = parseMultiKeyEnv(
    '  key_alpha , , key_beta,key_alpha ,  key_gamma  ',
    'key_beta, key_delta',
  );
  assert.deepEqual(parsed, ['key_alpha', 'key_beta', 'key_gamma', 'key_delta']);

  const secretKey = 'gsk_superSecretRawValue987654321';
  const fp = buildKeyFingerprint('groq', 'slot_1', secretKey);
  assert.match(fp, /^groq#slot_1:[a-f0-9]{8}$/);
  assert.equal(fp.includes('superSecret'), false);
  assert.equal(fp.includes('987654321'), false);
  assert.equal(fp.includes(secretKey), false);
});

test('Key #1 hitting 429 enters cooldown with Retry-After and fails over immediately to Key #2 of same provider', async () => {
  const { store, savedRows, logs } = createSpyQuotaStore();
  const key1 = 'gsk_secret_key_one_111111';
  const key2 = 'gsk_secret_key_two_222222';
  const usedAuthHeaders: string[] = [];
  const now = new Date('2026-06-15T10:00:00.000Z');

  const fakeFetch: typeof fetch = async (_input, init) => {
    const auth = (init?.headers as Record<string, string>).Authorization ?? '';
    usedAuthHeaders.push(auth);
    if (auth === `Bearer ${key1}`) {
      return new Response('rate limit exceeded', {
        status: 429,
        headers: { 'Retry-After': '120' },
      });
    }
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: 'Handled by Groq key #2' } }],
        usage: { total_tokens: 22 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const env = { GROQ_API_KEYS: `${key1}, ${key2}` };
  const res = await runFourAgentAdvisoryCompletion({
    prompt: 'Draft meeting checklist',
    quotaStore: store,
    env,
    now,
    fetchImpl: fakeFetch,
  });

  assert.equal(res.ok, true);
  assert.equal(res.provider, 'groq');
  assert.equal(res.slotId, 'slot_2');
  assert.deepEqual(usedAuthHeaders, [`Bearer ${key1}`, `Bearer ${key2}`]);

  // Verify Key #1 cooldown recorded and raw keys NEVER appear in DB, logs, or API responses
  const slot1 = await store.loadSlot('groq', 'slot_1');
  assert.equal(slot1?.status, 'cooldown');
  assert.ok(slot1?.cooldownUntil);
  assert.equal(Date.parse(slot1!.cooldownUntil!), now.getTime() + 120_000);

  const slot2 = await store.loadSlot('groq', 'slot_2');
  assert.equal(slot2?.status, 'ok');
  assert.equal(slot2?.requestsUsedDaily, 1);

  const snap = await getFourAgentStatusSnapshot({ quotaStore: store, env, now });
  const serializedAll = JSON.stringify({ res, savedRows, logs, snap });
  assert.equal(serializedAll.includes(key1), false);
  assert.equal(serializedAll.includes(key2), false);
});

test('Key #1 returning 401 marks INVALID_KEY and disables only Key #1 while Key #2 succeeds', async () => {
  const { store } = createSpyQuotaStore();
  const env = { GROQ_API_KEYS: 'bad_key_1, good_key_2' };
  const fakeFetch: typeof fetch = async (_input, init) => {
    const auth = (init?.headers as Record<string, string>).Authorization ?? '';
    if (auth === 'Bearer bad_key_1') {
      return new Response('unauthorized', { status: 401 });
    }
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: 'Good key worked' } }],
        usage: { total_tokens: 15 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const res = await runFourAgentAdvisoryCompletion({
    prompt: 'Quick summary',
    quotaStore: store,
    env,
    fetchImpl: fakeFetch,
  });

  assert.equal(res.ok, true);
  assert.equal(res.slotId, 'slot_2');
  const slot1 = await store.loadSlot('groq', 'slot_1');
  assert.equal(slot1?.status, 'disabled');
  assert.equal(slot1?.disabledReason, 'INVALID_KEY');
});

test('All keys of Provider A exhausted fails over to Provider B, and all exhausted returns AI_PAUSED_FREE_QUOTA', async () => {
  const { store } = createSpyQuotaStore();
  const now = new Date('2026-06-15T10:00:00.000Z');
  const resets = getUtcQuotaResets(now);

  // Exhaust both Groq keys daily
  for (const slotId of ['slot_1', 'slot_2']) {
    const cfg = loadFourAgentConfigs({ GROQ_API_KEYS: 'gk1,gk2' }).find((c) => c.id === 'groq')!;
    const slot = cfg.keySlots.find((s) => s.slotId === slotId)!;
    await store.saveSlot({
      provider: 'groq',
      slotId,
      keyFingerprint: slot.keyFingerprint,
      providerCategory: 'free_forever',
      supportsCommercialUse: true,
      dataTrainingWarning: false,
      devPrototypeOnly: false,
      requestsUsedDaily: 100,
      requestsLimitDaily: 100,
      dailyResetAt: resets.dailyResetAt,
      requestsUsedWeekly: 100,
      requestsLimitWeekly: 700,
      weeklyResetAt: resets.weeklyResetAt,
      requestsUsedMonthly: 100,
      requestsLimitMonthly: 3000,
      monthlyResetAt: resets.monthlyResetAt,
      tokensUsedDaily: 5000,
      tokensLimitDaily: 200000,
      cooldownUntil: null,
      disabledReason: null,
      status: 'exhausted',
      lastError: 'Daily cap reached',
    });
  }

  const env = {
    GROQ_API_KEYS: 'gk1,gk2',
    COHERE_API_KEYS: 'ck1',
  };

  // Should skip exhausted Groq pool and succeed on Cohere
  const failoverRes = await runFourAgentAdvisoryCompletion({
    prompt: 'Fallback to Cohere',
    quotaStore: store,
    env,
    now,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Handled by Cohere' } }],
          usage: { total_tokens: 14 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
  });
  assert.equal(failoverRes.ok, true);
  assert.equal(failoverRes.provider, 'cohere');

  // Now exhaust Cohere monthly cap (1,000/1,000) -> AI_PAUSED_FREE_QUOTA with earliestResetAt
  const cohereSlot = (await store.loadSlot('cohere', 'slot_1'))!;
  await store.saveSlot({
    ...cohereSlot,
    requestsUsedMonthly: 1000,
    status: 'exhausted',
  });

  const paused = await runFourAgentAdvisoryCompletion({
    prompt: 'All exhausted now',
    quotaStore: store,
    env,
    now,
    fetchImpl: async () => {
      throw new Error('Should not fetch when all keys exhausted');
    },
  });
  assert.equal(paused.ok, false);
  assert.equal(paused.paused, true);
  assert.equal(paused.code, 'AI_PAUSED_FREE_QUOTA');
  assert.equal(paused.earliestResetAt, resets.dailyResetAt);

  // Confirm rolling reset unlocks after daily reset passes
  const nextDay = new Date('2026-06-16T01:00:00.000Z');
  const groqCfg = loadFourAgentConfigs(env).find((c) => c.id === 'groq')!;
  const groqSlot1 = (await store.loadSlot('groq', 'slot_1'))!;
  const rolled = rollQuotaWindows(groqSlot1, groqCfg, nextDay, groqCfg.keySlots[0]);
  assert.equal(rolled.requestsUsedDaily, 0);
  assert.equal(rolled.status, 'ok');
});

test('OpenRouter :free guard, Gemini image block, OmniRoute Anthropic, and PII sanitization hold across pools', async () => {
  assert.equal(isOpenRouterFreeModel('meta-llama/llama-3.3-70b-instruct:free'), true);
  assert.equal(isOpenRouterFreeModel('openai/gpt-4o'), false);
  assert.equal(isDisallowedGeminiModel('imagen-3.0-generate-002'), true);

  const { store, logs } = createSpyQuotaStore();
  let capturedBody = '';
  let capturedUrl = '';
  const omniKey = 'omni_secret_pool_key_xyz';

  const piiText = 'Contact alice@example.com GSTIN 27ABCDE1234F1Z5 amount ₹99,000 key sk-1234567890abcdefghijklmnop';
  const sanitized = sanitizeTextForAi(piiText);
  assert.equal(sanitized.sanitizedText.includes('alice@example.com'), false);
  assert.equal(sanitized.sanitizedText.includes('27ABCDE1234F1Z5'), false);
  assert.equal(sanitized.sanitizedText.includes('99,000'), false);
  assert.equal(sanitized.sanitizedText.includes('sk-1234567890abcdefghijklmnop'), false);

  // Sensitive GSTIN/PII prompts must NOT be sent to OmniRoute (training-risk provider)
  const blockedRes = await runFourAgentAdvisoryCompletion({
    prompt: piiText,
    quotaStore: store,
    env: {
      OPENROUTER_API_KEYS: 'or_k1,or_k2',
      OPENROUTER_MODEL: 'openai/gpt-4o',
      OMNIROUTE_BASE_URL: 'https://omni.example.org/v1',
      OMNIROUTE_API_KEYS: omniKey,
      OMNIROUTE_MODEL: 'omni-free',
      OMNIROUTE_PROTOCOL: 'anthropic',
    },
    fetchImpl: async () => {
      throw new Error('Should not call OmniRoute with sensitive GSTIN/PII prompt');
    },
  });
  assert.equal(blockedRes.ok, false);

  // Non-sensitive prompts cleanly route to OmniRoute Anthropic /v1/messages without logging raw keys
  const res = await runFourAgentAdvisoryCompletion({
    prompt: 'Draft a short generic greeting for a team meeting agenda.',
    quotaStore: store,
    env: {
      OPENROUTER_API_KEYS: 'or_k1,or_k2',
      OPENROUTER_MODEL: 'openai/gpt-4o',
      OMNIROUTE_BASE_URL: 'https://omni.example.org/v1',
      OMNIROUTE_API_KEYS: omniKey,
      OMNIROUTE_MODEL: 'omni-free',
      OMNIROUTE_PROTOCOL: 'anthropic',
    },
    fetchImpl: async (input, init) => {
      capturedUrl = String(input);
      capturedBody = String(init?.body ?? '');
      return new Response(
        JSON.stringify({
          content: [{ type: 'text', text: 'OmniRoute safe ok' }],
          usage: { input_tokens: 10, output_tokens: 12 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });

  assert.equal(res.ok, true);
  assert.equal(res.provider, 'omniroute');
  assert.equal(capturedUrl, 'https://omni.example.org/v1/messages');
  assert.equal(capturedBody.includes('team meeting agenda'), true);
  assert.equal(JSON.stringify(logs).includes(omniKey), false);
});

test('In-flight bad-key guard stops hammering a 401 key even during slow DB save, mutex preserves concurrent quota counts, and key rotation clears guard', async () => {
  const base = createInMemoryQuotaStore();
  let saveDelayMs = 40;
  const slowStore: QuotaStoreAdapter = {
    persisted: true,
    loadSlot: async (p, s) => {
      await new Promise((r) => setTimeout(r, 5));
      return base.loadSlot(p, s);
    },
    saveSlot: async (record) => {
      await new Promise((r) => setTimeout(r, saveDelayMs));
      await base.saveSlot(record);
    },
    logUsage: async () => {},
  };

  let badKeyCalls = 0;
  let goodKeyCalls = 0;
  const env = { GROQ_API_KEYS: 'bad_guard_key, good_guard_key' };

  const fakeFetch: typeof fetch = async (_input, init) => {
    const auth = (init?.headers as Record<string, string>).Authorization ?? '';
    if (auth === 'Bearer bad_guard_key') {
      badKeyCalls += 1;
      return new Response('unauthorized', { status: 401 });
    }
    goodKeyCalls += 1;
    await new Promise((r) => setTimeout(r, 5));
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: 'Handled safely' } }],
        usage: { total_tokens: 10 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  // Wave 1: resolves 401 and sets synchronous in-flight guard before slow saveSlot finishes
  const first = await runFourAgentAdvisoryCompletion({
    prompt: 'Trigger initial 401 guard',
    quotaStore: slowStore,
    env,
    fetchImpl: fakeFetch,
  });
  assert.equal(first.ok, true);
  assert.equal(first.slotId, 'slot_2');
  assert.equal(badKeyCalls, 1);

  // Wave 2: 20 concurrent calls while saveSlot is still slow — bad key MUST be called 0 more times
  // and all 20 good-key increments must be preserved without lost updates.
  const wave2 = await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      runFourAgentAdvisoryCompletion({
        prompt: `Concurrent advisory ${i}`,
        quotaStore: slowStore,
        env,
        fetchImpl: fakeFetch,
      }),
    ),
  );
  assert.equal(wave2.every((r) => r.ok && r.slotId === 'slot_2'), true);
  assert.equal(badKeyCalls, 1, 'In-flight guard must block wave-2 calls to bad key');
  assert.equal(goodKeyCalls, 21);

  const slot2 = await slowStore.loadSlot('groq', 'slot_2');
  assert.equal(slot2?.requestsUsedDaily, 21, 'Per-slot mutex must prevent lost quota increments');

  // Rotate slot_1 key -> new fingerprint clears guard cleanly
  saveDelayMs = 0;
  let rotatedCalls = 0;
  const rotatedRes = await runFourAgentAdvisoryCompletion({
    prompt: 'Use rotated key',
    quotaStore: slowStore,
    env: { GROQ_API_KEYS: 'rotated_fresh_key, good_guard_key' },
    fetchImpl: async (_input, init) => {
      const auth = (init?.headers as Record<string, string>).Authorization ?? '';
      if (auth === 'Bearer rotated_fresh_key') {
        rotatedCalls += 1;
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: 'Rotated key worked' } }],
            usage: { total_tokens: 9 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return fakeFetch(_input, init);
    },
  });
  assert.equal(rotatedRes.ok, true);
  assert.equal(rotatedRes.slotId, 'slot_1');
  assert.equal(rotatedCalls, 1);
});

test('Production skips NVIDIA/Cohere unless ALLOW_TRIAL_PROVIDERS=true, and sensitive GST prompts skip training-risk providers', async () => {
  const { store } = createSpyQuotaStore();
  const calledHosts: string[] = [];
  const fakeFetch: typeof fetch = async (input) => {
    calledHosts.push(new URL(String(input)).host);
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: 'Handled by Z.ai' } }],
        usage: { total_tokens: 12 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const res = await runFourAgentAdvisoryCompletion({
    prompt: 'Review GSTIN 27ABCDE1234F1Z5 filing checklist',
    quotaStore: store,
    env: {
      NODE_ENV: 'production',
      ALLOW_TRIAL_PROVIDERS: 'false',
      GEMINI_API_KEYS: 'gem_k',
      NVIDIA_API_KEYS: 'nv_k',
      COHERE_API_KEYS: 'co_k',
      OMNIROUTE_BASE_URL: 'https://omni.example.org/v1',
      OMNIROUTE_API_KEYS: 'om_k',
      ZAI_API_KEYS: 'zai_k',
    },
    fetchImpl: fakeFetch,
  });

  assert.equal(res.ok, true);
  assert.equal(res.provider, 'zai');
  assert.deepEqual(calledHosts, ['api.z.ai']);
});


