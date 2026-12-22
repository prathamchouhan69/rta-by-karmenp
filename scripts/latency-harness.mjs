/**
 * Measures real HTTP /v1/health/ready latency and end-to-end SSE push latency
 * (POST /v1/events/ping -> GET /v1/events/stream delta event) on localhost:3000.
 */
const BASE = process.env.RTA_BASE_URL || 'http://127.0.0.1:3000';
const SAMPLES = Number(process.env.RTA_SAMPLES || 30);

function pct(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

function summarize(name, vals) {
  const s = [...vals].sort((a, b) => a - b);
  return { name, count: s.length, p50: pct(s, 50), p95: pct(s, 95), p99: pct(s, 99), worst: Math.round((s[s.length - 1] ?? 0) * 100) / 100 };
}

async function measureReady() {
  const timings = [];
  for (let i = 0; i < SAMPLES; i += 1) {
    const t0 = performance.now();
    const res = await fetch(`${BASE}/v1/health/ready`);
    await res.text();
    timings.push(performance.now() - t0);
  }
  return summarize('GET /v1/health/ready (ms)', timings);
}

async function measureSsePush() {
  const pending = new Map();
  const timings = [];
  const ac = new AbortController();
  const res = await fetch(`${BASE}/v1/events/stream?role=owner`, { signal: ac.signal });
  if (!res.ok || !res.body) throw new Error(`SSE stream failed: HTTP ${res.status}`);

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let helloResolve;
  const helloPromise = new Promise((r) => { helloResolve = r; });

  const pump = (async () => {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let sep;
        while ((sep = buf.indexOf('\n\n')) !== -1) {
          const frame = buf.slice(0, sep);
          buf = buf.slice(sep + 2);
          let evName = 'message';
          let dataRaw = '';
          for (const line of frame.split('\n')) {
            if (line.startsWith('event:')) evName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
          }
          if (evName === 'hello') helloResolve?.();
          if (evName === 'delta' && dataRaw) {
            const parsed = JSON.parse(dataRaw);
            const tag = parsed?.payload?.tag;
            if (tag && pending.has(tag)) {
              const { t0, resolve } = pending.get(tag);
              timings.push(performance.now() - t0);
              pending.delete(tag);
              resolve();
            }
          }
        }
      }
    } catch {
      /* aborted cleanly */
    }
  })();

  await helloPromise;

  for (let i = 0; i < SAMPLES; i += 1) {
    const tag = `h-${Date.now()}-${i}`;
    let resolveFn;
    const wait = new Promise((r) => { resolveFn = r; });
    pending.set(tag, { t0: performance.now(), resolve: resolveFn });
    const postRes = await fetch(`${BASE}/v1/events/ping`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag }),
    });
    if (!postRes.ok) throw new Error(`POST /v1/events/ping failed: ${postRes.status}`);
    await Promise.race([wait, new Promise((_, rej) => setTimeout(() => rej(new Error(`Timeout waiting for ${tag}`)), 3000))]);
  }

  ac.abort();
  await pump;
  return summarize('SSE push POST->delta (ms)', timings);
}

const ready = await measureReady();
const sse = await measureSsePush();
console.log(JSON.stringify({ base: BASE, samples: SAMPLES, results: [ready, sse] }, null, 2));
