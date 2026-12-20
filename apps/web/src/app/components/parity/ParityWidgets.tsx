import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  HelpCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Button, Chip, Modal, Panel, SectionHead } from '../../ui';
import { cx } from '../../format';
import { formatIstDateTime, UI_COPY, useI18n } from '../../i18n';
import {
  PARITY_MODULES,
  ROLE_GUIDES,
  SEMANTIC_COLOUR_LEGEND,
  type ParityModuleMeta,
  type ParityStatus,
} from '../../parity-content';
import type { Tone } from '../../types';

export interface ParityFieldDef {
  key: string;
  label: string;
  placeholder?: string;
  type?: 'text' | 'date' | 'select' | 'textarea' | 'checkbox';
  options?: Array<{ value: string; label: string }>;
  required?: boolean;
  defaultValue?: string | boolean;
  sensitiveMaskForStaff?: boolean;
}

export const PARITY_STATUS_TONE: Record<ParityStatus, Tone> = {
  built: 'sage',
  partly_built: 'cyan',
  plan_gated: 'amber',
  uncertain_live: 'violet',
};

export const PARITY_STATUS_LABEL: Record<ParityStatus, string> = {
  built: 'Built',
  partly_built: 'Partly built',
  plan_gated: 'Plan-gated',
  uncertain_live: 'Uncertain live',
};

export async function parityFetch<T = unknown>(
  path: string,
  init?: RequestInit,
): Promise<{
  ok: boolean;
  data?: T;
  mode?: string;
  lastSyncedAt?: string;
  planGated?: boolean;
  uncertainLive?: boolean;
  message?: string;
  hint?: string;
  error?: { message?: string };
}> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  return res.json();
}

export const ExplainCard: React.FC<{ meta: ParityModuleMeta; defaultOpen?: boolean }> = ({
  meta,
  defaultOpen = false,
}) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-2xl border border-[var(--k-violet)]/25 bg-[var(--k-violet-soft)]/50">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2 text-[12.5px] font-semibold text-[var(--k-t1)]">
          <BookOpen size={14} className="shrink-0 text-[var(--k-violet)]" />
          <span>{t(UI_COPY.explainToggle)}</span>
          <Chip tone={PARITY_STATUS_TONE[meta.status]} dot>
            {PARITY_STATUS_LABEL[meta.status]}
          </Chip>
          {meta.verification === 'uncertain_live' ? (
            <Chip tone="amber">Uncertain live</Chip>
          ) : null}
        </span>
        {open ? <ChevronUp size={15} className="text-[var(--k-t3)]" /> : <ChevronDown size={15} className="text-[var(--k-t3)]" />}
      </button>

      {open ? (
        <div className="grid gap-3 border-t border-[var(--k-line)] px-4 py-3.5 sm:grid-cols-2">
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-panel-solid)] p-3">
            <div className="k-eyebrow">{t(UI_COPY.whatItIs)}</div>
            <p className="mt-1 text-[12px] leading-relaxed text-[var(--k-t2)]">{t(meta.whatItIs)}</p>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-panel-solid)] p-3">
            <div className="k-eyebrow">{t(UI_COPY.whyKarm)}</div>
            <p className="mt-1 text-[12px] leading-relaxed text-[var(--k-t2)]">{t(meta.whyKarm)}</p>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-panel-solid)] p-3">
            <div className="k-eyebrow">{t(UI_COPY.rulesLabel)}</div>
            <p className="mt-1 text-[12px] leading-relaxed text-[var(--k-t2)]">{t(meta.rules)}</p>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-panel-solid)] p-3">
            <div className="k-eyebrow">{t(UI_COPY.testsLabel)}</div>
            <p className="mt-1 text-[12px] leading-relaxed text-[var(--k-t2)]">{t(meta.tests)}</p>
            <div className="mt-2 k-caption">{meta.zohoApiNote}</div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export const ParityApprovalModal: React.FC<{
  open: boolean;
  title: string;
  summary: string;
  details?: Array<{ label: string; value: string }>;
  busy?: boolean;
  onCancel: () => void;
  onApprove: (reason: string) => Promise<void> | void;
}> = ({ open, title, summary, details = [], busy = false, onCancel, onApprove }) => {
  const { t } = useI18n();
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) setReason('');
  }, [open]);

  return (
    <Modal
      open={open}
      onClose={onCancel}
      eyebrow="Explicit Approval Required"
      title={title || t(UI_COPY.approvalTitle)}
      subtitle={t(UI_COPY.approvalHint)}
      width={480}
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-[var(--k-amber)]/35 bg-[var(--k-amber-soft)] px-3.5 py-3 text-[12.5px] leading-relaxed text-[var(--k-t1)]">
          <div className="flex items-start gap-2">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-[var(--k-amber)]" />
            <span>{summary}</span>
          </div>
        </div>

        {details.length > 0 ? (
          <div className="divide-y divide-[var(--k-line)] rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5">
            {details.map((row) => (
              <div key={row.label} className="flex items-start justify-between gap-4 py-2.5 text-[12px]">
                <span className="k-faint">{row.label}</span>
                <span className="text-right font-semibold text-[var(--k-t1)] break-all">{row.value || '—'}</span>
              </div>
            ))}
          </div>
        ) : null}

        <div>
          <label className="k-eyebrow mb-1.5 block">Note / Reason (logged in audit trail)</label>
          <input
            type="text"
            className="k-input w-full"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Optional note for CA / audit log…"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            {t(UI_COPY.cancelBtn)}
          </Button>
          <Button variant="primary" onClick={() => void onApprove(reason)} disabled={busy}>
            <ShieldCheck size={13} />
            {busy ? 'Saving…' : t(UI_COPY.approveBtn)}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export const SemanticColourLegend: React.FC = () => {
  const { t } = useI18n();
  return (
    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
      {SEMANTIC_COLOUR_LEGEND.map((item) => (
        <div key={item.tone} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
          <div className="flex items-center gap-2">
            <Chip tone={item.tone} dot>
              {t(item.label)}
            </Chip>
          </div>
          <p className="mt-2 text-[12px] font-medium text-[var(--k-t1)]">{t(item.meaning)}</p>
          <p className="mt-1 k-caption">{t(item.examples)}</p>
        </div>
      ))}
    </div>
  );
};

export const GenericParityCrudSection: React.FC<{
  title: string;
  subtitle?: string;
  collection: string;
  screenLabel: string;
  fields: ParityFieldDef[];
  actor: string;
  hideSensitive?: boolean;
  emptyText?: string;
  notify: (msg: string, tone?: 'success' | 'warning' | 'info') => void;
}> = ({
  title,
  subtitle,
  collection,
  screenLabel,
  fields,
  actor,
  hideSensitive = false,
  emptyText = 'No records yet. Add one below — every save asks for explicit approval.',
  notify,
}) => {
  const { t } = useI18n();
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [sourceTag, setSourceTag] = useState<string>('user_entered');
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<Record<string, string | boolean>>({});
  const [approval, setApproval] = useState<
    | null
    | { kind: 'create'; payload: Record<string, string | boolean> }
    | { kind: 'delete'; id: string; label: string }
  >(null);
  const [saving, setSaving] = useState(false);

  const resetDraft = useCallback(() => {
    const initial: Record<string, string | boolean> = {};
    for (const f of fields) {
      initial[f.key] = f.defaultValue ?? (f.type === 'checkbox' ? false : '');
    }
    setDraft(initial);
  }, [fields]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const json = await parityFetch<Array<Record<string, unknown>>>(`/api/v1/parity/${collection}`);
      if (json.ok && Array.isArray(json.data)) {
        setRows(json.data.filter((r) => !r.deleted));
        setLastSyncedAt(json.lastSyncedAt ?? new Date().toISOString());
        if (typeof (json as { source?: string }).source === 'string') {
          setSourceTag((json as { source?: string }).source ?? 'user_entered');
        }
      }
    } catch {
      notify(`Could not load ${title}.`, 'warning');
    } finally {
      setLoading(false);
    }
  }, [collection, notify, title]);

  useEffect(() => {
    resetDraft();
    void load();
  }, [load, resetDraft]);

  const handleConfirm = async (reason: string) => {
    if (!approval) return;
    setSaving(true);
    try {
      if (approval.kind === 'create') {
        const res = await parityFetch(`/api/v1/parity/${collection}`, {
          method: 'POST',
          body: JSON.stringify({
            confirmed: true,
            actor,
            screen: screenLabel,
            reason,
            record: approval.payload,
          }),
        });
        if (!res.ok) throw new Error(res.error?.message || 'Save failed');
        notify(`Saved to ${title} (logged in audit trail).`, 'success');
        setFormOpen(false);
        resetDraft();
      } else {
        const res = await parityFetch(`/api/v1/parity/${collection}/${encodeURIComponent(approval.id)}`, {
          method: 'DELETE',
          body: JSON.stringify({ confirmed: true, actor, screen: screenLabel, reason }),
        });
        if (!res.ok) throw new Error(res.error?.message || 'Delete failed');
        notify(`Removed record from ${title}.`, 'info');
      }
      setApproval(null);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed.', 'warning');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel className="p-4 sm:p-5">
      <SectionHead
        title={title}
        {...(subtitle !== undefined ? { subtitle } : {})}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone="neutral">
              {t(UI_COPY.sourcePrefix)}: {sourceTag.replace(/_/g, ' ')}
            </Chip>
            <Button size="sm" variant="ghost" onClick={() => void load()} disabled={loading}>
              <RefreshCw size={12} className={loading ? 'k-spin' : ''} />
            </Button>
            <Button size="sm" variant="primary" onClick={() => setFormOpen((v) => !v)}>
              <Plus size={12} /> {formOpen ? 'Close' : 'Add'}
            </Button>
          </div>
        }
      />

      <div className="mt-1.5 flex items-center gap-1.5 k-caption">
        <Clock size={11} />
        <span>
          {t(UI_COPY.lastSynced)}: {formatIstDateTime(lastSyncedAt)}
        </span>
      </div>

      {formOpen ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setApproval({ kind: 'create', payload: { ...draft } });
          }}
          className="mt-4 grid gap-3 rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5 sm:grid-cols-2"
        >
          {fields.map((f) => (
            <div key={f.key} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
              {f.type === 'checkbox' ? (
                <label className="flex cursor-pointer items-center gap-2 pt-2 text-[12px] text-[var(--k-t2)]">
                  <input
                    type="checkbox"
                    checked={Boolean(draft[f.key])}
                    onChange={(e) => setDraft((prev) => ({ ...prev, [f.key]: e.target.checked }))}
                    className="h-4 w-4 accent-[var(--k-cyan)]"
                  />
                  <span>{f.label}</span>
                </label>
              ) : (
                <>
                  <label className="mb-1 block text-[11.5px] font-semibold text-[var(--k-t2)]">{f.label}</label>
                  {f.type === 'select' ? (
                    <select
                      className="k-select w-full"
                      value={String(draft[f.key] ?? '')}
                      onChange={(e) => setDraft((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      required={f.required}
                    >
                      {(f.options ?? []).map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : f.type === 'textarea' ? (
                    <textarea
                      rows={2}
                      className="k-input w-full"
                      value={String(draft[f.key] ?? '')}
                      placeholder={f.placeholder}
                      required={f.required}
                      onChange={(e) => setDraft((prev) => ({ ...prev, [f.key]: e.target.value }))}
                    />
                  ) : (
                    <input
                      type={f.type ?? 'text'}
                      className="k-input w-full"
                      value={String(draft[f.key] ?? '')}
                      placeholder={f.placeholder}
                      required={f.required}
                      onChange={(e) => setDraft((prev) => ({ ...prev, [f.key]: e.target.value }))}
                    />
                  )}
                </>
              )}
            </div>
          ))}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button size="sm" variant="ghost" type="button" onClick={() => setFormOpen(false)}>
              {t(UI_COPY.cancelBtn)}
            </Button>
            <Button size="sm" variant="primary" type="submit">
              Review & approve
            </Button>
          </div>
        </form>
      ) : null}

      <div className="mt-4 overflow-x-auto">
        {rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--k-line)] px-4 py-6 text-center text-[12px] k-muted">
            {loading ? 'Loading records…' : emptyText}
          </div>
        ) : (
          <table className="w-full min-w-[520px] text-left text-[12px]">
            <thead>
              <tr className="border-b border-[var(--k-line)] text-[10.5px] uppercase tracking-[0.08em] text-[var(--k-t3)]">
                {fields.slice(0, 4).map((f) => (
                  <th key={f.key} className="pb-2 pr-3 font-semibold">
                    {f.label}
                  </th>
                ))}
                <th className="pb-2 pr-3 font-semibold">Source</th>
                <th className="pb-2 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--k-line)]">
              {rows.map((row, idx) => {
                const rid = String(row.id ?? row[`${collection.slice(0, -1)}_id`] ?? idx);
                const firstLabel = String(row[fields[0]?.key ?? 'id'] ?? rid);
                return (
                  <tr key={rid} className="hover:bg-[var(--k-inset)]/60">
                    {fields.slice(0, 4).map((f) => {
                      const raw = row[f.key];
                      const masked = hideSensitive && f.sensitiveMaskForStaff;
                      const display = masked
                        ? '•••• (restricted)'
                        : typeof raw === 'boolean'
                          ? raw ? 'Yes' : 'No'
                          : String(raw ?? '—');
                      return (
                        <td key={f.key} className={cx('py-2.5 pr-3 text-[var(--k-t1)]', masked && 'k-mono text-[var(--k-amber)]')}>
                          {display}
                        </td>
                      );
                    })}
                    <td className="py-2.5 pr-3">
                      <Chip tone={String(row.source) === 'zoho_books' ? 'cyan' : 'neutral'}>
                        {String(row.source ?? 'user_entered').replace(/_/g, ' ')}
                      </Chip>
                    </td>
                    <td className="py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Delete ${firstLabel}`}
                        onClick={() => setApproval({ kind: 'delete', id: rid, label: firstLabel })}
                      >
                        <Trash2 size={12} className="text-[var(--k-rose)]" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <ParityApprovalModal
        open={Boolean(approval)}
        title={approval?.kind === 'delete' ? 'Confirm record removal' : `Approve new ${title} record`}
        summary={
          approval?.kind === 'delete'
            ? `Remove "${approval.label}" from ${title}? This change is recorded in the audit trail.`
            : `Save this entry to ${title} inside the workspace parity store (zero silent writes to Zoho Books).`
        }
        details={
          approval?.kind === 'create'
            ? fields.slice(0, 5).map((f) => ({ label: f.label, value: String(approval.payload[f.key] ?? '—') }))
            : approval
              ? [{ label: 'Record', value: approval.label }]
              : []
        }
        busy={saving}
        onCancel={() => setApproval(null)}
        onApprove={handleConfirm}
      />
    </Panel>
  );
};

export const Briefing0800Panel: React.FC = () => {
  const [data, setData] = useState<{
    generatedAtIst: string;
    source: string;
    mode: string;
    data: {
      overdueReceivablesCount: number;
      billsDueThisWeekCount: number;
      msmeDeadlinesCount: number;
      expiringEwayCount: number;
      unreconciledBankCount: number;
      lowStockCount: number;
      overdueSample: Array<{ id: string; number: string; party: string; balanceText: string }>;
    };
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/parity/briefing-0800', { credentials: 'include' });
      const json = await res.json();
      if (json.ok) setData(json);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const d = data?.data;
  const tiles = [
    { label: 'Overdue receivables', count: d?.overdueReceivablesCount ?? 0, tone: (d?.overdueReceivablesCount ?? 0) > 0 ? 'rose' as Tone : 'sage' as Tone },
    { label: 'Bills due this week', count: d?.billsDueThisWeekCount ?? 0, tone: (d?.billsDueThisWeekCount ?? 0) > 0 ? 'amber' as Tone : 'sage' as Tone },
    { label: 'MSME 45-day alerts', count: d?.msmeDeadlinesCount ?? 0, tone: (d?.msmeDeadlinesCount ?? 0) > 0 ? 'amber' as Tone : 'sage' as Tone },
    { label: 'Open / expiring e-way bills', count: d?.expiringEwayCount ?? 0, tone: (d?.expiringEwayCount ?? 0) > 0 ? 'amber' as Tone : 'cyan' as Tone },
    { label: 'Unreconciled bank rows', count: d?.unreconciledBankCount ?? 0, tone: (d?.unreconciledBankCount ?? 0) > 0 ? 'violet' as Tone : 'sage' as Tone },
    { label: 'Low stock reorder alerts', count: d?.lowStockCount ?? 0, tone: (d?.lowStockCount ?? 0) > 0 ? 'rose' as Tone : 'sage' as Tone },
  ];

  return (
    <Panel className="p-5">
      <SectionHead
        eyebrow="08:00 IST Daily Morning Briefing"
        title="One calm operating snapshot."
        subtitle="Every count traces directly to Zoho Books (or practice/workspace records when live org is unconnected). Zero AI money calculations."
        action={
          <Button size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={12} className={loading ? 'k-spin' : ''} /> Refresh
          </Button>
        }
      />

      <div className="mt-2 flex flex-wrap items-center gap-2 k-caption">
        <Chip tone={data?.mode === 'live' ? 'cyan' : 'violet'} dot>
          {data?.mode === 'live' ? 'Zoho Live + Workspace' : 'Practice + Workspace'}
        </Chip>
        <span>Generated: {data?.generatedAtIst ?? '—'}</span>
      </div>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-[var(--k-t2)]">{tile.label}</span>
              <Chip tone={tile.tone} dot>
                {tile.count > 0 ? 'Watch' : 'Clear'}
              </Chip>
            </div>
            <div className="mt-2 k-num text-[24px] font-bold text-[var(--k-t1)]">{tile.count}</div>
          </div>
        ))}
      </div>

      {d?.overdueSample && d.overdueSample.length > 0 ? (
        <div className="mt-4 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
          <div className="k-eyebrow mb-2">Overdue invoice sample (verbatim from source)</div>
          <div className="space-y-1.5">
            {d.overdueSample.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between gap-2 text-[12px]">
                <span className="font-semibold text-[var(--k-t1)]">
                  {inv.number} · {inv.party}
                </span>
                <span className="k-num text-[var(--k-rose)]">₹{inv.balanceText}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </Panel>
  );
};

export const AcceptanceChecklistPanel: React.FC = () => {
  const { t } = useI18n();
  const [tests, setTests] = useState<Array<{ id: string; module: string; label: string; status: string; detail: string }>>([]);
  const [loading, setLoading] = useState(true);

  const runTests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/parity/acceptance-tests', { credentials: 'include' });
      const json = await res.json();
      if (json.ok && Array.isArray(json.data)) setTests(json.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void runTests();
  }, [runTests]);

  return (
    <div className="space-y-4">
      <Panel className="p-5">
        <SectionHead
          eyebrow="Acceptance Test Report"
          title="Automated parity checks."
          subtitle="Live Zoho India Free-plan endpoints are honestly marked UNCERTAIN until verified against your live organisation."
          action={
            <Button size="sm" variant="primary" onClick={() => void runTests()} disabled={loading}>
              <RefreshCw size={12} className={loading ? 'k-spin' : ''} /> Re-run tests
            </Button>
          }
        />
        <div className="mt-4 space-y-2">
          {tests.map((test) => (
            <div key={test.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="k-mono text-[11px] font-bold text-[var(--k-cyan)]">{test.id}</span>
                  <span className="text-[12.5px] font-semibold text-[var(--k-t1)]">{test.label}</span>
                </div>
                <div className="mt-0.5 k-caption">
                  {test.module} · {test.detail}
                </div>
              </div>
              <Chip
                tone={test.status === 'PASS' ? 'sage' : test.status === 'FAIL' ? 'rose' : 'amber'}
                dot
              >
                {test.status}
              </Chip>
            </div>
          ))}
        </div>
      </Panel>

      <Panel className="p-5">
        <SectionHead
          eyebrow="19-Module Checklist"
          title="Feature-by-feature delivery matrix."
          subtitle="Shows honestly what is built, partly built, plan-gated (Zoho Free India), or uncertain live."
        />
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-[12px]">
            <thead>
              <tr className="border-b border-[var(--k-line)] text-[10.5px] uppercase tracking-[0.08em] text-[var(--k-t3)]">
                <th className="pb-2 pr-3">#</th>
                <th className="pb-2 pr-3">Module</th>
                <th className="pb-2 pr-3">Status</th>
                <th className="pb-2 pr-3">Zoho Free Plan</th>
                <th className="pb-2">Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--k-line)]">
              {PARITY_MODULES.map((m) => (
                <tr key={m.key}>
                  <td className="py-2.5 pr-3 k-mono text-[var(--k-t3)]">M{m.number}</td>
                  <td className="py-2.5 pr-3 font-semibold text-[var(--k-t1)]">{t(m.shortTitle)}</td>
                  <td className="py-2.5 pr-3">
                    <Chip tone={PARITY_STATUS_TONE[m.status]} dot>
                      {PARITY_STATUS_LABEL[m.status]}
                    </Chip>
                  </td>
                  <td className="py-2.5 pr-3 k-caption">{t(m.planBadge)}</td>
                  <td className="py-2.5">
                    {m.verification === 'verified_practice' ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--k-positive)]">
                        <CheckCircle2 size={12} /> Verified practice
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--k-amber)]">
                        <HelpCircle size={12} /> Uncertain live
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
};

export const RoleGuidesPanel: React.FC = () => {
  const { t } = useI18n();
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {ROLE_GUIDES.map((guide) => (
        <Panel key={guide.audience} className="p-5">
          <div className="k-eyebrow">Quick Guide</div>
          <h3 className="mt-1 k-title text-[16px]">{t(guide.title)}</h3>
          <ol className="mt-3 space-y-2.5 text-[12px] leading-relaxed text-[var(--k-t2)]">
            {guide.steps.map((step, i) => (
              <li key={i} className="flex items-start gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                <span className="k-mono mt-0.5 font-bold text-[var(--k-cyan)]">0{i + 1}</span>
                <span>{t(step)}</span>
              </li>
            ))}
          </ol>
        </Panel>
      ))}
    </div>
  );
};
