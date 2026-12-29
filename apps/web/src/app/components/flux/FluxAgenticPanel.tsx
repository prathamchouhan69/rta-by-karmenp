import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Mic,
  PauseCircle,
  PlayCircle,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Button, Chip, Panel, SectionHead } from '../../ui';
import { cx } from '../../format';
import { OpsApprovalQueue } from './OpsApprovalQueue';
import { AdvancedAgentsWorkbench } from './AdvancedAgentsWorkbench';

type HubTab = 'approvals' | 'advanced' | 'control' | 'missions' | 'policy' | 'memory-evals' | 'domains';

interface FlagItem {
  id: string;
  code: string;
  label: string;
  group: 'core' | 'domain';
  autonomy: 'L0' | 'L1' | 'L2';
  note: string;
}

const FLAG_DEFS: FlagItem[] = [
  { id: 'missions', code: 'P1', label: 'Missions (Planner / Critic)', group: 'core', autonomy: 'L1', note: 'Durable task graph · G1 plan approval · 20 steps / 30 calls / 15m / ₹0' },
  { id: 'watchers', code: 'P2', label: 'Watchers & Triggers', group: 'core', autonomy: 'L0', note: '5-min tick · quiet hours 22:00–07:00 IST · cap 8 alerts/day' },
  { id: 'mission_control', code: 'P3', label: 'Mission Control & Kill Switch', group: 'core', autonomy: 'L0', note: 'Pause all · revoke approvals · CSV audit export' },
  { id: 'policy_engine', code: 'P4', label: 'Policy Engine & Dry-Run', group: 'core', autonomy: 'L0', note: 'Deny-by-default declarative rules · preview without writes' },
  { id: 'playbook_memory', code: 'P5', label: 'Playbook Memory', group: 'core', autonomy: 'L1', note: 'Learns after 3 identical corrections · D3 blocked · G1 approval' },
  { id: 'eval_guard', code: 'P6', label: 'Evaluation & Drift Guard', group: 'core', autonomy: 'L0', note: 'SYNTHETIC golden set · auto-drops agent to L0 on safety breach' },
  { id: 'd1_collections', code: 'D1', label: 'Collections Autopilot', group: 'domain', autonomy: 'L1', note: 'Verbatim Zoho balances · DNC/dispute pause · G4 manual send' },
  { id: 'd2_rfq_quote', code: 'D2', label: 'RFQ-to-Quote Agent', group: 'domain', autonomy: 'L1', note: 'No silent unit conversion · HSN gate · floor margin guard' },
  { id: 'd3_tender_boq', code: 'D3', label: 'Tender & BOQ Analyst', group: 'domain', autonomy: 'L0', note: 'Met / Unknown / Not met eligibility · risk clause flags' },
  { id: 'd4_procurement', code: 'D4', label: 'Procurement Negotiator', group: 'domain', autonomy: 'L1', note: 'Identical RFQs · Class B landed cost · incomplete flags' },
  { id: 'd5_price_watch', code: 'D5', label: 'Material Price Watch', group: 'domain', autonomy: 'L0', note: 'Last 5 verbatim rates · no seasonality under 24 months' },
  { id: 'd6_fleet_trips', code: 'D6', label: 'Fleet, Trip & Diesel', group: 'domain', autonomy: 'L1', note: '100km/4/6/₹90 = 41.67L & ₹3,750 benchmark · 30d doc alerts' },
  { id: 'd7_projects_ra', code: 'D7', label: 'Site & Project Agent', group: 'domain', autonomy: 'L1', note: 'S-curve · delay risk · RA draft uses owner rates only' },
  { id: 'd8_intake_match', code: 'D8', label: 'Intake & 3-Way Match', group: 'domain', autonomy: 'L1', note: 'GSTIN/HSN/duplicate/math check · PAN blur prompt' },
  { id: 'd9_compliance', code: 'D9', label: 'Compliance Sentinel', group: 'domain', autonomy: 'L0', note: 'Owner-confirmed calendar · 7/3/1d alerts · not legal advice' },
  { id: 'd10_cashflow_schemes', code: 'D10', label: 'Cash-Flow & Schemes', group: 'domain', autonomy: 'L0', note: '13-week Class B forecast · verified-source schemes only' },
  { id: 'd11_customer360', code: 'D11', label: 'Customer 360 & Credit', group: 'domain', autonomy: 'L1', note: 'Comparison-only credit check · consent-gated greetings' },
  { id: 'd12_voice_field', code: 'D12', label: 'Voice & Field Mode EN/HI', group: 'domain', autonomy: 'L1', note: 'Push-to-talk only · tap required for every money amount' },
];

const INITIAL_FLAGS = Object.fromEntries(FLAG_DEFS.map((f) => [f.id, false]));

interface LocalMission {
  id: string;
  goal: string;
  status: 'running' | 'awaiting_plan_approval' | 'needs_human' | 'paused' | 'completed';
  checkpoint: number;
  totalSteps: number;
  readOnly: boolean;
}

interface FluxAgenticPanelProps {
  notify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
  onQueueAudit?: (action: string, summary: string) => void;
}

export const FluxAgenticPanel: React.FC<FluxAgenticPanelProps> = ({ notify, onQueueAudit }) => {
  const [hubTab, setHubTab] = useState<HubTab>('approvals');
  const [lang, setLang] = useState<'en' | 'hi'>('en');
  const [pauseAll, setPauseAll] = useState(false);
  const [flags, setFlags] = useState<Record<string, boolean>>(() => {
    try {
      const saved = window.localStorage.getItem('karm_flux_agentic_flags_v1');
      if (saved) return { ...INITIAL_FLAGS, ...(JSON.parse(saved) as Record<string, boolean>) };
    } catch {
      /* ignore storage restrictions */
    }
    return INITIAL_FLAGS;
  });
  const [missions, setMissions] = useState<LocalMission[]>([
    { id: 'msn_demo_ro', goal: 'Morning overdue ageing check (read-only)', status: 'running', checkpoint: 1, totalSteps: 2, readOnly: true },
    { id: 'msn_demo_dr', goal: 'Draft G4 reminders for >30d invoices', status: 'awaiting_plan_approval', checkpoint: 0, totalSteps: 3, readOnly: false },
  ]);
  const [newGoal, setNewGoal] = useState('');
  const [newReadOnly, setNewReadOnly] = useState(true);
  const [evalStatus, setEvalStatus] = useState<'green' | 'amber' | 'red' | null>(null);
  const [evalAgentLevel, setEvalAgentLevel] = useState<'L1' | 'L0'>('L1');
  const [correctionCount, setCorrectionCount] = useState(0);
  const [policyPreview, setPolicyPreview] = useState<string | null>(null);
  const [voiceInput, setVoiceInput] = useState('बिल अमाउंट २.५ लाख रुपये');
  const [voiceConfirmed, setVoiceConfirmed] = useState(false);

  const toggleFlag = (id: string) => {
    setFlags((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem('karm_flux_agentic_flags_v1', JSON.stringify(next));
      } catch {
        /* ignore */
      }
      const def = FLAG_DEFS.find((d) => d.id === id);
      onQueueAudit?.('agentic.flag_changed', `${def?.code || id} set ${next[id] ? 'ON' : 'OFF'}`);
      notify(`${def?.code || id} ${next[id] ? 'enabled' : 'disabled'}.`, next[id] ? 'success' : 'info');
      return next;
    });
  };

  const handlePauseToggle = () => {
    const next = !pauseAll;
    setPauseAll(next);
    if (next) {
      setMissions((prev) => prev.map((m) => (m.status === 'running' ? { ...m, status: 'paused' } : m)));
      onQueueAudit?.('control.pause_all', 'Global kill switch engaged — all agents paused.');
      notify('Global kill switch engaged. All agents paused.', 'warning');
    } else {
      onQueueAudit?.('control.resume_all', 'Agents resumed by owner.');
      notify('Agents resumed. Feature flags remain respected.', 'success');
    }
  };

  const enabledCount = useMemo(() => Object.values(flags).filter(Boolean).length, [flags]);

  const parsedVoiceAmount = useMemo(() => {
    const groupStr = (digits: string): string => {
      const clean = digits.replace(/\D/g, '');
      if (clean.length <= 3) return clean || '0';
      const lastThree = clean.slice(-3);
      const rest = clean.slice(0, -3);
      const pairs: string[] = [];
      for (let i = rest.length; i > 0; i -= 2) {
        pairs.unshift(rest.slice(Math.max(0, i - 2), i));
      }
      return `${pairs.join(',')},${lastThree}`;
    };
    const scaleDecimal = (raw: string, zeros: number): string => {
      const [intPart = '0', fracPart = ''] = raw.split('.');
      const paddedFrac = fracPart.slice(0, zeros).padEnd(zeros, '0');
      const combined = (intPart + paddedFrac).replace(/^0+(?=\d)/, '') || '0';
      return `₹${groupStr(combined)}`;
    };
    const normalized = voiceInput.replace(/[०-९]/g, (ch) => String('०१२३४५६७८९'.indexOf(ch)));
    const lakhMatch = /(\d+(?:\.\d+)?)\s*(?:lakh|lac|लाख)/i.exec(normalized);
    if (lakhMatch) return scaleDecimal(lakhMatch[1], 5);
    const crMatch = /(\d+(?:\.\d+)?)\s*(?:crore|cr|करोड़)/i.exec(normalized);
    if (crMatch) return scaleDecimal(crMatch[1], 7);
    return 'No amount detected';
  }, [voiceInput]);

  const capsuleState = pauseAll
    ? { label: 'Paused by kill switch', tone: 'rose' as const }
    : missions.some((m) => m.status === 'awaiting_plan_approval' || m.status === 'needs_human')
      ? { label: 'Needs owner approval', tone: 'amber' as const }
      : missions.some((m) => m.status === 'running')
        ? { label: 'Flux running · read-only', tone: 'cyan' as const }
        : { label: 'Idle · all flags safe', tone: 'cyan' as const };

  return (
    <div className="space-y-4">
      {/* Top In-App Capsule & Kill Switch Header */}
      <Panel className="!p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={capsuleState.tone} dot>
                {capsuleState.label}
              </Chip>
              <Chip tone="violet">In-app capsule only</Chip>
              <Chip tone="neutral">{enabledCount}/{FLAG_DEFS.length} flags on</Chip>
            </div>
            <h3 className="k-title text-[18px]">
              {lang === 'hi' ? 'Flux एजेंटिक हब · मिशन कंट्रोल' : 'Flux Agentic Hub · Mission Control'}
            </h3>
            <p className="k-caption">
              {lang === 'hi'
                ? 'सभी नई सुविधाएँ डिफ़ॉल्ट रूप से बंद (OFF) हैं। L3 स्वायत्तता प्रतिबंधित है। नेटिव iOS Live Activity उपलब्ध नहीं है।'
                : 'Every new feature ships OFF by default with L0–L2 autonomy only (L3 forbidden) and ₹0 paid budget. Native iOS Live Activity is not claimed in this web build.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
              className="k-btn !min-h-[44px] px-3 text-[12px]"
            >
              {lang === 'en' ? 'हिन्दी (HI)' : 'English (EN)'}
            </button>
            <Button
              variant="ghost"
              className="!min-h-[44px]"
              onClick={() => {
                setMissions((prev) => prev.map((m) => (m.status === 'awaiting_plan_approval' ? { ...m, status: 'paused' } : m)));
                onQueueAudit?.('control.approvals_revoked', 'All pending approvals revoked from Mission Control.');
                notify('Pending approvals revoked.', 'warning');
              }}
            >
              <ShieldAlert size={14} /> Revoke approvals
            </Button>
            <Button
              variant={pauseAll ? 'primary' : 'default'}
              className={cx('!min-h-[44px]', !pauseAll && '!border-[var(--k-rose)]/40 !text-[var(--k-rose)]')}
              onClick={handlePauseToggle}
            >
              {pauseAll ? <PlayCircle size={15} /> : <PauseCircle size={15} />}
              {pauseAll ? 'Resume agents' : 'Pause all agents'}
            </Button>
          </div>
        </div>
      </Panel>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--k-line)] pb-2.5" role="tablist" aria-label="Agentic Hub sections">
        {([
          ['approvals', 'Approvals Queue (Live)'],
          ['advanced', 'Advanced (A1–A12)'],
          ['control', 'Flags & Control'],
          ['missions', 'Missions (P1)'],
          ['policy', 'Watchers & Policy (P2/P4)'],
          ['memory-evals', 'Memory & Evals (P5/P6)'],
          ['domains', 'Work Agents (D1–D12)'],
        ] as Array<[HubTab, string]>).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={hubTab === id}
            onClick={() => setHubTab(id)}
            className={cx(
              'min-h-[40px] rounded-lg border px-3 text-[12px] font-semibold transition-colors',
              hubTab === id
                ? 'border-[var(--k-cyan)]/45 bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
                : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:text-[var(--k-t1)]',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {hubTab === 'approvals' ? (
        <OpsApprovalQueue notify={notify} onPauseChange={setPauseAll} />
      ) : null}

      {hubTab === 'advanced' ? (
        <AdvancedAgentsWorkbench notify={notify} />
      ) : null}

      {hubTab === 'control' ? (
        <div className="grid gap-3 md:grid-cols-2">
          {FLAG_DEFS.map((item) => {
            const on = Boolean(flags[item.id]);
            return (
              <Panel key={item.id} className="!p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="k-mono text-[11px] font-bold text-[var(--k-cyan)]">{item.code}</span>
                      <span className="text-[13.5px] font-semibold text-[var(--k-t1)]">{item.label}</span>
                      <Chip tone={item.group === 'core' ? 'violet' : 'neutral'}>{item.autonomy}</Chip>
                    </div>
                    <p className="k-fineprint">{item.note}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFlag(item.id)}
                    className={cx(
                      'min-h-[44px] min-w-[68px] shrink-0 rounded-lg border px-3 text-[11.5px] font-bold transition-colors',
                      on
                        ? 'border-[var(--k-cyan)]/45 bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                        : 'border-[var(--k-line-strong)] bg-[var(--k-inset)] text-[var(--k-t3)]',
                    )}
                    aria-pressed={on}
                  >
                    {on ? 'ON' : 'OFF'}
                  </button>
                </div>
              </Panel>
            );
          })}
        </div>
      ) : null}

      {hubTab === 'missions' ? (
        <Panel className="space-y-4 !p-4">
          <SectionHead
            eyebrow="P1 · Planner / Executor / Critic · SYNTHETIC preview"
            title="Durable Missions"
            subtitle="Read-only missions auto-start; draft/write/external plans require G1 owner approval. Budgets: 20 steps, 30 calls, 15 min, ₹0 paid."
          />
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={newGoal}
              onChange={(e) => setNewGoal(e.target.value)}
              placeholder="e.g. Review overdue invoices >30 days and draft reminders"
              className="k-input flex-1"
            />
            <label className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 text-[12px] text-[var(--k-t2)]">
              <input type="checkbox" checked={newReadOnly} onChange={(e) => setNewReadOnly(e.target.checked)} />
              Read-only
            </label>
            <Button
              variant="primary"
              className="!min-h-[44px]"
              disabled={!newGoal.trim() || pauseAll}
              onClick={() => {
                const m: LocalMission = {
                  id: `msn_${Date.now().toString(36)}`,
                  goal: newGoal.trim(),
                  status: newReadOnly ? 'running' : 'awaiting_plan_approval',
                  checkpoint: 0,
                  totalSteps: newReadOnly ? 2 : 3,
                  readOnly: newReadOnly,
                };
                setMissions((prev) => [m, ...prev]);
                setNewGoal('');
                notify(newReadOnly ? 'Read-only mission auto-started.' : 'Mission awaiting G1 plan approval.', 'success');
              }}
            >
              <Sparkles size={14} /> Create mission
            </Button>
          </div>
          <div className="space-y-2">
            {missions.map((m) => (
              <div key={m.id} className="k-inset flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="k-mono text-[11px] text-[var(--k-cyan)]">{m.id}</span>
                    <Chip tone={m.status === 'running' ? 'cyan' : m.status === 'completed' ? 'cyan' : m.status === 'awaiting_plan_approval' ? 'amber' : 'rose'}>
                      {m.status.replace(/_/g, ' ')}
                    </Chip>
                    <span className="k-mono text-[11px] text-[var(--k-t3)]">checkpoint {m.checkpoint}/{m.totalSteps}</span>
                  </div>
                  <div className="mt-1 text-[13px] font-medium text-[var(--k-t1)]">{m.goal}</div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {m.status === 'awaiting_plan_approval' ? (
                    <Button size="sm" variant="primary" className="!min-h-[38px]" disabled={pauseAll} onClick={() => setMissions((p) => p.map((x) => (x.id === m.id ? { ...x, status: 'running' } : x)))}>
                      Approve plan (G1)
                    </Button>
                  ) : null}
                  {m.status === 'running' ? (
                    <Button
                      size="sm"
                      className="!min-h-[38px]"
                      disabled={pauseAll}
                      onClick={() => setMissions((p) => p.map((x) => {
                        if (x.id !== m.id) return x;
                        const cp = Math.min(x.totalSteps, x.checkpoint + 1);
                        return { ...x, checkpoint: cp, status: cp >= x.totalSteps ? 'completed' : 'running' };
                      }))}
                    >
                      Run next step
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      {hubTab === 'policy' ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <Panel className="space-y-3 !p-4">
            <SectionHead eyebrow="P2 · Deterministic Engine" title="Watchers & Quiet Hours" />
            <p className="k-fineprint">
              Tick engine runs every 5 min with de-dup cooldown, daily cap of <strong>8 alerts</strong>, and quiet hours <strong>22:00–07:00 IST</strong> (only Critical alerts break through).
            </p>
            <div className="space-y-1.5 text-[12.5px] text-[var(--k-t2)]">
              {['Overdue invoice threshold', 'Unbilled challan > 7 days', 'Tender closing < 72h (Critical)', 'Truck document expiry < 30 days', 'Owner-confirmed GST due date'].map((w) => (
                <div key={w} className="k-inset flex items-center justify-between px-3 py-2">
                  <span>{w}</span>
                  <Chip tone="neutral">Ready</Chip>
                </div>
              ))}
            </div>
          </Panel>
          <Panel className="space-y-3 !p-4">
            <SectionHead eyebrow="P4 · Deny-by-default" title="Policy Engine & Dry-Run" />
            <p className="k-fineprint">
              If policy rules are missing or unreadable, Flux denies writes/sends automatically. Preview any proposal safely before execution.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" className="!min-h-[40px]" onClick={() => setPolicyPreview('DENY — External WhatsApp send blocked: missing single-use G4 approval token.')}>
                Dry-run unapproved send
              </Button>
              <Button size="sm" className="!min-h-[40px]" onClick={() => setPolicyPreview('DENY — Paid model call blocked under free-only policy (₹0 budget).')}>
                Dry-run paid model call
              </Button>
            </div>
            {policyPreview ? (
              <div className="rounded-xl border border-[var(--k-rose)]/35 bg-[var(--k-rose-soft)] p-3 text-[12.5px] font-medium text-[var(--k-rose)]">
                {policyPreview}
              </div>
            ) : null}
          </Panel>
        </div>
      ) : null}

      {hubTab === 'memory-evals' ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <Panel className="space-y-3 !p-4">
            <SectionHead eyebrow="P5 · Provenance & G1 Approval" title="Playbook Memory" />
            <p className="k-fineprint">
              Flux only proposes a memory rule after <strong>3 identical corrections</strong>. D3 sensitive data (PAN/Aadhaar/bank) is always rejected.
            </p>
            <div className="flex items-center justify-between rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5 text-[12.5px]">
              <span>Identical corrections recorded:</span>
              <strong className="k-mono text-[var(--k-cyan)]">{correctionCount} / 3</strong>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" className="!min-h-[40px]" onClick={() => {
                const next = Math.min(3, correctionCount + 1);
                setCorrectionCount(next);
                if (next === 3) notify('3 identical corrections reached — G1 playbook rule proposal ready.', 'success');
              }}>
                Record sample correction
              </Button>
              <Button size="sm" variant="ghost" className="!min-h-[40px]" onClick={() => { setCorrectionCount(0); notify('Playbook memory cleared (forget-all).', 'info'); }}>
                <Trash2 size={13} /> Forget all
              </Button>
            </div>
          </Panel>
          <Panel className="space-y-3 !p-4">
            <SectionHead eyebrow="P6 · SYNTHETIC Golden Set" title="Evaluation & Drift Guard" />
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={evalStatus === 'green' ? 'cyan' : evalStatus === 'red' ? 'rose' : 'neutral'}>
                {evalStatus ? `Last run: ${evalStatus.toUpperCase()}` : 'Not run yet'}
              </Chip>
              <Chip tone={evalAgentLevel === 'L0' ? 'amber' : 'cyan'}>collections_agent: {evalAgentLevel}</Chip>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="primary" className="!min-h-[40px]" onClick={() => { setEvalStatus('green'); setEvalAgentLevel('L1'); notify('Eval green: 0 false HSN, 0 bypass, 0 escalation, 0 cost leak.', 'success'); }}>
                <ShieldCheck size={14} /> Run safety eval
              </Button>
              <Button size="sm" className="!min-h-[40px]" onClick={() => { setEvalStatus('red'); setEvalAgentLevel('L0'); notify('Breach simulated — collections_agent auto-dropped to L0.', 'warning'); }}>
                <AlertTriangle size={14} /> Simulate breach
              </Button>
            </div>
          </Panel>
        </div>
      ) : null}

      {hubTab === 'domains' ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Panel className="space-y-2.5 !p-4">
            <div className="flex items-center justify-between">
              <span className="k-mono text-[11px] font-bold text-[var(--k-cyan)]">D6 · Fleet, Trip & Diesel</span>
              <Chip tone="amber">Class B Estimate</Chip>
            </div>
            <p className="k-fineprint">Worked benchmark: 100 km, 4 km/L loaded, 6 km/L empty, ₹90/L diesel:</p>
            <div className="k-inset grid grid-cols-2 gap-2 p-3 text-[12.5px]">
              <div><div className="k-caption">Estimated litres</div><div className="k-num text-[17px] font-bold text-[var(--k-t1)]">41.67 L</div></div>
              <div><div className="k-caption">Estimated diesel</div><div className="k-num text-[17px] font-bold text-[var(--k-cyan)]">₹3,750</div></div>
            </div>
            <div className="k-caption">Formula: (100/4 + 100/6) × ₹90 · Neutral variance wording above 10%</div>
          </Panel>
          <Panel className="space-y-2.5 !p-4">
            <div className="flex items-center justify-between">
              <span className="k-mono text-[11px] font-bold text-[var(--k-violet)]">D12 · Voice & Field EN/HI</span>
              <Chip tone="violet">Push-to-talk only</Chip>
            </div>
            <input
              value={voiceInput}
              onChange={(e) => { setVoiceInput(e.target.value); setVoiceConfirmed(false); }}
              className="k-input font-devanagari"
              aria-label="Voice transcript"
            />
            <div className="k-inset flex flex-wrap items-center justify-between gap-2 p-3">
              <div>
                <div className="k-caption">Parsed estimate (tap required)</div>
                <div className="k-num text-[16px] font-bold text-[var(--k-t1)]">{parsedVoiceAmount}</div>
              </div>
              <Button size="sm" variant={voiceConfirmed ? 'primary' : 'default'} className="!min-h-[44px]" onClick={() => setVoiceConfirmed(true)}>
                {voiceConfirmed ? <CheckCircle2 size={14} /> : <Mic size={14} />}
                {voiceConfirmed ? 'Confirmed' : 'Tap to confirm'}
              </Button>
            </div>
          </Panel>
          {FLAG_DEFS.filter((f) => f.group === 'domain' && !['d6_fleet_trips', 'd12_voice_field'].includes(f.id)).map((f) => (
            <Panel key={f.id} className="space-y-1.5 !p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[var(--k-t1)]">
                  <span className="k-mono mr-1.5 text-[11px] text-[var(--k-cyan)]">{f.code}</span>
                  {f.label}
                </span>
                <Chip tone={flags[f.id] ? 'cyan' : 'neutral'}>{flags[f.id] ? 'Flag ON' : 'Flag OFF'}</Chip>
              </div>
              <p className="k-fineprint">{f.note}</p>
            </Panel>
          ))}
        </div>
      ) : null}

      <div className="flex items-center gap-2 text-[11.5px] text-[var(--k-t3)]">
        <Activity size={13} className="text-[var(--k-cyan)]" />
        <span>Backend API routes are live at <code className="k-mono">/v1/agentic/*</code> and <code className="k-mono">/v1/domains/*</code> (all flags OFF by default). Live Zoho writes always require G1–G4 single-use human approval.</span>
      </div>
    </div>
  );
};
