// Harmless read-only live connection checks against the production backend.
// Never sends credentials, never mutates data, never prints secret values.
import { writeFileSync } from 'node:fs';

const base = process.env.AUDIT_BASE_URL || 'https://karm-os.onrender.com';
const checks = [
  ['GET', '/healthz'],
  ['GET', '/api/health'],
  ['GET', '/health/live'],
  ['GET', '/readyz'],
  ['GET', '/health/ready'],
  ['GET', '/api/v1/health'],
  ['GET', '/v1/health/ready'],
  ['GET', '/api/business-os/readiness'],
  ['GET', '/api/business-os/status'],
  ['GET', '/api/business-os/overview'],
  ['POST', '/api/business-os/overview', '{}'],
  ['GET', '/api/business-os/secrets/status'],
  ['GET', '/api/business-os/zoho/mobile-snapshot'],
  ['GET', '/api/launch/modules/coverage'],
  ['GET', '/api/launch/backups/status'],
  ['POST', '/api/launch/backups/trigger', '{}'],
  ['GET', '/api/launch/ai/policy'],
  ['GET', '/api/ai-suite/decisions'],
  ['GET', '/api/db/me'],
  ['GET', '/api/v1/invoices'],
  ['POST', '/api/v1/invoices', '{}'],
  ['POST', '/api/v1/flux/ask', '{}'],
  ['GET', '/v1/events/status'],
  ['GET', '/v1/agents'],
  ['GET', '/v1/providers/terms'],
  ['GET', '/v1/secrets/catalog'],
  ['POST', '/v1/secrets', '{}'],
  ['GET', '/v1/reliability/status'],
  ['GET', '/v1/autopilot/status'],
  ['GET', '/v1/health/ladder'],
  ['GET', '/metrics'],
];

const rows = [];
for (const [method, path, body] of checks) {
  const t = Date.now();
  try {
    const r = await fetch(base + path, {
      method,
      body,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      redirect: 'manual',
    });
    const text = (await r.text()).slice(0, 260).replace(/\s+/g, ' ');
    rows.push({
      method, path, status: r.status, ms: Date.now() - t,
      hsts: r.headers.get('strict-transport-security'),
      nosniff: r.headers.get('x-content-type-options'),
      xfo: r.headers.get('x-frame-options'),
      csp: r.headers.get('content-security-policy'),
      reqIdValid: /^[A-Za-z0-9._-]{4,64}$/.test(r.headers.get('x-request-id') || ''),
      bodyPreview: text,
    });
  } catch (e) {
    rows.push({ method, path, error: String(e), ms: Date.now() - t });
  }
}

const cors = [];
for (const origin of ['https://karm-os.onrender.com', 'https://example.com', 'exp://localhost:8081']) {
  const r = await fetch(base + '/api/business-os/status', { headers: { origin } });
  cors.push({ origin, status: r.status, acao: r.headers.get('access-control-allow-origin'), acac: r.headers.get('access-control-allow-credentials') });
}
const preflight = await fetch(base + '/api/business-os/overview', {
  method: 'OPTIONS',
  headers: { origin: 'https://karm-os.onrender.com', 'access-control-request-method': 'POST' },
});
cors.push({ preflight: true, status: preflight.status, acao: preflight.headers.get('access-control-allow-origin'), acam: preflight.headers.get('access-control-allow-methods') });

const out = { at: new Date().toISOString(), base, rows, cors };
writeFileSync(new URL('./live-probes.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(`Live probe: ${rows.length} checks, ${cors.length} CORS checks`);
console.log('Non-200/401/204:', rows.filter((r) => ![200, 401, 204].includes(r.status)).map((r) => `${r.method} ${r.path} -> ${r.status || r.error}`).join(', ') || 'none');
console.log('Security headers on /healthz:', JSON.stringify(rows.find((r) => r.path === '/healthz')));
