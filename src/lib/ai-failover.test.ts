import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AiFailoverEngine,
  DEFAULT_FAILOVER_POLICY,
  classifyFailure,
  computeBackoffMs,
  fingerprintKey,
  parseRetryAfterMs,
  sanitizeFailoverPolicy,
} from './ai-failover.ts';

test('parseRetryAfterMs supports numeric seconds, HTTP dates, and rate-limit reset hints', () => {
  const now = Date.UTC(2026, 11, 21, 10, 0, 0);
  assert.equal(parseRetryAfterMs({ 'retry-after': '42' }, now, 900_000), 42_000);
  assert.equal(parseRetryAfterMs({ 'Retry-After': '0' }, now, 900_000), 1000);

  const futureDate = new Date(now + 25_000).toUTCString();
  assert.equal(parseRetryAfterMs({ 'retry-after': futureDate }, now, 900_000), 25_000);

  assert.equal(parseRetryAfterMs({ 'x-ratelimit-reset-requests': '1m15s' }, now, 900_000), 75_000);
  assert.equal(parseRetryAfterMs({ 'x-ratelimit-reset-tokens': '500ms' }, now, 900_000), 1000);
  assert.equal(parseRetryAfterMs({ 'retry-after': '99999' }, now, 120_000), 120_000);
  assert.equal(parseRetryAfterMs({ 'retry-after': 'invalid' }, now, 900_000), null);
});

test('computeBackoffMs scales exponentially and respects max cap', () => {
  const noJitter = () => 0.5;
  assert.equal(computeBackoffMs(1, 10_000, 120_000, 0.15, noJitter), 10_000);
  assert.equal(computeBackoffMs(2, 10_000, 120_000, 0.15, noJitter), 20_000);
  assert.equal(computeBackoffMs(3, 10_000, 120_000, 0.15, noJitter), 40_000);
  assert.equal(computeBackoffMs(6, 10_000, 120_000, 0.15, noJitter), 120_000);
});

test('classifyFailure distinguishes 429, 402, 401/403, 5xx, and fatal 400', () => {
  const policy = { ...DEFAULT_FAILOVER_POLICY, defaultCooldownSec: 30, maxCooldownSec: 600 };
  const c429 = classifyFailure(429, 1, 18_000, policy, () => 0.5);
  assert.equal(c429.kind, 'rate_limit');
  assert.equal(c429.cooldownMs, 18_000);
  assert.equal(c429.quarantine, false);
  assert.equal(c429.rotateKey, true);

  const c401 = classifyFailure(401, 1, null, policy, () => 0.5);
  assert.equal(c401.kind, 'auth');
  assert.equal(c401.quarantine, true);
  assert.equal(c401.rotateKey, true);

  const c402 = classifyFailure(402, 1, null, policy, () => 0.5);
  assert.equal(c402.kind, 'quota');
  assert.equal(c402.quarantine, true);

  const c400 = classifyFailure(400, 1, null, policy, () => 0.5);
  assert.equal(c400.kind, 'fatal');
  assert.equal(c400.rotateKey, false);
  assert.equal(c400.countForCircuit, false);
});

test('AiFailoverEngine skips cooling slots and honors round-robin / least-used / lowest-latency strategies', () => {
  let clock = 1_000_000;
  const engine = new AiFailoverEngine({ now: () => clock, rng: () => 0.5 });
  const fps = [fingerprintKey('k1'), fingerprintKey('k2'), fingerprintKey('k3')];

  // Round-robin spreads calls across healthy slots
  assert.deepEqual(engine.selectOrderedSlotIndices('gemini', fps, 'round-robin', { nowMs: clock }), [0, 1, 2]);
  assert.deepEqual(engine.selectOrderedSlotIndices('gemini', fps, 'round-robin', { nowMs: clock }), [1, 2, 0]);
  assert.deepEqual(engine.selectOrderedSlotIndices('gemini', fps, 'round-robin', { nowMs: clock }), [2, 0, 1]);

  // Cooling slot 0 is skipped until cooldown expires
  engine.recordFailure('gemini', fps[0]!, 1, 429, DEFAULT_FAILOVER_POLICY, {
    retryAfterMs: 20_000,
    nextSlotNumber: 2,
    nowMs: clock,
  });
  const after429 = engine.selectOrderedSlotIndices('gemini', fps, 'priority', { nowMs: clock });
  assert.deepEqual(after429, [1, 2]);

  // Lowest-latency prefers fastest recorded slot
  engine.recordSuccess('gemini', fps[1]!, 2, 420, { nowMs: clock });
  engine.recordSuccess('gemini', fps[2]!, 3, 140, { nowMs: clock });
  assert.deepEqual(engine.selectOrderedSlotIndices('gemini', fps, 'lowest-latency', { nowMs: clock }), [2, 1]);

  // Least-used puts slot 1 ahead once slot 2 has more calls
  engine.recordSuccess('gemini', fps[2]!, 3, 150, { nowMs: clock });
  assert.deepEqual(engine.selectOrderedSlotIndices('gemini', fps, 'least-used', { nowMs: clock }), [1, 2]);

  // Once 20s elapses, slot 0 automatically returns to healthy pool
  clock += 21_000;
  assert.deepEqual(engine.selectOrderedSlotIndices('gemini', fps, 'priority', { nowMs: clock }), [0, 1, 2]);
});

test('AiFailoverEngine opens circuit breaker after threshold and recovers via half-open probe', () => {
  let clock = 2_000_000;
  const engine = new AiFailoverEngine({ now: () => clock, rng: () => 0.5 });
  const fp = fingerprintKey('solo-key');
  const policy = sanitizeFailoverPolicy({
    circuitBreakerThreshold: 2,
    circuitBreakerOpenSec: 30,
    defaultCooldownSec: 10,
  });

  engine.recordFailure('groq', fp, 1, 429, policy, { allSlotsExhausted: true, nowMs: clock });
  assert.equal(engine.getCircuitState('groq', clock), 'closed');

  engine.recordFailure('groq', fp, 1, 429, policy, { allSlotsExhausted: true, nowMs: clock });
  assert.equal(engine.getCircuitState('groq', clock), 'open');
  assert.equal(engine.isProviderAvailable('groq', clock), false);

  // Advance past open window -> half-open
  clock += 31_000;
  assert.equal(engine.getCircuitState('groq', clock), 'half-open');
  assert.equal(engine.isProviderAvailable('groq', clock), true);

  // Successful probe closes circuit
  engine.recordSuccess('groq', fp, 1, 180, { nowMs: clock });
  assert.equal(engine.getCircuitState('groq', clock), 'closed');

  // Verify raw key never leaks into events or snapshot
  const snap = engine.getProviderSnapshot('groq', [fp], clock);
  assert.equal(snap.circuitState, 'closed');
  assert.ok(!JSON.stringify(engine.getEvents()).includes('solo-key'));
});

test('resetCooldowns clears cooling slots and re-closes open circuits', () => {
  const clock = 3_000_000;
  const engine = new AiFailoverEngine({ now: () => clock, rng: () => 0.5 });
  const fp = fingerprintKey('reset-key');
  const policy = sanitizeFailoverPolicy({ circuitBreakerThreshold: 1, circuitBreakerOpenSec: 60 });

  engine.recordFailure('mistral', fp, 1, 401, policy, { allSlotsExhausted: true, nowMs: clock });
  assert.equal(engine.getCircuitState('mistral', clock), 'open');
  const cleared = engine.resetCooldowns('mistral');
  assert.ok(cleared >= 1);
  assert.equal(engine.getCircuitState('mistral', clock), 'closed');
  assert.equal(engine.getProviderSnapshot('mistral', [fp], clock).healthySlots, 1);
});

test('extractRetryAfterFromBodyMs, detectQuotaExhaustion, and HTTP 529 classification work accurately', async () => {
  const { extractRetryAfterFromBodyMs, detectQuotaExhaustion } = await import('./ai-failover.ts');
  assert.equal(extractRetryAfterFromBodyMs('{"error":{"details":[{"retryDelay":"14.5s"}]}}'), 14_500);
  assert.equal(extractRetryAfterFromBodyMs('Rate limit reached. Please try again in 1m10s.'), 70_000);
  assert.equal(extractRetryAfterFromBodyMs('{"retry_after": 8}'), 8_000);
  assert.equal(detectQuotaExhaustion('You exceeded your current quota, please check your billing'), true);
  assert.equal(detectQuotaExhaustion('Rate limit exceeded for requests per minute'), false);

  const policy = { ...DEFAULT_FAILOVER_POLICY, defaultCooldownSec: 30, maxCooldownSec: 600 };
  const daily429 = classifyFailure(
    429,
    1,
    null,
    policy,
    () => 0.5,
    '{"error":{"code":"insufficient_quota","message":"You exceeded your current quota"}}',
  );
  assert.equal(daily429.kind, 'quota');
  assert.equal(daily429.quarantine, true);
  assert.equal(daily429.isDailyQuota, true);
  assert.ok(daily429.cooldownMs >= 30 * 60_000);

  const c529 = classifyFailure(529, 1, null, policy, () => 0.5);
  assert.equal(c529.kind, 'transient');
  assert.equal(c529.rotateKey, true);
  assert.ok(c529.cooldownMs > 0);
});

test('proactive pre-rotation pre-cools slot when remaining quota hits threshold before 429', () => {
  const clock = 4_000_000;
  const engine = new AiFailoverEngine({ now: () => clock, rng: () => 0.5 });
  const fp1 = fingerprintKey('secret-key-a');
  const fp2 = fingerprintKey('secret-key-b');
  const policy = sanitizeFailoverPolicy({ proactiveRotateThresholdPct: 10 });

  // Healthy quota (50/100 = 50%) should NOT pre-cool
  const notLow = engine.recordRateLimitHeaders(
    'groq',
    fp1,
    1,
    { 'x-ratelimit-remaining-requests': '50', 'x-ratelimit-limit-requests': '100', 'x-ratelimit-reset-requests': '20s' },
    policy,
    { totalSlots: 2, nowMs: clock },
  );
  assert.equal(notLow, false);

  // Low quota (4/100 = 4% <= 10%) MUST pre-cool slot #1 so slot #2 serves next call
  const low = engine.recordRateLimitHeaders(
    'groq',
    fp1,
    1,
    { 'x-ratelimit-remaining-requests': '4', 'x-ratelimit-limit-requests': '100', 'x-ratelimit-reset-requests': '20s' },
    policy,
    { totalSlots: 2, nowMs: clock },
  );
  assert.equal(low, true);
  assert.deepEqual(engine.selectOrderedSlotIndices('groq', [fp1, fp2], 'priority', { nowMs: clock }), [1]);
  assert.equal(engine.getEvents(5)[0]?.kind, 'proactive_rotated');
  assert.equal(engine.getProviderSnapshot('groq', [fp1, fp2], clock).slots[0]?.rateLimit?.remainingRequests, 4);
});

test('drain mode, per-provider policy overrides, and exportState/importState round-trip without leaking secrets', () => {
  let clock = 5_000_000;
  const engine = new AiFailoverEngine({ now: () => clock, rng: () => 0.5 });
  const fp = fingerprintKey('top-secret-raw-api-key');

  engine.setProviderPolicyOverride('groq', { rotationStrategy: 'lowest-latency', defaultCooldownSec: 15 });
  assert.equal(engine.getEffectivePolicy('groq', DEFAULT_FAILOVER_POLICY).rotationStrategy, 'lowest-latency');
  assert.equal(engine.getEffectivePolicy('groq', DEFAULT_FAILOVER_POLICY).defaultCooldownSec, 15);

  engine.setProviderDrained('groq', true);
  assert.equal(engine.isProviderAvailable('groq', clock), false);

  engine.recordFailure('gemini', fp, 1, 429, DEFAULT_FAILOVER_POLICY, { retryAfterMs: 45_000, nowMs: clock });
  const exported = engine.exportState();
  const rawJson = JSON.stringify(exported);
  assert.ok(!rawJson.includes('top-secret-raw-api-key'), 'raw key must never be serialized');
  assert.ok(rawJson.includes(fp), 'fingerprint should be preserved');

  const restored = new AiFailoverEngine({ now: () => clock, rng: () => 0.5 });
  assert.equal(restored.importState(JSON.parse(rawJson), clock), true);
  assert.equal(restored.isProviderDrained('groq'), true);
  assert.equal(restored.getEffectivePolicy('groq', DEFAULT_FAILOVER_POLICY).rotationStrategy, 'lowest-latency');
  assert.equal(restored.getProviderSnapshot('gemini', [fp], clock).coolingSlots, 1);

  // Advance past cooldown -> expired cooldown is discarded on import
  clock += 60_000;
  const restoredLater = new AiFailoverEngine({ now: () => clock, rng: () => 0.5 });
  restoredLater.importState(JSON.parse(rawJson), clock);
  assert.equal(restoredLater.getProviderSnapshot('gemini', [fp], clock).healthySlots, 1);
});
