import React, { useCallback, useEffect, useState } from 'react';
import { HelpCircle, PauseCircle, PlayCircle, RefreshCw, ShieldAlert } from 'lucide-react';
import { Button, Chip, Modal, Panel, SectionHead, Switch } from '../../ui';
import { cx } from '../../format';

interface AgentEntry {
  code: string;
  id: string;
  name: string;
  autonomy: 'L0' | 'L1' | 'L2';
  defaultGate: string;
  summary: string;
  enabled: boolean;
  effectiveState: 'off' | 'active' | 'killed';
}

interface AgentsSnapshot {
  killSwitchActive: boolean;
  enabledCount: number;
  totalCount: number;
  activePromptVersion: string;
  agents: AgentEntry[];
}

const SAMPLE_RUNS: Record<string, { endpoint: string; note: string; body: Record<string, unknown> }> = {
  A1: {
    endpoint: '/v1/agents/a1/plan',
    note: 'SYNTHETIC tasks · deterministic scorer + .ics export',
    body: {
      synthetic: true,
      tasks: [
        { id: 't1', title: 'Confirm GST return challan', importance: 5, urgency: 5, effortMin: 45, isDeadline: true },
        { id: 't2', title: 'Call site supervisor (Bhopal)', importance: 4, urgency: 4, effortMin: 30 },
        { id: 't3', title: 'Review TMT vendor quotes', importance: 4, urgency: 3, effortMin: 60 },
      ],
    },
  },
  A2: {
    endpoint: '/v1/agents/a2/war-room',
    note: 'SYNTHETIC incident · 1-minute response plan',
    body: { incidentType: 'Truck breakdown', severity: 'high', summary: 'MP04-AB-1234 delayed 35 km before Indore site.' },
  },
  A3: {
    endpoint: '/v1/agents/a3/twin',
    note: 'SYNTHETIC Class B estimate · fixed seed 42',
    body: { seed: 42, baseMonthlyRevenue: 1200000, baseMonthlyCost: 920000, priceChangePct: 2.5, steelCostDeltaPct: 4, extraCreditDays: 10, addTrucks: 1, historyActualRevenue: [1150000, 1210000, 1180000] },
  },
  A4: {
    endpoint: '/v1/agents/a4/anomalies',
    note: 'SYNTHETIC bills · neutral "needs checking" flags only',
    body: {
      bills: [
        { id: 'b1', vendor: 'Shree Cement', billNumber: 'SC-101', date: '2026-12-10', amountText: '25,000', unitRate: 410, item: 'OPC53' },
        { id: 'b2', vendor: 'Shree Cement', billNumber: 'SC-101', date: '2026-12-10', amountText: '25,000', unitRate: 410, item: 'OPC53' },
        { id: 'b3', vendor: 'Shree Cement', billNumber: 'SC-102', date: '2026-12-10', amountText: '30,000', unitRate: 590, item: 'OPC53' },
      ],
      historicalItemRates: { OPC53: [390, 395, 400, 398, 402] },
      approvalLimit: 50000,
    },
  },
  A5: {
    endpoint: '/v1/agents/a5/rate-cards',
    note: 'SYNTHETIC comparison · verbatim strings only',
    body: {
      rateCards: [{ id: 'rc1', party: 'Karm Supplier', item: 'TMT 12mm', agreedRateText: '52,500', paymentTermsDays: 30, validUntil: '2026-12-01', confirmed: true, sourceDate: '2026-10-01' }],
      docs: [{ kind: 'bill', party: 'Karm Supplier', item: 'TMT 12mm', rateText: '54,100', paymentTermsDays: 15, docDate: '2026-12-15' }],
    },
  },
  A6: {
    endpoint: '/v1/agents/a6/predict-late-payment',
    note: 'SYNTHETIC 12-row history (passes min-data=10 gate)',
    body: {
      samples: Array.from({ length: 12 }, (_, i) => ({ daysPastDueAvg: i * 4, invoiceAgeDays: 10 + i * 5, paidLate: i >= 6 })),
      target: { daysPastDueAvg: 22, invoiceAgeDays: 38 },
    },
  },
  A7: {
    endpoint: '/v1/agents/a7/docs/ask',
    note: 'Searches indexed firm documents with D3 scrub & citations',
    body: { query: 'payment terms', role: 'owner' },
  },
  A8: {
    endpoint: '/v1/agents/a8/automations/compile',
    note: 'EN/HI read/draft/propose/notify rule + 30-day dry-run',
    body: {
      description: 'When an invoice is overdue by 15 days draft a reminder and notify me',
      historyEvents: [
        { kind: 'invoice_overdue', daysOverdue: 22, label: 'INV-401 (22d)' },
        { kind: 'invoice_overdue', daysOverdue: 9, label: 'INV-408 (9d)' },
      ],
    },
  },
  A9: {
    endpoint: '/v1/agents/a9/prompts/propose',
    note: 'Safety gate test: blocks candidate with invented HSN',
    body: { version: 'v1.1.0-test', text: 'Updated prompt draft', safetyScore: 95, inventedHsnCount: 1 },
  },
  A10: {
    endpoint: '/v1/agents/a10/inbox/classify',
    note: 'SYNTHETIC EN/HI message · D3 scrub + phishing flag',
    body: { rawText: 'Namaste, PO 4412 bhej rahe hain, PAN ABCDE1234F verify kar lo.' },
  },
  A11: {
    endpoint: '/v1/agents/a11/explain',
    note: 'Audited evidence chain & counterfactual disclosure',
    body: {
      label: 'Estimated diesel',
      valueText: '₹3,750',
      source: 'Owner benchmark inputs',
      toolsUsed: ['formula.read'],
      modelLabel: 'Deterministic formula',
      checksPassed: ['No hidden rounding'],
      isClassBEstimate: true,
      formula: '(100/4 + 100/6) * ₹90',
      counterfactual: { field: 'diesel price', delta: '+₹10/L', resultingOutcome: '₹4,167' },
    },
  },
  A12: {
    endpoint: '/v1/agents/a12/call-coach',
    note: 'Verified-only call brief · zero call recording',
    body: {
      partyName: 'Malwa Builders',
      verifiedOutstandingText: '₹2,45,000',
      lastPaymentDate: '2026-11-18',
      goal: 'Confirm NEFT schedule before Friday',
      walkAwayPoint: 'Do not waive GST or offer extra credit without owner sign-off',
      rehearsalTranscript: 'Namaste ji, aapka ₹2,45,000 pending hai — Friday tak schedule confirm kar dein?',
    },
  },
};

export const AdvancedAgentsWorkbench: React.FC<{
  notify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ notify }) => {
  const [snap, setSnap] = useState<AgentsSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [runAgent, setRunAgent] = useState<AgentEntry | null>(null);
  const [runResult, setRunResult] = useState<string>('');
  const [runError, setRunError] = useState<string>('');
  const [running, setRunning] = useState(false);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/v1/agents');
      const data = (await res.json()) as AgentsSnapshot & { ok?: boolean };
      if (res.ok && Array.isArray(data.agents)) setSnap(data);
    } catch {
      notify('Could not reach /v1/agents right now.', 'warning');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const toggleKillSwitch = async (active: boolean) => {
    try {
      const res = await fetch('/v1/agents/kill-switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active }),
      });
      const data = (await res.json()) as { ok: boolean; snapshot?: AgentsSnapshot };
      if (data.ok && data.snapshot) {
        setSnap(data.snapshot);
        notify(active ? 'Kill switch engaged — A1–A12 paused.' : 'Kill switch released.', active ? 'warning' : 'success');
      }
    } catch {
      notify('Failed to toggle kill switch.', 'warning');
    }
  };

  const toggleFlag = async (code: string, enabled: boolean) => {
    try {
      const res = await fetch(`/v1/agents/${code}/flag`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
      const data = (await res.json()) as { ok: boolean; snapshot?: AgentsSnapshot };
      if (data.ok && data.snapshot) {
        setSnap(data.snapshot);
        notify(`${code} turned ${enabled ? 'ON' : 'OFF'}.`, enabled ? 'success' : 'info');
      }
    } catch {
      notify(`Could not update ${code} flag.`, 'warning');
    }
  };

  const executeSampleRun = async (agent: AgentEntry) => {
    const spec = SAMPLE_RUNS[agent.code];
    if (!spec) return;
    setRunning(true);
    setRunResult('');
    setRunError('');
    try {
      const res = await fetch(spec.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(spec.body),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; reason?: string };
      if (!res.ok) setRunError(data.error || data.reason || `HTTP ${res.status}`);
      setRunResult(JSON.stringify(data, null, 2));
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      <Panel className="!p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <SectionHead
              eyebrow="Stage E · Server-Enforced Flags · Prompt"
              title="Advanced Agents (A1–A12)"
            />
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Chip tone={snap?.killSwitchActive ? 'rose' : 'cyan'} dot>
                {snap?.killSwitchActive ? 'Kill switch active' : `${snap?.enabledCount ?? 0}/${snap?.totalCount ?? 12} enabled`}
              </Chip>
              <Chip tone="violet">All OFF by default</Chip>
              {snap?.activePromptVersion ? (
                <Chip tone="neutral">Prompt {snap.activePromptVersion}</Chip>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="ghost" className="!min-h-[40px]" onClick={() => void loadSnapshot()} disabled={loading}>
              <RefreshCw size={14} className={cx(loading && 'animate-spin')} /> Refresh
            </Button>
            <Button
              size="sm"
              variant={snap?.killSwitchActive ? 'primary' : 'default'}
              className={cx('!min-h-[40px]', !snap?.killSwitchActive && '!border-[var(--k-rose)]/40 !text-[var(--k-rose)]')}
              onClick={() => void toggleKillSwitch(!snap?.killSwitchActive)}
            >
              {snap?.killSwitchActive ? <PlayCircle size={14} /> : <PauseCircle size={14} />}
              {snap?.killSwitchActive ? 'Release kill switch' : 'Kill switch (A1–A12)'}
            </Button>
          </div>
        </div>
      </Panel>

      <div className="grid gap-3 md:grid-cols-2">
        {(snap?.agents ?? []).map((agent) => (
          <Panel key={agent.code} className="flex flex-col justify-between gap-3 !p-3.5">
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="k-mono text-[11px] font-bold text-[var(--k-cyan)]">{agent.code}</span>
                    <span className="text-[13.5px] font-semibold text-[var(--k-t1)]">{agent.name}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Chip tone={agent.autonomy === 'L0' ? 'neutral' : 'violet'}>{agent.autonomy}</Chip>
                    <Chip tone="neutral">{agent.defaultGate === 'none' ? 'Read-only' : `Gate ${agent.defaultGate}`}</Chip>
                    <Chip tone={agent.effectiveState === 'active' ? 'cyan' : agent.effectiveState === 'killed' ? 'rose' : 'neutral'}>
                      {agent.effectiveState}
                    </Chip>
                  </div>
                </div>
                <Switch
                  checked={agent.enabled}
                  onChange={(checked) => void toggleFlag(agent.code, checked)}
                  label={`Toggle ${agent.code} ${agent.name}`}
                />
              </div>
              <p className="k-fineprint">{agent.summary}</p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button
                size="sm"
                className="!min-h-[36px]"
                onClick={() => {
                  setRunAgent(agent);
                  setRunResult('');
                  setRunError('');
                }}
              >
                {agent.code === 'A11' ? <HelpCircle size={13} /> : <ShieldAlert size={13} />}
                Test {agent.code}
              </Button>
            </div>
          </Panel>
        ))}
      </div>

      <Modal
        open={Boolean(runAgent)}
        onClose={() => setRunAgent(null)}
        title={runAgent ? `${runAgent.code} · ${runAgent.name}` : 'Agent test'}
        eyebrow="Live /v1/agents dry-run"
        width={640}
      >
        {runAgent ? (
          <div className="space-y-3 p-4">
            <p className="k-fineprint">{SAMPLE_RUNS[runAgent.code]?.note}</p>
            {!runAgent.enabled ? (
              <div className="rounded-xl border border-[var(--k-amber)]/35 bg-[var(--k-amber-soft)] p-3 text-[12px] text-[var(--k-amber)]">
                This flag is currently OFF — running it verifies that the server enforces HTTP 403 fail-closed blocking.
              </div>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" size="sm" className="!min-h-[40px]" disabled={running} onClick={() => void executeSampleRun(runAgent)}>
                {running ? 'Running…' : `Run POST ${SAMPLE_RUNS[runAgent.code]?.endpoint}`}
              </Button>
              <Button size="sm" variant="ghost" className="!min-h-[40px]" onClick={() => void toggleFlag(runAgent.code, !runAgent.enabled)}>
                Turn {runAgent.enabled ? 'OFF' : 'ON'}
              </Button>
            </div>
            {runError ? (
              <div className="rounded-xl border border-[var(--k-rose)]/35 bg-[var(--k-rose-soft)] p-3 text-[12px] text-[var(--k-rose)]">
                {runError}
              </div>
            ) : null}
            {runResult ? (
              <pre className="k-mono max-h-[300px] overflow-auto rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[11px] text-[var(--k-t2)]">
                {runResult}
              </pre>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
};
