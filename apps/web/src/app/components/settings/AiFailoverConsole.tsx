import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FlaskConical,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  Wifi,
  Zap,
} from 'lucide-react';
import { Button, Chip, Panel, SectionHead, Switch } from '../../ui';
import { cx } from '../../format';

export type RotationStrategy = 'priority' | 'round-robin' | 'least-used' | 'lowest-latency';

export interface FailoverPolicy {
  rotationStrategy: RotationStrategy;
  defaultCooldownSec: number;
  maxCooldownSec: number;
  circuitBreakerThreshold: number;
  circuitBreakerOpenSec: number;
  allowStaleKeyFallback: boolean;
  hedgeTimeoutMs: number;
  proactiveRotateThresholdPct?: number;
}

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
  rateLimit?: RateLimitQuotaSnapshot | null;
}

export interface ProviderFailoverSnapshot {
  providerId: string;
  circuitState: 'closed' | 'open' | 'half-open';
  circuitOpenUntil: number;
  drained?: boolean;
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
  kind: string;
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

export interface RoutingProviderRow {
  id: string;
  name: string;
  envKey: string;
  configured: boolean;
  keyCount?: number;
  enabled: boolean;
  priorityRank: number;
  costTier: 'free' | 'credits' | 'paid';
  strengths: string;
  defaultModel: string;
  consoleUrl: string;
  failover?: ProviderFailoverSnapshot;
}

export interface RoutingSnapshot {
  preferFreeFirst: boolean;
  policy?: FailoverPolicy;
  updatedAt?: string;
  configuredCount: number;
  enabledLiveCount: number;
  totals?: {
    healthySlots: number;
    coolingSlots: number;
    quarantinedSlots: number;
    openCircuits: number;
    totalRateLimits: number;
    totalFailovers: number;
    totalRequests: number;
  };
  events?: FailoverEvent[];
  providers: RoutingProviderRow[];
}

export interface ProviderHealthBadge {
  id?: string;
  key: string;
  name: string;
  status: 'ok' | 'rejected' | 'limited' | 'error' | 'unreachable' | 'missing';
  httpStatus: number;
  latencyMs?: number;
  message: string;
}

const STRATEGIES: Array<{ id: RotationStrategy; label: string; hint: string }> = [
  { id: 'priority', label: 'Priority', hint: 'Use slot #1 first, rotate on 429/error' },
  { id: 'round-robin', label: 'Round-Robin', hint: 'Spread calls evenly across healthy keys' },
  { id: 'least-used', label: 'Least-Used', hint: 'Balance load by lowest request count' },
  { id: 'lowest-latency', label: 'Lowest-Latency', hint: 'Prefer fastest measured key slot' },
];

const DEFAULT_POLICY: FailoverPolicy = {
  rotationStrategy: 'priority',
  defaultCooldownSec: 60,
  maxCooldownSec: 900,
  circuitBreakerThreshold: 3,
  circuitBreakerOpenSec: 90,
  allowStaleKeyFallback: true,
  hedgeTimeoutMs: 0,
  proactiveRotateThresholdPct: 5,
};

function formatQuotaLabel(quota: RateLimitQuotaSnapshot | null | undefined): string | null {
  if (!quota) return null;
  if (quota.remainingRequests !== null && quota.limitRequests !== null) {
    return `${quota.remainingRequests}/${quota.limitRequests} req`;
  }
  if (quota.remainingTokens !== null) {
    const k = quota.remainingTokens >= 1000 ? `${(quota.remainingTokens / 1000).toFixed(quota.remainingTokens >= 10000 ? 0 : 1)}k` : `${quota.remainingTokens}`;
    return `${k} tok`;
  }
  return null;
}

function formatRemaining(untilMs: number, nowMs: number): string {
  const sec = Math.max(0, Math.ceil((untilMs - nowMs) / 1000));
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

function formatEventTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '';
  }
}

export const AiFailoverConsole: React.FC<{
  routing: RoutingSnapshot;
  savingRouting: boolean;
  pingingIds: Record<string, boolean>;
  providerHealthById: Record<string, ProviderHealthBadge>;
  onUpdateRouting: (patch: Partial<FailoverPolicy> & {
    priorityOrder?: string[];
    disabledProviders?: string[];
    preferFreeFirst?: boolean;
  }) => Promise<void>;
  onPingProvider: (providerId: string, providerName: string) => Promise<void>;
  onResetCooldowns: (providerId?: string) => Promise<void>;
  onSimulateFailover: (providerId?: string) => Promise<void>;
  onClearEvents: () => Promise<void>;
  onRefreshHealth: () => Promise<void>;
  onDrainProvider?: (providerId: string, drained: boolean) => Promise<void>;
  onExportReport?: () => Promise<void>;
}> = ({
  routing,
  savingRouting,
  pingingIds,
  providerHealthById,
  onUpdateRouting,
  onPingProvider,
  onResetCooldowns,
  onSimulateFailover,
  onClearEvents,
  onRefreshHealth,
  onDrainProvider,
  onExportReport,
}) => {
  const policy = routing.policy ?? DEFAULT_POLICY;
  const [showPolicy, setShowPolicy] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [drainingId, setDrainingId] = useState<string | null>(null);
  const [draftPolicy, setDraftPolicy] = useState<FailoverPolicy>(policy);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setDraftPolicy({
      rotationStrategy: policy.rotationStrategy,
      defaultCooldownSec: policy.defaultCooldownSec,
      maxCooldownSec: policy.maxCooldownSec,
      circuitBreakerThreshold: policy.circuitBreakerThreshold,
      circuitBreakerOpenSec: policy.circuitBreakerOpenSec,
      allowStaleKeyFallback: policy.allowStaleKeyFallback,
      hedgeTimeoutMs: policy.hedgeTimeoutMs,
      proactiveRotateThresholdPct: policy.proactiveRotateThresholdPct ?? 5,
    });
  }, [
    policy.rotationStrategy,
    policy.defaultCooldownSec,
    policy.maxCooldownSec,
    policy.circuitBreakerThreshold,
    policy.circuitBreakerOpenSec,
    policy.allowStaleKeyFallback,
    policy.hedgeTimeoutMs,
    policy.proactiveRotateThresholdPct,
  ]);

  const configuredProviders = useMemo(
    () => routing.providers.filter((p) => p.configured),
    [routing.providers],
  );

  const hasActiveTimers = useMemo(() => {
    const now = Date.now();
    return configuredProviders.some((p) => {
      const f = p.failover;
      if (!f) return false;
      if (f.circuitState === 'open' && f.circuitOpenUntil > now) return true;
      return f.slots.some((s) => s.cooldownUntil > now);
    });
  }, [configuredProviders]);

  useEffect(() => {
    if (!hasActiveTimers) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasActiveTimers]);

  const totals = routing.totals ?? {
    healthySlots: configuredProviders.reduce((acc, p) => acc + (p.failover?.healthySlots ?? p.keyCount ?? 1), 0),
    coolingSlots: configuredProviders.reduce((acc, p) => acc + (p.failover?.coolingSlots ?? 0), 0),
    quarantinedSlots: configuredProviders.reduce((acc, p) => acc + (p.failover?.quarantinedSlots ?? 0), 0),
    openCircuits: configuredProviders.filter((p) => p.failover?.circuitState === 'open').length,
    totalRateLimits: configuredProviders.reduce((acc, p) => acc + (p.failover?.rateLimits ?? 0), 0),
    totalFailovers: configuredProviders.reduce((acc, p) => acc + (p.failover?.failovers ?? 0), 0),
    totalRequests: configuredProviders.reduce((acc, p) => acc + (p.failover?.requests ?? 0), 0),
  };

  const events = routing.events ?? [];

  const moveProvider = (id: string, delta: -1 | 1) => {
    const order = routing.providers.map((p) => p.id);
    const idx = order.indexOf(id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= order.length) return;
    const next = [...order];
    const tmp = next[idx]!;
    next[idx] = next[target]!;
    next[target] = tmp;
    void onUpdateRouting({ priorityOrder: next });
  };

  const toggleProviderEnabled = (id: string, currentlyEnabled: boolean) => {
    const currentDisabled = routing.providers.filter((p) => !p.enabled).map((p) => p.id);
    const nextDisabled = currentlyEnabled
      ? [...new Set([...currentDisabled, id])]
      : currentDisabled.filter((x) => x !== id);
    void onUpdateRouting({ disabledProviders: nextDisabled });
  };

  const handleSimulate = async (providerId?: string) => {
    setSimulating(true);
    try {
      await onSimulateFailover(providerId);
      setNowMs(Date.now());
    } finally {
      setSimulating(false);
    }
  };

  const handleReset = async (providerId?: string) => {
    setResetting(true);
    try {
      await onResetCooldowns(providerId);
      setNowMs(Date.now());
    } finally {
      setResetting(false);
    }
  };

  const handleDrain = async (providerId: string, nextDrained: boolean) => {
    if (!onDrainProvider) return;
    setDrainingId(providerId);
    try {
      await onDrainProvider(providerId, nextDrained);
    } finally {
      setDrainingId(null);
    }
  };

  const handleSavePolicy = async () => {
    await onUpdateRouting({
      defaultCooldownSec: draftPolicy.defaultCooldownSec,
      maxCooldownSec: Math.max(draftPolicy.defaultCooldownSec, draftPolicy.maxCooldownSec),
      circuitBreakerThreshold: draftPolicy.circuitBreakerThreshold,
      circuitBreakerOpenSec: draftPolicy.circuitBreakerOpenSec,
      allowStaleKeyFallback: draftPolicy.allowStaleKeyFallback,
      hedgeTimeoutMs: draftPolicy.hedgeTimeoutMs,
      proactiveRotateThresholdPct: draftPolicy.proactiveRotateThresholdPct ?? 5,
    });
  };

  const activeStrategyMeta = STRATEGIES.find((s) => s.id === policy.rotationStrategy) ?? STRATEGIES[0]!;

  return (
    <Panel className="p-5">
      <SectionHead
        eyebrow="Adaptive Multi-Provider Auto-Failover"
        title="Live AI Routing & 429 Key Rotation"
        subtitle="Automatically honors Retry-After headers, cools down rate-limited keys, trips circuit breakers, and rotates across backup slots and providers without interrupting requests."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              disabled={simulating}
              onClick={() => void handleSimulate()}
              aria-label="Simulate 429 failover"
            >
              <FlaskConical size={12} className={simulating ? 'k-spin' : ''} />
              {simulating ? 'Simulating…' : 'Simulate 429'}
            </Button>
            <Button
              size="sm"
              disabled={resetting}
              onClick={() => void handleReset()}
              aria-label="Reset all cooldowns"
            >
              <RotateCcw size={12} className={resetting ? 'k-spin' : ''} />
              Reset cooldowns
            </Button>
            <Button
              size="sm"
              variant={routing.preferFreeFirst ? 'primary' : 'default'}
              disabled={savingRouting}
              onClick={() => void onUpdateRouting({ preferFreeFirst: !routing.preferFreeFirst })}
            >
              {routing.preferFreeFirst ? 'Free-tier first: ON' : 'Free-tier first: OFF'}
            </Button>
          </div>
        }
      />

      {/* Live Failover Telemetry Strip */}
      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
          <div className="k-eyebrow">Healthy Key Slots</div>
          <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-cyan)]">{totals.healthySlots}</div>
          <div className="mt-0.5 k-caption">Ready for immediate routing</div>
        </div>
        <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
          <div className="k-eyebrow">Cooling / Quarantined</div>
          <div
            className={cx(
              'mt-1 k-num text-[18px] font-bold',
              totals.coolingSlots + totals.quarantinedSlots > 0 ? 'text-[var(--k-amber)]' : 'text-[var(--k-t1)]',
            )}
          >
            {totals.coolingSlots} / {totals.quarantinedSlots}
          </div>
          <div className="mt-0.5 k-caption">Skipped automatically on requests</div>
        </div>
        <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
          <div className="k-eyebrow">Open Circuits</div>
          <div
            className={cx(
              'mt-1 k-num text-[18px] font-bold',
              totals.openCircuits > 0 ? 'text-[var(--k-rose)]' : 'text-[var(--k-cyan)]',
            )}
          >
            {totals.openCircuits}
          </div>
          <div className="mt-0.5 k-caption">Auto half-open recovery probe</div>
        </div>
        <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
          <div className="k-eyebrow">429s / Rotations</div>
          <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-violet)]">
            {totals.totalRateLimits} / {totals.totalFailovers}
          </div>
          <div className="mt-0.5 k-caption">{totals.totalRequests} tracked calls</div>
        </div>
      </div>

      {/* Rotation Strategy Selector + Advanced Policy Drawer */}
      <div className="mt-4 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-[12px] font-semibold text-[var(--k-t1)]">Key Rotation Strategy</div>
            <div className="text-[11px] text-[var(--k-t3)]">{activeStrategyMeta.hint}</div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Key rotation strategy">
            {STRATEGIES.map((s) => {
              const active = policy.rotationStrategy === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={savingRouting}
                  aria-pressed={active}
                  onClick={() => void onUpdateRouting({ rotationStrategy: s.id })}
                  className={cx(
                    'rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]',
                    active
                      ? 'border-[var(--k-cyan)] text-[var(--k-t1)]'
                      : 'border-[var(--k-line)] bg-[var(--k-panel-solid)] text-[var(--k-t2)] hover:text-[var(--k-t1)]',
                  )}
                  style={
                    active
                      ? { background: 'color-mix(in srgb, var(--k-cyan) 14%, transparent)' }
                      : undefined
                  }
                >
                  {s.label}
                </button>
              );
            })}
            <Button
              size="sm"
              variant="ghost"
              aria-expanded={showPolicy}
              onClick={() => setShowPolicy((prev) => !prev)}
            >
              <SlidersHorizontal size={12} />
              Tuning
              {showPolicy ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </Button>
          </div>
        </div>

        {showPolicy ? (
          <div className="mt-3.5 space-y-3 border-t border-[var(--k-line)] pt-3.5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="space-y-1 text-[11px] text-[var(--k-t2)]">
                <span className="font-semibold text-[var(--k-t1)]">Default cooldown (s)</span>
                <input
                  type="number"
                  min={5}
                  max={3600}
                  value={draftPolicy.defaultCooldownSec}
                  onChange={(e) =>
                    setDraftPolicy((d) => ({ ...d, defaultCooldownSec: Math.max(5, Number(e.target.value) || 60) }))
                  }
                  className="k-input w-full"
                />
              </label>
              <label className="space-y-1 text-[11px] text-[var(--k-t2)]">
                <span className="font-semibold text-[var(--k-t1)]">Max backoff (s)</span>
                <input
                  type="number"
                  min={5}
                  max={7200}
                  value={draftPolicy.maxCooldownSec}
                  onChange={(e) =>
                    setDraftPolicy((d) => ({ ...d, maxCooldownSec: Math.max(5, Number(e.target.value) || 900) }))
                  }
                  className="k-input w-full"
                />
              </label>
              <label className="space-y-1 text-[11px] text-[var(--k-t2)]">
                <span className="font-semibold text-[var(--k-t1)]">Breaker threshold</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={draftPolicy.circuitBreakerThreshold}
                  onChange={(e) =>
                    setDraftPolicy((d) => ({ ...d, circuitBreakerThreshold: Math.max(1, Number(e.target.value) || 3) }))
                  }
                  className="k-input w-full"
                />
              </label>
              <label className="space-y-1 text-[11px] text-[var(--k-t2)]">
                <span className="font-semibold text-[var(--k-t1)]">Breaker open (s)</span>
                <input
                  type="number"
                  min={10}
                  max={3600}
                  value={draftPolicy.circuitBreakerOpenSec}
                  onChange={(e) =>
                    setDraftPolicy((d) => ({ ...d, circuitBreakerOpenSec: Math.max(10, Number(e.target.value) || 90) }))
                  }
                  className="k-input w-full"
                />
              </label>
              <label className="space-y-1 text-[11px] text-[var(--k-t2)]">
                <span className="font-semibold text-[var(--k-t1)]">Hedge delay (ms, 0=off)</span>
                <input
                  type="number"
                  min={0}
                  max={15000}
                  step={250}
                  value={draftPolicy.hedgeTimeoutMs}
                  onChange={(e) =>
                    setDraftPolicy((d) => ({ ...d, hedgeTimeoutMs: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="k-input w-full"
                />
              </label>
              <label className="space-y-1 text-[11px] text-[var(--k-t2)]">
                <span className="font-semibold text-[var(--k-t1)]">Pre-rotate quota (%, 0=off)</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={draftPolicy.proactiveRotateThresholdPct ?? 5}
                  onChange={(e) =>
                    setDraftPolicy((d) => ({
                      ...d,
                      proactiveRotateThresholdPct: Math.min(50, Math.max(0, Number(e.target.value) || 0)),
                    }))
                  }
                  className="k-input w-full"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[11.5px] text-[var(--k-t2)]">
                <Switch
                  checked={draftPolicy.allowStaleKeyFallback}
                  onChange={(checked) => setDraftPolicy((d) => ({ ...d, allowStaleKeyFallback: checked }))}
                  label="Try soonest-recovering slot if all keys are cooling"
                />
                <span>Try soonest-recovering key slot if all slots are cooling</span>
              </div>
              <Button size="sm" variant="primary" disabled={savingRouting} onClick={() => void handleSavePolicy()}>
                Save tuning
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Configured Provider Pools */}
      <div className="mt-4 space-y-2">
        {configuredProviders.map((p, idx, arr) => {
          const health = providerHealthById[p.id] ?? providerHealthById[p.envKey];
          const isPinging = Boolean(pingingIds[p.id]);
          const f = p.failover;
          const slotCount = p.keyCount ?? f?.slots.length ?? 1;
          const circuitOpen = f?.circuitState === 'open' && f.circuitOpenUntil > nowMs;
          const circuitHalfOpen = f?.circuitState === 'half-open';

          return (
            <div
              key={p.id}
              className="flex flex-col gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-3 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="k-mono text-[10.5px] text-[var(--k-t3)]">#{idx + 1}</span>
                  <span className="text-[12.5px] font-semibold text-[var(--k-t1)]">{p.name}</span>
                  <Chip tone={p.costTier === 'free' ? 'cyan' : p.costTier === 'credits' ? 'violet' : 'neutral'}>
                    {p.costTier}
                  </Chip>
                  <Chip tone="neutral">{slotCount} key slot{slotCount === 1 ? '' : 's'}</Chip>
                  {f?.drained ? (
                    <Chip tone="amber">DRAINED</Chip>
                  ) : circuitOpen ? (
                    <Chip tone="rose">
                      <ShieldAlert size={11} /> CIRCUIT OPEN · {formatRemaining(f.circuitOpenUntil, nowMs)}
                    </Chip>
                  ) : circuitHalfOpen ? (
                    <Chip tone="amber">HALF-OPEN</Chip>
                  ) : null}
                  {health ? (
                    <Chip
                      tone={
                        health.status === 'ok'
                          ? 'cyan'
                          : health.status === 'limited'
                            ? 'amber'
                            : 'rose'
                      }
                    >
                      {health.status === 'ok'
                        ? `LIVE${health.latencyMs ? ` · ${health.latencyMs} ms` : ''}`
                        : health.status === 'limited'
                          ? `LIMITED · HTTP ${health.httpStatus}`
                          : health.status === 'rejected'
                            ? `REJECTED · HTTP ${health.httpStatus}`
                            : health.status === 'missing'
                              ? 'NOT SET'
                              : `HTTP ${health.httpStatus || 'ERR'}`}
                    </Chip>
                  ) : null}
                  <span className="k-mono text-[10px] text-[var(--k-t3)]">{p.defaultModel}</span>
                </div>

                {/* Slot status dots & live metrics */}
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--k-t3)]">
                  {f && f.slots.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5" aria-label={`${p.name} key slots`}>
                      {f.slots.map((s) => {
                        const cooling = s.state !== 'healthy' && s.cooldownUntil > nowMs;
                        const quotaLabel = formatQuotaLabel(s.rateLimit);
                        return (
                          <span
                            key={s.slot}
                            title={
                              cooling
                                ? `Slot #${s.slot}: ${s.cooldownReason ?? s.state} (${formatRemaining(s.cooldownUntil, nowMs)})`
                                : `Slot #${s.slot}: Healthy${s.emaLatencyMs ? ` · ${s.emaLatencyMs} ms avg` : ''}${quotaLabel ? ` · ${quotaLabel} left` : ''}`
                            }
                            className={cx(
                              'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 k-mono text-[10px]',
                              s.state === 'healthy'
                                ? 'border-[var(--k-line)] bg-[var(--k-panel-solid)] text-[var(--k-cyan)]'
                                : s.state === 'quarantined'
                                  ? 'border-[var(--k-rose)]/40 text-[var(--k-rose)]'
                                  : 'border-[var(--k-amber)]/40 text-[var(--k-amber)]',
                            )}
                          >
                            <span
                              className={cx(
                                'h-1.5 w-1.5 rounded-full',
                                s.state === 'healthy'
                                  ? 'bg-[var(--k-cyan)]'
                                  : s.state === 'quarantined'
                                    ? 'bg-[var(--k-rose)]'
                                    : 'bg-[var(--k-amber)]',
                              )}
                            />
                            S{s.slot}
                            {cooling ? ` ${formatRemaining(s.cooldownUntil, nowMs)}` : quotaLabel ? ` · ${quotaLabel}` : ''}
                          </span>
                        );
                      })}
                    </div>
                  ) : null}
                  {f && f.requests > 0 ? (
                    <span className="k-mono text-[10.5px] text-[var(--k-t2)]">
                      {f.requests} req · {f.rateLimits}×429
                      {f.avgLatencyMs !== null ? ` · ${f.avgLatencyMs} ms avg` : ''}
                      {f.successRatePct !== null ? ` · ${f.successRatePct}% ok` : ''}
                    </span>
                  ) : (
                    <span>{health ? health.message : p.strengths}</span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {f && (f.coolingSlots > 0 || f.quarantinedSlots > 0 || circuitOpen) ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Reset cooldowns for ${p.name}`}
                    disabled={resetting}
                    onClick={() => void handleReset(p.id)}
                  >
                    <RotateCcw size={12} /> Reset
                  </Button>
                ) : null}
                {onDrainProvider ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={f?.drained ? `Resume ${p.name}` : `Drain ${p.name}`}
                    disabled={drainingId === p.id}
                    onClick={() => void handleDrain(p.id, !f?.drained)}
                  >
                    {f?.drained ? <PlayCircle size={12} /> : <PauseCircle size={12} />}
                    {f?.drained ? 'Resume' : 'Drain'}
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  aria-label={`Ping ${p.name}`}
                  disabled={isPinging}
                  onClick={() => void onPingProvider(p.id, p.name)}
                >
                  <Wifi size={12} className={isPinging ? 'k-spin' : ''} />
                  {isPinging ? 'Pinging…' : 'Ping'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Move ${p.name} up`}
                  disabled={savingRouting || idx === 0}
                  onClick={() => moveProvider(p.id, -1)}
                >
                  <ArrowUp size={12} />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Move ${p.name} down`}
                  disabled={savingRouting || idx === arr.length - 1}
                  onClick={() => moveProvider(p.id, 1)}
                >
                  <ArrowDown size={12} />
                </Button>
                <Button
                  size="sm"
                  variant={p.enabled ? 'default' : 'ghost'}
                  disabled={savingRouting}
                  onClick={() => toggleProviderEnabled(p.id, p.enabled)}
                >
                  {p.enabled ? 'Enabled' : 'Paused'}
                </Button>
                <a
                  href={p.consoleUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--k-line)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--k-cyan)] hover:bg-[var(--k-panel)]"
                >
                  Rotate key <ExternalLink size={11} />
                </a>
              </div>
            </div>
          );
        })}
        {configuredProviders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--k-line)] bg-[var(--k-inset)] p-4 text-center text-[12px] text-[var(--k-t3)]">
            No AI provider keys configured yet. Add single or numbered rotation keys (e.g. <span className="k-mono">GEMINI_API_KEY</span>, <span className="k-mono">GEMINI_API_KEY_2</span>) in AI Studio → Settings → Secrets.
          </div>
        ) : null}
      </div>

      {/* Recent Failover Events Log */}
      <div className="mt-4 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity size={13} className="text-[var(--k-cyan)]" />
            <span className="text-[12px] font-semibold text-[var(--k-t1)]">
              Recent Failover Events ({events.length})
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {onExportReport ? (
              <Button size="sm" variant="ghost" onClick={() => void onExportReport()} aria-label="Export failover report">
                <Download size={11} /> Export JSON
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" onClick={() => void onRefreshHealth()} aria-label="Refresh failover telemetry">
              <RefreshCw size={11} /> Refresh
            </Button>
            {events.length > 0 ? (
              <Button size="sm" variant="ghost" onClick={() => void onClearEvents()} aria-label="Clear failover log">
                <Trash2 size={11} /> Clear
              </Button>
            ) : null}
          </div>
        </div>

        {events.length === 0 ? (
          <div className="mt-2.5 text-[11.5px] text-[var(--k-t3)]">
            No 429 rotations or circuit events recorded yet. Click <strong className="text-[var(--k-t2)]">Simulate 429</strong> to preview live rotation and cooldown handling.
          </div>
        ) : (
          <div className="mt-2.5 max-h-52 space-y-1.5 overflow-y-auto pr-1" role="log" aria-label="Failover event log">
            {events.slice(0, 25).map((ev) => (
              <div
                key={ev.id}
                className="flex flex-col gap-1.5 rounded-lg border border-[var(--k-line)] bg-[var(--k-panel-solid)] px-2.5 py-2 text-[11px] sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:py-1.5"
              >
                <div className="flex min-w-0 flex-1 items-start gap-2 sm:items-center">
                  <Zap
                    size={11}
                    className={cx(
                      'mt-0.5 shrink-0 sm:mt-0',
                      ev.kind === 'circuit_opened' || ev.kind === 'auth_quarantined' || ev.kind === 'quota_exhausted'
                        ? 'text-[var(--k-rose)]'
                        : ev.kind === 'rate_limit_rotated' || ev.kind === 'proactive_rotated' || ev.kind === 'provider_drained' || ev.kind === 'simulation'
                          ? 'text-[var(--k-amber)]'
                          : ev.kind === 'hedge_won' || ev.kind === 'model_fallback'
                            ? 'text-[var(--k-violet)]'
                            : 'text-[var(--k-cyan)]',
                    )}
                  />
                  <span className="leading-snug text-[var(--k-t1)]">{ev.message}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 pl-4 sm:pl-0">
                  {ev.simulated ? <Chip tone="violet">SIM</Chip> : null}
                  {ev.kind === 'proactive_rotated' ? <Chip tone="amber">PRE-COOL</Chip> : null}
                  {ev.kind === 'quota_exhausted' ? <Chip tone="rose">QUOTA</Chip> : null}
                  {ev.kind === 'model_fallback' ? <Chip tone="violet">MODEL</Chip> : null}
                  {ev.kind === 'hedge_won' ? <Chip tone="violet">HEDGE</Chip> : null}
                  {ev.kind === 'provider_drained' ? <Chip tone="amber">DRAIN</Chip> : null}
                  {ev.httpStatus ? <Chip tone={ev.httpStatus === 429 ? 'amber' : 'rose'}>{ev.httpStatus}</Chip> : null}
                  <span className="k-mono text-[10px] text-[var(--k-t3)]">{formatEventTime(ev.at)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
};
