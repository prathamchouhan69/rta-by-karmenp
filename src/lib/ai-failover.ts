import { createHash } from 'node:crypto';

export type RotationStrategy = 'priority' | 'round-robin' | 'least-used' | 'lowest-latency';
export type CircuitState = 'closed' | 'open' | 'half-open';
export type FailoverEventKind =
  | 'rate_limit_rotated'
  | 'auth_quarantined'
  | 'provider_failover'
  | 'circuit_opened'
  | 'circuit_half_open'
  | 'circuit_closed'
  | 'slot_recovered'
  | 'cooldown_reset'
  | 'hedge_won'
  | 'simulation';

export interface FailoverPolicy {
  rotationStrategy: RotationStrategy;
  defaultCooldownSec: number;
  maxCooldownSec: number;
  circuitBreakerThreshold: number;
  circuitBreakerOpenSec: number;
  allowStaleKeyFallback: boolean;
  hedgeTimeoutMs: number;
}

export const DEFAULT_FAILOVER_POLICY: FailoverPolicy = {
  rotationStrategy: 'priority',
  defaultCooldownSec: 60,
  maxCooldownSec: 900,
  circuitBreakerThreshold: 3,
  circuitBreakerOpenSec: 90,
  allowStaleKeyFallback: true,
  hedgeTimeoutMs: 0,
};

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
}

export interface ProviderFailoverSnapshot {
  providerId: string;
  circuitState: CircuitState;
  circuitOpenUntil: number;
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
}

interface InternalProviderState {
  circuitState: CircuitState;
  circuitOpenUntil: number;
  consecutiveFailures: number;
  roundRobinCursor: number;
  requests: number;
  successes: number;
  rateLimits: number;
  failovers: number;
  errors: number;
  emaLatencyMs: number | null;
}

const MAX_EVENTS = 80;
const AUTH_QUARANTINE_MIN_MS = 10 * 60_000;
const QUOTA_MIN_COOLDOWN_MS = 5 * 60_000;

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

  return {
    rotationStrategy,
    defaultCooldownSec,
    maxCooldownSec,
    circuitBreakerThreshold,
    circuitBreakerOpenSec,
    allowStaleKeyFallback,
    hedgeTimeoutMs,
  };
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

  const getHeader = (name: string): string | null => {
    if (headers instanceof Headers) {
      return headers.get(name);
    }
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === lower && typeof v === 'string') return v;
    }
    return null;
  };

  const retryAfter = getHeader('retry-after')?.trim();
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
    getHeader('x-ratelimit-reset-requests'),
    getHeader('x-ratelimit-reset-tokens'),
    getHeader('x-ratelimit-reset'),
  ];
  for (const raw of resetHints) {
    const val = raw?.trim();
    if (!val) continue;
    const msParsed = parseDurationHintMs(val);
    if (msParsed !== null) {
      return Math.round(clampNumber(msParsed, 1000, maxMs));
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

function parseDurationHintMs(raw: string): number | null {
  const normalized = raw.toLowerCase();
  if (/^\d+(?:\.\d+)?ms$/.test(normalized)) {
    return parseFloat(normalized);
  }
  let total = 0;
  let matched = false;
  const regex = /(\d+(?:\.\d+)?)(h|m|s)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(normalized)) !== null) {
    matched = true;
    const num = parseFloat(m[1]!);
    const unit = m[2]!;
    if (unit === 'h') total += num * 3_600_000;
    else if (unit === 'm') total += num * 60_000;
    else if (unit === 's') total += num * 1000;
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
): FailureClassification {
  const baseMs = policy.defaultCooldownSec * 1000;
  const maxMs = policy.maxCooldownSec * 1000;

  if (status === 429) {
    const backoff =
      retryAfterMs !== null
        ? Math.round(clampNumber(retryAfterMs, 1000, maxMs))
        : computeBackoffMs(consecutiveFailures, baseMs, maxMs, 0.15, rng);
    return {
      kind: 'rate_limit',
      cooldownMs: backoff,
      quarantine: false,
      reason: retryAfterMs !== null ? `HTTP 429 (Retry-After ${Math.ceil(backoff / 1000)}s)` : `HTTP 429 rate limit`,
      rotateKey: true,
      countForCircuit: true,
    };
  }

  if (status === 402) {
    return {
      kind: 'quota',
      cooldownMs: Math.max(baseMs, Math.min(maxMs, QUOTA_MIN_COOLDOWN_MS)),
      quarantine: true,
      reason: 'HTTP 402 quota/credits exhausted',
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
  private eventSeq = 1;

  constructor(options?: { now?: () => number; rng?: () => number }) {
    this.nowFn = options?.now ?? (() => Date.now());
    this.rng = options?.rng ?? Math.random;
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
    }
    return p.circuitState;
  }

  public isProviderAvailable(providerId: string, nowMs = this.nowFn()): boolean {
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

    const healthy: number[] = [];
    const cooling: Array<{ idx: number; until: number; quarantined: boolean }> = [];

    for (let i = 0; i < count; i += 1) {
      const slot = this.ensureSlot(providerId, keyFingerprints[i]!);
      if (slot.cooldownUntil > nowMs) {
        cooling.push({ idx: i, until: slot.cooldownUntil, quarantined: slot.quarantined });
      } else {
        // Auto-clear expired cooldown label on read
        if (slot.cooldownUntil !== 0 && slot.cooldownUntil <= nowMs) {
          slot.cooldownUntil = 0;
          slot.cooldownReason = null;
          slot.quarantined = false;
        }
        healthy.push(i);
      }
    }

    let orderedHealthy: number[];
    if (strategy === 'round-robin' && healthy.length > 1) {
      const startOffset = provider.roundRobinCursor % healthy.length;
      orderedHealthy = [...healthy.slice(startOffset), ...healthy.slice(0, startOffset)];
      if (options?.advanceCursor !== false) {
        provider.roundRobinCursor = (provider.roundRobinCursor + 1) % healthy.length;
      }
    } else if (strategy === 'least-used' && healthy.length > 1) {
      orderedHealthy = [...healthy].sort((a, b) => {
        const sa = this.ensureSlot(providerId, keyFingerprints[a]!);
        const sb = this.ensureSlot(providerId, keyFingerprints[b]!);
        if (sa.requests !== sb.requests) return sa.requests - sb.requests;
        return (sa.lastUsedAt ?? 0) - (sb.lastUsedAt ?? 0);
      });
    } else if (strategy === 'lowest-latency' && healthy.length > 1) {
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
  }

  public recordFailure(
    providerId: string,
    fingerprint: string,
    slotNumber: number,
    status: number,
    policy: FailoverPolicy,
    options?: {
      retryAfterMs?: number | null;
      nextSlotNumber?: number | undefined;
      allSlotsExhausted?: boolean;
      nowMs?: number;
      simulated?: boolean;
    },
  ): FailureClassification {
    const nowMs = options?.nowMs ?? this.nowFn();
    const provider = this.ensureProvider(providerId);
    const slot = this.ensureSlot(providerId, fingerprint);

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
      policy,
      this.rng,
    );

    if (classification.kind === 'rate_limit') {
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
    } else if (classification.kind === 'auth' || classification.kind === 'quota') {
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
        provider.consecutiveFailures >= policy.circuitBreakerThreshold
      ) {
        const openMs = policy.circuitBreakerOpenSec * 1000;
        provider.circuitState = 'open';
        provider.circuitOpenUntil = nowMs + openMs;
        this.pushEvent({
          kind: 'circuit_opened',
          providerId,
          httpStatus: status,
          cooldownSec: policy.circuitBreakerOpenSec,
          ...(options?.simulated ? { simulated: true } : {}),
          message: `${options?.simulated ? '[SIM] ' : ''}${providerId} circuit opened for ${policy.circuitBreakerOpenSec}s after ${provider.consecutiveFailures} failure(s).`,
        });
      }
    }

    return classification;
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
  }

  public recordHedgeWinner(winnerProviderId: string, latencyMs: number, primaryProviderId: string): void {
    const provider = this.ensureProvider(winnerProviderId);
    provider.failovers += 1;
    this.pushEvent({
      kind: 'hedge_won',
      providerId: primaryProviderId,
      toProviderId: winnerProviderId,
      latencyMs: Math.round(latencyMs),
      message: `Hedge race won by ${winnerProviderId} (${Math.round(latencyMs)} ms) ahead of ${primaryProviderId}.`,
    });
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
    return cleared;
  }

  public clearEvents(): void {
    this.events.length = 0;
  }

  public getEvents(limit = 40): FailoverEvent[] {
    return this.events.slice(0, clampNumber(limit, 1, MAX_EVENTS));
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
      };
    });

    const healthySlots = slots.filter((s) => s.state === 'healthy').length;
    const coolingSlots = slots.filter((s) => s.state === 'cooling').length;
    const quarantinedSlots = slots.filter((s) => s.state === 'quarantined').length;

    return {
      providerId,
      circuitState,
      circuitOpenUntil: circuitState === 'open' ? p.circuitOpenUntil : 0,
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
