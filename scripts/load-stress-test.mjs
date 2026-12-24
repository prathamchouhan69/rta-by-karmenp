import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import {
  createInMemoryQuotaStore,
  getFourAgentStatusSnapshot,
  runFourAgentAdvisoryCompletion,
} from '../src/lib/four-agent-router.ts';
import {
  encryptBackupBundle,
  runSafeSingleBackupReplacement,
  SINGLE_BACKUP_OBJECT_NAME,
} from '../src/lib/backup-engine.ts';

const BASE_URL = process.env.STRESS_BASE_URL || 'http://127.0.0.1:3000';

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(2));
}

async function waitForServer() {
  for (let i = 0; i < 15; i += 1) {
    try {
      const r = await fetch(`${BASE_URL}/healthz`);
      if (r.ok) return;
    } catch {
      /* warming up */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Server at ${BASE_URL} did not become healthy in time`);
}

async function runHttpBurst() {
  const endpoints = [
    { name: 'healthz', method: 'GET', path: '/healthz', expect: [200] },
    { name: 'ready', method: 'GET', path: '/v1/health/ready', expect: [200] },
    { name: 'approvals_unauth', method: 'GET', path: '/api/launch/approvals', expect: [401] },
    { name: 'ai_status_unauth', method: 'GET', path: '/api/launch/ai/agents/status', expect: [401] },
    {
      name: 'ai_advisory_unauth',
      method: 'POST',
      path: '/api/launch/ai/agents/advisory',
      body: JSON.stringify({ prompt: 'test' }),
      expect: [401],
    },
    { name: 'file_download_unauth', method: 'GET', path: '/api/launch/files/1/download', expect: [401] },
    { name: 'bank_access_unauth', method: 'GET', path: '/api/launch/bank-balances/access', expect: [401] },
    {
      name: 'forged_token',
      method: 'GET',
      path: '/api/launch/approvals',
      headers: { Authorization: 'Bearer eyJhbGciOiJub25lIn0.eyJlbWFpbCI6InByYXRoYW1jaG91aGFuNzNAZ21haWwuY29tIiwicm9sZSI6Im93bmVyIn0.forged' },
      expect: [401],
    },
  ];

  const totalRequests = 160;
  const latencies = [];
  let unexpected = 0;
  let errors = 0;
  let stackTraceLeaks = 0;

  const startMem = process.memoryUsage();
  const tasks = Array.from({ length: totalRequests }, (_, idx) => {
    const target = endpoints[idx % endpoints.length];
    return (async () => {
      const t0 = performance.now();
      try {
        const res = await fetch(`${BASE_URL}${target.path}`, {
          method: target.method,
          headers: {
            'Content-Type': 'application/json',
            ...(target.headers ?? {}),
          },
          body: target.body,
        });
        const text = await res.text();
        latencies.push(performance.now() - t0);
        if (!target.expect.includes(res.status)) {
          unexpected += 1;
          console.error(`Unexpected ${res.status} on ${target.name} (expected ${target.expect})`);
        }
        if (/(\n\s+at\s+.*\.ts:\d+|SyntaxError:)/i.test(text)) {
          stackTraceLeaks += 1;
        }
      } catch (err) {
        errors += 1;
        console.error(`Request error on ${target.name}:`, err?.message ?? err);
      }
    })();
  });

  await Promise.all(tasks);
  const endMem = process.memoryUsage();

  return {
    totalRequests,
    errors,
    unexpected,
    stackTraceLeaks,
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    maxMs: percentile(latencies, 100),
    heapDeltaMb: Number(((endMem.heapUsed - startMem.heapUsed) / (1024 * 1024)).toFixed(2)),
    rssMb: Number((endMem.rss / (1024 * 1024)).toFixed(2)),
  };
}

async function runMalformedFuzz() {
  const checks = [];

  // 1. Malformed JSON to /api/db/notes (parses JSON before requireAuth, so triggers our 400 handler!)
  const badJsonRes = await fetch(`${BASE_URL}/api/db/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad json',
  });
  const badJsonText = await badJsonRes.text();
  checks.push({ name: 'malformed_json', status: badJsonRes.status, pass: badJsonRes.status === 400 && !badJsonText.includes('at ') });

  // 2. Oversized > 1MB payload to /api/db/notes
  const bigBody = JSON.stringify({ title: 'x', content: 'A'.repeat(1_200_000) });
  const bigRes = await fetch(`${BASE_URL}/api/db/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: bigBody,
  });
  const bigText = await bigRes.text();
  checks.push({ name: 'oversized_payload_413', status: bigRes.status, pass: bigRes.status === 413 && !bigText.includes('at ') });

  // 3. Malformed JSON to /api/launch/approvals (triggers launch-ops express.json before auth -> 400 or 401 without stack trace)
  const launchBadJson = await fetch(`${BASE_URL}/api/launch/approvals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"actionType": broken',
  });
  const launchBadText = await launchBadJson.text();
  checks.push({
    name: 'launch_malformed_json',
    status: launchBadJson.status,
    pass: (launchBadJson.status === 400 || launchBadJson.status === 401) && !launchBadText.includes('at '),
  });

  // 4. SQLi & XSS probe in query string + forged auth header
  const sqliRes = await fetch(
    `${BASE_URL}/api/launch/files/1'%20OR%201=1--/download?x=<script>alert(1)</script>`,
    { headers: { Authorization: 'Bearer fake.invalid.token' } },
  );
  const sqliText = await sqliRes.text();
  checks.push({
    name: 'sqli_xss_probe',
    status: sqliRes.status,
    pass: sqliRes.status === 401 && !sqliText.includes('<script>'),
  });

  return checks;
}

async function runAiRouterStorm() {
  const store = createInMemoryQuotaStore();
  const env = {
    GROQ_API_KEYS: 'gk_bad_401, gk_good_1, gk_good_2',
    COHERE_API_KEYS: 'ck_backup_1',
    OPENROUTER_API_KEYS: 'or_blocked_1',
    OPENROUTER_MODEL: 'openai/gpt-4o',
  };

  let successes = 0;
  let pausedCount = 0;
  let key401Calls = 0;

  const fakeFetch = async (input, init) => {
    const auth = init?.headers?.Authorization ?? '';
    if (auth === 'Bearer gk_bad_401') {
      key401Calls += 1;
      return new Response('invalid api key', { status: 401 });
    }
    // Small jitter simulating network latency under concurrent burst
    await new Promise((r) => setTimeout(r, 15));
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: 'storm advisory ok' } }],
        usage: { total_tokens: 10 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const burst = 50;
  const results = await Promise.all(
    Array.from({ length: burst }, (_, i) =>
      runFourAgentAdvisoryCompletion({
        prompt: `Storm request #${i} for alice@example.com ₹50,000`,
        quotaStore: store,
        env,
        fetchImpl: fakeFetch,
      }),
    ),
  );

  for (const r of results) {
    if (r.ok) successes += 1;
    else if (r.code === 'AI_PAUSED_FREE_QUOTA') pausedCount += 1;
  }

  const snap = await getFourAgentStatusSnapshot({ quotaStore: store, env });
  const groq = snap.agents.find((a) => a.id === 'groq');
  const totalRecorded = groq.slots.reduce((acc, s) => acc + s.requestsUsedDaily, 0);
  const badSlot = groq.slots.find((s) => s.slotId === 'slot_1');

  // Verify raw secrets never appear in snapshot
  const snapJson = JSON.stringify(snap);
  const noSecretLeak =
    !snapJson.includes('gk_bad_401') &&
    !snapJson.includes('gk_good_1') &&
    !snapJson.includes('gk_good_2') &&
    !snapJson.includes('ck_backup_1');

  assert.equal(successes, burst, `Expected all ${burst} storm requests to succeed`);
  assert.equal(pausedCount, 0);
  assert.equal(badSlot.disabledReason, 'INVALID_KEY');
  assert.equal(totalRecorded, burst, `Expected monotonic totalRecorded=${burst}, got ${totalRecorded}`);
  assert.equal(noSecretLeak, true, 'Raw API key leaked in AI status snapshot');

  return {
    burst,
    successes,
    totalRecorded,
    key401Calls,
    badKeyDisabled: badSlot.disabledReason,
    noSecretLeak,
  };
}

async function runBackupSwapSafetyCheck() {
  const key = 'stress-test-backup-key-32-chars!!';
  const goodBundle = encryptBackupBundle(
    { tables: { records: [{ id: 1, label: 'known-good' }] } },
    key,
  );
  const files = new Map([[SINGLE_BACKUP_OBJECT_NAME, JSON.stringify(goodBundle)]]);

  const failingAdapter = {
    async findLatest() {
      return files.has(SINGLE_BACKUP_OBJECT_NAME) ? { id: SINGLE_BACKUP_OBJECT_NAME } : null;
    },
    async uploadStaging(name, content) {
      files.set(name, content);
      return { id: name };
    },
    async downloadObject() {
      throw new Error('Simulated Drive read failure during verify step');
    },
    async renameToLatest() {
      throw new Error('Should never promote unverified staging copy');
    },
    async deleteObject(id) {
      files.delete(id);
    },
  };

  const outcome = await runSafeSingleBackupReplacement({
    adapter: failingAdapter,
    encryptionKey: key,
    tables: { records: [{ id: 2, label: 'new-unverified' }] },
  });

  assert.equal(outcome.ok, false);
  assert.equal(outcome.preservedPreviousBackupId, SINGLE_BACKUP_OBJECT_NAME);
  assert.equal(files.has(SINGLE_BACKUP_OBJECT_NAME), true);
  assert.equal(files.size, 1, 'Staging object must be cleaned up on failure');
  return {
    ok: true,
    preservedPreviousBackupId: outcome.preservedPreviousBackupId,
    remainingObjects: files.size,
  };
}

async function main() {
  const unhandled = [];
  process.on('unhandledRejection', (err) => unhandled.push(String(err)));

  await waitForServer();
  const httpBurst = await runHttpBurst();
  const fuzz = await runMalformedFuzz();
  const aiStorm = await runAiRouterStorm();
  const backupSafety = await runBackupSwapSafetyCheck();

  const report = {
    httpBurst,
    fuzz,
    aiStorm,
    backupSafety,
    unhandledRejections: unhandled.length,
  };
  console.log(JSON.stringify(report, null, 2));

  assert.equal(httpBurst.errors, 0, 'HTTP burst had transport errors');
  assert.equal(httpBurst.unexpected, 0, 'HTTP burst had unexpected status codes');
  assert.equal(httpBurst.stackTraceLeaks, 0, 'HTTP burst leaked stack traces');
  assert.ok(fuzz.every((c) => c.pass), `Fuzz check failed: ${JSON.stringify(fuzz)}`);
  assert.equal(unhandled.length, 0, 'Unhandled promise rejections detected');
}

main().catch((err) => {
  console.error('STRESS TEST FAILED:', err);
  process.exit(1);
});
