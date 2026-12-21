export class ProviderError extends Error {
  constructor(message, { status = 0, retryable = false, retryAfterMs = null, rotated = false } = {}) {
    super(message);
    this.status = status;
    this.retryable = retryable;
    this.retryAfterMs = retryAfterMs;
    this.rotated = rotated;
    this.code = 'PROVIDER_ERROR';
  }
}

export function parseRetryAfterHeaderMs(headers, nowMs = Date.now(), maxMs = 900_000) {
  if (!headers || typeof headers.get !== 'function') return null;
  const raw = headers.get('retry-after')?.trim();
  if (!raw) return null;
  const sec = Number(raw);
  if (Number.isFinite(sec) && sec >= 0) {
    return Math.min(maxMs, Math.max(1000, Math.round(sec * 1000)));
  }
  const asDate = Date.parse(raw);
  if (Number.isFinite(asDate) && asDate > nowMs) {
    return Math.min(maxMs, Math.max(1000, Math.round(asDate - nowMs)));
  }
  return null;
}

// One adapter for any OpenAI-compatible chat endpoint with automatic multi-key 429/rate-limit rotation. Keys stay on the server.
export class Gateway {
  constructor({
    name,
    base,
    key = '',
    keys = [],
    fetchFn = fetch,
    timeoutMs = 60000,
    cooldownMs = 60000,
    now = () => Date.now(),
  }) {
    const dedup = [];
    const seen = new Set();
    for (const candidate of [...(Array.isArray(keys) ? keys : []), key]) {
      const k = String(candidate || '').trim();
      if (!k || seen.has(k)) continue;
      seen.add(k);
      dedup.push(k);
    }
    this.name = name;
    this.base = String(base || '').replace(/\/$/, '');
    this.keys = dedup;
    this.key = dedup[0] || '';
    this.fetchFn = fetchFn;
    this.timeoutMs = timeoutMs;
    this.cooldownMs = cooldownMs;
    this.now = now;
    this.cooldowns = new Map(); // slotIndex -> untilMs
    this.cursor = 0;
    this.stats = { requests: 0, rateLimits: 0, rotations: 0 };
  }

  get enabled() {
    return !!this.base && (this.name === 'omniroute' || this.keys.length > 0);
  }

  #slotOrder() {
    if (this.keys.length === 0) return [-1];
    const nowMs = this.now();
    const healthy = [];
    const cooling = [];
    for (let i = 0; i < this.keys.length; i++) {
      const until = this.cooldowns.get(i) || 0;
      if (until > nowMs) cooling.push({ idx: i, until });
      else {
        if (until > 0) this.cooldowns.delete(i);
        healthy.push(i);
      }
    }
    if (healthy.length > 0) {
      const start = this.cursor % healthy.length;
      const ordered = [...healthy.slice(start), ...healthy.slice(0, start)];
      if (healthy.length > 1) this.cursor = (this.cursor + 1) % healthy.length;
      return ordered;
    }
    cooling.sort((a, b) => a.until - b.until);
    return cooling.map((c) => c.idx);
  }

  #markCooldown(slotIdx, status, retryAfterMs) {
    if (slotIdx < 0) return;
    const nowMs = this.now();
    let duration = 0;
    if (status === 429) {
      this.stats.rateLimits += 1;
      duration = retryAfterMs ?? this.cooldownMs;
    } else if (status === 401 || status === 403) {
      duration = Math.max(this.cooldownMs, 600_000);
    } else if (status === 402) {
      duration = Math.max(this.cooldownMs, 300_000);
    } else if (status >= 500 || status === 408) {
      duration = Math.min(this.cooldownMs, 15_000);
    }
    if (duration > 0) this.cooldowns.set(slotIdx, nowMs + duration);
  }

  healthSnapshot() {
    const nowMs = this.now();
    const coolingSlots = [...this.cooldowns.values()].filter((u) => u > nowMs).length;
    return {
      name: this.name,
      keyCount: this.keys.length,
      healthySlots: Math.max(0, this.keys.length - coolingSlots),
      coolingSlots,
      requests: this.stats.requests,
      rateLimits: this.stats.rateLimits,
      rotations: this.stats.rotations,
    };
  }

  async #call(path, init, apiKey) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.timeoutMs);
    try {
      return await this.fetchFn(`${this.base}${path}`, {
        ...init,
        signal: ctl.signal,
        headers: {
          'content-type': 'application/json',
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          ...(init.headers || {}),
        },
      });
    } catch (e) {
      throw new ProviderError(e.name === 'AbortError' ? 'Model timed out' : 'Could not reach the model gateway', { retryable: true });
    } finally {
      clearTimeout(timer);
    }
  }

  async listModels() {
    const order = this.#slotOrder();
    let lastErr = null;
    for (let i = 0; i < order.length; i++) {
      const slotIdx = order[i];
      const apiKey = slotIdx >= 0 ? this.keys[slotIdx] : '';
      const res = await this.#call('/models', { method: 'GET' }, apiKey);
      if (res.ok) return res.json();
      const retryAfterMs = parseRetryAfterHeaderMs(res.headers, this.now());
      this.#markCooldown(slotIdx, res.status, retryAfterMs);
      lastErr = new ProviderError(`Model list failed (${res.status})`, {
        status: res.status,
        retryable: res.status === 429 || res.status >= 500,
        retryAfterMs,
      });
      if (![401, 402, 403, 429, 502, 503, 504].includes(res.status) || i === order.length - 1) break;
      this.stats.rotations += 1;
    }
    throw lastErr || new ProviderError('Model list failed', { status: 0, retryable: true });
  }

  async chat({ model, messages, temperature = 0.2, maxTokens = 1500, json = false }) {
    const body = { model, messages, temperature, max_tokens: maxTokens, ...(json ? { response_format: { type: 'json_object' } } : {}) };
    const order = this.#slotOrder();
    let lastErr = null;
    for (let i = 0; i < order.length; i++) {
      const slotIdx = order[i];
      const apiKey = slotIdx >= 0 ? this.keys[slotIdx] : '';
      this.stats.requests += 1;
      const t0 = this.now();
      const res = await this.#call('/chat/completions', { method: 'POST', body: JSON.stringify(body) }, apiKey);
      let data = null;
      try { data = await res.json(); } catch { /* handled below */ }
      if (!res.ok || data?.error) {
        const st = Number(res.status || data?.error?.code || 0) || 0;
        const retryAfterMs = parseRetryAfterHeaderMs(res.headers, this.now());
        this.#markCooldown(slotIdx, st, retryAfterMs);
        lastErr = new ProviderError(String(data?.error?.message || `Model error ${st}`).slice(0, 160), {
          status: st,
          retryable: st === 429 || st >= 500 || st === 408,
          retryAfterMs,
          rotated: i > 0,
        });
        const shouldRotate = [401, 402, 403, 408, 429].includes(st) || st >= 500;
        if (shouldRotate && i < order.length - 1) {
          this.stats.rotations += 1;
          continue;
        }
        throw lastErr;
      }
      const text = data?.choices?.[0]?.message?.content;
      if (typeof text !== 'string' || !text.trim()) {
        throw new ProviderError('Model returned an empty answer', { retryable: true });
      }
      return {
        text,
        model: data.model || model,
        usage: data.usage || null,
        latencyMs: Math.max(0, this.now() - t0),
        keySlot: slotIdx >= 0 ? slotIdx + 1 : 1,
        rotated: i > 0,
      };
    }
    throw lastErr || new ProviderError('No live API key slots available', { status: 429, retryable: true });
  }
}
