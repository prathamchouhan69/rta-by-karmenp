// The law: a number on a KARM screen came from Zoho Books, exactly as Zoho sent it.
// Lossless JSON parser: numbers are preserved as exact strings via lossless-json so trailing zeros and paise are never lost.
import { isLosslessNumber, parse as parseLosslessJson } from 'lossless-json';
import { createZohoMoney } from '@karm/shared';

const MONEY_KEYS = new Set([
  'total', 'sub_total', 'balance', 'tax_total', 'adjustment', 'rate', 'amount',
  'bcy_total', 'bcy_balance', 'bcy_sub_total', 'bcy_rate', 'item_total',
  'discount', 'discount_amount', 'tax_amount', 'tax_percentage', 'payment_made',
  'credits_applied', 'write_off_amount', 'shipping_charge', 'quantity',
  'outstanding_receivable_amount', 'outstanding_payable_amount', 'unused_credits_receivable_amount',
  'outstanding', 'price', 'unit_price', 'unused_credits', 'unused_retainer_payments'
]);

function normalizeLosslessValue(value, key = '') {
  if (value === null || value === undefined) return value;
  if (isLosslessNumber(value)) {
    const raw = value.value;
    if (MONEY_KEYS.has(key)) return createZohoMoney(raw);
    const asNumber = Number(raw);
    return Number.isSafeInteger(asNumber) && String(asNumber) === raw ? asNumber : raw;
  }
  if (typeof value === 'string') {
    return MONEY_KEYS.has(key) ? createZohoMoney(value) : value;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => normalizeLosslessValue(entry));
  }
  if (typeof value === 'object') {
    const result = {};
    for (const [entryKey, entryValue] of Object.entries(value)) {
      result[entryKey] = normalizeLosslessValue(entryValue, entryKey);
    }
    return result;
  }
  return value;
}

export function parseLosslessZohoJson(text) {
  if (typeof text !== 'string' || !text.trim()) return {};
  const parsed = parseLosslessJson(text);
  return normalizeLosslessValue(parsed);
}

const dataCenters = {
  au: 'www.zohoapis.com.au',
  ca: 'www.zohoapis.ca',
  eu: 'www.zohoapis.eu',
  in: 'www.zohoapis.in',
  jp: 'www.zohoapis.jp',
  sa: 'www.zohoapis.sa',
  uk: 'www.zohoapis.uk',
  com: 'www.zohoapis.com'
};
const accountCenters = {
  au: 'accounts.zoho.com.au',
  ca: 'accounts.zohocloud.ca',
  eu: 'accounts.zoho.eu',
  in: 'accounts.zoho.in',
  jp: 'accounts.zoho.jp',
  sa: 'accounts.zoho.sa',
  uk: 'accounts.zoho.uk',
  com: 'accounts.zoho.com'
};

export class ZohoApiError extends Error {
  constructor(message, status = 502, code = 'ZOHO_ERROR', hint = 'Retry shortly or verify your Zoho Books connection in Settings.') {
    super(message);
    this.name = 'ZohoApiError';
    this.status = status;
    this.code = code;
    this.hint = hint;
  }
}

export function validateZohoConfig(env) {
  const dc = (env.ZOHO_DC ?? 'in').toLowerCase();
  if (!dataCenters[dc]) throw new Error(`Unsupported ZOHO_DC "${dc}"`);
  const required = ['ZOHO_CLIENT_ID', 'ZOHO_CLIENT_SECRET', 'ZOHO_REFRESH_TOKEN', 'ZOHO_ORG_ID'];
  const missing = required.filter((name) => !env[name] || env[name].startsWith('replace-'));
  if (missing.length) throw new Error(`Live Zoho mode requires: ${missing.join(', ')}`);
  return { dc, apiHost: dataCenters[dc], accountsHost: accountCenters[dc] };
}

export function selectZohoOrganization(organizations, organizationId) {
  if (!Array.isArray(organizations)) return null;
  return organizations.find((organization) => String(organization?.organization_id) === String(organizationId)) ?? null;
}

const waitMs = (ms) => new Promise((resolveDelay) => setTimeout(resolveDelay, ms));

export class ZohoBooksClient {
  constructor(env, fetchImpl = fetch) {
    this.env = env;
    this.fetch = fetchImpl;
    this.config = validateZohoConfig(env);
    this.accessToken = null;
    this.expiresAt = 0;
    this.refreshPromise = null;
  }

  async getAccessToken(forceRefresh = false) {
    if (!forceRefresh && this.accessToken && this.expiresAt > Date.now() + 60_000) return this.accessToken;
    if (this.refreshPromise) return this.refreshPromise;

    this.refreshPromise = (async () => {
      const url = `https://${this.config.accountsHost}/oauth/v2/token`;
      const form = new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: this.env.ZOHO_CLIENT_ID,
        client_secret: this.env.ZOHO_CLIENT_SECRET,
        refresh_token: this.env.ZOHO_REFRESH_TOKEN
      });
      let response;
      try {
        response = await this.fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form,
          signal: AbortSignal.timeout(15000)
        });
      } catch (error) {
        throw new ZohoApiError(
          `Could not reach Zoho authentication service: ${error.message}`,
          502,
          'ZOHO_AUTH_UNAVAILABLE',
          'Check internet connectivity and ZOHO_DC configuration.'
        );
      }
      const payload = await this.readJson(response);
      if (!response.ok || !payload.access_token) {
        throw new ZohoApiError(
          'Zoho authentication failed; check the data centre, client, and refresh-token configuration',
          502,
          'ZOHO_AUTH_FAILED',
          'Re-authorize Zoho Books OAuth credentials following SETUP_ME.md.'
        );
      }
      this.accessToken = payload.access_token;
      this.expiresAt = Date.now() + (Number(payload.expires_in) || 3600) * 1000;
      return this.accessToken;
    })();

    try {
      return await this.refreshPromise;
    } finally {
      this.refreshPromise = null;
    }
  }

  async request(method, resource, { query = {}, body, includeOrganization = true } = {}) {
    const path = resource.replace(/^\/+/, '');
    if (!/^[a-z0-9/_-]+$/i.test(path)) throw new Error('Invalid internal Zoho resource path');
    const url = new URL(`https://${this.config.apiHost}/books/v3/${path}`);
    if (includeOrganization) url.searchParams.set('organization_id', this.env.ZOHO_ORG_ID);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
    }

    let authRefreshed = false;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const token = await this.getAccessToken(authRefreshed && attempt > 0);
      let response;
      try {
        response = await this.fetch(url, {
          method,
          headers: {
            Authorization: `Zoho-oauthtoken ${token}`,
            Accept: 'application/json',
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          signal: AbortSignal.timeout(15000)
        });
      } catch (error) {
        throw new ZohoApiError(
          `Zoho Books request failed: ${error.message}`,
          502,
          'ZOHO_UPSTREAM_UNAVAILABLE',
          'Zoho Books did not respond in time. Try again in a moment.'
        );
      }
      if (response.status === 429 && attempt < 2) {
        const retryAfterSec = Number(response.headers?.get?.('Retry-After') || 0);
        const backoffMs = retryAfterSec > 0 ? Math.min(retryAfterSec * 1000, 2000) : 250 * (attempt + 1);
        await waitMs(backoffMs);
        continue;
      }
      const payload = await this.readJson(response);
      const isRetryableMethod = method === 'GET' || (method === 'POST' && body && typeof body === 'object' && body.idempotencyKey);
      if (response.status === 401 && !authRefreshed && isRetryableMethod) {
        this.accessToken = null;
        authRefreshed = true;
        continue;
      }
      if (!response.ok || (payload.code !== undefined && payload.code !== 0)) {
        const status = response.status === 429 ? 503 : 502;
        throw new ZohoApiError(
          `Zoho Books rejected the request${payload.message ? `: ${payload.message}` : ''}${payload.code === undefined ? '' : ` (Zoho code ${payload.code})`}`,
          status,
          response.status === 429 ? 'ZOHO_RATE_LIMITED' : 'ZOHO_REQUEST_REJECTED',
          response.status === 429 ? 'Zoho Books rate limit reached. Wait briefly and retry.' : 'Verify the fields against Zoho Books requirements.'
        );
      }
      return payload;
    }
    throw new ZohoApiError('Zoho authorization expired; retry the request', 502, 'ZOHO_AUTH_FAILED', 'Sign in again or refresh Zoho OAuth credentials.');
  }

  async requestBinary(resource, { query = {}, accept = 'application/pdf' } = {}) {
    const path = resource.replace(/^\/+/, '');
    if (!/^[a-z0-9/_-]+$/i.test(path)) throw new Error('Invalid internal Zoho resource path');
    const url = new URL(`https://${this.config.apiHost}/books/v3/${path}`);
    url.searchParams.set('organization_id', this.env.ZOHO_ORG_ID);
    url.searchParams.set('accept', 'pdf');
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
    }

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const token = await this.getAccessToken(attempt === 1);
      const response = await this.fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Zoho-oauthtoken ${token}`,
          Accept: accept
        },
        signal: AbortSignal.timeout(20000)
      });
      if (response.status === 401 && attempt === 0) {
        this.accessToken = null;
        continue;
      }
      if (!response.ok) {
        throw new ZohoApiError(`Zoho PDF request failed with HTTP ${response.status}`, 502, 'ZOHO_PDF_FAILED', 'Open the document directly in Zoho Books to download the PDF.');
      }
      return new Uint8Array(await response.arrayBuffer());
    }
    throw new ZohoApiError('Zoho PDF authorization failed', 502, 'ZOHO_AUTH_FAILED', 'Refresh Zoho OAuth credentials.');
  }

  async readJson(response) {
    try {
      const text = await response.text();
      return parseLosslessZohoJson(text);
    } catch {
      return {};
    }
  }
}
