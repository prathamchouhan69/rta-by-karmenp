import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
  Zap,
} from 'lucide-react';
import { Button, Chip, Panel, SectionHead } from '../../ui';
import { cx } from '../../format';
import { triggerHaptic } from '../../../lib/haptics';

type OpsActionKind =
  | 'gate_followup_note'
  | 'compliance_checklist_task'
  | 'material_reorder_alert'
  | 'vendor_rfq_followup'
  | 'collection_reminder_draft';

type ApprovalGate = 'G1' | 'G2' | 'G3' | 'G4';

interface OpsActionRecord {
  id: string;
  kind: OpsActionKind;
  title: string;
  summary: string;
  targetRef: string;
  gate: ApprovalGate;
  risk: 'low' | 'medium' | 'high';
  proposedBy: string;
  proposedAt: string;
  status: 'pending' | 'approved' | 'executed' | 'rejected' | 'revoked' | 'expired';
  approvedBy: string | null;
  approvedAt: string | null;
  tokenExpiresAt: string | null;
  hasActiveToken: boolean;
  executedAt: string | null;
  executionResult: string | null;
  rejectedReason: string | null;
}

interface AuditEntry {
  seq: number;
  at: string;
  action: string;
  actor: string;
  approvalId: string | null;
  detail: string;
  hash: string;
}

interface ApprovalsSnapshot {
  pauseAll: boolean;
  summary: {
    pending: number;
    approved: number;
    executed: number;
    rejected: number;
    revoked: number;
    expired: number;
  };
  actions: OpsActionRecord[];
  audit: AuditEntry[];
  chainValid: boolean;
}

const KIND_OPTIONS: Array<{ value: OpsActionKind; label: string; gate: ApprovalGate; risk: string }> = [
  { value: 'gate_followup_note', label: 'Compliance gate follow-up note', gate: 'G2', risk: 'Low' },
  { value: 'compliance_checklist_task', label: 'Compliance checklist task', gate: 'G1', risk: 'Low' },
  { value: 'material_reorder_alert', label: 'Material reorder check', gate: 'G2', risk: 'Medium' },
  { value: 'vendor_rfq_followup', label: 'Vendor RFQ follow-up draft', gate: 'G4', risk: 'High' },
  { value: 'collection_reminder_draft', label: 'Collection reminder draft', gate: 'G4', risk: 'High' },
];

interface OpsApprovalQueueProps {
  notify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
  actorName?: string;
  onPauseChange?: (paused: boolean) => void;
}

export const OpsApprovalQueue: React.FC<OpsApprovalQueueProps> = ({
  notify,
  actorName = 'owner',
  onPauseChange,
}) => {
  const [snapshot, setSnapshot] = useState<ApprovalsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tokens, setTokens] = useState<Record<string, string>>({});
  const [kind, setKind] = useState<OpsActionKind>('gate_followup_note');
  const [title, setTitle] = useState('');
  const [targetRef, setTargetRef] = useState('');
  const [summary, setSummary] = useState('');
  const [showAudit, setShowAudit] = useState(false);

  const loadSnapshot = useCallback(async () => {
    try {
      const res = await fetch('/api/business-os/approvals', { cache: 'no-store' });
      const data = (await res.json()) as { ok?: boolean } & Partial<ApprovalsSnapshot>;
      if (res.ok && data.ok && Array.isArray(data.actions) && data.summary) {
        const next: ApprovalsSnapshot = {
          pauseAll: Boolean(data.pauseAll),
          summary: data.summary,
          actions: data.actions,
          audit: Array.isArray(data.audit) ? data.audit : [],
          chainValid: Boolean(data.chainValid),
        };
        setSnapshot(next);
        onPauseChange?.(next.pauseAll);
      }
    } catch {
      notify('Could not reach approval queue right now.', 'warning');
    } finally {
      setLoading(false);
    }
  }, [notify, onPauseChange]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const handlePropose = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !summary.trim()) return;
    setBusyId('propose');
    try {
      const res = await fetch('/api/business-os/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          title: title.trim(),
          summary: summary.trim(),
          targetRef: targetRef.trim() || undefined,
          proposedBy: actorName,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; snapshot?: ApprovalsSnapshot; error?: string };
      if (!res.ok || !data.ok) {
        triggerHaptic('error');
        notify(data.error || 'Could not queue ops action.', 'warning');
        return;
      }
      triggerHaptic('success');
      if (data.snapshot) setSnapshot(data.snapshot);
      setTitle('');
      setTargetRef('');
      setSummary('');
      notify('Action proposed and held at human approval gate.', 'success');
    } finally {
      setBusyId(null);
    }
  };

  const handleApprove = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/business-os/approvals/${encodeURIComponent(id)}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actor: actorName }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        approvalToken?: string;
        snapshot?: ApprovalsSnapshot;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.approvalToken) {
        triggerHaptic('warning');
        notify(data.error || 'Approval blocked.', 'warning');
        return;
      }
      triggerHaptic('select');
      setTokens((prev) => ({ ...prev, [id]: data.approvalToken! }));
      if (data.snapshot) setSnapshot(data.snapshot);
      notify('Single-use approval token issued (valid 30m). Tap Execute to run.', 'success');
    } finally {
      setBusyId(null);
    }
  };

  const handleExecute = async (id: string) => {
    const approvalToken = tokens[id];
    if (!approvalToken) {
      triggerHaptic('warning');
      notify('Single-use approval token is missing on this device. Re-approve or revoke.', 'warning');
      return;
    }
    setBusyId(id);
    try {
      const res = await fetch(`/api/business-os/approvals/${encodeURIComponent(id)}/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalToken, actor: actorName }),
      });
      const data = (await res.json()) as { ok?: boolean; snapshot?: ApprovalsSnapshot; error?: string };
      if (!res.ok || !data.ok) {
        triggerHaptic('error');
        notify(data.error || 'Execution denied.', 'warning');
        return;
      }
      triggerHaptic('success');
      setTokens((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      if (data.snapshot) setSnapshot(data.snapshot);
      notify('Approved ops action executed and token consumed.', 'success');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/business-os/approvals/${encodeURIComponent(id)}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actor: actorName, reason: 'Declined by operator' }),
      });
      const data = (await res.json()) as { ok?: boolean; snapshot?: ApprovalsSnapshot; error?: string };
      if (res.ok && data.ok) {
        triggerHaptic('tap');
        setTokens((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
        if (data.snapshot) setSnapshot(data.snapshot);
        notify('Action rejected and logged in audit chain.', 'info');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePause = async () => {
    if (!snapshot) return;
    setBusyId('pause');
    const nextPaused = !snapshot.pauseAll;
    try {
      const res = await fetch('/api/business-os/approvals/pause', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paused: nextPaused, actor: actorName }),
      });
      const data = (await res.json()) as { ok?: boolean } & Partial<ApprovalsSnapshot>;
      if (res.ok && data.ok && data.summary && Array.isArray(data.actions)) {
        triggerHaptic(nextPaused ? 'heavy' : 'success');
        const next: ApprovalsSnapshot = {
          pauseAll: Boolean(data.pauseAll),
          summary: data.summary,
          actions: data.actions,
          audit: Array.isArray(data.audit) ? data.audit : [],
          chainValid: Boolean(data.chainValid),
        };
        setSnapshot(next);
        onPauseChange?.(next.pauseAll);
        notify(nextPaused ? 'Server kill switch engaged — executions halted.' : 'Server kill switch cleared.', nextPaused ? 'warning' : 'success');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeAll = async () => {
    setBusyId('revoke');
    try {
      const res = await fetch('/api/business-os/approvals/revoke-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actor: actorName }),
      });
      const data = (await res.json()) as { ok?: boolean; revokedCount?: number } & Partial<ApprovalsSnapshot>;
      if (res.ok && data.ok && data.summary && Array.isArray(data.actions)) {
        triggerHaptic('warning');
        setTokens({});
        setSnapshot({
          pauseAll: Boolean(data.pauseAll),
          summary: data.summary,
          actions: data.actions,
          audit: Array.isArray(data.audit) ? data.audit : [],
          chainValid: Boolean(data.chainValid),
        });
        notify(`Revoked ${data.revokedCount ?? 0} pending/approved action(s).`, 'warning');
      }
    } finally {
      setBusyId(null);
    }
  };

  const riskTone = (risk: OpsActionRecord['risk']) =>
    risk === 'high' ? 'rose' : risk === 'medium' ? 'amber' : 'cyan';

  const statusTone = (status: OpsActionRecord['status']) =>
    status === 'executed'
      ? 'cyan'
      : status === 'approved'
        ? 'violet'
        : status === 'pending'
          ? 'amber'
          : status === 'rejected' || status === 'revoked'
            ? 'rose'
            : 'neutral';

  return (
    <div className="space-y-4" data-testid="ops-approval-queue">
      <Panel className="!p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SectionHead
            eyebrow="Server-authoritative · single-use token gates (G1–G4)"
            title="Automated Ops Approval Queue"
            subtitle="Every proposed action waits for explicit human approval, receives a 30-minute single-use token, and executes once with a hash-chained audit record."
          />
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone={snapshot?.chainValid === false ? 'rose' : 'cyan'} dot>
              {snapshot?.chainValid === false ? 'Audit chain alert' : 'Audit chain intact'}
            </Chip>
            <Button
              size="sm"
              variant="ghost"
              className="!min-h-[40px]"
              onClick={() => void loadSnapshot()}
              disabled={loading}
            >
              <RefreshCw size={13} className={loading ? 'k-spin' : ''} />
              Refresh
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="!min-h-[40px]"
              onClick={() => void handleRevokeAll()}
              disabled={busyId === 'revoke'}
            >
              <ShieldAlert size={13} />
              Revoke all
            </Button>
            <Button
              size="sm"
              variant={snapshot?.pauseAll ? 'primary' : 'default'}
              className={cx('!min-h-[40px]', !snapshot?.pauseAll && '!border-[var(--k-rose)]/40 !text-[var(--k-rose)]')}
              onClick={() => void handleTogglePause()}
              disabled={busyId === 'pause' || !snapshot}
            >
              {snapshot?.pauseAll ? <PlayCircle size={14} /> : <PauseCircle size={14} />}
              {snapshot?.pauseAll ? 'Resume queue' : 'Kill switch'}
            </Button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ['Pending review', snapshot?.summary.pending ?? 0, 'text-[var(--k-amber)]'],
            ['Approved (ready)', snapshot?.summary.approved ?? 0, 'text-[var(--k-violet)]'],
            ['Executed safely', snapshot?.summary.executed ?? 0, 'text-[var(--k-cyan)]'],
            ['Rejected / revoked', (snapshot?.summary.rejected ?? 0) + (snapshot?.summary.revoked ?? 0), 'text-[var(--k-t2)]'],
          ].map(([label, val, colorClass]) => (
            <div key={String(label)} className="k-inset rounded-xl p-2.5">
              <div className="k-caption">{label}</div>
              <div className={cx('k-num mt-0.5 text-[18px] font-bold', String(colorClass))}>{val}</div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel className="!p-4">
        <form onSubmit={(e) => void handlePropose(e)} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="k-eyebrow">Propose approval-gated action</div>
            <span className="k-mono text-[11px] text-[var(--k-t3)]">Zero silent external sends</span>
          </div>
          <div className="grid gap-2.5 md:grid-cols-3">
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as OpsActionKind)}
              className="k-select"
              aria-label="Action type"
            >
              {KIND_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.gate} · {opt.label} ({opt.risk})
                </option>
              ))}
            </select>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Action title (e.g. Follow up royalty clearance)"
              className="k-input"
              required
            />
            <input
              value={targetRef}
              onChange={(e) => setTargetRef(e.target.value)}
              placeholder="Reference ID (optional, e.g. INV-1042)"
              className="k-input"
            />
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Brief reason & expected outcome for owner review…"
              className="k-input flex-1"
              required
            />
            <Button
              type="submit"
              variant="primary"
              className="!min-h-[44px] active:scale-[0.98]"
              disabled={busyId === 'propose' || !title.trim() || !summary.trim()}
            >
              <Plus size={14} /> Queue for approval
            </Button>
          </div>
        </form>
      </Panel>

      <div className="space-y-2">
        {loading ? (
          <Panel className="!p-4 text-[12.5px] k-muted">Loading approval queue…</Panel>
        ) : !snapshot || snapshot.actions.length === 0 ? (
          <Panel className="!p-5 text-center">
            <ShieldCheck size={20} className="mx-auto text-[var(--k-cyan)]" />
            <div className="mt-2 text-[13.5px] font-semibold text-[var(--k-t1)]">Approval queue is clear</div>
            <p className="mt-1 k-caption">
              Propose an automated ops action above to test the G1–G4 single-use token workflow.
            </p>
          </Panel>
        ) : (
          snapshot.actions.map((item) => {
            const localToken = tokens[item.id];
            const isBusy = busyId === item.id;
            return (
              <Panel key={item.id} className="!p-3.5">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="k-mono text-[11px] font-bold text-[var(--k-cyan)]">{item.gate}</span>
                      <Chip tone={riskTone(item.risk)}>{item.risk} risk</Chip>
                      <Chip tone={statusTone(item.status)} dot>
                        {item.status}
                      </Chip>
                      {item.targetRef ? (
                        <span className="k-mono text-[11px] text-[var(--k-t3)]">#{item.targetRef}</span>
                      ) : null}
                    </div>
                    <div className="text-[14px] font-semibold text-[var(--k-t1)]">{item.title}</div>
                    <p className="k-fineprint">{item.summary}</p>
                    {item.executionResult ? (
                      <div className="flex items-start gap-1.5 rounded-lg border border-[var(--k-cyan)]/25 bg-[var(--k-cyan-soft)] px-2.5 py-1.5 text-[11.5px] text-[var(--k-t1)]">
                        <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-[var(--k-cyan)]" />
                        <span>{item.executionResult}</span>
                      </div>
                    ) : null}
                    {item.status === 'approved' && !localToken ? (
                      <div className="flex items-center gap-1.5 text-[11.5px] text-[var(--k-amber)]">
                        <AlertTriangle size={12} />
                        Approved on another tab/session — revoke and re-approve here to execute.
                      </div>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    {item.status === 'pending' ? (
                      <>
                        <Button
                          size="sm"
                          variant="primary"
                          className="!min-h-[40px] active:scale-[0.97]"
                          disabled={isBusy || snapshot.pauseAll}
                          onClick={() => void handleApprove(item.id)}
                        >
                          <ShieldCheck size={13} /> Approve ({item.gate})
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="!min-h-[40px] active:scale-[0.97]"
                          disabled={isBusy}
                          onClick={() => void handleReject(item.id)}
                        >
                          <XCircle size={13} /> Reject
                        </Button>
                      </>
                    ) : null}
                    {item.status === 'approved' ? (
                      <>
                        <Button
                          size="sm"
                          variant="primary"
                          className="!min-h-[40px] active:scale-[0.97]"
                          disabled={isBusy || snapshot.pauseAll || !localToken}
                          onClick={() => void handleExecute(item.id)}
                        >
                          <Zap size={13} /> Execute once
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="!min-h-[40px] active:scale-[0.97]"
                          disabled={isBusy}
                          onClick={() => void handleReject(item.id)}
                        >
                          Cancel
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              </Panel>
            );
          })
        )}
      </div>

      {snapshot && snapshot.audit.length > 0 ? (
        <Panel className="!p-3.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              setShowAudit((prev) => !prev);
            }}
            className="flex w-full items-center justify-between text-left text-[12.5px] font-semibold text-[var(--k-t2)] hover:text-[var(--k-t1)]"
          >
            <span>Hash-chained audit log ({snapshot.audit.length} recent events)</span>
            <span className="k-mono text-[11px] text-[var(--k-cyan)]">{showAudit ? 'Hide' : 'Show'}</span>
          </button>
          {showAudit ? (
            <div className="mt-3 space-y-1.5 border-t border-[var(--k-line)] pt-2.5">
              {snapshot.audit.slice(0, 12).map((entry) => (
                <div key={entry.seq} className="k-inset flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]">
                  <span className="flex items-center gap-2">
                    <span className="k-mono font-bold text-[var(--k-cyan)]">#{entry.seq}</span>
                    <span className="k-mono uppercase text-[var(--k-violet)]">{entry.action}</span>
                    <span className="text-[var(--k-t2)]">{entry.detail}</span>
                  </span>
                  <span className="k-mono text-[10px] text-[var(--k-t3)]">
                    {entry.hash.slice(0, 10)}…
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </Panel>
      ) : null}
    </div>
  );
};
