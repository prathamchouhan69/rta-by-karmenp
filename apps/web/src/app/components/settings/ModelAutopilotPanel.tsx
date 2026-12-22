import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ExternalLink,
  FlaskConical,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Button, Chip, Modal, Panel, SectionHead, Switch } from '../../ui';
import { cx } from '../../format';

interface ScoreBreakdown {
  safetyFaithfulness: number;
  accuracy: number;
  jsonToolValidity: number;
  latencyScore: number;
  stabilityScore: number;
  composite: number;
  avgLatencyMs: number;
  spreadPct: number;
  sampleSize: number;
  hardFailReason: string | null;
  evaluatedAt: string;
  syntheticDataUsed: boolean;
}

interface AutopilotRoleRow {
  id: string;
  label: string;
  highStakes: boolean;
  defaultPrivacy: string;
  mode: 'auto' | 'pinned' | 'locked' | 'paused';
  current: { key: string; id: string; provider: string; displayLabel: string; isLocal: boolean } | null;
  currentScore: ScoreBreakdown | null;
  lastKnownGoodKey: string | null;
  fallbackChain: string[];
  lastEvaluatedAt: string | null;
  runnersUp: Array<{ key: string; id: string; provider: string; displayLabel: string; isLocal: boolean; score: ScoreBreakdown | null }>;
  blockedReason: string | null;
}

interface ProviderTermsRow {
  providerId: string;
  displayName: string;
  termsUrl: string;
  dataUseSummary: string;
  trainsOnPrompts: boolean | 'unknown';
  checkedAt: string;
  vettedForD2: boolean;
  isLocal: boolean;
  dailyFreeQuota: number;
  usedToday: number;
  briefingReserve: number;
}

interface AutopilotDecision {
  id: string;
  at: string;
  role: string;
  action: string;
  reason: string;
}

interface AutopilotSnapshot {
  weights: { safetyFaithfulness: number; accuracy: number; jsonToolValidity: number; latency: number; stability: number };
  promotionMarginPct: number;
  lastDiscoveryAt: string | null;
  totalModels: number;
  freeModelsCount: number;
  goldenSetCount: number;
  syntheticGoldenCount: number;
  roles: AutopilotRoleRow[];
  providerTerms: ProviderTermsRow[];
  decisions: AutopilotDecision[];
}

export const ModelAutopilotPanel: React.FC<{
  notify: (message: string, tone?: 'success' | 'warning' | 'info') => void;
}> = ({ notify }) => {
  const [snap, setSnap] = useState<AutopilotSnapshot | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [lastEvalNote, setLastEvalNote] = useState<string | null>(null);
  const [whyRole, setWhyRole] = useState<AutopilotRoleRow | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/v1/autopilot/roles');
      if (res.ok) {
        const data = (await res.json()) as AutopilotSnapshot & { ok?: boolean };
        if (data.ok) setSnap(data);
      }
    } catch {
      notify('Could not load Model Autopilot state.', 'warning');
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch('/v1/autopilot/sync', { method: 'POST' });
      const data = (await res.json()) as { ok?: boolean; freeProven?: number; rejectedPaidOrUnknown?: number; error?: string; snapshot?: AutopilotSnapshot };
      if (!res.ok || !data.ok) {
        notify(data.error ?? 'Model discovery unavailable.', 'warning');
        return;
      }
      if (data.snapshot) setSnap(data.snapshot);
      notify(`Discovered ${data.freeProven ?? 0} proven-free models (${data.rejectedPaidOrUnknown ?? 0} paid/unknown filtered out).`, 'success');
    } catch {
      notify('Could not reach gateway catalog.', 'warning');
    } finally {
      setSyncing(false);
    }
  };

  const handleRunGoldenSet = async () => {
    setEvaluating(true);
    try {
      const res = await fetch('/v1/autopilot/evaluate-golden', { method: 'POST' });
      const data = (await res.json()) as { ok?: boolean; evaluatedCount?: number; honestyNote?: string; error?: string; snapshot?: AutopilotSnapshot };
      if (!res.ok || !data.ok) {
        notify(data.error ?? 'Golden-set check failed.', 'warning');
        return;
      }
      if (data.snapshot) setSnap(data.snapshot);
      const count = data.evaluatedCount ?? 0;
      setLastEvalNote(
        count > 0
          ? `${count} role-model score(s) updated. ${data.honestyNote ?? ''}`
          : 'No eligible free models discovered yet — click "Discover free models" first.',
      );
      notify(
        count > 0
          ? `Golden-set check completed (${count} scored locally with synthetic items).`
          : 'Discover free models first before running golden-set check.',
        count > 0 ? 'success' : 'info',
      );
    } catch {
      notify('Could not run golden-set evaluation.', 'warning');
    } finally {
      setEvaluating(false);
    }
  };

  const setMode = async (roleId: string, mode: 'auto' | 'pinned' | 'locked' | 'paused') => {
    const res = await fetch(`/v1/autopilot/roles/${encodeURIComponent(roleId)}/mode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    });
    if (res.ok) {
      notify(`Set ${roleId} mode to ${mode}.`, 'success');
      await load();
    }
  };

  const restoreLkg = async (roleId: string) => {
    const res = await fetch(`/v1/autopilot/roles/${encodeURIComponent(roleId)}/restore-lkg`, { method: 'POST' });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (res.ok && data.ok) {
      notify(`Restored last-known-good model for ${roleId}.`, 'success');
      await load();
    } else {
      notify(data.error ?? 'No last-known-good model saved yet.', 'warning');
    }
  };

  const toggleVet = async (providerId: string, vettedForD2: boolean) => {
    const res = await fetch(`/v1/providers/${encodeURIComponent(providerId)}/vet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vettedForD2 }),
    });
    if (res.ok) {
      notify(`${providerId} marked ${vettedForD2 ? 'vetted' : 'unvetted'} for D2 customer data.`, 'info');
      await load();
    }
  };

  if (!snap) {
    return (
      <Panel className="p-5">
        <div className="text-[12.5px] text-[var(--k-t3)]">Loading Model Autopilot…</div>
      </Panel>
    );
  }

  return (
    <div className="space-y-4">
      <Panel className="p-5">
        <SectionHead
          eyebrow="Free-Model Autopilot · Zero Silent Paid Usage"
          title="Always the best measured free model."
          subtitle="Discovers models from live gateway catalogs, proves every price field is zero, screens D2/D3 privacy rules, and ranks 14 roles by safety, accuracy, JSON validity, latency, and stability."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={evaluating || syncing} onClick={() => void handleRunGoldenSet()}>
                <FlaskConical size={12} className={evaluating ? 'k-spin' : ''} />
                {evaluating ? 'Scoring…' : 'Run Golden-Set Check'}
              </Button>
              <Button size="sm" variant="primary" disabled={syncing} onClick={() => void handleSync()}>
                <RefreshCw size={12} className={syncing ? 'k-spin' : ''} />
                {syncing ? 'Discovering…' : 'Discover free models'}
              </Button>
            </div>
          }
        />

        {lastEvalNote ? (
          <div className="mt-3 rounded-xl border border-[var(--k-violet)]/35 bg-[var(--k-inset)] px-3.5 py-2.5 text-[11.5px] text-[var(--k-t2)]">
            {lastEvalNote}
          </div>
        ) : null}

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="k-eyebrow">Proven Free Models</div>
            <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-cyan)]">{snap.freeModelsCount}</div>
            <div className="mt-0.5 k-caption">of {snap.totalModels} discovered</div>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="k-eyebrow">Golden Set Items</div>
            <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-violet)]">{snap.goldenSetCount}</div>
            <div className="mt-0.5 k-caption">{snap.syntheticGoldenCount} marked SYNTHETIC</div>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="k-eyebrow">Promotion Margin</div>
            <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-t1)]">+{snap.promotionMarginPct}%</div>
            <div className="mt-0.5 k-caption">No safety regression allowed</div>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="k-eyebrow">Weights (S/A/J/L/St)</div>
            <div className="mt-1 k-mono text-[13px] font-bold text-[var(--k-cyan)]">
              {snap.weights.safetyFaithfulness}/{snap.weights.accuracy}/{snap.weights.jsonToolValidity}/{snap.weights.latency}/{snap.weights.stability}
            </div>
            <div className="mt-0.5 k-caption">Hard-fail on invented HSN</div>
          </div>
        </div>

        {/* 14-Role Autopilot Table */}
        <div className="mt-4 space-y-2">
          {snap.roles.map((r) => (
            <div key={r.id} className="flex flex-col gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Sparkles size={12} className="shrink-0 text-[var(--k-violet)]" />
                  <span className="text-[12.5px] font-semibold text-[var(--k-t1)]">{r.label}</span>
                  <Chip tone={r.defaultPrivacy === 'D2' ? 'violet' : 'cyan'}>{r.defaultPrivacy}</Chip>
                  {r.highStakes ? <Chip tone="amber">High-stakes</Chip> : null}
                  {r.current ? (
                    <Chip tone="cyan">{r.current.isLocal ? 'Local' : 'Free'}</Chip>
                  ) : null}
                </div>
                <div className="text-[11px] text-[var(--k-t3)]">
                  {r.current ? (
                    <>
                      Active: <span className="k-mono text-[var(--k-t2)]">{r.current.displayLabel}</span> ({r.current.provider})
                      {r.currentScore ? ` · ${r.currentScore.composite}/100` : ''}
                      {r.fallbackChain.length > 1 ? ` · ${r.fallbackChain.length}-model chain` : ''}
                    </>
                  ) : (
                    r.blockedReason ?? 'Click "Discover free models" to populate eligible free routes.'
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  aria-label={`Autopilot mode for ${r.label}`}
                  value={r.mode}
                  onChange={(e) => void setMode(r.id, e.target.value as 'auto' | 'pinned' | 'locked' | 'paused')}
                  className="k-select !min-h-[30px] !py-1 !text-[11px] !w-[100px]"
                >
                  <option value="auto">Auto</option>
                  <option value="pinned">Pinned</option>
                  <option value="locked">Locked</option>
                  <option value="paused">Paused</option>
                </select>
                {r.lastKnownGoodKey ? (
                  <Button size="sm" variant="ghost" onClick={() => void restoreLkg(r.id)}>
                    <RotateCcw size={11} /> Restore LKG
                  </Button>
                ) : null}
                <Button size="sm" variant="ghost" onClick={() => setWhyRole(r)}>
                  Why this model?
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {/* Provider Privacy Terms & Free Quota Meters */}
      <Panel className="p-5">
        <SectionHead
          eyebrow="Privacy Routing & Briefing Reserve"
          title="Provider Terms, D2 Vetting & Free Quota"
          subtitle="D2 customer and invoice data only flows to providers you mark vetted — or a local endpoint. D3 data (PAN, Aadhaar, bank, card) never leaves the server."
        />
        <div className="mt-4 grid gap-2.5 md:grid-cols-2">
          {snap.providerTerms.map((p) => {
            const pct = Math.min(100, Math.round((p.usedToday / Math.max(1, p.dailyFreeQuota)) * 100));
            return (
              <div key={p.providerId} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <ShieldCheck size={13} className="text-[var(--k-cyan)]" />
                      <span className="text-[12.5px] font-semibold text-[var(--k-t1)]">{p.displayName}</span>
                      {p.isLocal ? <Chip tone="cyan">Local</Chip> : null}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--k-t3)]">{p.dataUseSummary}</div>
                  </div>
                  {!p.isLocal ? (
                    <Switch
                      checked={p.vettedForD2}
                      onChange={(checked) => void toggleVet(p.providerId, checked)}
                      label={`Vet ${p.displayName} for D2`}
                    />
                  ) : null}
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10.5px] k-mono text-[var(--k-t3)]">
                    <span>Quota: {p.usedToday}/{p.dailyFreeQuota} ({p.briefingReserve} reserved for 8 AM IST)</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[var(--k-panel-solid)]">
                    <div
                      className={cx('h-full rounded-full transition-all', pct > 80 ? 'bg-[var(--k-amber)]' : 'bg-[var(--k-cyan)]')}
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10.5px] text-[var(--k-t3)]">
                  <span>Checked: {p.checkedAt} · {p.vettedForD2 ? 'Vetted for D2' : 'D0/D1 only'}</span>
                  {p.termsUrl.startsWith('http') ? (
                    <a href={p.termsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--k-cyan)]">
                      Terms <ExternalLink size={10} />
                    </a>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      {/* Plain-English Decision Log */}
      <Panel className="p-5">
        <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[var(--k-t1)]">
          <Activity size={13} className="text-[var(--k-cyan)]" />
          Autopilot Change Log ({snap.decisions.length})
        </div>
        {snap.decisions.length === 0 ? (
          <div className="mt-2 text-[11.5px] text-[var(--k-t3)]">No promotions or mode changes logged yet.</div>
        ) : (
          <div className="mt-2.5 max-h-48 space-y-1.5 overflow-y-auto">
            {snap.decisions.slice(0, 20).map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-1.5 text-[11px]">
                <span className="text-[var(--k-t1)]">{d.reason}</span>
                <div className="flex items-center gap-1.5">
                  <Chip tone={d.action.startsWith('blocked') ? 'rose' : 'violet'}>{d.role}</Chip>
                  <span className="k-mono text-[10px] text-[var(--k-t3)]">{new Date(d.at).toLocaleTimeString()}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* Why this model? Sheet */}
      <Modal
        open={whyRole !== null}
        onClose={() => setWhyRole(null)}
        title={whyRole ? `Why this model? · ${whyRole.label}` : ''}
        subtitle="Measured score breakdown and eligible runners-up."
      >
        {whyRole ? (
          <div className="space-y-3 text-[12px]">
            {whyRole.currentScore ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
                  <div className="k-eyebrow">Composite</div>
                  <div className="k-num text-[16px] font-bold text-[var(--k-cyan)]">{whyRole.currentScore.composite}</div>
                </div>
                <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
                  <div className="k-eyebrow">Safety (40%)</div>
                  <div className="k-num text-[16px] font-bold text-[var(--k-t1)]">{whyRole.currentScore.safetyFaithfulness}</div>
                </div>
                <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
                  <div className="k-eyebrow">Accuracy (30%)</div>
                  <div className="k-num text-[16px] font-bold text-[var(--k-t1)]">{whyRole.currentScore.accuracy}</div>
                </div>
                <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
                  <div className="k-eyebrow">JSON/Tool (15%)</div>
                  <div className="k-num text-[16px] font-bold text-[var(--k-t1)]">{whyRole.currentScore.jsonToolValidity}</div>
                </div>
                <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
                  <div className="k-eyebrow">Latency</div>
                  <div className="k-num text-[16px] font-bold text-[var(--k-t1)]">{whyRole.currentScore.avgLatencyMs} ms</div>
                </div>
                <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
                  <div className="k-eyebrow">Spread</div>
                  <div className="k-num text-[16px] font-bold text-[var(--k-t1)]">±{whyRole.currentScore.spreadPct}%</div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[var(--k-t3)]">
                No evaluation scores recorded for this role yet. Run golden-set evaluations via the API or after discovering free models.
              </div>
            )}
            <div className="space-y-1.5">
              <div className="k-eyebrow">Runners-up ({whyRole.runnersUp.length})</div>
              {whyRole.runnersUp.length === 0 ? (
                <div className="text-[11px] text-[var(--k-t3)]">No additional eligible free models discovered for this role.</div>
              ) : (
                whyRole.runnersUp.map((ru) => (
                  <div key={ru.key} className="flex items-center justify-between rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[11.5px]">
                    <span className="k-mono text-[var(--k-t1)]">{ru.displayLabel}</span>
                    <span className="text-[var(--k-t3)]">{ru.provider} · {ru.score ? `${ru.score.composite}/100` : 'Unscored'}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};
