import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  Clock,
  FlaskConical,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { Button, Chip, Panel, SectionHead } from '../../ui';
import { cx } from '../../format';
import { triggerHaptic } from '../../../lib/haptics';

interface LadderMeta {
  level: number;
  label: string;
  shortLabel: string;
  summary: string;
  tone: 'cyan' | 'violet' | 'amber' | 'rose';
}

interface ChaosResult {
  id: string;
  name: string;
  expected: string;
  measured: string;
  passed: boolean;
  durationMs: number;
  ranAt: string;
}

interface Runbook {
  id: string;
  title: string;
  whatYouSee: string;
  autoMitigation: string;
  whatToDo: string;
  confirmRecovery: string;
}

interface ReliabilitySnapshot {
  level: number;
  meta: LadderMeta;
  reason: string;
  lastTransitionAt: string;
  levels: LadderMeta[];
  chaosResults: ChaosResult[];
  lastChaosRunAt: string | null;
  lastSyntheticCheck: {
    at: string;
    ok: boolean;
    checks: Array<{ name: string; ok: boolean; latencyMs: number; detail: string }>;
  } | null;
  slo: {
    availabilityTargetPct: number;
    measuredAvailabilityPct: number;
    sampleCount: number;
    errorBudgetMinutesPerMonth: number;
    errorBudgetRemainingPct: number;
    avgLatencyMs: number;
    rtoTargetMinutes: number;
    rpoTargetMinutes: number;
    briefingTarget: string;
    keyReplacementTarget: string;
    inReleaseFreezeIst: boolean;
  };
  briefingSchedule?: {
    istClock: string;
    prewarmTargetIst: string;
    briefingTargetIst: string;
    deadmanSwitchIst: string;
    inReleaseFreezeIst: boolean;
    inCatchupWindow: boolean;
    minsUntilPrewarm: number;
    minsUntilBriefing: number;
    prewarmedToday: boolean;
    lastPrewarmAt: string | null;
    lastPrewarmOk: boolean | null;
    lastPrewarmDetail: string | null;
    lastPrewarmDurationMs: number | null;
    catchupStatus: string;
  };
  runbooks: Runbook[];
  events: Array<{ id: string; at: string; fromLevel: number; toLevel: number; reason: string; source: string }>;
}

const OWNER_GUIDE_SECTIONS = [
  {
    id: 'keys',
    title: 'Adding, replacing, rotating & revoking keys safely',
    steps: [
      'Add a key in Settings → Secrets Management → Vault & Keys → Add credential. Prefix detection selects the provider automatically.',
      'Mark billing status honestly: only "Free account" keys serve free-only routes; "Billing enabled" or "Unknown" keys are quarantined so you never get a surprise bill.',
      'Use Replace / Canary (1% → 50% → 100%) to hot-swap keys with zero downtime; the previous version remains available for instant rollback.',
      'Revoke a single key with Disable/Flag Compromised, or use Emergency Revoke All (moves system to L3 Read-Only immediately).',
    ],
  },
  {
    id: 'ladder',
    title: 'Reading degradation levels (L0–L5) in the capsule',
    steps: [
      'L0 Normal: Vault, audit chain, and primary routes healthy.',
      'L1 Backup: A backup key or backup free model is serving seamlessly (Flux shows a badge).',
      'L2 Cached: External APIs rate-limited or down; displaying last-known cached figures labelled with exact age (never estimated).',
      'L3 Read-Only: Proposals and writes paused to protect books & audit chain.',
      'L4 Offline Queue: Device offline; non-secret actions queue in order (secrets are never stored or queued on device).',
      'L5 Safe Mode: Static help and owner contact instructions only.',
    ],
  },
  {
    id: 'iphone',
    title: 'iPhone 16 Pro, PWA & Expo Go best practices',
    steps: [
      'Always clear or finish pasting API keys before switching apps — the vault automatically wipes half-typed secret drafts the moment the app backgrounds.',
      'Keep iPhone Auto-Time enabled (Settings → General → Date & Time) so short-lived approval tokens pass clock-skew verification.',
      'Installed PWA caches app UI only; /v1/secrets, /v1/autopilot, and /health routes are permanently NetworkOnly.',
      'Use the Dynamic Island badge for live L0–L5 awareness and tap Pre-warm before 08:00 AM IST if verifying morning readiness manually.',
    ],
  },
  {
    id: 'outage',
    title: 'What to do during an outage or leak suspicion',
    steps: [
      'If a key may have leaked: Flag Compromised immediately, revoke it at the provider dashboard, then rotate to a fresh key.',
      'Run Leak Scan after any code or config change to confirm zero hardcoded key patterns exist across server, web, and Flux.',
      'Before major changes, export an Encrypted Backup with a 12+ character passphrase and store the .enc.json file offline.',
      'Keep 6 single-use break-glass recovery codes printed or saved in your password manager (never inside chat or screenshots).',
    ],
  },
];

export const ReliabilityControlPanel: React.FC<{
  notify: (message: string, tone?: 'success' | 'warning' | 'info') => void;
}> = ({ notify }) => {
  const [snap, setSnap] = useState<ReliabilitySnapshot | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [openRunbook, setOpenRunbook] = useState<string | null>('zoho_down');
  const [openGuide, setOpenGuide] = useState<string | null>('keys');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/v1/reliability/status');
      if (res.ok) {
        const data = (await res.json()) as ReliabilitySnapshot & { ok?: boolean };
        if (data.ok) setSnap(data);
      }
    } catch {
      notify('Could not load reliability status.', 'warning');
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const runRestoreDrill = async () => {
    setBusy('restore');
    try {
      const res = await fetch('/v1/reliability/restore-drill', { method: 'POST' });
      const data = (await res.json()) as { ok?: boolean; drill?: { ok: boolean; detail: string } };
      if (res.ok && data.drill) {
        notify(data.drill.detail, data.drill.ok ? 'success' : 'warning');
        await load();
      }
    } finally {
      setBusy(null);
    }
  };

  const runSynthetic = async () => {
    setBusy('synthetic');
    try {
      const res = await fetch('/v1/reliability/synthetic-check', { method: 'POST' });
      const data = (await res.json()) as { ok?: boolean; result?: { ok: boolean; checks: Array<{ ok: boolean }> } };
      if (res.ok && data.result) {
        notify(`Synthetic check: ${data.result.checks.filter((c) => c.ok).length}/${data.result.checks.length} passed.`, data.result.ok ? 'success' : 'warning');
        await load();
      }
    } finally {
      setBusy(null);
    }
  };

  const runChaos = async () => {
    setBusy('chaos');
    try {
      const res = await fetch('/v1/reliability/chaos', { method: 'POST' });
      const data = (await res.json()) as { ok?: boolean; passedCount?: number; totalCount?: number };
      if (res.ok && data.ok) {
        triggerHaptic(data.passedCount === data.totalCount ? 'success' : 'warning');
        notify(`Chaos suite finished: ${data.passedCount}/${data.totalCount} experiments passed.`, data.passedCount === data.totalCount ? 'success' : 'warning');
        await load();
      }
    } finally {
      setBusy(null);
    }
  };

  const runPrewarm = async () => {
    setBusy('prewarm');
    triggerHaptic('tap');
    try {
      const res = await fetch('/v1/reliability/prewarm', { method: 'POST' });
      const data = (await res.json()) as { ok?: boolean; detail?: string; snapshot?: ReliabilitySnapshot };
      if (data.snapshot) setSnap(data.snapshot);
      triggerHaptic(res.ok && data.ok ? 'success' : 'warning');
      notify(data.detail ?? 'Morning briefing pre-warm finished.', res.ok && data.ok ? 'success' : 'warning');
      if (!data.snapshot) await load();
    } catch {
      notify('Could not reach briefing pre-warm endpoint.', 'warning');
    } finally {
      setBusy(null);
    }
  };

  const forceLevel = async (level: number, reason: string) => {
    const res = await fetch('/v1/reliability/ladder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level, reason }),
    });
    if (res.ok) {
      notify(`Degradation ladder updated to Level ${level}.`, 'info');
      await load();
      window.dispatchEvent(new CustomEvent('rta:ladder-changed', { detail: { level } }));
    }
  };

  if (!snap) {
    return (
      <Panel className="p-5">
        <div className="text-[12.5px] text-[var(--k-t3)]">Loading reliability telemetry…</div>
      </Panel>
    );
  }

  return (
    <div className="space-y-4">
      <Panel className="p-5">
        <SectionHead
          eyebrow="Zero-Break Reliability Contract"
          title={`Degradation Ladder: ${snap.meta.label}`}
          subtitle={snap.reason}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={busy !== null} onClick={() => void runRestoreDrill()}>
                <HardDrive size={12} className={busy === 'restore' ? 'k-spin' : ''} /> Restore drill
              </Button>
              <Button size="sm" disabled={busy !== null} onClick={() => void runSynthetic()}>
                <RefreshCw size={12} className={busy === 'synthetic' ? 'k-spin' : ''} /> Synthetic check
              </Button>
              <Button size="sm" variant="primary" disabled={busy !== null} onClick={() => void runChaos()}>
                <FlaskConical size={12} className={busy === 'chaos' ? 'k-spin' : ''} /> Run chaos suite
              </Button>
            </div>
          }
        />

        {/* L0 - L5 Ladder Bar */}
        <div className="mt-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {snap.levels.map((lv) => {
            const active = snap.level === lv.level;
            return (
              <button
                key={lv.level}
                type="button"
                onClick={() => void forceLevel(lv.level, `Operator selected ${lv.label}`)}
                className={cx(
                  'rounded-xl border px-3 py-2.5 text-left transition-colors',
                  active
                    ? lv.tone === 'cyan'
                      ? 'border-[var(--k-cyan)]'
                      : lv.tone === 'violet'
                        ? 'border-[var(--k-violet)]'
                        : lv.tone === 'amber'
                          ? 'border-[var(--k-amber)]'
                          : 'border-[var(--k-rose)]'
                    : 'border-[var(--k-line)] bg-[var(--k-inset)] opacity-75 hover:opacity-100',
                )}
                style={active ? { background: 'color-mix(in srgb, var(--k-cyan) 12%, transparent)' } : undefined}
              >
                <div className="k-mono text-[10px] font-bold text-[var(--k-t3)]">L{lv.level}</div>
                <div className="mt-0.5 text-[11.5px] font-semibold text-[var(--k-t1)]">{lv.shortLabel.replace(/^L\d\s*/, '')}</div>
              </button>
            );
          })}
        </div>

        {/* SLO & Error Budget */}
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="k-eyebrow">Availability (Target 99.9%)</div>
            <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-cyan)]">{snap.slo.measuredAvailabilityPct}%</div>
            <div className="mt-0.5 k-caption">{snap.slo.sampleCount} probe sample(s)</div>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="k-eyebrow">Error Budget Left</div>
            <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-violet)]">{snap.slo.errorBudgetRemainingPct}%</div>
            <div className="mt-0.5 k-caption">{snap.slo.errorBudgetMinutesPerMonth} min/mo budget</div>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="k-eyebrow">Recovery Targets</div>
            <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-t1)]">RTO {snap.slo.rtoTargetMinutes}m · RPO {snap.slo.rpoTargetMinutes}m</div>
            <div className="mt-0.5 k-caption">{snap.slo.keyReplacementTarget}</div>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="k-eyebrow">Briefing Freeze (IST)</div>
            <div className={cx('mt-1 k-num text-[16px] font-bold', snap.slo.inReleaseFreezeIst ? 'text-[var(--k-amber)]' : 'text-[var(--k-cyan)]')}>
              {snap.slo.inReleaseFreezeIst ? 'Freeze Active' : 'Clear'}
            </div>
            <div className="mt-0.5 k-caption">07:45–08:15 IST protected</div>
          </div>
        </div>

        {/* Measured Chaos Results */}
        {snap.chaosResults.length > 0 ? (
          <div className="mt-4 space-y-2 border-t border-[var(--k-line)] pt-4">
            <div className="flex items-center justify-between">
              <div className="text-[12px] font-semibold text-[var(--k-t1)]">
                Measured Chaos Verification ({snap.chaosResults.filter((c) => c.passed).length}/{snap.chaosResults.length} passed)
              </div>
              {snap.lastChaosRunAt ? (
                <span className="k-mono text-[10.5px] text-[var(--k-t3)]">Ran {new Date(snap.lastChaosRunAt).toLocaleTimeString()}</span>
              ) : null}
            </div>
            <div className="grid gap-2 md:grid-cols-2">
              {snap.chaosResults.map((c) => (
                <div key={c.id} className="flex items-start justify-between gap-2 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[11px]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--k-t1)]">
                      {c.passed ? <CheckCircle2 size={12} className="text-[var(--k-cyan)]" /> : <ShieldAlert size={12} className="text-[var(--k-rose)]" />}
                      {c.name}
                    </div>
                    <div className="mt-0.5 text-[var(--k-t3)]">{c.measured}</div>
                  </div>
                  <Chip tone={c.passed ? 'cyan' : 'rose'}>{c.passed ? 'Pass' : 'Fail'}</Chip>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </Panel>

      {/* 7:55 IST Pre-Warm & iPhone 16 Pro Reliability Posture */}
      {snap.briefingSchedule ? (
        <Panel className="p-5">
          <SectionHead
            eyebrow="Morning Briefing Schedule · IST"
            title="7:55 Pre-Warm & 8:00 AM Catch-Up"
            subtitle={snap.briefingSchedule.lastPrewarmDetail ?? `Current time: ${snap.briefingSchedule.istClock} · Dead-man switch ${snap.briefingSchedule.deadmanSwitchIst}`}
            action={
              <Button size="sm" variant="primary" disabled={busy !== null} onClick={() => void runPrewarm()}>
                <Clock size={12} className={busy === 'prewarm' ? 'k-spin' : ''} />
                {busy === 'prewarm' ? 'Warming…' : 'Pre-warm now'}
              </Button>
            }
          />
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
              <div className="k-eyebrow">Catch-Up Status</div>
              <div className="mt-1 text-[13px] font-bold text-[var(--k-cyan)]">{snap.briefingSchedule.catchupStatus}</div>
              <div className="mt-0.5 k-caption">{snap.briefingSchedule.istClock}</div>
            </div>
            <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
              <div className="k-eyebrow">Next Pre-Warm</div>
              <div className="mt-1 k-num text-[16px] font-bold text-[var(--k-violet)]">{snap.briefingSchedule.prewarmTargetIst}</div>
              <div className="mt-0.5 k-caption">In {Math.floor(snap.briefingSchedule.minsUntilPrewarm / 60)}h {snap.briefingSchedule.minsUntilPrewarm % 60}m</div>
            </div>
            <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
              <div className="k-eyebrow">Briefing Target</div>
              <div className="mt-1 k-num text-[16px] font-bold text-[var(--k-t1)]">{snap.briefingSchedule.briefingTargetIst}</div>
              <div className="mt-0.5 k-caption">Switch alert at {snap.briefingSchedule.deadmanSwitchIst}</div>
            </div>
            <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
              <div className="k-eyebrow">Last Warm Run</div>
              <div className="mt-1 k-num text-[16px] font-bold text-[var(--k-t1)]">
                {snap.briefingSchedule.lastPrewarmAt ? new Date(snap.briefingSchedule.lastPrewarmAt).toLocaleTimeString() : 'Pending'}
              </div>
              <div className="mt-0.5 k-caption">
                {snap.briefingSchedule.lastPrewarmDurationMs ? `${snap.briefingSchedule.lastPrewarmDurationMs} ms check` : 'Tap Pre-warm now'}
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-start gap-2.5 rounded-xl border border-[var(--k-violet)]/30 bg-[var(--k-inset)] px-3.5 py-2.5 text-[11.5px] text-[var(--k-t2)]">
            <Smartphone size={14} className="mt-0.5 shrink-0 text-[var(--k-violet)]" />
            <div>
              <span className="font-semibold text-[var(--k-t1)]">iPhone 16 Pro &amp; PWA Hygiene:</span> Draft secrets auto-clear on app switch/backgrounding, haptic confirmations accompany reliability actions, and L4 offline banners protect against silent dropped writes.
            </div>
          </div>
        </Panel>
      ) : null}

      {/* Owner Quick-Start & Runbook Guide */}
      <Panel className="p-5">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--k-t1)]">
          <ShieldAlert size={14} className="text-[var(--k-violet)]" />
          Owner Quick-Start &amp; Safety Guide
        </div>
        <div className="mt-3 space-y-2">
          {OWNER_GUIDE_SECTIONS.map((sec) => {
            const isOpen = openGuide === sec.id;
            return (
              <div key={sec.id} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)]">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setOpenGuide(isOpen ? null : sec.id);
                  }}
                  className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-[12px] font-semibold text-[var(--k-t1)]"
                >
                  <span>{sec.title}</span>
                  <span className="k-mono text-[10.5px] text-[var(--k-t3)]">{isOpen ? 'Hide' : 'Read'}</span>
                </button>
                {isOpen ? (
                  <ul className="space-y-1.5 border-t border-[var(--k-line)] px-4 py-3 text-[11.5px] text-[var(--k-t2)] list-disc list-inside">
                    {sec.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </div>
      </Panel>

      {/* Outage Runbooks */}
      <Panel className="p-5">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--k-t1)]">
          <BookOpen size={14} className="text-[var(--k-cyan)]" />
          Outage Playbooks &amp; Runbooks
        </div>
        <div className="mt-3 space-y-2">
          {snap.runbooks.map((rb) => {
            const isOpen = openRunbook === rb.id;
            return (
              <div key={rb.id} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)]">
                <button
                  type="button"
                  onClick={() => setOpenRunbook(isOpen ? null : rb.id)}
                  className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-[12px] font-semibold text-[var(--k-t1)]"
                >
                  <span>{rb.title}</span>
                  <span className="k-mono text-[10.5px] text-[var(--k-t3)]">{isOpen ? 'Hide' : 'Open'}</span>
                </button>
                {isOpen ? (
                  <div className="grid gap-2 border-t border-[var(--k-line)] px-3.5 py-3 text-[11px] sm:grid-cols-2">
                    <div><span className="font-semibold text-[var(--k-cyan)]">What you see:</span> <span className="text-[var(--k-t2)]">{rb.whatYouSee}</span></div>
                    <div><span className="font-semibold text-[var(--k-violet)]">Flux already did:</span> <span className="text-[var(--k-t2)]">{rb.autoMitigation}</span></div>
                    <div><span className="font-semibold text-[var(--k-amber)]">What to do:</span> <span className="text-[var(--k-t2)]">{rb.whatToDo}</span></div>
                    <div><span className="font-semibold text-[var(--k-t1)]">Confirm recovery:</span> <span className="text-[var(--k-t2)]">{rb.confirmRecovery}</span></div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </Panel>

      {/* Ladder Transitions */}
      {snap.events.length > 0 ? (
        <Panel className="p-4">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--k-t1)]">
            <Activity size={12} className="text-[var(--k-cyan)]" /> Recent Degradation Transitions
          </div>
          <div className="mt-2 space-y-1">
            {snap.events.slice(0, 8).map((ev) => (
              <div key={ev.id} className="flex items-center justify-between rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-1.5 text-[11px]">
                <span className="text-[var(--k-t1)]">L{ev.fromLevel} → L{ev.toLevel} · {ev.reason}</span>
                <span className="k-mono text-[10px] text-[var(--k-t3)]">{new Date(ev.at).toLocaleTimeString()}</span>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}
    </div>
  );
};
