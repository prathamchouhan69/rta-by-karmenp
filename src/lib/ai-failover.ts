import { createHash } from 'node:crypto';

export type RotationStrategy = 'priority' | 'round-robin' | 'least-used' | 'lowest-latency';
export type CircuitState = 'closed' | 'open' | 'half-open';
export type FailoverEventKind =
  | 'rate_limit_rotated'
  | 'quota_exhausted'
  | 'auth_quarantined'
  | 'proactive_rotated'
  | 'model_fallback'
  | 'provider_failover'
  | 'provider_drained'
  | 'circuit_opened'
  | 'circuit_half_open'
  | 'circuit_closed'
  | 'slot_recovered'
  | 'cooldown_reset'
  | 'hedge_won'
  | 'state_restored'
  | 'simulation';

export interface FailoverPolicy {
  rotationStrategy: RotationStrategy;
  defaultCooldownSec: number;
  maxCooldownSec: number;
  circuitBreakerThreshold: number;
  circuitBreakerOpenSec: number;
  allowStaleKeyFallback: boolean;
  hedgeTimeoutMs: number;
  proactiveRotateThresholdPct: number;
}

export interface ProviderPolicyOverride {
  rotationStrategy?: RotationStrategy;
  defaultCooldownSec?: number;
  maxCooldownSec?: number;
  proactiveRotateThresholdPct?: number;
}

export const DEFAULT_FAILOVER_POLICY: FailoverPolicy = {
  rotationStrategy: 'priority',
  defaultCooldownSec: 60,
  maxCooldownSec: 900,
  circuitBreakerThreshold: 3,
  circuitBreakerOpenSec: 90,
  allowStaleKeyFallback: true,
  hedgeTimeoutMs: 0,
  proactiveRotateThresholdPct: 5,
};

export interface RateLimitQuotaSnapshot {
  remainingRequests: number | null;
  limitRequests: number | null;
  remainingTokens: number | null;
  limitTokens: number | null;
  resetAtMs: number | null;
  updatedAtMs: number;
}

export interface KeySlotTelemetry {
  slot: number;
  state: 'healthy' | 'cooling' | 'quarantined';
  cooldownUntil: number;
  cooldownReason: string | null;
  lastStatus: number | null;
  consecutiveFailures: number;
  requests: number;
  successes: number;
  rateLimits: number;
  errors: number;
  emaLatencyMs: number | null;
  lastUsedAt: number | null;
  rateLimit: RateLimitQuotaSnapshot | null;
}

export interface ProviderFailoverSnapshot {
  providerId: string;
  circuitState: CircuitState;
  circuitOpenUntil: number;
  drained: boolean;
  policyOverride: ProviderPolicyOverride | null;
  consecutiveProviderFailures: number;
  requests: number;
  successes: number;
  rateLimits: number;
  failovers: number;
  errors: number;
  avgLatencyMs: number | null;
  successRatePct: number | null;
  healthySlots: number;
  coolingSlots: number;
  quarantinedSlots: number;
  slots: KeySlotTelemetry[];
}

export interface FailoverEvent {
  id: string;
  at: string;
  kind: FailoverEventKind;
  providerId: string;
  fromSlot?: number;
  toSlot?: number;
  toProviderId?: string;
  httpStatus?: number;
  cooldownSec?: number;
  latencyMs?: number;
  message: string;
  simulated?: boolean;
}

export interface FailureClassification {
  kind: 'rate_limit' | 'quota' | 'auth' | 'transient' | 'fatal';
  cooldownMs: number;
  quarantine: boolean;
  reason: string;
  rotateKey: boolean;
  countForCircuit: boolean;
  isDailyQuota?: boolean;
}

interface InternalSlotState {
  cooldownUntil: number;
  cooldownReason: string | null;
  quarantined: boolean;
  lastStatus: number | null;
  consecutiveFailures: number;
  requests: number;
  successes: number;
  rateLimits: number;
  errors: number;
  emaLatencyMs: number | null;
  lastUsedAt: number | null;
  rateLimit: RateLimitQuotaSnapshot | null;
}

interface InternalProviderState {
  circuitState: CircuitState;
  circuitOpenUntil: number;
  drained: boolean;
  policyOverride: ProviderPolicyOverride | null;
  consecutiveFailures: number;
  roundRobinCursor: number;
  requests: number;
  successes: number;
  rateLimits: number;
  failovers: number;
  errors: number;
  emaLatencyMs: number | null;
}

export interface PersistedFailoverState {
  version: 1;
  savedAt: string;
  eventSeq: number;
  slots: Record<string, InternalSlotState>;
  providers: Record<string, InternalProviderState>;
  events: FailoverEvent[];
}

const MAX_EVENTS = 100;
const AUTH_QUARANTINE_MIN_MS = 10 * 60_000;
const QUOTA_MIN_COOLDOWN_MS = 5 * 60_000;
const DAILY_QUOTA_MIN_COOLDOWN_MS = 30 * 60_000;
const PROACTIVE_PRECOOL_DEFAULT_MS = 15_000;

export function fingerprintKey(rawKey: string): string {
  return createHash('sha256').update(rawKey).digest('hex').slice(0, 16);
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function sanitizeFailoverPolicy(
  input?: Partial<FailoverPolicy> | null,
  base: FailoverPolicy = DEFAULT_FAILOVER_POLICY,
): FailoverPolicy {
  const strategies = new Set<RotationStrategy>([
    'priority',
    'round-robin',
    'least-used',
    'lowest-latency',
  ]);
  const rotationStrategy =
    input?.rotationStrategy && strategies.has(input.rotationStrategy)
      ? input.rotationStrategy
      : base.rotationStrategy;

  const defaultCooldownSec = Math.round(
    clampNumber(input?.defaultCooldownSec ?? base.defaultCooldownSec, 5, 3600),
  );
  const maxCooldownSec = Math.round(
    clampNumber(input?.maxCooldownSec ?? base.maxCooldownSec, defaultCooldownSec, 7200),
  );
  const circuitBreakerThreshold = Math.round(
    clampNumber(input?.circuitBreakerThreshold ?? base.circuitBreakerThreshold, 1, 20),
  );
  const circuitBreakerOpenSec = Math.round(
    clampNumber(input?.circuitBreakerOpenSec ?? base.circuitBreakerOpenSec, 10, 3600),
  );
  const allowStaleKeyFallback =
    typeof input?.allowStaleKeyFallback === 'boolean'
      ? input.allowStaleKeyFallback
      : base.allowStaleKeyFallback;
  const hedgeTimeoutMs = Math.round(
    clampNumber(input?.hedgeTimeoutMs ?? base.hedgeTimeoutMs, 0, 15_000),
  );
  const proactiveRotateThresholdPct = Math.round(
    clampNumber(input?.proactiveRotateThresholdPct ?? base.proactiveRotateThresholdPct, 0, 50),
  );

  return {
    rotationStrategy,
    defaultCooldownSec,
    maxCooldownSec,
    circuitBreakerThreshold,
    circuitBreakerOpenSec,
    allowStaleKeyFallback,
    hedgeTimeoutMs,
    proactiveRotateThresholdPct,
  };
}

export function sanitizeProviderPolicyOverride(
  input?: ProviderPolicyOverride | null,
): ProviderPolicyOverride | null {
  if (!input || typeof input !== 'object') return null;
  const strategies = new Set<RotationStrategy>([
    'priority',
    'round-robin',
    'least-used',
    'lowest-latency',
  ]);
  const out: ProviderPolicyOverride = {};
  if (input.rotationStrategy && strategies.has(input.rotationStrategy)) {
    out.rotationStrategy = input.rotationStrategy;
  }
  if (typeof input.defaultCooldownSec === 'number' && Number.isFinite(input.defaultCooldownSec)) {
    out.defaultCooldownSec = Math.round(clampNumber(input.defaultCooldownSec, 5, 3600));
  }
  if (typeof input.maxCooldownSec === 'number' && Number.isFinite(input.maxCooldownSec)) {
    out.maxCooldownSec = Math.round(clampNumber(input.maxCooldownSec, out.defaultCooldownSec ?? 5, 7200));
  }
  if (
    typeof input.proactiveRotateThresholdPct === 'number' &&
    Number.isFinite(input.proactiveRotateThresholdPct)
  ) {
    out.proactiveRotateThresholdPct = Math.round(clampNumber(input.proactiveRotateThresholdPct, 0, 50));
  }
  return Object.keys(out).length > 0 ? out : null;
}

function readHeader(
  headers: Headers | Record<string, string | undefined> | null | undefined,
  name: string,
): string | null {
  if (!headers) return null;
  if (headers instanceof Headers) {
    return headers.get(name);
  }
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower && typeof v === 'string') return v;
  }
  return null;
}

/**
 * Parses Retry-After and common rate-limit reset headers into milliseconds.
 * Never throws on malformed headers.
 */
export function parseRetryAfterMs(
  headers: Headers | Record<string, string | undefined> | null | undefined,
  nowMs = Date.now(),
  maxMs = DEFAULT_FAILOVER_POLICY.maxCooldownSec * 1000,
): number | null {
  if (!headers) return null;

  const retryAfter = readHeader(headers, 'retry-after')?.trim();
  if (retryAfter) {
    const asSeconds = Number(retryAfter);
    if (Number.isFinite(asSeconds) && asSeconds >= 0) {
      return Math.round(clampNumber(Math.max(1000, asSeconds * 1000), 1000, maxMs));
    }
    const asDate = Date.parse(retryAfter);
    if (Number.isFinite(asDate)) {
      const delta = asDate - nowMs;
      if (delta > 0) {
        return Math.round(clampNumber(delta, 1000, maxMs));
      }
    }
  }

  // Handle provider-specific hints like "12s", "500ms", "1m20s"
  const resetHints = [
    readHeader(headers, 'x-ratelimit-reset-requests'),
    readHeader(headers, 'x-ratelimit-reset-tokens'),
    readHeader(headers, 'anthropic-ratelimit-requests-reset'),
    readHeader(headers, 'anthropic-ratelimit-tokens-reset'),
    readHeader(headers, 'x-ratelimit-reset'),
  ];
  for (const raw of resetHints) {
    const val = raw?.trim();
    if (!val) continue;
    const msParsed = parseDurationHintMs(val);
    if (msParsed !== null) {
      return Math.round(clampNumber(msParsed, 1000, maxMs));
    }
    const isoMs = Date.parse(val);
    if (Number.isFinite(isoMs) && isoMs > nowMs && /[T:\-Z]/i.test(val)) {
      return Math.round(clampNumber(isoMs - nowMs, 1000, maxMs));
    }
    const epoch = Number(val);
    if (Number.isFinite(epoch)) {
      // Distinguish Unix seconds (>1e9) from relative seconds
      const delta = epoch > 1_000_000_000 ? epoch * 1000 - nowMs : epoch * 1000;
      if (delta > 0) {
        return Math.round(clampNumber(delta, 1000, maxMs));
      }
    }
  }

  return null;
}

/**
 * Extracts rate-limit quota headroom headers returned by OpenAI, Groq, Cerebras,
 * Anthropic, Mistral, OpenRouter, etc., for proactive pre-rotation before hitting 429.
 */
export function parseRateLimitHeaders(
  headers: Headers | Record<string, string | undefined> | null | undefined,
  nowMs = Date.now(),
): RateLimitQuotaSnapshot | null {
  if (!headers) return null;

  const parseIntHeader = (names: string[]): number | null => {
    for (const name of names) {
      const raw = readHeader(headers, name)?.trim();
      if (!raw) continue;
      const num = Number(raw);
      if (Number.isFinite(num) && num >= 0) return Math.floor(num);
    }
    return null;
  };

  const remainingRequests = parseIntHeader([
    'x-ratelimit-remaining-requests',
    'anthropic-ratelimit-requests-remaining',
    'x-ratelimit-remaining',
  ]);
  const limitRequests = parseIntHeader([
    'x-ratelimit-limit-requests',
    'anthropic-ratelimit-requests-limit',
    'x-ratelimit-limit',
  ]);
  const remainingTokens = parseIntHeader([
    'x-ratelimit-remaining-tokens',
    'anthropic-ratelimit-tokens-remaining',
    'anthropic-ratelimit-input-tokens-remaining',
  ]);
  const limitTokens = parseIntHeader([
    'x-ratelimit-limit-tokens',
    'anthropic-ratelimit-tokens-limit',
    'anthropic-ratelimit-input-tokens-limit',
  ]);

  if (
    remainingRequests === null &&
    limitRequests === null &&
    remainingTokens === null &&
    limitTokens === null
  ) {
    return null;
  }

  const resetDeltaMs = parseRetryAfterMs(headers, nowMs, 3_600_000);
  return {
    remainingRequests,
    limitRequests,
    remainingTokens,
    limitTokens,
    resetAtMs: resetDeltaMs !== null ? nowMs + resetDeltaMs : null,
    updatedAtMs: nowMs,
  };
}

/**
 * Extracts retry delay hints embedded inside provider JSON/text error bodies
 * (e.g., Gemini `RetryInfo.retryDelay`, OpenAI/Groq `"Please try again in 4.2s"`).
 */
export function extractRetryAfterFromBodyMs(
  bodyText: string | null | undefined,
  maxMs = DEFAULT_FAILOVER_POLICY.maxCooldownSec * 1000,
): number | null {
  if (!bodyText || typeof bodyText !== 'string') return null;
  const snippet = bodyText.slice(0, 2048);

  // Google Gemini RetryInfo JSON: "retryDelay": "12s" or "12.4s"
  const geminiRetry = snippet.match(/"retryDelay"\s*:\s*"([^"]+)"/i);
  if (geminiRetry?.[1]) {
    const parsed = parseDurationHintMs(geminiRetry[1].trim());
    if (parsed !== null) {
      return Math.round(clampNumber(parsed, 1000, maxMs));
    }
  }

  // OpenAI / Groq / Together / Mistral prose: "Please try again in 1m12.5s" or "try again in 420ms"
  const proseRetry = snippet.match(/try again in\s+((?:\d+(?:\.\d+)?(?:h|m|ms|s)\s*)+)/i);
  if (proseRetry?.[1]) {
    const compact = proseRetry[1].replace(/\s+/g, '');
    const parsed = parseDurationHintMs(compact);
    if (parsed !== null) {
      return Math.round(clampNumber(parsed, 1000, maxMs));
    }
  }

  // Generic retry_after field in JSON
  const jsonRetryAfter = snippet.match(/"retry_after"\s*:\s*(\d+(?:\.\d+)?)/i);
  if (jsonRetryAfter?.[1]) {
    const secs = Number(jsonRetryAfter[1]);
    if (Number.isFinite(secs) && secs >= 0) {
      return Math.round(clampNumber(Math.max(1000, secs * 1000), 1000, maxMs));
    }
  }

  return null;
}

/**
 * Distinguishes billing / daily RPD quota exhaustion from transient RPM/TPM rate limits.
 */
export function detectQuotaExhaustion(bodyText: string | null | undefined): boolean {
  if (!bodyText || typeof bodyText !== 'string') return false;
  const snippet = bodyText.slice(0, 2048).toLowerCase();
  return (
    snippet.includes('insufficient_quota') ||
    snippet.includes('exceeded your current quota') ||
    snippet.includes('daily limit') ||
    snippet.includes('requests per day') ||
    snippet.includes('billing_hard_limit') ||
    snippet.includes('credit balance is too low') ||
    snippet.includes('quota_exceeded_daily') ||
    snippet.includes('generate_content_free_tier_requests')
  );
}

function parseDurationHintMs(raw: string): number | null {
  const normalized = raw.toLowerCase();
  if (/^\d+(?:\.\d+)?ms$/.test(normalized)) {
    return parseFloat(normalized);
  }
  let total = 0;
  let matched = false;
  const regex = /(\d+(?:\.\d+)?)(h|m(?!s)|ms|s)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(normalized)) !== null) {
    matched = true;
    const num = parseFloat(m[1]!);
    const unit = m[2]!;
    if (unit === 'h') total += num * 3_600_000;
    else if (unit === 'm') total += num * 60_000;
    else if (unit === 's') total += num * 1000;
    else if (unit === 'ms') total += num;
  }
  return matched && total > 0 ? total : null;
}

export function computeBackoffMs(
  consecutiveFailures: number,
  baseCooldownMs: number,
  maxCooldownMs: number,
  jitterRatio = 0.15,
  rng: () => number = Math.random,
): number {
  const exp = Math.min(Math.max(0, consecutiveFailures - 1), 6);
  const raw = Math.min(maxCooldownMs, baseCooldownMs * Math.pow(2, exp));
  const jitter = jitterRatio > 0 ? raw * jitterRatio * (rng() * 2 - 1) : 0;
  return Math.round(clampNumber(raw + jitter, 1000, maxCooldownMs));
}

export function classifyFailure(
  status: number,
  consecutiveFailures: number,
  retryAfterMs: number | null,
  policy: FailoverPolicy,
  rng: () => number = Math.random,
  errorBodyText?: string | null,
): FailureClassification {
  const baseMs = policy.defaultCooldownSec * 1000;
  const maxMs = policy.maxCooldownSec * 1000;
  const bodyRetryMs = retryAfterMs === null ? extractRetryAfterFromBodyMs(errorBodyText, maxMs) : null;
  const effectiveRetryMs = retryAfterMs ?? bodyRetryMs;
  const isDailyQuota = detectQuotaExhaustion(errorBodyText);

  if (status === 429) {
    if (isDailyQuota) {
      const cooldownMs = Math.max(
        baseMs,
        Math.min(Math.max(maxMs, DAILY_QUOTA_MIN_COOLDOWN_MS), effectiveRetryMs ?? DAILY_QUOTA_MIN_COOLDOWN_MS),
      );
      return {
        kind: 'quota',
        cooldownMs,
        quarantine: true,
        isDailyQuota: true,
        reason: 'HTTP 429 daily/billing quota exhausted',
        rotateKey: true,
        countForCircuit: true,
      };
    }
    const backoff =
      effectiveRetryMs !== null
        ? Math.round(clampNumber(effectiveRetryMs, 1000, maxMs))
        : computeBackoffMs(consecutiveFailures, baseMs, maxMs, 0.15, rng);
    return {
      kind: 'rate_limit',
      cooldownMs: backoff,
      quarantine: false,
      isDailyQuota: false,
      reason:
        effectiveRetryMs !== null
          ? `HTTP 429 (Retry-After ${Math.ceil(backoff / 1000)}s)`
          : 'HTTP 429 rate limit',
      rotateKey: true,
      countForCircuit: true,
    };
  }

  if (status === 402 || isDailyQuota) {
    return {
      kind: 'quota',
      cooldownMs: Math.max(baseMs, Math.min(maxMs, QUOTA_MIN_COOLDOWN_MS)),
      quarantine: true,
      isDailyQuota: true,
      reason: status === 402 ? 'HTTP 402 quota/credits exhausted' : 'Billing or daily quota exhausted',
      rotateKey: true,
      countForCircuit: true,
    };
  }

  if (status === 401 || status === 403) {
    return {
      kind: 'auth',
      cooldownMs: Math.max(maxMs, AUTH_QUARANTINE_MIN_MS),
      quarantine: true,
      reason: `HTTP ${status} key rejected or forbidden`,
      rotateKey: true,
      countForCircuit: true,
    };
  }

  // HTTP 529 is Anthropic's overloaded_error status
  if (status === 529) {
    const backoff =
      effectiveRetryMs !== null
        ? Math.round(clampNumber(effectiveRetryMs, 1000, Math.min(maxMs, 180_000)))
        : computeBackoffMs(consecutiveFailures, Math.min(baseMs, 20_000), Math.min(maxMs, 180_000), 0.15, rng);
    return {
      kind: 'transient',
      cooldownMs: backoff,
      quarantine: false,
      reason: 'HTTP 529 upstream overloaded',
      rotateKey: true,
      countForCircuit: true,
    };
  }

  // HTTP 413: payload/context too large for this model/provider — jump straight to next provider
  if (status === 413) {
    return {
      kind: 'transient',
      cooldownMs: 0,
      quarantine: false,
      reason: 'HTTP 413 payload/context too large — failing over',
      rotateKey: false,
      countForCircuit: false,
    };
  }

  if (status === 0 || status === 408 || status >= 500) {
    const shortBase = Math.min(baseMs, 15_000);
    const backoff = computeBackoffMs(consecutiveFailures, shortBase, Math.min(maxMs, 120_000), 0.15, rng);
    return {
      kind: 'transient',
      cooldownMs: backoff,
      quarantine: false,
      reason: status === 0 ? 'Network error or timeout' : `HTTP ${status} upstream error`,
      rotateKey: true,
      countForCircuit: true,
    };
  }

  return {
    kind: 'fatal',
    cooldownMs: 0,
    quarantine: false,
    reason: `HTTP ${status}`,
    rotateKey: false,
    countForCircuit: false,
  };
}

export class AiFailoverEngine {
  private readonly slots = new Map<string, InternalSlotState>();
  private readonly providers = new Map<string, InternalProviderState>();
  private readonly events: FailoverEvent[] = [];
  private readonly nowFn: () => number;
  private readonly rng: () => number;
  private readonly onMutate: (() => void) | undefined;
  private eventSeq = 1;

  constructor(options?: { now?: () => number; rng?: () => number; onMutate?: () => void }) {
    this.nowFn = options?.now ?? (() => Date.now());
    this.rng = options?.rng ?? Math.random;
    this.onMutate = options?.onMutate;
  }

  private notifyMutated(): void {
    if (this.onMutate) {
      try {
        this.onMutate();
      } catch {
        /* persistence listener errors must never break routing */
      }
    }
  }

  private slotKey(providerId: string, fingerprint: string): string {
    return `${providerId}::${fingerprint}`;
  }

  private ensureProvider(providerId: string): InternalProviderState {
    let st = this.providers.get(providerId);
    if (!st) {
      st = {
        circuitState: 'closed',
        circuitOpenUntil: 0,
        drained: false,
        policyOverride: null,
        consecutiveFailures: 0,
        roundRobinCursor: 0,
        requests: 0,
        successes: 0,
        rateLimits: 0,
        failovers: 0,
        errors: 0,
        emaLatencyMs: null,
      };
      this.providers.set(providerId, st);
    }
    return st;
  }

  private ensureSlot(providerId: string, fingerprint: string): InternalSlotState {
    const key = this.slotKey(providerId, fingerprint);
    let st = this.slots.get(key);
    if (!st) {
      st = {
        cooldownUntil: 0,
        cooldownReason: null,
        quarantined: false,
        lastStatus: null,
        consecutiveFailures: 0,
        requests: 0,
        successes: 0,
        rateLimits: 0,
        errors: 0,
        emaLatencyMs: null,
        lastUsedAt: null,
        rateLimit: null,
      };
      this.slots.set(key, st);
    }
    return st;
  }

  private pushEvent(ev: Omit<FailoverEvent, 'id' | 'at'>): FailoverEvent {
    const entry: FailoverEvent = {
      id: `ev-${this.eventSeq++}`,
      at: new Date(this.nowFn()).toISOString(),
      ...ev,
    };
    this.events.unshift(entry);
    if (this.events.length > MAX_EVENTS) {
      this.events.length = MAX_EVENTS;
    }
    return entry;
  }

  public getEffectivePolicy(providerId: string, base: FailoverPolicy): FailoverPolicy {
    const p = this.providers.get(providerId);
    if (!p?.policyOverride) return base;
    return sanitizeFailoverPolicy(p.policyOverride, base);
  }

  public setProviderPolicyOverride(
    providerId: string,
    override: ProviderPolicyOverride | null,
  ): ProviderPolicyOverride | null {
    const p = this.ensureProvider(providerId);
    p.policyOverride = sanitizeProviderPolicyOverride(override);
    this.notifyMutated();
    return p.policyOverride;
  }

  public setProviderDrained(providerId: string, drained: boolean): void {
    const p = this.ensureProvider(providerId);
    if (p.drained === drained) return;
    p.drained = drained;
    this.pushEvent({
      kind: 'provider_drained',
      providerId,
      message: drained
        ? `${providerId} placed in maintenance drain mode — traffic routed to backups.`
        : `${providerId} resumed from maintenance drain mode.`,
    });
    this.notifyMutated();
  }

  public isProviderDrained(providerId: string): boolean {
    return this.providers.get(providerId)?.drained === true;
  }

  public getCircuitState(providerId: string, nowMs = this.nowFn()): CircuitState {
    const p = this.providers.get(providerId);
    if (!p) return 'closed';
    if (p.circuitState === 'open' && nowMs >= p.circuitOpenUntil) {
      p.circuitState = 'half-open';
      this.pushEvent({
        kind: 'circuit_half_open',
        providerId,
        message: `${providerId} circuit moved to half-open for recovery probe.`,
      });
      this.notifyMutated();
    }
    return p.circuitState;
  }

  public isProviderAvailable(providerId: string, nowMs = this.nowFn()): boolean {
    if (this.isProviderDrained(providerId)) return false;
    const state = this.getCircuitState(providerId, nowMs);
    return state !== 'open';
  }

  /**
   * Returns ordered indices into `keyFingerprints` according to the active strategy.
   * Healthy slots always come before cooling/quarantined slots.
   */
  public selectOrderedSlotIndices(
    providerId: string,
    keyFingerprints: string[],
    strategy: RotationStrategy,
    options?: { allowStaleFallback?: boolean; nowMs?: number; advanceCursor?: boolean },
  ): number[] {
    const count = keyFingerprints.length;
    if (count === 0) return [];
    const nowMs = options?.nowMs ?? this.nowFn();
    const allowStaleFallback = options?.allowStaleFallback ?? true;
    const provider = this.ensureProvider(providerId);
    const effectiveStrategy = provider.policyOverride?.rotationStrategy ?? strategy;

    const healthy: number[] = [];
    const cooling: Array<{ idx: number; until: number; quarantined: boolean }> = [];

    for (let i = 0; i < count; i += 1) {
      const slot = this.ensureSlot(providerId, keyFingerprints[i]!);
      if (slot.cooldownUntil > nowMs) {
        cooling.push({ idx: i, until: slot.cooldownUntil, quarantined: slot.quarantined });
      } else {
        if (slot.cooldownUntil !== 0 && slot.cooldownUntil <= nowMs) {
          slot.cooldownUntil = 0;
          slot.cooldownReason = null;
          slot.quarantined = false;
        }
        healthy.push(i);
      }
    }

    let orderedHealthy: number[];
    if (effectiveStrategy === 'round-robin' && healthy.length > 1) {
      const startOffset = provider.roundRobinCursor % healthy.length;
      orderedHealthy = [...healthy.slice(startOffset), ...healthy.slice(0, startOffset)];
      if (options?.advanceCursor !== false) {
        provider.roundRobinCursor = (provider.roundRobinCursor + 1) % healthy.length;
      }
    } else if (effectiveStrategy === 'least-used' && healthy.length > 1) {
      orderedHealthy = [...healthy].sort((a, b) => {
        const sa = this.ensureSlot(providerId, keyFingerprints[a]!);
        const sb = this.ensureSlot(providerId, keyFingerprints[b]!);
        if (sa.requests !== sb.requests) return sa.requests - sb.requests;
        return (sa.lastUsedAt ?? 0) - (sb.lastUsedAt ?? 0);
      });
    } else if (effectiveStrategy === 'lowest-latency' && healthy.length > 1) {
      orderedHealthy = [...healthy].sort((a, b) => {
        const sa = this.ensureSlot(providerId, keyFingerprints[a]!);
        const sb = this.ensureSlot(providerId, keyFingerprints[b]!);
        const la = sa.emaLatencyMs ?? Number.MAX_SAFE_INTEGER;
        const lb = sb.emaLatencyMs ?? Number.MAX_SAFE_INTEGER;
        if (la !== lb) return la - lb;
        return a - b;
      });
    } else {
      orderedHealthy = healthy;
    }

    if (orderedHealthy.length > 0) {
      return orderedHealthy;
    }

    if (!allowStaleFallback) {
      return [];
    }

    // Last resort: try non-quarantined cooling slots soonest to recover
    const nonQuarantined = cooling.filter((c) => !c.quarantined).sort((a, b) => a.until - b.until);
    if (nonQuarantined.length > 0) {
      return [nonQuarantined[0]!.idx];
    }

    return [];
  }

  /**
   * Records provider rate-limit headers from any response (including 200 OK).
   * If remaining requests/tokens drop at or below `proactiveRotateThresholdPct`,
   * gently pre-cools the slot so the next call rotates BEFORE hitting HTTP 429.
   */
  public recordRateLimitHeaders(
    providerId: string,
    fingerprint: string,
    slotNumber: number,
    headers: Headers | Record<string, string | undefined> | null | undefined,
    policy: FailoverPolicy,
    options?: { totalSlots?: number; nowMs?: number },
  ): boolean {
    const nowMs = options?.nowMs ?? this.nowFn();
    const quota = parseRateLimitHeaders(headers, nowMs);
    if (!quota) return false;

    const slot = this.ensureSlot(providerId, fingerprint);
    slot.rateLimit = quota;

    const effective = this.getEffectivePolicy(providerId, policy);
    const thresholdPct = effective.proactiveRotateThresholdPct;
    // Only proactively pre-cool when threshold > 0 and there is at least one backup slot
    if (thresholdPct <= 0 || (options?.totalSlots !== undefined && options.totalSlots < 2)) {
      return false;
    }

    const reqRatioPct =
      quota.remainingRequests !== null && quota.limitRequests !== null && quota.limitRequests > 0
        ? (quota.remainingRequests / quota.limitRequests) * 100
        : null;
    const tokRatioPct =
      quota.remainingTokens !== null && quota.limitTokens !== null && quota.limitTokens > 0
        ? (quota.remainingTokens / quota.limitTokens) * 100
        : null;

    const reqLow = reqRatioPct !== null && reqRatioPct <= thresholdPct;
    const tokLow = tokRatioPct !== null && tokRatioPct <= thresholdPct;

    if (!reqLow && !tokLow) return false;
    // Avoid overriding a longer active cooldown/quarantine
    if (slot.cooldownUntil > nowMs && slot.quarantined) return false;

    const resetMs =
      quota.resetAtMs !== null && quota.resetAtMs > nowMs
        ? Math.round(clampNumber(quota.resetAtMs - nowMs, 2000, effective.maxCooldownSec * 1000))
        : Math.min(effective.defaultCooldownSec * 1000, PROACTIVE_PRECOOL_DEFAULT_MS);

    if (slot.cooldownUntil <= nowMs) {
      slot.cooldownUntil = nowMs + resetMs;
      slot.cooldownReason = reqLow
        ? `Proactive pre-rotate (${quota.remainingRequests}/${quota.limitRequests} req left)`
        : `Proactive pre-rotate (${quota.remainingTokens}/${quota.limitTokens} tok left)`;
      slot.quarantined = false;

      this.pushEvent({
        kind: 'proactive_rotated',
        providerId,
        fromSlot: slotNumber,
        cooldownSec: Math.ceil(resetMs / 1000),
        message: `${providerId} slot #${slotNumber} nearing quota limit (${slot.cooldownReason.replace('Proactive pre-rotate ', '')}) — pre-cooling ${Math.ceil(resetMs / 1000)}s.`,
      });
      this.notifyMutated();
      return true;
    }

    return false;
  }

  public recordSuccess(
    providerId: string,
    fingerprint: string,
    slotNumber: number,
    latencyMs: number,
    options?: { wasFallback?: boolean; nowMs?: number; status?: number },
  ): void {
    const nowMs = options?.nowMs ?? this.nowFn();
    const provider = this.ensureProvider(providerId);
    const slot = this.ensureSlot(providerId, fingerprint);

    const wasRecovering = slot.cooldownUntil > nowMs || slot.consecutiveFailures > 0;
    const prevCircuit = provider.circuitState;

    provider.requests += 1;
    provider.successes += 1;
    provider.consecutiveFailures = 0;
    provider.emaLatencyMs =
      provider.emaLatencyMs === null
        ? Math.round(latencyMs)
        : Math.round(provider.emaLatencyMs * 0.7 + latencyMs * 0.3);
    if (options?.wasFallback) provider.failovers += 1;

    provider.circuitState = 'closed';
    provider.circuitOpenUntil = 0;

    slot.requests += 1;
    slot.successes += 1;
    slot.consecutiveFailures = 0;
    slot.cooldownUntil = 0;
    slot.cooldownReason = null;
    slot.quarantined = false;
    slot.lastStatus = options?.status ?? 200;
    slot.lastUsedAt = nowMs;
    slot.emaLatencyMs =
      slot.emaLatencyMs === null
        ? Math.round(latencyMs)
        : Math.round(slot.emaLatencyMs * 0.7 + latencyMs * 0.3);

    if (prevCircuit === 'half-open' || prevCircuit === 'open') {
      this.pushEvent({
        kind: 'circuit_closed',
        providerId,
        toSlot: slotNumber,
        latencyMs: Math.round(latencyMs),
        message: `${providerId} slot #${slotNumber} recovered (${Math.round(latencyMs)} ms) — circuit closed.`,
      });
    } else if (wasRecovering) {
      this.pushEvent({
        kind: 'slot_recovered',
        providerId,
        toSlot: slotNumber,
        latencyMs: Math.round(latencyMs),
        message: `${providerId} slot #${slotNumber} back online (${Math.round(latencyMs)} ms).`,
      });
    }
    this.notifyMutated();
  }

  public recordFailure(
    providerId: string,
    fingerprint: string,
    slotNumber: number,
    status: number,
    policy: FailoverPolicy,
    options?: {
      retryAfterMs?: number | null;
      errorBodyText?: string | null;
      nextSlotNumber?: number | undefined;
      allSlotsExhausted?: boolean;
      nowMs?: number;
      simulated?: boolean;
    },
  ): FailureClassification {
    const nowMs = options?.nowMs ?? this.nowFn();
    const provider = this.ensureProvider(providerId);
    const slot = this.ensureSlot(providerId, fingerprint);
    const effective = this.getEffectivePolicy(providerId, policy);

    slot.requests += 1;
    slot.errors += 1;
    slot.lastStatus = status;
    slot.lastUsedAt = nowMs;
    slot.consecutiveFailures += 1;

    provider.requests += 1;
    provider.errors += 1;

    const classification = classifyFailure(
      status,
      slot.consecutiveFailures,
      options?.retryAfterMs ?? null,
      effective,
      this.rng,
      options?.errorBodyText,
    );

    if (classification.kind === 'rate_limit' || (status === 429 && classification.kind === 'quota')) {
      slot.rateLimits += 1;
      provider.rateLimits += 1;
    }

    if (classification.cooldownMs > 0) {
      slot.cooldownUntil = nowMs + classification.cooldownMs;
      slot.cooldownReason = classification.reason;
      slot.quarantined = classification.quarantine;
    }

    const cooldownSec = Math.ceil(classification.cooldownMs / 1000);

    if (classification.kind === 'rate_limit') {
      this.pushEvent({
        kind: options?.simulated ? 'simulation' : 'rate_limit_rotated',
        providerId,
        fromSlot: slotNumber,
        ...(options?.nextSlotNumber ? { toSlot: options.nextSlotNumber } : {}),
        httpStatus: status,
        cooldownSec,
        ...(options?.simulated ? { simulated: true } : {}),
        message: options?.nextSlotNumber
          ? `${options?.simulated ? '[SIM] ' : ''}${providerId} slot #${slotNumber} hit HTTP 429 — cooling ${cooldownSec}s, rotated to slot #${options.nextSlotNumber}.`
          : `${options?.simulated ? '[SIM] ' : ''}${providerId} slot #${slotNumber} hit HTTP 429 — cooling ${cooldownSec}s.`,
      });
    } else if (classification.kind === 'quota') {
      this.pushEvent({
        kind: 'quota_exhausted',
        providerId,
        fromSlot: slotNumber,
        ...(options?.nextSlotNumber ? { toSlot: options.nextSlotNumber } : {}),
        httpStatus: status,
        cooldownSec,
        ...(options?.simulated ? { simulated: true } : {}),
        message: `${providerId} slot #${slotNumber} quota exhausted (${classification.reason}) — quarantined ${cooldownSec}s${options?.nextSlotNumber ? `, rotated to slot #${options.nextSlotNumber}` : ''}.`,
      });
    } else if (classification.kind === 'auth') {
      this.pushEvent({
        kind: 'auth_quarantined',
        providerId,
        fromSlot: slotNumber,
        ...(options?.nextSlotNumber ? { toSlot: options.nextSlotNumber } : {}),
        httpStatus: status,
        cooldownSec,
        ...(options?.simulated ? { simulated: true } : {}),
        message: `${providerId} slot #${slotNumber} quarantined (${classification.reason})${options?.nextSlotNumber ? ` — rotated to slot #${options.nextSlotNumber}` : ''}.`,
      });
    }

    // Circuit breaker progression (only count when enabled and failure is actionable)
    if (classification.countForCircuit && (options?.allSlotsExhausted || provider.circuitState === 'half-open')) {
      provider.consecutiveFailures += 1;
      if (
        provider.circuitState === 'half-open' ||
        provider.consecutiveFailures >= effective.circuitBreakerThreshold
      ) {
        const openMs = effective.circuitBreakerOpenSec * 1000;
        provider.circuitState = 'open';
        provider.circuitOpenUntil = nowMs + openMs;
        this.pushEvent({
          kind: 'circuit_opened',
          providerId,
          httpStatus: status,
          cooldownSec: effective.circuitBreakerOpenSec,
          ...(options?.simulated ? { simulated: true } : {}),
          message: `${options?.simulated ? '[SIM] ' : ''}${providerId} circuit opened for ${effective.circuitBreakerOpenSec}s after ${provider.consecutiveFailures} failure(s).`,
        });
      }
    }

    this.notifyMutated();
    return classification;
  }

  public recordModelFallback(
    providerId: string,
    slotNumber: number,
    fromModel: string,
    toModel: string,
    status: number,
  ): void {
    this.pushEvent({
      kind: 'model_fallback',
      providerId,
      fromSlot: slotNumber,
      httpStatus: status,
      message: `${providerId} slot #${slotNumber} fallback model ${fromModel} → ${toModel} (HTTP ${status}).`,
    });
    this.notifyMutated();
  }

  public recordProviderFailover(fromProviderId: string, toProviderId: string, reason: string): void {
    const provider = this.ensureProvider(fromProviderId);
    provider.failovers += 1;
    this.pushEvent({
      kind: 'provider_failover',
      providerId: fromProviderId,
      toProviderId,
      message: `Failover ${fromProviderId} → ${toProviderId} (${reason}).`,
    });
    this.notifyMutated();
  }

  public recordHedgeWinner(winnerProviderId: string, latencyMs: number, primaryProviderId: string): void {
    const provider = this.ensureProvider(winnerProviderId);
    provider.failovers += 1;
    this.pushEvent({
      kind: 'hedge_won',
      providerId: primaryProviderId,
      toProviderId: winnerProviderId,
      latencyMs: Math.round(latencyMs),
      message: `Hedge race won by ${winnerProviderId} (${Math.round(latencyMs)} ms); cancelled slower ${primaryProviderId}.`,
    });
    this.notifyMutated();
  }

  public resetCooldowns(providerId?: string): number {
    let cleared = 0;
    const prefix = providerId ? `${providerId}::` : null;
    for (const [k, slot] of this.slots.entries()) {
      if (prefix && !k.startsWith(prefix)) continue;
      if (slot.cooldownUntil > 0 || slot.consecutiveFailures > 0 || slot.quarantined) {
        slot.cooldownUntil = 0;
        slot.cooldownReason = null;
        slot.quarantined = false;
        slot.consecutiveFailures = 0;
        cleared += 1;
      }
    }
    for (const [pid, p] of this.providers.entries()) {
      if (providerId && pid !== providerId) continue;
      if (p.circuitState !== 'closed' || p.consecutiveFailures > 0) {
        p.circuitState = 'closed';
        p.circuitOpenUntil = 0;
        p.consecutiveFailures = 0;
        cleared += 1;
      }
    }
    this.pushEvent({
      kind: 'cooldown_reset',
      providerId: providerId ?? 'all',
      message: providerId
        ? `Manually cleared cooldowns & reset circuit for ${providerId}.`
        : 'Manually cleared all provider cooldowns & reset circuit breakers.',
    });
    this.notifyMutated();
    return cleared;
  }

  public clearEvents(): void {
    this.events.length = 0;
    this.notifyMutated();
  }

  public getEvents(limit = 40): FailoverEvent[] {
    return this.events.slice(0, clampNumber(limit, 1, MAX_EVENTS));
  }

  /**
   * Exports a secret-free snapshot keyed strictly by SHA-256 fingerprints
   * for safe persistence across server restarts.
   */
  public exportState(): PersistedFailoverState {
    const slots: Record<string, InternalSlotState> = {};
    for (const [k, v] of this.slots.entries()) {
      slots[k] = {
        ...v,
        rateLimit: v.rateLimit ? { ...v.rateLimit } : null,
      };
    }
    const providers: Record<string, InternalProviderState> = {};
    for (const [k, v] of this.providers.entries()) {
      providers[k] = {
        ...v,
        policyOverride: v.policyOverride ? { ...v.policyOverride } : null,
      };
    }
    return {
      version: 1,
      savedAt: new Date(this.nowFn()).toISOString(),
      eventSeq: this.eventSeq,
      slots,
      providers,
      events: this.events.slice(0, MAX_EVENTS),
    };
  }

  /**
   * Restores a previously exported secret-free snapshot, discarding expired cooldowns
   * and rejecting malformed entries safely.
   */
  public importState(raw: unknown, nowMs = this.nowFn()): boolean {
    if (!raw || typeof raw !== 'object') return false;
    const snap = raw as Partial<PersistedFailoverState>;
    if (snap.version !== 1) return false;

    this.slots.clear();
    this.providers.clear();
    this.events.length = 0;

    if (typeof snap.eventSeq === 'number' && Number.isSafeInteger(snap.eventSeq) && snap.eventSeq > 0) {
      this.eventSeq = snap.eventSeq;
    }

    let restoredCooldowns = 0;
    if (snap.slots && typeof snap.slots === 'object') {
      for (const [key, val] of Object.entries(snap.slots)) {
        // Strict key shape: "<providerId>::<16-hex-sha256-prefix>" (never raw keys!)
        if (!/^[a-z0-9_-]{2,48}::[a-f0-9]{16}$/i.test(key)) continue;
        if (!val || typeof val !== 'object') continue;
        const s = val as Partial<InternalSlotState>;
        const cooldownUntil = typeof s.cooldownUntil === 'number' && s.cooldownUntil > nowMs ? s.cooldownUntil : 0;
        if (cooldownUntil > 0) restoredCooldowns += 1;
        this.slots.set(key, {
          cooldownUntil,
          cooldownReason: cooldownUntil > 0 && typeof s.cooldownReason === 'string' ? s.cooldownReason.slice(0, 160) : null,
          quarantined: cooldownUntil > 0 && Boolean(s.quarantined),
          lastStatus: typeof s.lastStatus === 'number' ? s.lastStatus : null,
          consecutiveFailures: typeof s.consecutiveFailures === 'number' && s.consecutiveFailures >= 0 ? Math.floor(s.consecutiveFailures) : 0,
          requests: typeof s.requests === 'number' && s.requests >= 0 ? Math.floor(s.requests) : 0,
          successes: typeof s.successes === 'number' && s.successes >= 0 ? Math.floor(s.successes) : 0,
          rateLimits: typeof s.rateLimits === 'number' && s.rateLimits >= 0 ? Math.floor(s.rateLimits) : 0,
          errors: typeof s.errors === 'number' && s.errors >= 0 ? Math.floor(s.errors) : 0,
          emaLatencyMs: typeof s.emaLatencyMs === 'number' && Number.isFinite(s.emaLatencyMs) ? Math.round(s.emaLatencyMs) : null,
          lastUsedAt: typeof s.lastUsedAt === 'number' && Number.isFinite(s.lastUsedAt) ? s.lastUsedAt : null,
          rateLimit: s.rateLimit && typeof s.rateLimit === 'object' ? { ...s.rateLimit } : null,
        });
      }
    }

    if (snap.providers && typeof snap.providers === 'object') {
      const validCircuits = new Set<CircuitState>(['closed', 'open', 'half-open']);
      for (const [pid, val] of Object.entries(snap.providers)) {
        if (!/^[a-z0-9_-]{2,48}$/i.test(pid)) continue;
        if (!val || typeof val !== 'object') continue;
        const p = val as Partial<InternalProviderState>;
        const openUntil = typeof p.circuitOpenUntil === 'number' && p.circuitOpenUntil > nowMs ? p.circuitOpenUntil : 0;
        const savedCircuit = p.circuitState && validCircuits.has(p.circuitState) ? p.circuitState : 'closed';
        const circuitState: CircuitState =
          savedCircuit === 'open' && openUntil === 0 ? 'half-open' : savedCircuit;
        this.providers.set(pid, {
          circuitState,
          circuitOpenUntil: circuitState === 'open' ? openUntil : 0,
          drained: Boolean(p.drained),
          policyOverride: sanitizeProviderPolicyOverride(p.policyOverride),
          consecutiveFailures: typeof p.consecutiveFailures === 'number' && p.consecutiveFailures >= 0 ? Math.floor(p.consecutiveFailures) : 0,
          roundRobinCursor: typeof p.roundRobinCursor === 'number' && p.roundRobinCursor >= 0 ? Math.floor(p.roundRobinCursor) : 0,
          requests: typeof p.requests === 'number' && p.requests >= 0 ? Math.floor(p.requests) : 0,
          successes: typeof p.successes === 'number' && p.successes >= 0 ? Math.floor(p.successes) : 0,
          rateLimits: typeof p.rateLimits === 'number' && p.rateLimits >= 0 ? Math.floor(p.rateLimits) : 0,
          failovers: typeof p.failovers === 'number' && p.failovers >= 0 ? Math.floor(p.failovers) : 0,
          errors: typeof p.errors === 'number' && p.errors >= 0 ? Math.floor(p.errors) : 0,
          emaLatencyMs: typeof p.emaLatencyMs === 'number' && Number.isFinite(p.emaLatencyMs) ? Math.round(p.emaLatencyMs) : null,
        });
      }
    }

    if (Array.isArray(snap.events)) {
      for (const ev of snap.events.slice(0, MAX_EVENTS)) {
        if (ev && typeof ev === 'object' && typeof ev.id === 'string' && typeof ev.message === 'string') {
          this.events.push({ ...ev, message: ev.message.slice(0, 260) });
        }
      }
    }

    if (restoredCooldowns > 0 || this.providers.size > 0) {
      this.pushEvent({
        kind: 'state_restored',
        providerId: 'all',
        message: `Restored failover telemetry (${this.providers.size} provider(s), ${restoredCooldowns} active cooldown(s)).`,
      });
    }

    return true;
  }

  public getProviderSnapshot(
    providerId: string,
    keyFingerprints: string[],
    nowMs = this.nowFn(),
  ): ProviderFailoverSnapshot {
    const p = this.ensureProvider(providerId);
    const circuitState = this.getCircuitState(providerId, nowMs);

    const slots: KeySlotTelemetry[] = keyFingerprints.map((fp, idx) => {
      const s = this.ensureSlot(providerId, fp);
      const isCooling = s.cooldownUntil > nowMs;
      if (!isCooling && s.cooldownUntil !== 0) {
        s.cooldownUntil = 0;
        s.cooldownReason = null;
        s.quarantined = false;
      }
      const state: KeySlotTelemetry['state'] = isCooling
        ? s.quarantined
          ? 'quarantined'
          : 'cooling'
        : 'healthy';
      return {
        slot: idx + 1,
        state,
        cooldownUntil: isCooling ? s.cooldownUntil : 0,
        cooldownReason: isCooling ? s.cooldownReason : null,
        lastStatus: s.lastStatus,
        consecutiveFailures: s.consecutiveFailures,
        requests: s.requests,
        successes: s.successes,
        rateLimits: s.rateLimits,
        errors: s.errors,
        emaLatencyMs: s.emaLatencyMs,
        lastUsedAt: s.lastUsedAt,
        rateLimit: s.rateLimit ? { ...s.rateLimit } : null,
      };
    });

    const healthySlots = slots.filter((s) => s.state === 'healthy').length;
    const coolingSlots = slots.filter((s) => s.state === 'cooling').length;
    const quarantinedSlots = slots.filter((s) => s.state === 'quarantined').length;

    return {
      providerId,
      circuitState,
      circuitOpenUntil: circuitState === 'open' ? p.circuitOpenUntil : 0,
      drained: p.drained,
      policyOverride: p.policyOverride ? { ...p.policyOverride } : null,
      consecutiveProviderFailures: p.consecutiveFailures,
      requests: p.requests,
      successes: p.successes,
      rateLimits: p.rateLimits,
      failovers: p.failovers,
      errors: p.errors,
      avgLatencyMs: p.emaLatencyMs,
      successRatePct: p.requests > 0 ? Math.round((p.successes / p.requests) * 100) : null,
      healthySlots,
      coolingSlots,
      quarantinedSlots,
      slots,
    };
  }
}
