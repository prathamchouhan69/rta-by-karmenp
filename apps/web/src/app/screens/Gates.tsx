import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Clock3,
  FileCheck2,
  Plus,
  ShieldCheck,
  Siren,
  UserRound,
} from 'lucide-react';
import { useWorkspace } from '../workspace';
import {
  Avatar,
  Button,
  Chip,
  Modal,
  PageHeader,
  Panel,
  Progress,
  SectionHead,
  StatusChip,
  Tabs,
  toneVar,
} from '../ui';
import { SeverityDonut } from '../components/SeverityDonut';
import { longDate } from '../format';
import type { GateItem, Tone } from '../types';
import { toCsv, triggerBrowserDownload } from '../../lib/export-helpers';

type GateTab = 'all' | 'critical' | 'progress' | 'cleared';

const SEVERITY_TONE: Record<GateItem['severity'], Tone> = {
  critical: 'rose',
  warning: 'amber',
  clear: 'sage',
  info: 'cyan',
};

const SEVERITY_LABEL: Record<GateItem['severity'], string> = {
  critical: 'Critical',
  warning: 'Warning',
  clear: 'Clear',
  info: 'Info',
};

export const GatesScreen: React.FC = () => {
  const { snapshot, source, setGateStatus, addGate, notify } = useWorkspace();
  const [tab, setTab] = useState<GateTab>('all');
  const [selectedSeverity, setSelectedSeverity] = useState<GateItem['severity'] | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [gateTitle, setGateTitle] = useState('');
  const [gateAuthority, setGateAuthority] = useState('');
  const [gateOwner, setGateOwner] = useState('Farhan Sheikh');
  const [gateDue, setGateDue] = useState('02 Dec 2026');
  const [gateSeverity, setGateSeverity] = useState<GateItem['severity']>('warning');
  const [gateDetail, setGateDetail] = useState('');

  const critical = snapshot.gates.filter((gate) => gate.severity === 'critical');
  const warnings = snapshot.gates.filter((gate) => gate.severity === 'warning');
  const cleared = snapshot.gates.filter((gate) => gate.status === 'cleared');
  const open = snapshot.gates.filter((gate) => gate.status !== 'cleared');
  const dueSoon = snapshot.gates.filter(
    (gate) => gate.status !== 'cleared' && (gate.severity === 'critical' || gate.severity === 'warning'),
  );

  const exportRegister = () => {
    const csv = toCsv(
      ['Reference', 'Title', 'Authority', 'Due', 'Severity', 'Status', 'Owner', 'Detail'],
      snapshot.gates.map((g) => [g.reference, g.title, g.authority, g.due, g.severity, g.status, g.owner, g.detail]),
    );
    triggerBrowserDownload('karm-compliance-gates.csv', csv);
    notify(`Exported ${snapshot.gates.length} compliance gates to CSV.`, 'success');
  };

  const handleAddGate = () => {
    if (!gateTitle.trim()) {
      notify('Enter a gate title first.', 'warning');
      return;
    }
    addGate({
      id: `gate-${Date.now()}`,
      reference: `GATE-${String(snapshot.gates.length + 1).padStart(3, '0')}`,
      title: gateTitle.trim(),
      authority: gateAuthority.trim() || 'MP Regulatory',
      owner: gateOwner.trim() || snapshot.operator,
      due: gateDue.trim() || 'This week',
      severity: gateSeverity,
      status: gateSeverity === 'critical' ? 'action_required' : 'in_progress',
      detail: gateDetail.trim() || 'Added manually from the operator compliance register.',
    });
    setAddOpen(false);
    setGateTitle('');
    setGateAuthority('');
    setGateDetail('');
  };

  const tabGates = useMemo(
    () =>
      snapshot.gates.filter((gate) => {
        if (tab === 'critical') return gate.severity === 'critical';
        if (tab === 'progress') return gate.status === 'in_progress' || gate.status === 'action_required' || gate.status === 'monitoring';
        if (tab === 'cleared') return gate.status === 'cleared';
        return true;
      }),
    [snapshot.gates, tab],
  );
  const filtered = selectedSeverity ? tabGates.filter((gate) => gate.severity === selectedSeverity) : tabGates;

  const severitySegments = useMemo(
    () => [
      {
        id: 'critical',
        label: 'Critical',
        value: tabGates.filter((g) => g.severity === 'critical').length,
        tone: 'rose' as const,
        pattern: 'hatch' as const,
      },
      {
        id: 'warning',
        label: 'Warning',
        value: tabGates.filter((g) => g.severity === 'warning').length,
        tone: 'amber' as const,
        pattern: 'cross' as const,
      },
      {
        id: 'info',
        label: 'Info',
        value: tabGates.filter((g) => g.severity === 'info').length,
        tone: 'cyan' as const,
        pattern: 'dots' as const,
      },
      {
        id: 'clear',
        label: 'Clear',
        value: tabGates.filter((g) => g.severity === 'clear').length,
        tone: 'sage' as const,
        pattern: 'solid' as const,
      },
    ],
    [tabGates],
  );

  return (
    <div className="space-y-5 xl:space-y-6">
      <PageHeader
        eyebrow="Gates · statutory and internal"
        title={
          <>
            The approvals that stop work — <em>or let it move.</em>
          </>
        }
        description="Every gate is a real-world permission: a return, a fitness certificate, a lease, a safety sign-off. Clearing one is a decision with a name and a date attached."
        meta={
          <>
            <Chip tone="rose" dot>{critical.length} critical</Chip>
            <Chip tone="amber">{warnings.length} warnings</Chip>
            <Chip tone="cyan">{cleared.length} cleared this cycle</Chip>
          </>
        }
        actions={
          <>
            <Button onClick={exportRegister}>
              <FileCheck2 size={14} /> Export register
            </Button>
            <Button variant="primary" onClick={() => setAddOpen(true)}>
              <Plus size={14} /> Add gate
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          { label: 'Critical gates', value: String(critical.length), hint: 'Blocking work today', tone: 'rose' as const, icon: Siren },
          { label: 'Attention due', value: String(dueSoon.length), hint: 'Critical & warning open', tone: 'amber' as const, icon: CalendarDays },
          { label: 'In progress', value: String(open.length), hint: 'Owner assigned', tone: 'violet' as const, icon: Clock3 },
          { label: 'Cleared', value: String(cleared.length), hint: 'With evidence archived', tone: 'cyan' as const, icon: ShieldCheck },
        ].map((stat) => (
          <Panel key={stat.label} className="k-reveal p-4">
            <div className="flex items-start justify-between">
              <span className="k-label">{stat.label}</span>
              <span
                className="flex h-7 w-7 items-center justify-center rounded-lg"
                style={{ background: `color-mix(in srgb, ${toneVar(stat.tone)} 12%, transparent)`, color: toneVar(stat.tone) }}
              >
                <stat.icon size={13} />
              </span>
            </div>
            <div className="mt-2.5 k-number-hero text-[24px] text-[var(--k-t1)]">{stat.value}</div>
            <div className="mt-1.5 text-[10px] k-faint">{stat.hint}</div>
          </Panel>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          active={tab}
          onChange={(id) => {
            setTab(id as GateTab);
            setSelectedSeverity(null);
          }}
          items={[
            { id: 'all', label: 'All gates', count: snapshot.gates.length },
            { id: 'critical', label: 'Critical', count: critical.length },
            { id: 'progress', label: 'In progress', count: open.length },
            { id: 'cleared', label: 'Cleared', count: cleared.length },
          ]}
        />
        <div className="flex items-center gap-2">
          {selectedSeverity ? (
            <button
              type="button"
              onClick={() => setSelectedSeverity(null)}
              className="rounded-lg border border-[var(--k-cyan)]/35 bg-[var(--k-cyan-soft)] px-2.5 py-1 k-mono text-[10.5px] font-semibold text-[var(--k-cyan)] hover:brightness-110"
            >
              Severity: {SEVERITY_LABEL[selectedSeverity]} · Clear filter
            </button>
          ) : null}
          <Chip tone="neutral">MP state · GSTN · Parivahan</Chip>
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.55fr_1fr]">
        <div className="space-y-3">
          {filtered.map((gate) => {
            const tone = SEVERITY_TONE[gate.severity];
            return (
              <Panel key={gate.id} className="relative overflow-hidden p-0">
                <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: toneVar(tone) }} />
                <div className="p-4 pl-5 md:p-5 md:pl-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Chip tone={tone}>{SEVERITY_LABEL[gate.severity]}</Chip>
                        <span className="k-mono text-[10.5px] uppercase tracking-[0.12em] k-faint">{gate.reference}</span>
                      </div>
                      <h3 className="k-title mt-2 text-[14.5px] leading-snug">{gate.title}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] k-faint">
                        <span>{gate.authority}</span>
                        <span className="flex items-center gap-1"><CalendarDays size={9} /> {gate.due}</span>
                      </div>
                    </div>
                    <StatusChip status={gate.status} />
                  </div>

                  <p className="mt-3 text-[11px] leading-[1.75] k-muted">{gate.detail}</p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--k-line)] pt-3">
                    <span className="flex items-center gap-2">
                      <Avatar name={gate.owner} size={22} tone="violet" />
                      <span className="text-[11px] k-faint">{gate.owner}</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {gate.status !== 'cleared' ? (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setGateStatus(gate.id, 'in_progress');
                            }}
                          >
                            Start
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => notify(`Reminder sent to ${gate.owner} for ${gate.reference}.`, 'info')}
                          >
                            Nudge owner
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => setGateStatus(gate.id, 'cleared')}
                          >
                            <CheckCircle2 size={11} /> Clear gate
                          </Button>
                        </>
                      ) : (
                        <span className="flex items-center gap-1.5 text-[10px] text-[var(--k-cyan)]">
                          <CheckCircle2 size={12} /> Cleared with evidence
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </Panel>
            );
          })}
          {filtered.length === 0 ? (
            <Panel className="p-8 text-center text-[11px] k-faint">No gates in this view.</Panel>
          ) : null}
        </div>

        <div className="space-y-3">
          <SeverityDonut
            title="Severity breakdown"
            subtitle={source === 'demo' ? 'Demo data · Filter gates in this view by severity' : source === 'practice' ? 'Practice records · Filter gates in this view by severity' : 'Filter gates in this view by severity'}
            segments={severitySegments}
            selectedId={selectedSeverity}
            onSelectChange={(id) => setSelectedSeverity((id as GateItem['severity'] | null) ?? null)}
          />

          <Panel className="p-5">
            <SectionHead eyebrow="Next 14 days" title="The compliance calendar." />
            <div className="mt-4 space-y-3">
              {[
                { date: '25 Nov', title: 'E-way bills expire · 2 consignments', tone: 'rose' as const },
                { date: '27 Nov', title: 'Site safety audit · Metro V4', tone: 'cyan' as const },
                { date: '28 Nov', title: 'Vehicle fitness · MP-09-UC-7781', tone: 'rose' as const },
                { date: '30 Nov', title: 'Labour cess return · October', tone: 'cyan' as const },
                { date: '05 Dec', title: 'PUC renewal · 2 vehicles', tone: 'amber' as const },
                { date: '12 Dec', title: 'Quarry lease renewal · Kolar', tone: 'amber' as const },
                { date: '20 Dec', title: 'GSTR-3B · November', tone: 'violet' as const },
              ].map((item) => (
                <div key={`${item.date}-${item.title}`} className="flex gap-3">
                  <span className="k-mono w-11 shrink-0 text-[10.5px] uppercase tracking-[0.08em]" style={{ color: toneVar(item.tone) }}>
                    {item.date}
                  </span>
                  <span className="border-l border-[var(--k-line)] pl-3 text-[10.5px] leading-snug text-[var(--k-t2)]">
                    {item.title}
                  </span>
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="p-5">
            <SectionHead eyebrow="This week" title="Gate health." />
            <div className="mt-4 flex items-center gap-4">
              <div className="relative flex h-[88px] w-[88px] items-center justify-center">
                <svg viewBox="0 0 88 88" className="absolute inset-0 -rotate-90" aria-hidden="true">
                  <circle cx="44" cy="44" r="35" fill="none" stroke="var(--k-inset)" strokeWidth="7" />
                  <circle
                    cx="44"
                    cy="44"
                    r="35"
                    fill="none"
                    stroke="var(--k-cyan)"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 35}
                    strokeDashoffset={2 * Math.PI * 35 * (1 - cleared.length / Math.max(1, snapshot.gates.length))}
                  />
                </svg>
                <div className="text-center">
                  <div className="k-num text-[17px] font-semibold text-[var(--k-t1)]">
                    {Math.round((cleared.length / Math.max(1, snapshot.gates.length)) * 100)}%
                  </div>
                  <div className="k-mono text-[10.5px] uppercase tracking-[0.1em] k-faint">cleared</div>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-[var(--k-t1)]">Evidence discipline is holding</div>
                <p className="mt-1 text-[10px] leading-relaxed k-muted">
                  {cleared.length} of {snapshot.gates.length} gates carry a signed document. Flux will not clear a gate
                  without an artefact attached.
                </p>
              </div>
            </div>
            <div className="mt-4 space-y-2">
              {[
                { label: 'GST & returns', value: 72, tone: 'violet' as const },
                { label: 'Fleet & transport', value: 58, tone: 'amber' as const },
                { label: 'Mining & lease', value: 84, tone: 'cyan' as const },
                { label: 'Safety & labour', value: 92, tone: 'sage' as const },
              ].map((row) => (
                <div key={row.label}>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="k-faint">{row.label}</span>
                    <span className="k-mono">{row.value}%</span>
                  </div>
                  <Progress value={row.value} tone={row.tone} className="mt-1" />
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="p-5">
            <SectionHead eyebrow="Why it matters" title="A gate is a promise." />
            <p className="mt-2.5 text-[10.5px] leading-relaxed k-muted">
              When a statutory gate opens, the cost is never just the fine. It is the truck held at the barrier, the pour
              that misses its window, the client who stops trusting the date.
            </p>
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-[var(--k-rose)]/20 bg-[var(--k-rose-soft)] px-3 py-2.5">
              <CircleAlert size={13} className="shrink-0 text-[var(--k-rose)]" />
              <span className="text-[11px] leading-snug text-[var(--k-t2)]">
                Two expiring e-way bills can stop ₹4.2 L of material before noon.
              </span>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-[var(--k-line)] pt-3">
              <span className="flex items-center gap-1.5 text-[11px] k-faint">
                <UserRound size={10} /> Owner: Farhan Sheikh
              </span>
              <button
                onClick={() => notify('Gate escalation sent to Farhan Sheikh.', 'info')}
                className="flex items-center gap-1 text-[11px] font-semibold text-[var(--k-rose)] hover:underline"
              >
                Escalate <ArrowRight size={10} />
              </button>
            </div>
          </Panel>
        </div>
      </div>

      <Panel className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <span className="flex items-center gap-2 text-[11px] k-faint">
          <FileCheck2 size={11} /> Register last reconciled {longDate('2026-11-22')} · every clearance has a document
        </span>
        <button
          onClick={() => notify('Statutory calendar subscribed to Google Workspace.', 'success')}
          className="flex items-center gap-1 text-[11px] font-semibold text-[var(--k-cyan)] hover:underline"
        >
          Sync calendar <ArrowUpRight size={11} />
        </button>
      </Panel>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add compliance gate"
        eyebrow="Statutory or internal control"
        width={520}
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="gate-title" className="mb-1.5 block text-[10.5px] font-semibold text-[var(--k-t2)]">Gate title</label>
            <input
              id="gate-title"
              value={gateTitle}
              onChange={(event) => setGateTitle(event.target.value)}
              placeholder="e.g. Royalty clearance certificate · Kolar pit B"
              className="k-input"
              autoFocus
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="gate-authority" className="mb-1.5 block text-[10.5px] font-semibold text-[var(--k-t2)]">Authority</label>
              <input
                id="gate-authority"
                value={gateAuthority}
                onChange={(event) => setGateAuthority(event.target.value)}
                placeholder="GSTN / Parivahan / MP Mining"
                className="k-input"
              />
            </div>
            <div>
              <label htmlFor="gate-severity" className="mb-1.5 block text-[10.5px] font-semibold text-[var(--k-t2)]">Severity</label>
              <select
                id="gate-severity"
                value={gateSeverity}
                onChange={(event) => setGateSeverity(event.target.value as GateItem['severity'])}
                className="k-select"
              >
                <option value="critical">Critical</option>
                <option value="warning">Warning</option>
                <option value="info">Info</option>
              </select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="gate-owner" className="mb-1.5 block text-[10.5px] font-semibold text-[var(--k-t2)]">Owner</label>
              <input
                id="gate-owner"
                value={gateOwner}
                onChange={(event) => setGateOwner(event.target.value)}
                className="k-input"
              />
            </div>
            <div>
              <label htmlFor="gate-due" className="mb-1.5 block text-[10.5px] font-semibold text-[var(--k-t2)]">Due label</label>
              <input
                id="gate-due"
                value={gateDue}
                onChange={(event) => setGateDue(event.target.value)}
                className="k-input"
              />
            </div>
          </div>
          <div>
            <label htmlFor="gate-detail" className="mb-1.5 block text-[10.5px] font-semibold text-[var(--k-t2)]">Operational note</label>
            <textarea
              id="gate-detail"
              value={gateDetail}
              onChange={(event) => setGateDetail(event.target.value)}
              placeholder="What stops if this gate is missed, and what evidence clears it."
              className="k-input k-textarea !min-h-[80px]"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button variant="ghost" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleAddGate}>
              <Plus size={13} /> Add gate
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default GatesScreen;
