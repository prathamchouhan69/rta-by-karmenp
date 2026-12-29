import { buildHealthSnapshot, buildProviderRequest, extractGatewayReplyText } from './nativeProtocols.js';
import {
  classifyGatewayFailure, computeBackoffMs, detectQuotaExhaustion,
  extractRetryAfterFromBodyMs, parseQuotaHeaders, parseRetryAfterHeaderMs, shouldPreCoolSlot,
} from './rateLimit.js';

export { parseRetryAfterHeaderMs, extractRetryAfterFromBodyMs, detectQuotaExhaustion, computeBackoffMs };

export class ProviderError extends Error {
  constructor(message, { status = 0, retryable = false, retryAfterMs = null, rotated = false, quotaExhausted = false } = {}) {
    super(message);
    Object.assign(this, { status, retryable, retryAfterMs, rotated, quotaExhausted, code: 'PROVIDER_ERROR' });
  }
}

// Adapter for OpenAI-compatible, Anthropic Messages, and AWS Bedrock Converse endpoints
// with multi-key 429 rotation, exponential backoff, proactive pre-cooling, and circuit breaker.
export class Gateway {
  constructor({
    name, base, key = '', keys = [], model = '', secretAccessKey = '', region = '', fetchFn = fetch, timeoutMs = 60000, cooldownMs = 60000,
    maxCooldownMs = 900_000, strategy = 'round-robin', breakerThreshold = 3, breakerOpenMs = 90_000,
    proactiveRotatePct = 5, now = () => Date.now(), rng = Math.random,
  }) {
    const dedup = [...new Set([...(Array.isArray(keys) ? keys : []), key].map((c) => String(c || '').trim()).filter(Boolean))];
    this.name = name;
    this.base = String(base || '').replace(/\/$/, '');
    this.keys = dedup;
    this.key = dedup[0] || '';
    this.model = String(model || '').trim();
    this.secretAccessKey = String(secretAccessKey || '').trim();
    this.region = String(region || '').trim();
    this.fetchFn = fetchFn;
    this.timeoutMs = timeoutMs;
    this.cooldownMs = cooldownMs;
    this.maxCooldownMs = maxCooldownMs;
    this.strategy = strategy;
    this.breakerThreshold = Math.max(1, breakerThreshold);
    this.breakerOpenMs = Math.max(5_000, breakerOpenMs);
    this.proactiveRotatePct = Math.max(0, Math.min(50, proactiveRotatePct));
    this.now = now;
    this.rng = rng;

    this.cooldowns = new Map();
    this.slotStats = new Map();
    this.cursor = 0;
    this.circuitState = 'closed';
    this.circuitOpenUntil = 0;
    this.consecutiveProviderFailures = 0;
    this.events = [];
    this.stats = { requests: 0, successes: 0, errors: 0, rateLimits: 0, rotations: 0, proactiveRotations: 0 };
  }

  get enabled() {
    if (this.name === 'bedrock') return !!(this.base && this.key && this.secretAccessKey && this.region);
    return !!this.base && (this.name === 'omniroute' || this.keys.length > 0);
  }

  #ensureSlot(slotIdx) {
    let st = this.slotStats.get(slotIdx);
    if (!st) {
      st = { requests: 0, successes: 0, errors: 0, rateLimits: 0, consecutiveFailures: 0, emaLatencyMs: null, lastStatus: null, lastUsedAt: 0, rateLimit: null };
      this.slotStats.set(slotIdx, st);
    }
    return st;
  }

  #pushEvent(kind, message) {
    this.events.unshift({ at: new Date(this.now()).toISOString(), kind, message });
    if (this.events.length > 40) this.events.length = 40;
  }

  getCircuitState(nowMs = this.now()) {
    if (this.circuitState === 'open' && nowMs >= this.circuitOpenUntil) {
      this.circuitState = 'half-open';
      this.#pushEvent('circuit_half_open', `${this.name} circuit moved to half-open`);
    }
    return this.circuitState;
  }

  resetCooldowns() {
    const cleared = this.cooldowns.size;
    this.cooldowns.clear();
    for (const st of this.slotStats.values()) st.consecutiveFailures = 0;
    this.circuitState = 'closed';
    this.circuitOpenUntil = 0;
    this.consecutiveProviderFailures = 0;
    this.#pushEvent('cooldown_reset', `${this.name} cooldowns and circuit manually reset`);
    return cleared;
  }

  #slotOrder() {
    if (this.keys.length === 0) return [-1];
    const nowMs = this.now();
    const healthy = [];
    const cooling = [];
    for (let i = 0; i < this.keys.length; i++) {
      const entry = this.cooldowns.get(i);
      if (entry && entry.until > nowMs) cooling.push({ idx: i, ...entry });
      else {
        if (entry) this.cooldowns.delete(i);
        healthy.push(i);
      }
    }
    if (healthy.length > 0) {
      if (this.strategy === 'round-robin' && healthy.length > 1) {
        const start = this.cursor % healthy.length;
        const ordered = [...healthy.slice(start), ...healthy.slice(0, start)];
        this.cursor = (this.cursor + 1) % healthy.length;
        return ordered;
      }
      if (this.strategy === 'least-used' && healthy.length > 1) {
        return [...healthy].sort((a, b) => this.#ensureSlot(a).requests - this.#ensureSlot(b).requests);
      }
      if (this.strategy === 'lowest-latency' && healthy.length > 1) {
        return [...healthy].sort((a, b) => {
          const la = this.#ensureSlot(a).emaLatencyMs ?? Number.MAX_SAFE_INTEGER;
          const lb = this.#ensureSlot(b).emaLatencyMs ?? Number.MAX_SAFE_INTEGER;
          return la - lb || a - b;
        });
      }
      return healthy;
    }
    const nonQuarantined = cooling.filter((c) => !c.quarantined).sort((a, b) => a.until - b.until);
    if (nonQuarantined.length > 0) return nonQuarantined.map((c) => c.idx);
    cooling.sort((a, b) => a.until - b.until);
    return cooling.map((c) => c.idx);
  }

  #applyQuotaHeaders(slotIdx, headers) {
    if (slotIdx < 0) return;
    const nowMs = this.now();
    const quota = parseQuotaHeaders(headers, nowMs);
    if (!quota) return;
    this.#ensureSlot(slotIdx).rateLimit = quota;
    if (this.keys.length < 2) return;
    const waitMs = shouldPreCoolSlot(quota, this.proactiveRotatePct, nowMs, this.cooldownMs, this.maxCooldownMs);
    if (waitMs === null) return;
    const existing = this.cooldowns.get(slotIdx);
    if (!existing || existing.until <= nowMs) {
      this.cooldowns.set(slotIdx, { until: nowMs + waitMs, quarantined: false, reason: 'proactive quota pre-cool' });
      this.stats.proactiveRotations += 1;
      this.#pushEvent('proactive_rotated', `${this.name} slot #${slotIdx + 1} pre-cooled (${Math.ceil(waitMs / 1000)}s)`);
    }
  }

  #markSuccess(slotIdx, latencyMs, status = 200) {
    const nowMs = this.now();
    this.stats.successes += 1;
    this.consecutiveProviderFailures = 0;
    if (this.circuitState !== 'closed') {
      this.circuitState = 'closed';
      this.circuitOpenUntil = 0;
      this.#pushEvent('circuit_closed', `${this.name} recovered — circuit closed`);
    }
    if (slotIdx >= 0) {
      const st = this.#ensureSlot(slotIdx);
      st.successes += 1;
      st.consecutiveFailures = 0;
      st.lastStatus = status;
      st.lastUsedAt = nowMs;
      st.emaLatencyMs = st.emaLatencyMs === null ? Math.round(latencyMs) : Math.round(st.emaLatencyMs * 0.7 + latencyMs * 0.3);
      this.cooldowns.delete(slotIdx);
    }
  }

  #markCooldown(slotIdx, status, retryAfterMs, errorBody = '', allExhausted = false) {
    const nowMs = this.now();
    this.stats.errors += 1;
    let consecutive = 1;
    if (slotIdx >= 0) {
      const st = this.#ensureSlot(slotIdx);
      st.errors += 1;
      st.lastStatus = status;
      st.lastUsedAt = nowMs;
      st.consecutiveFailures += 1;
      consecutive = st.consecutiveFailures;
      if (status === 429) st.rateLimits += 1;
    }
    if (status === 429) this.stats.rateLimits += 1;

    const cls = classifyGatewayFailure({
      status, consecutive, retryAfterMs, errorBody,
      cooldownMs: this.cooldownMs, maxCooldownMs: this.maxCooldownMs, rng: this.rng,
    });
    if (cls.kind) this.#pushEvent(cls.kind, `${this.name} slot #${slotIdx + 1}: ${cls.reason}`);
    if (slotIdx >= 0 && cls.duration > 0) {
      this.cooldowns.set(slotIdx, { until: nowMs + cls.duration, quarantined: cls.quarantined, reason: cls.reason });
    }
    if (allExhausted || this.circuitState === 'half-open') {
      this.consecutiveProviderFailures += 1;
      if (this.circuitState === 'half-open' || this.consecutiveProviderFailures >= this.breakerThreshold) {
        this.circuitState = 'open';
        this.circuitOpenUntil = nowMs + this.breakerOpenMs;
        this.#pushEvent('circuit_opened', `${this.name} circuit opened for ${Math.ceil(this.breakerOpenMs / 1000)}s`);
      }
    }
    return { quotaExhausted: cls.quotaExhausted, duration: cls.duration };
  }

  healthSnapshot() {
    const nowMs = this.now();
    return buildHealthSnapshot({
      name: this.name, strategy: this.strategy, circuitState: this.getCircuitState(nowMs),
      keys: this.keys, cooldowns: this.cooldowns, slotStats: this.slotStats,
      stats: this.stats, events: this.events, nowMs,
    });
  }

  async #call(path, init, apiKey) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.timeoutMs);
    try {
      return await this.fetchFn(`${this.base}${path}`, {
        ...init,
        signal: ctl.signal,
        headers: { 'content-type': 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}), ...(init.headers || {}) },
      });
    } catch (e) {
      throw new ProviderError(e.name === 'AbortError' ? 'Model timed out' : 'Could not reach the model gateway', { retryable: true });
    } finally {
      clearTimeout(timer);
    }
  }

  async listModels() {
    if (this.name === 'bedrock') {
      return { data: this.model ? [{ id: this.model }] : [] };
    }
    const order = this.#slotOrder();
    let lastErr = null;
    for (let i = 0; i < order.length; i++) {
      const slotIdx = order[i];
      const apiKey = slotIdx >= 0 ? this.keys[slotIdx] : '';
      const headers = this.name === 'anthropic'
        ? { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', Authorization: undefined }
        : {};
      if (this.name === 'anthropic') delete headers.Authorization;
      const res = await this.#call('/models', { method: 'GET', headers }, this.name === 'anthropic' ? '' : apiKey);
      this.#applyQuotaHeaders(slotIdx, res.headers);
      if (res.ok) return res.json();
      const retryAfterMs = parseRetryAfterHeaderMs(res.headers, this.now(), this.maxCooldownMs);
      this.#markCooldown(slotIdx, res.status, retryAfterMs, await res.text().catch(() => ''), i === order.length - 1);
      lastErr = new ProviderError(`Model list failed (${res.status})`, { status: res.status, retryable: res.status === 429 || res.status === 413 || res.status === 529 || res.status >= 500, retryAfterMs });
      if (![401, 402, 403, 429, 502, 503, 504, 529].includes(res.status) || i === order.length - 1) break;
      this.stats.rotations += 1;
    }
    throw lastErr || new ProviderError('Model list failed', { status: 0, retryable: true });
  }

  async chat({ model, messages, temperature = 0.2, maxTokens = 1500, json = false }) {
    const order = this.#slotOrder();
    let lastErr = null;
    for (let i = 0; i < order.length; i++) {
      const slotIdx = order[i];
      const apiKey = slotIdx >= 0 ? this.keys[slotIdx] : '';
      this.stats.requests += 1;
      if (slotIdx >= 0) this.#ensureSlot(slotIdx).requests += 1;
      const t0 = this.now();

      const targetModel = model || this.model;
      if (this.name === 'bedrock' && !targetModel) throw new ProviderError('Bedrock model ID is not configured', { status: 400 });
      const req = buildProviderRequest({
        name: this.name, base: this.base, model: targetModel, apiKey: apiKey || this.key,
        secretAccessKey: this.secretAccessKey, region: this.region,
        messages, temperature, maxTokens, json, nowMs: this.now(),
      });
      const res = await this.#call(req.path, { method: 'POST', body: req.body, headers: req.headers }, req.bearerKey);

      let data = null;
      let rawText = '';
      try { rawText = await res.text(); data = JSON.parse(rawText); } catch { /* handled below */ }
      if (!res.ok || data?.error) {
        this.#applyQuotaHeaders(slotIdx, res.headers);
        const st = Number(res.status || data?.error?.code || 0) || 0;
        const retryAfterMs = parseRetryAfterHeaderMs(res.headers, this.now(), this.maxCooldownMs);
        const { quotaExhausted } = this.#markCooldown(slotIdx, st, retryAfterMs, rawText, i === order.length - 1);
        lastErr = new ProviderError(String(data?.error?.message || `Model error ${st}`).slice(0, 160), { status: st, retryable: st === 429 || st === 413 || st === 529 || st >= 500 || st === 408, retryAfterMs, rotated: i > 0, quotaExhausted });
        if (([401, 402, 403, 408, 429, 529].includes(st) || st >= 500) && i < order.length - 1) { this.stats.rotations += 1; continue; }
        throw lastErr;
      }
      const text = extractGatewayReplyText(this.name, data);
      if (typeof text !== 'string' || !text.trim()) throw new ProviderError('Model returned an empty answer', { retryable: true });
      const latencyMs = Math.max(0, this.now() - t0);
      this.#markSuccess(slotIdx, latencyMs, res.status || 200);
      this.#applyQuotaHeaders(slotIdx, res.headers);
      return { text, model: data.model || model || this.model, usage: data.usage || null, latencyMs, keySlot: slotIdx >= 0 ? slotIdx + 1 : 1, rotated: i > 0 };
    }
    throw lastErr || new ProviderError('No live API key slots available', { status: 429, retryable: true });
  }
}
