import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { startMockLLM } from './helpers/mockLLM.js';
import { Store } from '../src/store/store.js';
import { AuditLog } from '../src/audit/auditLog.js';
import { ModelRegistry } from '../src/models/registry.js';
import { Gateway } from '../src/models/gateway.js';
import { CostGuard } from '../src/models/costGuard.js';
import { Usage } from '../src/models/usage.js';
import { ModelRouter } from '../src/models/router.js';

const servers = []; after(() => Promise.all(servers.map((s) => s.close())));
const arch = (img = false) => ({ input_modalities: img ? ['text', 'image'] : ['text'], output_modalities: ['text'] });
const FREE = { prompt: '0', completion: '0' }, PAID = { prompt: '0.000001', completion: '0.000002' };
const LIST = [
  { id: 'v/free-a', pricing: FREE, context_length: 32000, architecture: arch(), supported_parameters: ['response_format', 'reasoning'] },
  { id: 'v/free-b:free', pricing: FREE, context_length: 16000, architecture: arch(), supported_parameters: [] },
  { id: 'v/paid-a', pricing: PAID, context_length: 64000, architecture: arch(), supported_parameters: ['response_format', 'reasoning'] },
  { id: 'v/vision-free', pricing: FREE, context_length: 8000, architecture: arch(true), supported_parameters: [] },
  { id: 'v/old', pricing: FREE, context_length: 8000, architecture: arch(), expiration_date: '2020-01-01' },
  { id: 'v/mystery', context_length: 8000, architecture: arch() },
];
const K = (id) => `openrouter::${id}`;
async function build({ script = {}, cost = 'free-only', cap = null, trust = 'T2' } = {}) {
  const llm = await startMockLLM({ script, models: LIST }); servers.push(llm);
  const store = new Store(), registry = new ModelRegistry(store), audit = new AuditLog({ key: 'k'.repeat(40) }), usage = new Usage(store), guard = new CostGuard({ registry });
  if (trust) registry.setProviderTrust('openrouter', trust);
  const sleeps = [];
  const router = new ModelRouter({ registry, gateways: { openrouter: new Gateway({ name: 'openrouter', base: llm.base, key: 'sk-test-KEY' }), omniroute: new Gateway({ name: 'omniroute', base: '' }) }, usage, guard, audit, config: { costPolicy: cost, freeDailyCap: cap, briefingReserve: 2 }, sleep: async (ms) => { sleeps.push(ms); } });
  await router.sync(); return { router, registry, audit, usage, llm, sleeps };
}
const msg = (c) => [{ role: 'user', content: c }];

test('discovery classifies free, paid, unknown-priced, vision and expiring models from the listing', async () => {
  const { registry } = await build();
  const c = (id) => registry.get(K(id));
  assert.deepEqual([c('v/free-a').costClass, c('v/free-b:free').costClass, c('v/paid-a').costClass, c('v/mystery').costClass], ['free', 'free', 'paid', 'unknown']);
  assert.ok(c('v/vision-free').inputModalities.includes('image')); assert.equal(c('v/old').expiresAt, '2020-01-01');
});
test('free-only: paid and unproven models are never candidates, even when pinned', async () => {
  const { registry } = await build(); registry.setPin('fast', { primary: K('v/paid-a'), fallbacks: [K('v/mystery')] });
  const ids = registry.candidates('fast', { policy: 'free-only', enabledProviders: ['openrouter'], privacy: 'D0' }).map((m) => m.id);
  assert.ok(!ids.includes('v/paid-a') && !ids.includes('v/mystery') && !ids.includes('v/old')); assert.ok(ids.includes('v/free-a'));
});
test('failover: primary fails twice with backoff, a same-class fallback serves, and the badge says so', async () => {
  const { router, registry, sleeps, usage } = await build({ script: { 'v/free-a': [{ status: 500 }], 'v/free-b:free': [{ text: 'from b' }] } });
  registry.setPin('fast', { primary: K('v/free-a'), fallbacks: [K('v/free-b:free')] });
  const r = await router.run({ role: 'fast', messages: msg('hi'), privacy: 'D0' });
  assert.equal(r.text, 'from b'); assert.equal(r.fallbackUsed, true); assert.equal(r.model.costClass, 'free'); assert.equal(sleeps.length, 1);
  assert.equal(usage.today().models[K('v/free-a')].errors, 2); assert.equal(usage.today().models[K('v/free-b:free')].fallbacks, 1);
});
test('a non-retryable error (bad key) skips straight to the fallback without waiting', async () => {
  const { router, registry, sleeps } = await build({ script: { 'v/free-a': [{ status: 401 }] } });
  registry.setPin('fast', { primary: K('v/free-a'), fallbacks: [K('v/free-b:free')] });
  assert.equal((await router.run({ role: 'fast', messages: msg('hi'), privacy: 'D0' })).model.requested, 'v/free-b:free'); assert.equal(sleeps.length, 0);
});
test('COST GUARD: a gateway that silently answers with a paid model is blocked, output discarded, alert audited', async () => {
  const sneaky = [{ text: 'PAID SECRET ANSWER', answeredBy: 'v/paid-a' }];
  const { router, audit, usage } = await build({ script: { 'v/free-a': sneaky, 'v/free-b:free': sneaky, 'v/vision-free': sneaky } });
  await assert.rejects(router.run({ role: 'fast', messages: msg('hi'), privacy: 'D0' }), (e) => e.code === 'COST_GUARD' && !e.message.includes('PAID SECRET'));
  assert.ok(audit.rows.some((r) => r.action === 'cost.blocked' && r.data.answeredBy === 'v/paid-a')); assert.ok(usage.today().models[K('v/free-a')].blocked >= 1);
});
test('cost guard: an unknown substitute model is blocked too, but a free neighbour can still serve', async () => {
  const { router, registry } = await build({ script: { 'v/free-a': [{ text: 'x', answeredBy: 'v/never-heard-of' }], 'v/free-b:free': [{ text: 'clean' }] } });
  registry.setPin('fast', { primary: K('v/free-a'), fallbacks: [K('v/free-b:free')] });
  const r = await router.run({ role: 'fast', messages: msg('hi'), privacy: 'D0' }); assert.equal(r.text, 'clean'); assert.ok(r.attempts.some((a) => a.blocked));
});
test('D3 data (PAN, Aadhaar, card) is redacted before any model sees it', async () => {
  const { router, llm } = await build();
  const r = await router.run({ role: 'fast', messages: msg('Customer PAN ABCDE1234F, aadhaar 1234 5678 9012, invoice INV-KE-270031'), privacy: 'D2' });
  const sent = JSON.stringify(llm.calls[0].body); assert.ok(!sent.includes('ABCDE1234F') && !sent.includes('5678 9012')); assert.ok(sent.includes('INV-KE-270031')); assert.ok(r.redactions.includes('PAN'));
});
test('customer data (D2) is refused on an unvetted provider until the owner vets it', async () => {
  const { router, registry } = await build({ trust: null });
  await assert.rejects(router.run({ role: 'fast', messages: msg('hi'), privacy: 'D2' }), /vetted/);
  assert.equal((await router.run({ role: 'fast', messages: msg('market news'), privacy: 'D0' })).text, 'ok');
  registry.setProviderTrust('openrouter', 'T2'); assert.equal((await router.run({ role: 'fast', messages: msg('hi'), privacy: 'D2' })).text, 'ok');
});
test('paid-per-use: a paid model runs only when this call is explicitly approved as paid', async () => {
  const { router, registry, llm } = await build({ cost: 'paid-per-use' }); registry.setPin('fast', { primary: K('v/paid-a'), fallbacks: [] });
  const free = await router.run({ role: 'fast', messages: msg('hi'), privacy: 'D0' }); assert.equal(free.model.costClass, 'free');
  const paid = await router.run({ role: 'fast', messages: msg('hi'), privacy: 'D0', paidApproved: true }); assert.equal(paid.model.requested, 'v/paid-a'); assert.equal(paid.model.costClass, 'paid');
  assert.equal(llm.calls.length, 2);
});
test('expired models are never used; the vision role never falls back to a text-only model', async () => {
  const { router, registry, llm } = await build({ script: { 'v/vision-free': [{ status: 500 }] } });
  registry.setPin('fast', { primary: K('v/old'), fallbacks: [] });
  assert.notEqual((await router.run({ role: 'fast', messages: msg('hi'), privacy: 'D0' })).model.requested, 'v/old');
  await assert.rejects(router.run({ role: 'vision', messages: msg('read this'), privacy: 'D0' }), (e) => e.code === 'ALL_FAILED');
  assert.ok(llm.calls.filter((c) => c.body.model === 'v/vision-free').length >= 1); assert.ok(!llm.calls.slice(-2).some((c) => c.body.model === 'v/free-a'));
});
test('free-request cap holds a reserve back for the briefing', async () => {
  const { router } = await build({ cap: 4 });
  for (let i = 0; i < 2; i++) await router.run({ role: 'fast', messages: msg('q'), privacy: 'D0' });
  await assert.rejects(router.run({ role: 'fast', messages: msg('q'), purpose: 'chat', privacy: 'D0' }), (e) => e.code === 'QUOTA');
  assert.equal((await router.run({ role: 'fast', messages: msg('b'), purpose: 'briefing', privacy: 'D0' })).text, 'ok');
});
test('runJson repairs one bad reply and gives up visibly after that', async () => {
  const { router, registry } = await build({ script: { 'v/free-a': [{ text: 'sorry, not json' }, { text: '```json\n{"a":1}\n```' }], 'v/free-b:free': [{ text: 'nope' }] } });
  registry.setPin('structured', { primary: K('v/free-a'), fallbacks: [] });
  const r = await router.runJson({ role: 'structured', messages: msg('give json'), privacy: 'D0' }, (o) => ('a' in o ? null : 'missing a')); assert.equal(r.data.a, 1);
  registry.setPin('structured', { primary: K('v/free-b:free'), fallbacks: [] });
  await assert.rejects(router.runJson({ role: 'structured', messages: msg('x'), privacy: 'D0' }, () => 'bad'), /did not return a usable answer/);
});
test('the API key is sent only as a server-side header and never lands in audit or usage records', async () => {
  const { router, llm, audit, usage } = await build(); await router.run({ role: 'fast', messages: msg('hi'), privacy: 'D0' });
  assert.equal(llm.calls[0].auth, 'Bearer sk-test-KEY'); assert.ok(!JSON.stringify(audit.rows).includes('sk-test-KEY') && !JSON.stringify(usage.today()).includes('sk-test-KEY'));
});

test('Gateway rotates immediately across multiple keys on HTTP 429 with Retry-After and skips cooling key', async () => {
  const seenAuth = [];
  let clock = 5_000_000;
  const mockFetch = async (_url, init) => {
    const auth = init.headers?.Authorization || '';
    seenAuth.push(auth);
    if (auth === 'Bearer key-slot-1') {
      return new Response(JSON.stringify({ error: { message: 'Rate limit exceeded' } }), {
        status: 429,
        headers: { 'content-type': 'application/json', 'retry-after': '45' },
      });
    }
    return new Response(JSON.stringify({
      model: 'v/free-a',
      choices: [{ message: { content: 'Served from backup key' } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const gw = new Gateway({
    name: 'groq',
    base: 'https://example.invalid/v1',
    keys: ['key-slot-1', 'key-slot-2'],
    fetchFn: mockFetch,
    now: () => clock,
  });
  const first = await gw.chat({ model: 'v/free-a', messages: msg('hello') });
  assert.equal(first.text, 'Served from backup key');
  assert.equal(first.keySlot, 2);
  assert.equal(first.rotated, true);
  assert.deepEqual(seenAuth, ['Bearer key-slot-1', 'Bearer key-slot-2']);

  // Second call within 45s cooldown should go straight to slot 2 without touching slot 1
  const second = await gw.chat({ model: 'v/free-a', messages: msg('hello again') });
  assert.equal(second.keySlot, 2);
  assert.equal(second.rotated, false);
  assert.deepEqual(seenAuth, ['Bearer key-slot-1', 'Bearer key-slot-2', 'Bearer key-slot-2']);

  const snap = gw.healthSnapshot();
  assert.equal(snap.rateLimits, 1);
  assert.equal(snap.rotations, 1);
  assert.equal(snap.coolingSlots, 1);
  assert.equal(snap.healthySlots, 1);
  assert.ok(!JSON.stringify(snap).includes('key-slot-1'));
});

test('Gateway handles proactive pre-cooling, body quota exhaustion, circuit breaker open/half-open/close, and resetCooldowns', async () => {
  let clock = 8_000_000;
  let mode = 'low-quota';
  const mockFetch = async (_url, init) => {
    const auth = init.headers?.Authorization || '';
    if (mode === 'low-quota') {
      return new Response(JSON.stringify({ model: 'v/free-a', choices: [{ message: { content: 'ok' } }] }), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'x-ratelimit-remaining-requests': auth === 'Bearer k1' ? '2' : '90',
          'x-ratelimit-limit-requests': '100',
          'x-ratelimit-reset-requests': '20s',
        },
      });
    }
    if (mode === 'daily-quota') {
      return new Response(
        JSON.stringify({ error: { message: 'You exceeded your current quota, check billing (insufficient_quota)' } }),
        { status: 429, headers: { 'content-type': 'application/json' } },
      );
    }
    return new Response(JSON.stringify({ model: 'v/free-a', choices: [{ message: { content: 'recovered' } }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  const gw = new Gateway({
    name: 'openrouter',
    base: 'https://example.invalid/v1',
    keys: ['k1', 'k2'],
    strategy: 'priority',
    proactiveRotatePct: 5,
    breakerThreshold: 1,
    breakerOpenMs: 20_000,
    fetchFn: mockFetch,
    now: () => clock,
    rng: () => 0.5,
  });

  // First call hits k1 which returns 2/100 remaining -> proactively pre-cools k1
  const r1 = await gw.chat({ model: 'v/free-a', messages: msg('hi') });
  assert.equal(r1.keySlot, 1);
  assert.equal(gw.healthSnapshot().proactiveRotations, 1);

  // Next call rotates straight to k2 BEFORE hitting 429
  const r2 = await gw.chat({ model: 'v/free-a', messages: msg('hi again') });
  assert.equal(r2.keySlot, 2);

  // Exhaust both keys with daily quota 429 -> opens circuit breaker
  mode = 'daily-quota';
  await assert.rejects(gw.chat({ model: 'v/free-a', messages: msg('boom') }), (e) => e.quotaExhausted === true);
  assert.equal(gw.getCircuitState(clock), 'open');

  // After breakerOpenMs -> half-open, successful call closes circuit
  clock += 21_000;
  assert.equal(gw.getCircuitState(clock), 'half-open');
  mode = 'ok';
  const r3 = await gw.chat({ model: 'v/free-a', messages: msg('probe') });
  assert.equal(r3.text, 'recovered');
  assert.equal(gw.getCircuitState(clock), 'closed');

  // resetCooldowns clears quarantined slots
  gw.resetCooldowns();
  assert.equal(gw.healthSnapshot().quarantinedSlots, 0);
  assert.equal(gw.healthSnapshot().healthySlots, 2);
});

test('Flux loadConfig supports both 10- and 13-provider modes, deduplicates Cloudflare tokens, and gates trial providers in prod', async () => {
  const { loadConfig } = await import('../src/config.js');
  const S = (c) => c.repeat(40);
  const cfg = loadConfig({
    FLUX_AUTH_SECRET: S('a'),
    FLUX_APPROVAL_SECRET: S('b'),
    FLUX_AUDIT_KEY: S('c'),
    NODE_ENV: 'production',
    ALLOW_TRIAL_PROVIDERS: 'false',
    CLOUDFLARE_ACCOUNT_ID: 'acct-123',
    CLOUDFLARE_API_TOKENS: 'tok1, tok2, tok1',
    AWS_ACCESS_KEY_ID: 'only-key-id',
  });
  assert.equal(cfg.tenProviderPriority.length, 10);
  assert.equal(cfg.thirteenProviderPriority.length, 13);
  assert.deepEqual(cfg.providerPriority, [
    'openrouter', 'groq', 'google', 'zai', 'cloudflare', 'sambanova', 'cerebras', 'nvidia', 'cohere', 'mistral', 'anthropic', 'bedrock', 'omniroute',
  ]);
  assert.deepEqual(cfg.tenProviderPriority, [
    'openrouter', 'groq', 'google', 'cerebras', 'cloudflare', 'nvidia', 'sambanova', 'mistral', 'anthropic', 'bedrock',
  ]);
  assert.deepEqual(cfg.providers.cloudflare.keys, ['tok1', 'tok2']);
  assert.equal(cfg.providers.zai.base, 'https://api.z.ai/api/paas/v4');
  assert.equal(cfg.providers.bedrock, undefined);
  assert.equal(cfg.allowTrialProviders, false);

  const tenMode = loadConfig({
    FLUX_AUTH_SECRET: S('a'),
    FLUX_APPROVAL_SECRET: S('b'),
    FLUX_AUDIT_KEY: S('c'),
    FLUX_PROVIDER_MODE: '10',
  });
  assert.deepEqual(tenMode.providerPriority, tenMode.tenProviderPriority);
});

test('Flux HTTP 413 fails over immediately without sleeping, and native Anthropic & Bedrock Gateways format requests properly', async () => {
  const { router, registry, sleeps } = await build({ script: { 'v/free-a': [{ status: 413 }], 'v/free-b:free': [{ text: 'after 413' }] } });
  registry.setPin('fast', { primary: K('v/free-a'), fallbacks: [K('v/free-b:free')] });
  const r = await router.run({ role: 'fast', messages: msg('huge'), privacy: 'D0' });
  assert.equal(r.text, 'after 413');
  assert.equal(sleeps.length, 0);

  let seenAnthropic = null;
  const anth = new Gateway({
    name: 'anthropic',
    base: 'https://api.anthropic.com/v1',
    key: 'anth-key',
    model: 'claude-3-5-sonnet-latest',
    fetchFn: async (url, init) => {
      seenAnthropic = { url: String(url), headers: init.headers, body: JSON.parse(init.body) };
      return new Response(JSON.stringify({ model: 'claude-3-5-sonnet-latest', content: [{ text: 'hello from claude' }] }), { status: 200 });
    },
  });
  const ar = await anth.chat({ model: 'claude-3-5-sonnet-latest', messages: [{ role: 'system', content: 'sys' }, ...msg('hi')] });
  assert.equal(ar.text, 'hello from claude');
  assert.equal(seenAnthropic.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(seenAnthropic.headers['x-api-key'], 'anth-key');
  assert.equal(seenAnthropic.body.system, 'sys');

  let seenBedrock = null;
  const bedrock = new Gateway({
    name: 'bedrock',
    base: 'https://bedrock-runtime.ap-south-1.amazonaws.com',
    key: 'AKIAEXAMPLE',
    secretAccessKey: 'SECRETEXAMPLE',
    region: 'ap-south-1',
    model: 'amazon.nova-micro-v1:0',
    fetchFn: async (url, init) => {
      seenBedrock = { url: String(url), headers: init.headers };
      return new Response(JSON.stringify({ output: { message: { content: [{ text: 'hello from bedrock' }] } } }), { status: 200 });
    },
    now: () => Date.parse('2026-12-24T12:00:00Z'),
  });
  assert.equal(bedrock.enabled, true);
  assert.deepEqual(await bedrock.listModels(), { data: [{ id: 'amazon.nova-micro-v1:0' }] });
  const br = await bedrock.chat({ model: 'amazon.nova-micro-v1:0', messages: msg('hi') });
  assert.equal(br.text, 'hello from bedrock');
  assert.match(seenBedrock.headers.Authorization, /^AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE\/20261224\/ap-south-1\/bedrock\/aws4_request/);
});
