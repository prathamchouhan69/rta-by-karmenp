import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  CloudOff,
  Database,
  RefreshCw,
  Server,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import {
  flushOfflineQueue,
  listOfflineQueue,
  type OfflineQueueItem,
} from '../../lib/offline-queue';
import { cx, timeStamp } from '../format';
import { useRouter } from '../router';
import { useWorkspace } from '../workspace';
import { getAccessToken, getFirebaseUser } from '../../lib/firebase';
import { triggerHaptic } from '../../lib/haptics';
import { evaluateGoogleSyncState, evaluateZohoSyncState } from '../../lib/sync-state';
import { formatAgeLabel, useLiveChannel } from '../../hooks/useLiveChannel';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../i18n';

const GWS_LAST_SYNC_KEY = 'rta_gws_last_sync_v1';

const OPS_QUEUE_KEY = 'karm_operational_records_queue_v1';
const OPS_QUEUE_EVENT = 'karm-ops-queue-changed';
const ZOHO_QUEUE_EVENT = 'rta-offline-queue-changed';
const HEALTH_POLL_MS = 25_000;
const HEALTH_TIMEOUT_MS = 6_000;
const SLOW_LATENCY_MS = 1_200;

type ProbeState = 'checking' | 'healthy' | 'slow' | 'error';

interface HealthSnapshot {
  state: ProbeState;
  latencyMs: number | null;
  checkedAt: string | null;
  httpStatus: number | null;
  error: string | null;
}

interface QueueBreakdown {
  zohoWaiting: number;
  zohoRetrying: number;
  zohoError4xx: number;
  zohoTotal: number;
  opsPending: number;
  totalPending: number;
}

function readOpsQueueCount(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(OPS_QUEUE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

function summarizeQueues(zohoItems: OfflineQueueItem[], opsPending: number): QueueBreakdown {
  let zohoWaiting = 0;
  let zohoRetrying = 0;
  let zohoError4xx = 0;
  for (const item of zohoItems) {
    if (item.status === 'error_4xx') zohoError4xx += 1;
    else if (item.status === 'retrying_5xx') zohoRetrying += 1;
    else zohoWaiting += 1;
  }
  const zohoTotal = zohoItems.length;
  return {
    zohoWaiting,
    zohoRetrying,
    zohoError4xx,
    zohoTotal,
    opsPending,
    totalPending: zohoTotal + opsPending,
  };
}

export const SyncStatusBadge: React.FC = () => {
  const { isOnline, wasOffline, offlineDurationLabel } = useNetworkStatus();
  const { snapshot, source, loading, ledgerConnected, postgresPersisted, refresh, notify } = useWorkspace();
  const { navigate } = useRouter();
  const { reducedMotion, isForeground } = useApp();
  const { locale } = useI18n();
  const liveChannel = useLiveChannel();
  const [ageTick, setAgeTick] = useState(0);
  const lang: 'en' | 'hi' = locale === 'hi' ? 'hi' : 'en';

  useEffect(() => {
    if (!isForeground) return;
    const t = window.setInterval(() => setAgeTick((n) => n + 1), 5_000);
    return () => window.clearInterval(t);
  }, [isForeground]);
  void ageTick;
  const ageStamp = formatAgeLabel(liveChannel.lastEventAtMs, liveChannel.clockOffsetMs, lang);

  const [open, setOpen] = useState(false);
  const [flushing, setFlushing] = useState(false);
  const [health, setHealth] = useState<HealthSnapshot>({
    state: isOnline ? 'checking' : 'error',
    latencyMs: null,
    checkedAt: null,
    httpStatus: null,
    error: null,
  });
  const [queues, setQueues] = useState<QueueBreakdown>({
    zohoWaiting: 0,
    zohoRetrying: 0,
    zohoError4xx: 0,
    zohoTotal: 0,
    opsPending: 0,
    totalPending: 0,
  });
  const [googleTick, setGoogleTick] = useState(0);
  const [zohoMeta, setZohoMeta] = useState<{
    dc?: string | null | undefined;
    writeEnabled?: boolean | undefined;
    errorMessage?: string | null | undefined;
  }>({});

  const panelRef = useRef<HTMLDivElement>(null);
  const probeInFlightRef = useRef(false);

  const loadQueues = useCallback(async () => {
    const opsPending = readOpsQueueCount();
    let zohoItems: OfflineQueueItem[] = [];
    try {
      zohoItems = await listOfflineQueue();
    } catch {
      zohoItems = [];
    }
    setQueues(summarizeQueues(zohoItems, opsPending));
  }, []);

  const probeHealth = useCallback(async () => {
    if (probeInFlightRef.current) return;
    if (!navigator.onLine) {
      setHealth((prev) => ({
        ...prev,
        state: 'error',
        checkedAt: `${timeStamp()} IST`,
        error: 'Browser is offline',
      }));
      return;
    }

    probeInFlightRef.current = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
    const startedAt = performance.now();

    try {
      const res = await fetch('/api/health', {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
      if (!res.ok) {
        setHealth({
          state: 'error',
          latencyMs,
          checkedAt: `${timeStamp()} IST`,
          httpStatus: res.status,
          error: `HTTP ${res.status}`,
        });
      } else {
        setHealth({
          state: latencyMs >= SLOW_LATENCY_MS ? 'slow' : 'healthy',
          latencyMs,
          checkedAt: `${timeStamp()} IST`,
          httpStatus: res.status,
          error: null,
        });
      }
    } catch (err) {
      setHealth({
        state: 'error',
        latencyMs: null,
        checkedAt: `${timeStamp()} IST`,
        httpStatus: null,
        error:
          err instanceof Error && err.name === 'AbortError'
            ? 'Health check timed out'
            : 'API server unreachable',
      });
    } finally {
      window.clearTimeout(timeoutId);
      probeInFlightRef.current = false;
    }
    try {
      const osRes = await fetch('/api/business-os/status', { cache: 'no-store' });
      if (osRes.ok) {
        const osData = (await osRes.json()) as {
          zohoDc?: string;
          zohoWriteEnabled?: boolean;
          zohoError?: string | null;
          zoho?: { dc?: string; writeEnabled?: boolean; message?: string | null };
        };
        setZohoMeta({
          dc: osData.zoho?.dc ?? osData.zohoDc ?? null,
          writeEnabled: osData.zoho?.writeEnabled ?? osData.zohoWriteEnabled,
          errorMessage: osData.zoho?.message ?? osData.zohoError ?? null,
        });
      }
    } catch {
      /* keep prior meta silently */
    }
  }, []);

  useEffect(() => {
    void loadQueues();
    const onQueueChange = () => {
      void loadQueues();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === OPS_QUEUE_KEY || event.key === 'rta_offline_queue_count_v1') {
        void loadQueues();
      }
    };
    const onGoogleAuth = () => setGoogleTick((t) => t + 1);
    window.addEventListener(ZOHO_QUEUE_EVENT, onQueueChange);
    window.addEventListener(OPS_QUEUE_EVENT, onQueueChange);
    window.addEventListener('storage', onStorage);
    window.addEventListener('karm:google-auth', onGoogleAuth);
    window.addEventListener('rta-gws-synced', onGoogleAuth);
    return () => {
      window.removeEventListener(ZOHO_QUEUE_EVENT, onQueueChange);
      window.removeEventListener(OPS_QUEUE_EVENT, onQueueChange);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('karm:google-auth', onGoogleAuth);
      window.removeEventListener('rta-gws-synced', onGoogleAuth);
    };
  }, [loadQueues]);

  useEffect(() => {
    void probeHealth();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void probeHealth();
      }
    }, HEALTH_POLL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void probeHealth();
        void loadQueues();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [probeHealth, loadQueues]);

  useEffect(() => {
    if (isOnline) {
      void probeHealth();
      void loadQueues();
    } else {
      setHealth((prev) => ({
        ...prev,
        state: 'error',
        checkedAt: `${timeStamp()} IST`,
        error: 'Browser is offline',
      }));
    }
  }, [isOnline, probeHealth, loadQueues]);

  useEffect(() => {
    if (!loading) {
      void loadQueues();
    }
  }, [loading, loadQueues]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const handleFlushAndSync = async () => {
    if (flushing || !isOnline) return;
    setFlushing(true);
    try {
      const zohoResult = await flushOfflineQueue(async (item) => {
        const res = await fetch(item.path, {
          method: item.method,
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': item.idempotencyKey,
            ...(item.headers ?? {}),
          },
          body: JSON.stringify(item.payload),
        });
        const json = await res.json().catch(() => null);
        return {
          ok: res.ok && Boolean(json?.ok),
          status: res.status,
          errorMessage: json?.error?.message,
          errorHint: json?.error?.hint,
        };
      });

      await refresh();
      await Promise.all([loadQueues(), probeHealth()]);

      if (zohoResult.sent > 0) {
        triggerHaptic('success');
        notify(`Synced ${zohoResult.sent} offline draft${zohoResult.sent === 1 ? '' : 's'} to Zoho Books.`, 'success');
      } else if (zohoResult.failed4xx > 0) {
        triggerHaptic('warning');
        notify('Some offline drafts need review in Documents → Queue.', 'warning');
      } else {
        triggerHaptic('tap');
        notify('Connection health checked and workspace synced.', 'info');
      }
    } catch {
      triggerHaptic('error');
      notify('Sync failed. Offline items remain safely queued on this device.', 'warning');
    } finally {
      setFlushing(false);
    }
  };

  const isBusy = loading || flushing;

  type BadgeVisual = {
    label: string;
    color: string;
    soft: string;
    pulse: boolean;
  };

  const isPaused = !isForeground || liveChannel.status === 'paused';
  const visual: BadgeVisual = !isOnline
    ? { label: lang === 'hi' ? 'ऑफ़लाइन' : 'Offline', color: 'var(--k-amber)', soft: 'var(--k-amber-soft)', pulse: false }
    : isPaused
      ? { label: lang === 'hi' ? 'रुका हुआ' : 'Paused', color: 'var(--k-violet)', soft: 'var(--k-violet-soft)', pulse: false }
      : isBusy
        ? { label: lang === 'hi' ? 'सिंक' : 'Syncing', color: 'var(--k-cyan)', soft: 'var(--k-cyan-soft)', pulse: !reducedMotion }
        : health.state === 'error' || queues.zohoError4xx > 0 || liveChannel.ladderLevel >= 1
          ? {
              label:
                queues.zohoError4xx > 0 && health.state !== 'error'
                  ? lang === 'hi' ? 'समीक्षा' : 'Review'
                  : liveChannel.ladderLevel >= 1 && health.state !== 'error'
                    ? liveChannel.ladderLabel
                    : lang === 'hi' ? 'सीमित' : 'Degraded',
              color: liveChannel.ladderLevel >= 3 || health.state === 'error' ? 'var(--k-rose)' : 'var(--k-amber)',
              soft: liveChannel.ladderLevel >= 3 || health.state === 'error' ? 'var(--k-rose-soft)' : 'var(--k-amber-soft)',
              pulse: false,
            }
          : health.state === 'slow' || queues.zohoRetrying > 0
            ? {
                label: queues.zohoRetrying > 0 ? 'Retrying' : 'Slow',
                color: 'var(--k-amber)',
                soft: 'var(--k-amber-soft)',
                pulse: !reducedMotion,
              }
            : health.state === 'checking' && liveChannel.status === 'connecting'
              ? { label: lang === 'hi' ? 'जाँच' : 'Syncing', color: 'var(--k-t2)', soft: 'var(--k-inset)', pulse: !reducedMotion }
              : { label: lang === 'hi' ? 'लाइव' : 'Live', color: 'var(--k-cyan)', soft: 'var(--k-cyan-soft)', pulse: false };

  const StatusIcon = !isOnline
    ? WifiOff
    : isBusy
      ? RefreshCw
      : health.state === 'error' || queues.zohoError4xx > 0
        ? AlertTriangle
        : Wifi;

  const badgeAriaLabel = `Live status: ${visual.label}, updated ${ageStamp}${health.latencyMs ? `, ${health.latencyMs}ms latency` : ''}${queues.totalPending > 0 ? `, ${queues.totalPending} pending offline item${queues.totalPending === 1 ? '' : 's'}` : ', no pending offline items'}. Click for details.`;

  return (
    <div ref={panelRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          triggerHaptic('tap');
          setOpen((prev) => !prev);
          if (!open) {
            void loadQueues();
            void probeHealth();
          }
        }}
        data-testid="live-status-indicator"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={badgeAriaLabel}
        title={badgeAriaLabel}
        className={cx(
          'inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 backdrop-blur-xl transition-[transform,opacity,background-color,border-color,color,box-shadow]',
          'shadow-[var(--k-shadow-soft)] hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--k-cyan)]',
          queues.totalPending > 0 ? 'pr-1.5' : 'sm:px-3',
        )}
        style={{
          color: visual.color,
          borderColor: `color-mix(in srgb, ${visual.color} 32%, var(--k-line))`,
          background: `color-mix(in srgb, ${visual.soft} 75%, var(--k-panel-solid))`,
        }}
      >
        <span
          className={cx('k-dot shrink-0', visual.pulse && isForeground && 'k-dot-pulse')}
          style={{ color: visual.color }}
          aria-hidden="true"
        />
        <StatusIcon
          size={12}
          strokeWidth={2.2}
          className={cx('hidden shrink-0 sm:block', isForeground && isBusy && !reducedMotion && 'k-spin')}
          aria-hidden="true"
        />
        <span
          data-testid={!isOnline ? 'shell-offline-indicator' : undefined}
          className="k-mono text-[11px] font-semibold uppercase tracking-[0.09em] text-[var(--k-t1)]"
        >
          {visual.label}
        </span>
        {isOnline && !isBusy ? (
          <span className="k-mono hidden text-[10.5px] font-medium text-[var(--k-t3)] xl:inline">
            {ageStamp}
          </span>
        ) : null}
        {queues.totalPending > 0 ? (
          <span
            data-testid="sync-pending-count"
            className="k-mono inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none"
            style={{
              background: visual.color,
              color: '#0c1018',
            }}
          >
            {queues.totalPending}
          </span>
        ) : null}
      </button>

      {open ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-[90] cursor-default"
            onClick={() => setOpen(false)}
            aria-label="Close sync status panel"
            tabIndex={-1}
          />
          <div
            role="dialog"
            aria-label="Real-time sync status and connection health"
            data-testid="sync-status-popover"
            className="k-fade fixed right-3 top-[68px] z-[100] w-[344px] max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-[var(--k-line-strong)] bg-[var(--k-panel-solid)] shadow-2xl backdrop-blur-2xl sm:absolute sm:right-0 sm:top-[calc(100%+10px)]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--k-line)] px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={cx('k-dot', visual.pulse && 'k-dot-pulse')}
                    style={{ color: visual.color }}
                    aria-hidden="true"
                  />
                  <h3 className="k-title text-[14.5px] text-[var(--k-t1)]">Sync &amp; Connection</h3>
                </div>
                <p className="k-mono mt-0.5 text-[11px] text-[var(--k-t3)]">
                  Last synced · {snapshot.syncedAt || 'just now'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-[var(--k-t3)] hover:bg-[var(--k-raised)] hover:text-[var(--k-t1)]"
                aria-label="Close"
              >
                <X size={14} />
              </button>
            </div>

            <div className="space-y-3 p-4">
              {/* Connection health section */}
              <div className="space-y-2">
                <div className="k-eyebrow">Connection health</div>
                <div className="space-y-1.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="flex items-center gap-2 text-[var(--k-t2)]">
                      {isOnline ? <Wifi size={13} className="text-[var(--k-cyan)]" /> : <WifiOff size={13} className="text-[var(--k-amber)]" />}
                      Network
                    </span>
                    <span
                      className="k-mono text-[11px] font-semibold"
                      style={{ color: isOnline ? 'var(--k-cyan)' : 'var(--k-amber)' }}
                    >
                      {isOnline ? (wasOffline ? 'Restored' : 'Online') : `Offline · ${offlineDurationLabel}`}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="flex items-center gap-2 text-[var(--k-t2)]">
                      <Server size={13} style={{ color: health.state === 'error' ? 'var(--k-rose)' : health.state === 'slow' ? 'var(--k-amber)' : 'var(--k-cyan)' }} />
                      API server
                    </span>
                    <span
                      className="k-mono text-[11px] font-semibold"
                      style={{ color: health.state === 'error' ? 'var(--k-rose)' : health.state === 'slow' ? 'var(--k-amber)' : 'var(--k-t1)' }}
                    >
                      {health.state === 'checking'
                        ? 'Checking…'
                        : health.state === 'error'
                          ? health.error || 'Unreachable'
                          : `${health.latencyMs ?? '—'}ms · OK`}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="flex items-center gap-2 text-[var(--k-t2)]">
                      <Database size={13} style={{ color: ledgerConnected || postgresPersisted ? 'var(--k-cyan)' : 'var(--k-t3)' }} />
                      Ledger &amp; DB
                    </span>
                    <span className="k-mono text-[11px] font-semibold text-[var(--k-t1)]">
                      {source === 'live' && ledgerConnected
                        ? 'Zoho Live'
                        : postgresPersisted
                          ? 'Postgres OK'
                          : source === 'practice'
                            ? 'Practice'
                            : 'Local cache'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="flex items-center gap-2 text-[var(--k-t2)]">
                      <Wifi size={13} className="text-[var(--k-violet)]" />
                      Live channel
                    </span>
                    <span className="k-mono text-[11px] font-semibold text-[var(--k-cyan)]">
                      {liveChannel.transport.toUpperCase()} · #{liveChannel.lastEventId} · {liveChannel.ladderLabel}
                    </span>
                  </div>

                  {health.checkedAt ? (
                    <div className="border-t border-[var(--k-line)] pt-1.5 k-mono text-[11px] text-[var(--k-t3)]">
                      Updated {ageStamp} · Clock Δ {liveChannel.clockOffsetMs}ms · Probed {health.checkedAt}
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Connected services live sync section */}
              {(() => {
                void googleTick;
                const gwsUser = getFirebaseUser();
                const gwsToken = getAccessToken();
                let gwsLastSync: string | null = null;
                try {
                  gwsLastSync = window.localStorage.getItem(GWS_LAST_SYNC_KEY);
                } catch {
                  gwsLastSync = null;
                }
                const zohoSync = evaluateZohoSyncState({
                  isOnline,
                  source,
                  ledgerConnected,
                  zohoError4xx: queues.zohoError4xx,
                  dc: zohoMeta.dc,
                  writeEnabled: zohoMeta.writeEnabled,
                  errorMessage: zohoMeta.errorMessage,
                });
                const googleSync = evaluateGoogleSyncState({
                  isOnline,
                  hasToken: Boolean(gwsToken),
                  userEmail: gwsUser?.email ?? null,
                  lastSyncedAt: gwsLastSync,
                });
                const toneVar = (tone: string) =>
                  tone === 'cyan'
                    ? 'var(--k-cyan)'
                    : tone === 'violet'
                      ? 'var(--k-violet)'
                      : tone === 'amber'
                        ? 'var(--k-amber)'
                        : tone === 'rose'
                          ? 'var(--k-rose)'
                          : 'var(--k-t3)';
                return (
                  <div className="space-y-2">
                    <div className="k-eyebrow">Connected services</div>
                    <div className="space-y-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          navigate(zohoSync.level === 'live' ? 'money' : 'settings');
                        }}
                        className="flex w-full items-start justify-between gap-2 rounded-lg text-left hover:opacity-90"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--k-t1)]">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: toneVar(zohoSync.tone) }} />
                            Zoho Books
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-[var(--k-t3)]">{zohoSync.detail}</div>
                        </div>
                        <span className="k-mono shrink-0 text-[10.5px] font-semibold" style={{ color: toneVar(zohoSync.tone) }}>
                          {zohoSync.label}
                        </span>
                      </button>
                      <div className="border-t border-[var(--k-line)] pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            navigate('workspace');
                          }}
                          className="flex w-full items-start justify-between gap-2 rounded-lg text-left hover:opacity-90"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--k-t1)]">
                              <span className="h-1.5 w-1.5 rounded-full" style={{ background: toneVar(googleSync.tone) }} />
                              Google Workspace
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-[var(--k-t3)]">{googleSync.detail}</div>
                          </div>
                          <span className="k-mono shrink-0 text-[10.5px] font-semibold" style={{ color: toneVar(googleSync.tone) }}>
                            {googleSync.label}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Offline queues section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="k-eyebrow">Pending offline items</span>
                  <span
                    className="k-mono text-[11px] font-semibold"
                    style={{ color: queues.totalPending > 0 ? 'var(--k-amber)' : 'var(--k-cyan)' }}
                  >
                    {queues.totalPending === 0 ? 'All synced' : `${queues.totalPending} queued`}
                  </span>
                </div>

                {queues.totalPending === 0 ? (
                  <div className="flex items-center gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5 text-[12px] text-[var(--k-t2)]">
                    <CheckCircle2 size={14} className="shrink-0 text-[var(--k-cyan)]" />
                    <span>No drafts or workspace edits waiting offline.</span>
                  </div>
                ) : (
                  <div className="space-y-1.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="flex items-center gap-2 text-[var(--k-t2)]">
                        <CloudOff size={13} className="text-[var(--k-amber)]" />
                        Zoho draft queue
                      </span>
                      <span className="k-mono text-[11px] font-semibold text-[var(--k-t1)]">
                        {queues.zohoTotal}
                      </span>
                    </div>
                    {queues.zohoRetrying > 0 || queues.zohoError4xx > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pl-5 k-mono text-[11px]">
                        {queues.zohoWaiting > 0 ? (
                          <span className="text-[var(--k-t3)]">{queues.zohoWaiting} waiting</span>
                        ) : null}
                        {queues.zohoRetrying > 0 ? (
                          <span className="text-[var(--k-amber)]">{queues.zohoRetrying} retrying</span>
                        ) : null}
                        {queues.zohoError4xx > 0 ? (
                          <span className="text-[var(--k-rose)]">{queues.zohoError4xx} need review</span>
                        ) : null}
                      </div>
                    ) : null}

                    <div className="flex items-center justify-between text-[12px]">
                      <span className="flex items-center gap-2 text-[var(--k-t2)]">
                        <Database size={13} className="text-[var(--k-cyan)]" />
                        Ops mutations queue
                      </span>
                      <span className="k-mono text-[11px] font-semibold text-[var(--k-t1)]">
                        {queues.opsPending}
                      </span>
                    </div>

                    {queues.zohoError4xx > 0 ? (
                      <div className="flex items-start gap-2 rounded-lg border border-[var(--k-rose)]/30 bg-[var(--k-rose-soft)] px-2.5 py-2 text-[11px] leading-snug text-[var(--k-t1)]">
                        <AlertTriangle size={13} className="mt-0.5 shrink-0 text-[var(--k-rose)]" />
                        <span>
                          {queues.zohoError4xx} draft{queues.zohoError4xx === 1 ? '' : 's'} rejected by Zoho (4xx). Open the queue to inspect, edit or discard — never blindly retried.
                        </span>
                      </div>
                    ) : queues.zohoRetrying > 0 ? (
                      <div className="flex items-start gap-2 rounded-lg border border-[var(--k-amber)]/30 bg-[var(--k-amber-soft)] px-2.5 py-2 text-[11px] leading-snug text-[var(--k-t1)]">
                        <AlertTriangle size={13} className="mt-0.5 shrink-0 text-[var(--k-amber)]" />
                        <span>
                          {queues.zohoRetrying} item{queues.zohoRetrying === 1 ? '' : 's'} waiting on backoff retry. Tap Flush &amp; sync once connectivity recovers.
                        </span>
                      </div>
                    ) : null}

                    {queues.zohoTotal > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          navigate('documents');
                        }}
                        className="mt-1 flex w-full items-center justify-between border-t border-[var(--k-line)] pt-2 text-[12px] font-semibold text-[var(--k-cyan)] hover:underline"
                      >
                        <span>Review &amp; retry Zoho draft queue</span>
                        <ArrowUpRight size={13} />
                      </button>
                    ) : null}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => void handleFlushAndSync()}
                  disabled={!isOnline || isBusy}
                  className="k-btn k-btn-primary !min-h-[36px] flex-1 !px-3 !text-[12px]"
                >
                  <RefreshCw size={13} className={isBusy ? 'k-spin' : ''} />
                  {isBusy ? 'Syncing…' : queues.totalPending > 0 ? 'Flush & sync' : 'Sync now'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void probeHealth();
                    void loadQueues();
                    liveChannel.reconnectNow();
                  }}
                  disabled={health.state === 'checking'}
                  className="k-btn !min-h-[36px] !px-3 !text-[12px]"
                >
                  Recheck
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};

export default SyncStatusBadge;
