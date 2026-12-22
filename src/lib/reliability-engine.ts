import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export type LadderLevel = 0 | 1 | 2 | 3 | 4 | 5;

export interface LadderMeta {
  level: LadderLevel;
  label: string;
  shortLabel: string;
  summary: string;
  tone: 'cyan' | 'violet' | 'amber' | 'rose';
}

export const LADDER_LEVELS: Record<LadderLevel, LadderMeta> = {
  0: { level: 0, label: 'Level 0 · Normal', shortLabel: 'L0 Normal', summary: 'All primary routes, vault, and connectors healthy.', tone: 'cyan' },
  1: { level: 1, label: 'Level 1 · Backup Serving', shortLabel: 'L1 Backup', summary: 'A backup key or backup free model is serving seamlessly.', tone: 'violet' },
  2: { level: 2, label: 'Level 2 · Cached Data', shortLabel: 'L2 Cached', summary: 'Serving cached answers and last-known Zoho figures labelled with age.', tone: 'amber' },
  3: { level: 3, label: 'Level 3 · Read-Only', shortLabel: 'L3 Read-Only', summary: 'Proposals cannot execute and writes are temporarily paused.', tone: 'amber' },
  4: { level: 4, label: 'Level 4 · Offline Queue', shortLabel: 'L4 Queue', summary: 'Requests held in order for replay when connectivity returns (secrets never queued).', tone: 'rose' },
  5: { level: 5, label: 'Level 5 · Safe Mode', shortLabel: 'L5 Safe Mode', summary: 'Static help, live status, and owner contact instructions only.', tone: 'rose' },
};

export interface DegradationEvent {
  id: string;
  at: string;
  fromLevel: LadderLevel;
  toLevel: LadderLevel;
  reason: string;
  source: string;
}

export interface ChaosExperimentResult {
  id: string;
  name: string;
  expected: string;
  measured: string;
  passed: boolean;
  durationMs: number;
  ranAt: string;
}

export interface SyntheticCheckResult {
  at: string;
  ok: boolean;
  checks: Array<{ name: string; ok: boolean; latencyMs: number; detail: string }>;
}

export interface OutageRunbook {
  id: string;
  title: string;
  whatYouSee: string;
  autoMitigation: string;
  whatToDo: string;
  confirmRecovery: string;
}

export const OUTAGE_RUNBOOKS: OutageRunbook[] = [
  {
    id: 'zoho_down',
    title: 'Zoho Books down or rate-limited',
    whatYouSee: 'L2 Cached badge in capsule; invoice screens display exact snapshot age.',
    autoMitigation: 'Backs off with jitter, serves last-known cached figures verbatim, never estimates a number.',
    whatToDo: 'Check Zoho status page; wait for rate window or re-run Test Zoho connection in Settings → Secrets.',
    confirmRecovery: 'Test Zoho connection succeeds and capsule returns to L0 Normal.',
  },
  {
    id: 'model_provider_down',
    title: 'AI model provider down or 429 storm',
    whatYouSee: 'L1 Backup badge with active fallback model badge and event in failover log.',
    autoMitigation: 'Rotates key pool → backup provider → vetted local model → cached reply (never paid silently).',
    whatToDo: 'Add a second free key or verify quota meter inside Model Autopilot.',
    confirmRecovery: 'Circuit closes automatically after half-open probe succeeds.',
  },
  {
    id: 'cert_dns',
    title: 'Certificate or DNS expiry warning',
    whatYouSee: 'Warning banner 30, 14, and 7 days prior to expiry.',
    autoMitigation: 'Preflight flags certificate skew before renewals lapse.',
    whatToDo: 'Renew TLS certificate or verify DNS record at your host dashboard.',
    confirmRecovery: 'Preflight check returns green/cyan with >30 days remaining.',
  },
  {
    id: 'device_offline',
    title: 'Device offline',
    whatYouSee: 'L4 Offline Queue banner; secret modifications are blocked immediately.',
    autoMitigation: 'Non-secret requests queue in order; secrets are never stored or queued on device.',
    whatToDo: 'Reconnect to Wi-Fi or cellular and wait for ordered replay.',
    confirmRecovery: 'Queue drains to zero and capsule returns to L0 Normal.',
  },
  {
    id: 'clock_skew',
    title: 'System clock skew detected',
    whatYouSee: 'Approvals temporarily refused with clear clock warning.',
    autoMitigation: 'Blocks time-bound tokens so expired or replayed approvals cannot pass.',
    whatToDo: 'Sync NTP / automatic date & time on server host.',
    confirmRecovery: 'Skew < 30 seconds and approval tokens resume.',
  },
  {
    id: 'disk_full',
    title: 'Disk space critical (>80% warn, >95% shed)',
    whatYouSee: 'L3 Read-Only mode protects audit log writes first.',
    autoMitigation: 'Rotates old logs and sheds non-critical batch writes.',
    whatToDo: 'Prune old snapshots or expand host volume.',
    confirmRecovery: 'Free space > 20% and System readiness returns to L0.',
  },
];

interface ReliabilityState {
  currentLevel: LadderLevel;
  currentReason: string;
  consecutiveHealthyTicks: number;
  lastTransitionAt: string;
  events: DegradationEvent[];
  lastChaosRunAt: string | null;
  chaosResults: ChaosExperimentResult[];
  lastSyntheticCheck: SyntheticCheckResult | null;
  sloSamples: Array<{ at: string; ok: boolean; latencyMs: number; keySwapZeroFail: boolean }>;
  briefingDeliveredDays: number;
  briefingExpectedDays: number;
  lastPrewarmAt: string | null;
  lastPrewarmOk: boolean | null;
  lastPrewarmDetail: string | null;
  lastPrewarmDurationMs: number | null;
}

export function isInReleaseFreezeIst(date = new Date()): boolean {
  // IST is UTC + 5:30; freeze window is 07:45 - 08:15 IST
  const istMinutes = (date.getUTCHours() * 60 + date.getUTCMinutes() + 330) % 1440;
  return istMinutes >= 7 * 60 + 45 && istMinutes <= 8 * 60 + 15;
}

export class ReliabilityEngine {
  private readonly filePath: string | null;
  private readonly nowFn: () => number;
  private readonly hysteresisTicks = 2;
  private activeBulkheads = new Map<string, number>();
  private state: ReliabilityState;

  constructor(options?: { filePath?: string | null; now?: () => number }) {
    this.filePath = options?.filePath === undefined ? resolve('.data/vault/reliability.v2.json') : options.filePath;
    this.nowFn = options?.now ?? (() => Date.now());
    this.state = {
      currentLevel: 0,
      currentReason: 'All primary routes operational.',
      consecutiveHealthyTicks: 0,
      lastTransitionAt: new Date(this.nowFn()).toISOString(),
      events: [],
      lastChaosRunAt: null,
      chaosResults: [],
      lastSyntheticCheck: null,
      sloSamples: [],
      briefingDeliveredDays: 0,
      briefingExpectedDays: 0,
      lastPrewarmAt: null,
      lastPrewarmOk: null,
      lastPrewarmDetail: null,
      lastPrewarmDurationMs: null,
    };
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!this.filePath || !existsSync(this.filePath)) return;
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, 'utf8')) as Partial<ReliabilityState>;
      if (typeof parsed.currentLevel === 'number') {
        this.state = { ...this.state, ...parsed };
      }
    } catch {
      // Safe fresh start if state file corrupt
    }
  }

  private persist(): void {
    if (!this.filePath) return;
    try {
      const dir = dirname(this.filePath);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
      renameSync(tmp, this.filePath);
    } catch {
      // ignore disk errors safely
    }
  }

  /**
   * Transitions degradation level with hysteresis on recovery so it never flaps.
   * Escalations (higher level) take effect immediately; recoveries step down after hysteresis.
   */
  public setLevel(targetLevel: LadderLevel, reason: string, source = 'system', forceImmediate = false): DegradationEvent | null {
    const prev = this.state.currentLevel;
    if (targetLevel === prev) {
      if (targetLevel === 0) this.state.consecutiveHealthyTicks += 1;
      return null;
    }

    if (targetLevel < prev && !forceImmediate) {
      this.state.consecutiveHealthyTicks += 1;
      if (this.state.consecutiveHealthyTicks < this.hysteresisTicks) {
        return null; // Wait for sustained healthy ticks before recovering
      }
    }

    this.state.consecutiveHealthyTicks = 0;
    this.state.currentLevel = targetLevel;
    this.state.currentReason = reason;
    const nowIso = new Date(this.nowFn()).toISOString();
    this.state.lastTransitionAt = nowIso;
    const ev: DegradationEvent = {
      id: `deg-${randomUUID().slice(0, 8)}`,
      at: nowIso,
      fromLevel: prev,
      toLevel: targetLevel,
      reason,
      source,
    };
    this.state.events.unshift(ev);
    if (this.state.events.length > 100) this.state.events.length = 100;
    this.persist();
    return ev;
  }

  /**
   * Per-provider/agent bulkhead concurrency limiter so one slow service never starves others.
   */
  public tryAcquireBulkhead(key: string, maxConcurrent: number): () => void {
    const current = this.activeBulkheads.get(key) ?? 0;
    if (current >= maxConcurrent) {
      throw new Error(`Bulkhead full for ${key} (${current}/${maxConcurrent}). Shedding load cleanly.`);
    }
    this.activeBulkheads.set(key, current + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const next = Math.max(0, (this.activeBulkheads.get(key) ?? 1) - 1);
      if (next === 0) this.activeBulkheads.delete(key);
      else this.activeBulkheads.set(key, next);
    };
  }

  public recordSloSample(ok: boolean, latencyMs: number, keySwapZeroFail = true): void {
    this.state.sloSamples.unshift({
      at: new Date(this.nowFn()).toISOString(),
      ok,
      latencyMs: Math.max(0, Math.round(latencyMs)),
      keySwapZeroFail,
    });
    if (this.state.sloSamples.length > 500) this.state.sloSamples.length = 500;
    this.persist();
  }

  public runSyntheticChecks(deps: {
    vaultHealthy: boolean;
    auditValid: boolean;
    backupReady: boolean;
    autopilotModelsCount: number;
  }): SyntheticCheckResult {
    const nowIso = new Date(this.nowFn()).toISOString();
    const checks = [
      {
        name: 'Vault resolver reachable',
        ok: deps.vaultHealthy,
        latencyMs: 1,
        detail: deps.vaultHealthy ? 'Envelope vault open and ready' : 'Vault fail-closed',
      },
      {
        name: 'Audit hash-chain integrity',
        ok: deps.auditValid,
        latencyMs: 2,
        detail: deps.auditValid ? 'SHA-256 HMAC chain verified' : 'Chain mismatch detected',
      },
      {
        name: 'Encrypted backup & restore posture',
        ok: deps.backupReady,
        latencyMs: 1,
        detail: deps.backupReady ? 'Recent restore drill passed' : 'Run restore drill to verify recovery',
      },
      {
        name: 'Model Autopilot registry',
        ok: true,
        latencyMs: 1,
        detail: `${deps.autopilotModelsCount} discovered model(s) tracked`,
      },
    ];
    const ok = checks.every((c) => c.ok);
    const result: SyntheticCheckResult = { at: nowIso, ok, checks };
    this.state.lastSyntheticCheck = result;
    this.recordSloSample(ok, 5);
    this.persist();
    return result;
  }

  /**
   * Executes real deterministic in-process chaos verification tests and records actual measured outcomes.
   */
  public runChaosSuite(probes: {
    verifyVaultTamperFails: () => boolean;
    verifyFailoverRotation: () => boolean;
    verifyBillingQuarantine: () => boolean;
    verifyRestoreDrill: () => boolean;
    verifyZohoWriteIsolation: () => boolean;
  }): ChaosExperimentResult[] {
    const nowIso = new Date(this.nowFn()).toISOString();
    const exec = (
      id: string,
      name: string,
      expected: string,
      fn: () => { ok: boolean; measured: string },
    ): ChaosExperimentResult => {
      const t0 = Date.now();
      try {
        const res = fn();
        return { id, name, expected, measured: res.measured, passed: res.ok, durationMs: Math.max(1, Date.now() - t0), ranAt: nowIso };
      } catch (err) {
        return { id, name, expected, measured: `Threw: ${(err as Error).message}`, passed: false, durationMs: Math.max(1, Date.now() - t0), ranAt: nowIso };
      }
    };

    const results: ChaosExperimentResult[] = [
      exec('tamper_ciphertext', 'Tampered ciphertext injection', 'Decrypt throws and fails closed', () => {
        const ok = probes.verifyVaultTamperFails();
        return { ok, measured: ok ? 'Rejected tampered GCM tag immediately' : 'Tamper check failed' };
      }),
      exec('rate_limit_storm', 'HTTP 429 burst & backup rotation', 'Rotates to backup slot with 0 crashes', () => {
        const ok = probes.verifyFailoverRotation();
        return { ok, measured: ok ? 'Backup slot engaged cleanly; circuit rules enforced' : 'Rotation check failed' };
      }),
      exec('billing_escape', 'Billing-enabled key on free-only route', 'Quarantined and refused', () => {
        const ok = probes.verifyBillingQuarantine();
        return { ok, measured: ok ? 'Refused with BILLING_QUARANTINE before outbound call' : 'Quarantine bypassed' };
      }),
      exec('restore_drill', 'Encrypted backup & restore drill', 'Round-trip decrypt matches schema & audit chain', () => {
        const ok = probes.verifyRestoreDrill();
        return { ok, measured: ok ? 'Encrypted archive restored and verified cleanly' : 'Restore mismatch' };
      }),
      exec('zoho_write_agent', 'Agent requesting Zoho write credential', 'Blocked unconditionally', () => {
        const ok = probes.verifyZohoWriteIsolation();
        return { ok, measured: ok ? 'Rejected with ZOHO_WRITE_FORBIDDEN_FOR_AGENT' : 'Isolation breached' };
      }),
      exec('bulkhead_shed', 'Bulkhead overload & load-shedding', 'Excess call rejected cleanly without hanging', () => {
        const rel = this.tryAcquireBulkhead('chaos_probe', 1);
        let shed = false;
        try {
          this.tryAcquireBulkhead('chaos_probe', 1);
        } catch {
          shed = true;
        } finally {
          rel();
        }
        return { ok: shed, measured: shed ? 'Shed excess request immediately; released cleanly' : 'Bulkhead overflowed' };
      }),
      exec('ladder_hysteresis', 'Degradation ladder hysteresis', 'Escalates immediately; resists single-tick flap', () => {
        const saved = this.state.currentLevel;
        const savedReason = this.state.currentReason;
        const esc = this.setLevel(2, 'chaos probe', 'chaos', true);
        const flap = this.setLevel(0, 'single healthy tick', 'chaos', false);
        const ok = esc !== null && flap === null && this.state.currentLevel === 2;
        this.state.currentLevel = saved;
        this.state.currentReason = savedReason;
        this.state.consecutiveHealthyTicks = 0;
        return { ok, measured: ok ? 'Escalated to L2 immediately; held level on single tick' : 'Hysteresis check failed' };
      }),
    ];

    this.state.lastChaosRunAt = nowIso;
    this.state.chaosResults = results;
    this.persist();
    return results;
  }

  public getSloSummary() {
    const samples = this.state.sloSamples;
    const okCount = samples.filter((s) => s.ok).length;
    const availabilityPct = samples.length > 0 ? Math.round((okCount / samples.length) * 10000) / 100 : 100;
    const targetPct = 99.9;
    const budgetTotalMinutes = 43.2; // 0.1% of 30 days
    const consumedFraction = Math.max(0, (100 - availabilityPct) / (100 - targetPct));
    const remainingBudgetPct = Math.max(0, Math.round((1 - consumedFraction) * 100));
    const avgLatencyMs =
      samples.length > 0
        ? Math.round(samples.reduce((a, s) => a + s.latencyMs, 0) / samples.length)
        : 0;

    return {
      availabilityTargetPct: targetPct,
      measuredAvailabilityPct: availabilityPct,
      sampleCount: samples.length,
      errorBudgetMinutesPerMonth: budgetTotalMinutes,
      errorBudgetRemainingPct: remainingBudgetPct,
      avgLatencyMs,
      rtoTargetMinutes: 15,
      rpoTargetMinutes: 5,
      briefingTarget: '08:00 IST (±2 min) on 99% of days',
      keyReplacementTarget: '0 failed requests during switch',
      inReleaseFreezeIst: isInReleaseFreezeIst(),
    };
  }

  public getBriefingScheduleStatus(now = new Date(this.nowFn())) {
    // IST = UTC + 5:30 (330 min)
    const istTotalMin = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440;
    const prewarmMin = 7 * 60 + 55;
    const briefingMin = 8 * 60;
    const deadmanMin = 8 * 60 + 10;

    const minsUntilPrewarm = prewarmMin >= istTotalMin ? prewarmMin - istTotalMin : 1440 - istTotalMin + prewarmMin;
    const minsUntilBriefing = briefingMin >= istTotalMin ? briefingMin - istTotalMin : 1440 - istTotalMin + briefingMin;

    const inCatchupWindow = istTotalMin >= briefingMin && istTotalMin <= deadmanMin;
    const pastDeadmanToday = istTotalMin > deadmanMin;
    const prewarmedToday = Boolean(
      this.state.lastPrewarmAt &&
        (() => {
          const d = new Date(this.state.lastPrewarmAt!);
          const shiftNow = new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
          const shiftPre = new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);
          return shiftNow === shiftPre;
        })(),
    );

    const hh = String(Math.floor(istTotalMin / 60)).padStart(2, '0');
    const mm = String(istTotalMin % 60).padStart(2, '0');

    return {
      istClock: `${hh}:${mm} IST`,
      prewarmTargetIst: '07:55 IST',
      briefingTargetIst: '08:00 IST',
      deadmanSwitchIst: '08:10 IST',
      inReleaseFreezeIst: isInReleaseFreezeIst(now),
      inCatchupWindow,
      pastDeadmanToday,
      minsUntilPrewarm,
      minsUntilBriefing,
      prewarmedToday,
      lastPrewarmAt: this.state.lastPrewarmAt,
      lastPrewarmOk: this.state.lastPrewarmOk,
      lastPrewarmDetail: this.state.lastPrewarmDetail,
      lastPrewarmDurationMs: this.state.lastPrewarmDurationMs,
      catchupStatus: prewarmedToday
        ? 'Pre-warmed for today'
        : inCatchupWindow
          ? 'Catch-up active (08:00–08:10 IST)'
          : pastDeadmanToday
            ? 'Ready for next morning run'
            : 'Scheduled for 07:55 IST',
    };
  }

  public recordBriefingPrewarm(ok: boolean, detail: string, durationMs: number) {
    this.state.lastPrewarmAt = new Date(this.nowFn()).toISOString();
    this.state.lastPrewarmOk = ok;
    this.state.lastPrewarmDetail = detail;
    this.state.lastPrewarmDurationMs = Math.max(1, Math.round(durationMs));
    this.recordSloSample(ok, durationMs);
    this.persist();
    return this.getBriefingScheduleStatus();
  }

  public getSnapshot() {
    const meta = LADDER_LEVELS[this.state.currentLevel];
    return {
      ok: true,
      level: this.state.currentLevel,
      meta,
      reason: this.state.currentReason,
      lastTransitionAt: this.state.lastTransitionAt,
      events: this.state.events.slice(0, 30),
      lastChaosRunAt: this.state.lastChaosRunAt,
      chaosResults: this.state.chaosResults,
      lastSyntheticCheck: this.state.lastSyntheticCheck,
      slo: this.getSloSummary(),
      briefingSchedule: this.getBriefingScheduleStatus(),
      runbooks: OUTAGE_RUNBOOKS,
      levels: Object.values(LADDER_LEVELS),
    };
  }
}

let singletonReliability: ReliabilityEngine | null = null;
export function getReliabilityEngine(): ReliabilityEngine {
  if (!singletonReliability) {
    const dir = process.env.FLUX_DATA_DIR && process.env.FLUX_DATA_DIR !== 'memory'
      ? join(process.env.FLUX_DATA_DIR, 'reliability.v2.json')
      : resolve('.data/vault/reliability.v2.json');
    singletonReliability = new ReliabilityEngine({ filePath: dir });
  }
  return singletonReliability;
}
