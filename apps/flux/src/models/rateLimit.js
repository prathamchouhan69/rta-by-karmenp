function parseDurationHintMs(raw) {
  const normalized = String(raw || '').toLowerCase();
  if (/^\d+(?:\.\d+)?ms$/.test(normalized)) return parseFloat(normalized);
  let total = 0;
  let matched = false;
  const regex = /(\d+(?:\.\d+)?)(h|m(?!s)|ms|s)/g;
  let m;
  while ((m = regex.exec(normalized)) !== null) {
    matched = true;
    const num = parseFloat(m[1]);
    const unit = m[2];
    if (unit === 'h') total += num * 3_600_000;
    else if (unit === 'm') total += num * 60_000;
    else if (unit === 's') total += num * 1000;
    else if (unit === 'ms') total += num;
  }
  return matched && total > 0 ? total : null;
}

export function parseRetryAfterHeaderMs(headers, nowMs = Date.now(), maxMs = 900_000) {
  if (!headers || typeof headers.get !== 'function') return null;
  const raw = headers.get('retry-after')?.trim();
  if (raw) {
    const sec = Number(raw);
    if (Number.isFinite(sec) && sec >= 0) {
      return Math.min(maxMs, Math.max(1000, Math.round(sec * 1000)));
    }
    const asDate = Date.parse(raw);
    if (Number.isFinite(asDate) && asDate > nowMs) {
      return Math.min(maxMs, Math.max(1000, Math.round(asDate - nowMs)));
    }
  }
  for (const name of ['x-ratelimit-reset-requests', 'x-ratelimit-reset-tokens', 'x-ratelimit-reset']) {
    const hint = headers.get(name)?.trim();
    if (!hint) continue;
    const dur = parseDurationHintMs(hint);
    if (dur !== null) return Math.min(maxMs, Math.max(1000, Math.round(dur)));
    const epoch = Number(hint);
    if (Number.isFinite(epoch)) {
      const delta = epoch > 1_000_000_000 ? epoch * 1000 - nowMs : epoch * 1000;
      if (delta > 0) return Math.min(maxMs, Math.max(1000, Math.round(delta)));
    }
  }
  return null;
}

export function extractRetryAfterFromBodyMs(bodyText, maxMs = 900_000) {
  if (!bodyText || typeof bodyText !== 'string') return null;
  const snippet = bodyText.slice(0, 2048);
  const retryDelayField = snippet.match(/"retryDelay"\s*:\s*"([^"]+)"/i);
  if (retryDelayField?.[1]) {
    const dur = parseDurationHintMs(retryDelayField[1]);
    if (dur !== null) return Math.min(maxMs, Math.max(1000, Math.round(dur)));
  }
  const prose = snippet.match(/try again in\s+((?:\d+(?:\.\d+)?(?:h|m|ms|s)\s*)+)/i);
  if (prose?.[1]) {
    const dur = parseDurationHintMs(prose[1].replace(/\s+/g, ''));
    if (dur !== null) return Math.min(maxMs, Math.max(1000, Math.round(dur)));
  }
  return null;
}

export function detectQuotaExhaustion(bodyText) {
  if (!bodyText || typeof bodyText !== 'string') return false;
  const lower = bodyText.slice(0, 2048).toLowerCase();
  return (
    lower.includes('insufficient_quota') ||
    lower.includes('exceeded your current quota') ||
    lower.includes('daily limit') ||
    lower.includes('requests per day') ||
    lower.includes('billing_hard_limit') ||
    lower.includes('credit balance is too low')
  );
}

export function computeBackoffMs(consecutiveFailures, baseMs, maxMs, rng = Math.random) {
  const exp = Math.min(Math.max(0, consecutiveFailures - 1), 6);
  const raw = Math.min(maxMs, baseMs * Math.pow(2, exp));
  const jitter = raw * 0.15 * (rng() * 2 - 1);
  return Math.min(maxMs, Math.max(1000, Math.round(raw + jitter)));
}

export function parseQuotaHeaders(headers, nowMs) {
  if (!headers || typeof headers.get !== 'function') return null;
  const readInt = (names) => {
    for (const n of names) {
      const v = headers.get(n)?.trim();
      if (!v) continue;
      const num = Number(v);
      if (Number.isFinite(num) && num >= 0) return Math.floor(num);
    }
    return null;
  };
  const remainingRequests = readInt([
    'x-ratelimit-remaining-requests',
    'anthropic-ratelimit-requests-remaining',
    'x-ratelimit-remaining',
  ]);
  const limitRequests = readInt([
    'x-ratelimit-limit-requests',
    'anthropic-ratelimit-requests-limit',
    'x-ratelimit-limit',
  ]);
  const remainingTokens = readInt(['x-ratelimit-remaining-tokens', 'anthropic-ratelimit-tokens-remaining']);
  const limitTokens = readInt(['x-ratelimit-limit-tokens', 'anthropic-ratelimit-tokens-limit']);
  if (
    remainingRequests === null &&
    limitRequests === null &&
    remainingTokens === null &&
    limitTokens === null
  ) {
    return null;
  }
  const resetDelta = parseRetryAfterHeaderMs(headers, nowMs, 3_600_000);
  return {
    remainingRequests,
    limitRequests,
    remainingTokens,
    limitTokens,
    resetAtMs: resetDelta !== null ? nowMs + resetDelta : null,
  };
}

export function classifyGatewayFailure({ status, consecutive, retryAfterMs, errorBody, cooldownMs, maxCooldownMs, rng }) {
  const effectiveRetryMs = retryAfterMs ?? extractRetryAfterFromBodyMs(errorBody, maxCooldownMs);
  const quotaExhausted = detectQuotaExhaustion(errorBody);
  if (status === 429) {
    if (quotaExhausted) {
      return {
        duration: Math.max(cooldownMs, Math.min(Math.max(maxCooldownMs, 1_800_000), effectiveRetryMs ?? 1_800_000)),
        quarantined: true,
        quotaExhausted: true,
        kind: 'quota_exhausted',
        reason: 'HTTP 429 daily/billing quota exhausted',
      };
    }
    const duration = effectiveRetryMs ?? computeBackoffMs(consecutive, cooldownMs, maxCooldownMs, rng);
    return {
      duration,
      quarantined: false,
      quotaExhausted: false,
      kind: 'rate_limit_rotated',
      reason: effectiveRetryMs ? `HTTP 429 (Retry-After ${Math.ceil(duration / 1000)}s)` : 'HTTP 429 rate limit',
    };
  }
  if (status === 413) {
    return {
      duration: Math.max(1000, Math.min(cooldownMs, 10_000)),
      quarantined: false,
      quotaExhausted: false,
      kind: 'rate_limit_rotated',
      reason: 'HTTP 413 payload too large (rotate key / fall over)',
    };
  }
  if (status === 401 || status === 403) {
    return { duration: Math.max(cooldownMs, 600_000), quarantined: true, quotaExhausted: false, kind: null, reason: `HTTP ${status} auth rejected` };
  }
  if (status === 402 || quotaExhausted) {
    return { duration: Math.max(cooldownMs, 300_000), quarantined: true, quotaExhausted: true, kind: null, reason: 'Quota/billing exhausted' };
  }
  if (status === 529) {
    return {
      duration: effectiveRetryMs ?? computeBackoffMs(consecutive, Math.min(cooldownMs, 20_000), Math.min(maxCooldownMs, 180_000), rng),
      quarantined: false,
      quotaExhausted: false,
      kind: null,
      reason: 'HTTP 529 overloaded',
    };
  }
  if (status === 413) {
    return { duration: 0, quarantined: false, quotaExhausted: false, kind: 'payload_too_large', reason: 'HTTP 413 payload/context too large' };
  }
  if (status >= 500 || status === 408 || status === 0) {
    return {
      duration: computeBackoffMs(consecutive, Math.min(cooldownMs, 15_000), Math.min(maxCooldownMs, 120_000), rng),
      quarantined: false,
      quotaExhausted: false,
      kind: null,
      reason: status === 0 ? 'Network/timeout error' : `HTTP ${status} upstream error`,
    };
  }
  return { duration: 0, quarantined: false, quotaExhausted: false, kind: null, reason: `HTTP ${status}` };
}

export function shouldPreCoolSlot(quota, thresholdPct, nowMs, cooldownMs, maxCooldownMs) {
  if (!quota || thresholdPct <= 0) return null;
  const reqPct = quota.remainingRequests !== null && quota.limitRequests > 0 ? (quota.remainingRequests / quota.limitRequests) * 100 : null;
  const tokPct = quota.remainingTokens !== null && quota.limitTokens > 0 ? (quota.remainingTokens / quota.limitTokens) * 100 : null;
  if ((reqPct !== null && reqPct <= thresholdPct) || (tokPct !== null && tokPct <= thresholdPct)) {
    return quota.resetAtMs && quota.resetAtMs > nowMs
      ? Math.min(maxCooldownMs, Math.max(2000, quota.resetAtMs - nowMs))
      : Math.min(cooldownMs, 15_000);
  }
  return null;
}

