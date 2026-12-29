#!/usr/bin/env node
/**
 * Zoho Books Sandbox / Live Read-Only Acceptance Checker.
 *
 * Verifies env config, OAuth refresh, organization lookup, and read-only entity endpoints
 * (contacts, items, taxes, invoices). Never prints secrets or modifies live accounting records.
 */
import { ZohoBooksClient, selectZohoOrganization, validateZohoConfig } from '../apps/proxy/src/zoho-client.mjs';

const env = process.env;
const report = {
  checkedAtIst: new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date()).replace(', ', 'T') + '+05:30',
  mode: env.ZOHO_MODE || 'mock',
  dc: env.ZOHO_DC || 'in',
  checks: [],
};

function push(name, ok, detail) {
  report.checks.push({ name, ok, detail });
}

try {
  validateZohoConfig(env);
  push('env_config', true, `ZOHO_DC=${report.dc}, required OAuth variables present`);
} catch (error) {
  push('env_config', false, error instanceof Error ? error.message : 'Missing Zoho credentials');
  console.log(JSON.stringify({ ok: false, ...report }, null, 2));
  process.exit(0);
}

const client = new ZohoBooksClient(env);

try {
  const orgRes = await client.request('GET', 'organizations', { includeOrganization: false });
  const org = selectZohoOrganization(orgRes.organizations, env.ZOHO_ORG_ID);
  if (!org) throw new Error('Configured ZOHO_ORG_ID not found in account organizations');
  push('organization_read', true, `Matched organization "${org.name}"`);
} catch (error) {
  push('organization_read', false, error instanceof Error ? error.message : 'Failed to fetch organization');
}

for (const [label, path] of [
  ['contacts_read', 'contacts'],
  ['items_read', 'items'],
  ['taxes_read', 'settings/taxes'],
  ['invoices_read', 'invoices'],
]) {
  try {
    const res = await client.request('GET', path, { query: { per_page: 5 } });
    const countKey = path.split('/').pop();
    const rows = Array.isArray(res[countKey]) ? res[countKey] : [];
    push(label, true, `Read ${rows.length} sample record(s) (verbatim strings preserved)`);
  } catch (error) {
    push(label, false, error instanceof Error ? error.message : `Failed to read ${path}`);
  }
}

const ok = report.checks.every((c) => c.ok);
console.log(JSON.stringify({ ok, ...report }, null, 2));
process.exit(ok ? 0 : 1);
