import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Edit3,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { getFirebaseIdToken } from '../../../lib/firebase';
import { cx } from '../../format';
import { Button, Chip } from '../../ui';

export type PowerTab = 'records' | 'actions' | 'providers' | 'zoho';
type RecordKind = 'task' | 'goal' | 'note' | 'slash_command' | 'briefing_schedule';

interface WorkspaceRecord {
  id: string;
  kind: RecordKind;
  title: string;
  status: string;
  data: Record<string, unknown>;
  updatedAt: string;
  deletedAt: string | null;
}

export interface FluxActionItem {
  id: string;
  targetSystem: 'karm' | 'zoho';
  operation: 'create' | 'edit' | 'delete';
  resourceKind: string;
  resourceId: string | null;
  summary: string;
  status: 'preview' | 'executed' | 'undone' | 'cancelled';
  preview: Record<string, unknown>;
  createdAt: string;
}

interface ProviderDescriptor {
  id: string;
  priority: number;
  name: string;
  model: string;
  configured: boolean;
  keyCount: number;
  isTrialOnlyInProd?: boolean;
  mayTrainOnPrompts?: boolean;
}

interface ProviderHealthPayload {
  activeMode: '10' | '13';
  aiFreeOnly: boolean;
  allowTrialProviders: boolean;
  configuredTenCount: number;
  configuredThirteenCount: number;
  tenProviders: ProviderDescriptor[];
  thirteenProviders: ProviderDescriptor[];
  timeIst: string;
}

interface ZohoCheck {
  name: string;
  ok: boolean;
  detail: string;
}

interface AuditEntry {
  id: string;
  timeIst: string;
  deviceId: string;
  route: string;
  action: string;
  result: string;
  summary: string;
}

interface FluxPowerDrawerProps {
  open: boolean;
  initialTab?: PowerTab;
  onClose: () => void;
  onRecordsChanged?: () => void;
  notify?: (message: string, tone?: 'info' | 'warning' | 'success') => void;
}

async function workspaceHeaders(hasJson = false): Promise<Headers> {
  const token = await getFirebaseIdToken();
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (hasJson) headers.set('Content-Type', 'application/json');
  headers.set('X-Device-Id', 'pwa-web');
  return headers;
}

const KIND_LABELS: Record<RecordKind, string> = {
  task: 'Tasks',
  goal: 'Goals',
  note: 'Notes',
  slash_command: 'Commands',
  briefing_schedule: 'Briefings',
};

export const FluxPowerDrawer: React.FC<FluxPowerDrawerProps> = ({
  open,
  initialTab = 'records',
  onClose,
  onRecordsChanged,
  notify,
}) => {
  const [tab, setTab] = useState<PowerTab>(initialTab);
  const [recordKind, setRecordKind] = useState<RecordKind>('task');
  const [records, setRecords] = useState<WorkspaceRecord[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [newDetail, setNewDetail] = useState('');
  const [newTimeIst, setNewTimeIst] = useState('09:00');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [actions, setActions] = useState<FluxActionItem[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [providers, setProviders] = useState<ProviderHealthPayload | null>(null);
  const [poolView, setPoolView] = useState<'13' | '10'>('13');
  const [dryRunResult, setDryRunResult] = useState<string | null>(null);

  const [zohoChecks, setZohoChecks] = useState<ZohoCheck[]>([]);
  const [zohoMode, setZohoMode] = useState<string>('practice');
  const [zohoCheckedAt, setZohoCheckedAt] = useState<string>('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  const loadRecords = useCallback(async (kind: RecordKind) => {
    const headers = await workspaceHeaders(false);
    const res = await fetch(`/api/flux-workspace/records/${kind}?includeDeleted=true`, { headers });
    if (res.ok) {
      const json = (await res.json()) as { records?: WorkspaceRecord[] };
      setRecords(json.records ?? []);
    }
  }, []);

  const loadActionsAndAudit = useCallback(async () => {
    const headers = await workspaceHeaders(false);
    const [aRes, uRes] = await Promise.all([
      fetch('/api/flux-workspace/actions', { headers }),
      fetch('/api/flux-workspace/audit?limit=25', { headers }),
    ]);
    if (aRes.ok) {
      const json = (await aRes.json()) as { actions?: FluxActionItem[] };
      setActions(json.actions ?? []);
    }
    if (uRes.ok) {
      const json = (await uRes.json()) as { entries?: AuditEntry[] };
      setAuditEntries(json.entries ?? []);
    }
  }, []);

  const loadProviders = useCallback(async () => {
    const headers = await workspaceHeaders(false);
    const res = await fetch('/api/flux-workspace/providers/health', { headers });
    if (res.ok) {
      const json = (await res.json()) as ProviderHealthPayload;
      setProviders(json);
      setPoolView(json.activeMode);
    }
  }, []);

  const loadZoho = useCallback(async () => {
    const headers = await workspaceHeaders(false);
    const res = await fetch('/api/flux-workspace/zoho/acceptance', { headers });
    if (res.ok) {
      const json = (await res.json()) as { mode?: string; checkedAtIst?: string; checks?: ZohoCheck[] };
      setZohoMode(json.mode ?? 'practice');
      setZohoCheckedAt(json.checkedAtIst ?? '');
      setZohoChecks(json.checks ?? []);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    if (tab === 'records') void loadRecords(recordKind);
    if (tab === 'actions') void loadActionsAndAudit();
    if (tab === 'providers') void loadProviders();
    if (tab === 'zoho') void loadZoho();
  }, [open, tab, recordKind, loadRecords, loadActionsAndAudit, loadProviders, loadZoho]);

  if (!open) return null;

  const createRecord = async () => {
    const title = newTitle.trim();
    if (title.length < 2) return;
    setBusy(true);
    try {
      const headers = await workspaceHeaders(true);
      const data: Record<string, unknown> = {};
      if (recordKind === 'slash_command') {
        data.command = title.startsWith('/') ? title.split(/\s+/)[0]!.toLowerCase() : `/${title.toLowerCase().replace(/\s+/g, '-')}`;
        data.prompt = newDetail.trim() || title;
        data.language = 'auto';
      } else if (recordKind === 'briefing_schedule') {
        data.timeIst = newTimeIst;
        data.prompt = newDetail.trim() || 'Daily priority briefing';
      } else if (newDetail.trim()) {
        data.detail = newDetail.trim();
      }
      const res = await fetch(`/api/flux-workspace/records/${recordKind}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title, data }),
      });
      if (res.ok) {
        setNewTitle('');
        setNewDetail('');
        await loadRecords(recordKind);
        onRecordsChanged?.();
        notify?.(`${KIND_LABELS[recordKind].slice(0, -1)} saved.`, 'success');
      }
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async (id: string) => {
    const title = editingTitle.trim();
    if (title.length < 2) return;
    setBusy(true);
    try {
      const headers = await workspaceHeaders(true);
      const res = await fetch(`/api/flux-workspace/records/${recordKind}/${id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ title }),
      });
      if (res.ok) {
        setEditingId(null);
        await loadRecords(recordKind);
        onRecordsChanged?.();
        notify?.('Updated.', 'success');
      }
    } finally {
      setBusy(false);
    }
  };

  const deleteRecord = async (id: string) => {
    setBusy(true);
    try {
      const headers = await workspaceHeaders(false);
      const res = await fetch(`/api/flux-workspace/records/${recordKind}/${id}`, {
        method: 'DELETE',
        headers,
      });
      if (res.ok) {
        setConfirmDeleteId(null);
        await loadRecords(recordKind);
        onRecordsChanged?.();
        notify?.('Deleted. You can restore it anytime.', 'info');
      }
    } finally {
      setBusy(false);
    }
  };

  const restoreRecord = async (id: string) => {
    setBusy(true);
    try {
      const headers = await workspaceHeaders(false);
      const res = await fetch(`/api/flux-workspace/records/${recordKind}/${id}/restore`, {
        method: 'POST',
        headers,
      });
      if (res.ok) {
        await loadRecords(recordKind);
        onRecordsChanged?.();
        notify?.('Restored.', 'success');
      }
    } finally {
      setBusy(false);
    }
  };

  const undoAction = async (id: string) => {
    setBusy(true);
    try {
      const headers = await workspaceHeaders(false);
      const res = await fetch(`/api/flux-workspace/actions/${id}/undo`, {
        method: 'POST',
        headers,
      });
      if (res.ok) {
        await loadActionsAndAudit();
        onRecordsChanged?.();
        notify?.('Action undone.', 'success');
      }
    } finally {
      setBusy(false);
    }
  };

  const runDryRun = async () => {
    setBusy(true);
    try {
      const headers = await workspaceHeaders(true);
      const res = await fetch('/api/flux-workspace/providers/dry-run', {
        method: 'POST',
        headers,
        body: JSON.stringify({ taskType: 'chat', simulate429Count: 1 }),
      });
      if (res.ok) {
        const json = (await res.json()) as { result?: unknown };
        setDryRunResult(JSON.stringify(json.result, null, 2));
      }
    } finally {
      setBusy(false);
    }
  };

  const runZohoAcceptance = async () => {
    setBusy(true);
    try {
      const headers = await workspaceHeaders(false);
      const res = await fetch('/api/flux-workspace/zoho/acceptance/run', {
        method: 'POST',
        headers,
      });
      const json = (await res.json()) as { mode?: string; checkedAtIst?: string; checks?: ZohoCheck[]; ok?: boolean };
      setZohoMode(json.mode ?? 'practice');
      setZohoCheckedAt(json.checkedAtIst ?? '');
      setZohoChecks(json.checks ?? []);
      notify?.(json.ok ? 'Zoho sandbox checks passed.' : 'Some Zoho checks need attention.', json.ok ? 'success' : 'warning');
    } finally {
      setBusy(false);
    }
  };

  const displayedProviders = providers
    ? poolView === '10'
      ? providers.tenProviders
      : providers.thirteenProviders
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-black/60 backdrop-blur-sm sm:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-label="Flux Power Console"
    >
      <div className="flex h-[88dvh] w-full flex-col border-t border-[var(--k-line)] bg-[var(--k-bg)] shadow-2xl sm:h-full sm:max-w-xl sm:border-l sm:border-t-0">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--k-line)] px-4 py-3">
          <div>
            <div className="text-[14px] font-semibold text-[var(--k-t1)]">Flux Power Console</div>
            <div className="text-[11px] text-[var(--k-t3)]">CRUD records · Undo &amp; IST audit · AI health · Zoho sandbox</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close console"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[var(--k-line)] text-[var(--k-t2)] hover:text-[var(--k-t1)]"
          >
            <X size={16} />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-4 gap-1 border-b border-[var(--k-line)] bg-[var(--k-inset)]/60 p-1.5">
          {([
            ['records', 'Records', Plus],
            ['actions', 'Audit', ShieldCheck],
            ['providers', 'AI Health', Activity],
            ['zoho', 'Zoho', CheckCircle2],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cx(
                'flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-[11.5px] font-medium transition-colors',
                tab === id
                  ? 'bg-[var(--k-cyan-soft)] text-[var(--k-cyan)] border border-[var(--k-cyan)]/35'
                  : 'text-[var(--k-t3)] hover:text-[var(--k-t1)] border border-transparent',
              )}
            >
              <Icon size={13} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {tab === 'records' ? (
            <>
              <div className="flex flex-wrap gap-1.5">
                {(['task', 'goal', 'note', 'slash_command', 'briefing_schedule'] as RecordKind[]).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setRecordKind(kind)}
                    className={cx(
                      'min-h-[38px] rounded-lg border px-2.5 text-[11.5px] font-medium',
                      recordKind === kind
                        ? 'border-[var(--k-cyan)]/45 bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                        : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t3)]',
                    )}
                  >
                    {KIND_LABELS[kind]}
                  </button>
                ))}
              </div>

              <div className="space-y-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)]/50 p-3">
                <input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={
                    recordKind === 'slash_command'
                      ? 'Command name (e.g. /steelquote)'
                      : recordKind === 'briefing_schedule'
                        ? 'Briefing title (e.g. Morning Ops)'
                        : `New ${KIND_LABELS[recordKind].slice(0, -1).toLowerCase()} title…`
                  }
                  className="min-h-[44px] w-full rounded-lg border border-[var(--k-line)] bg-[var(--k-bg)] px-3 text-[16px] text-[var(--k-t1)] sm:text-[13px]"
                />
                {recordKind === 'briefing_schedule' ? (
                  <div className="flex items-center gap-2">
                    <Clock size={14} className="text-[var(--k-t3)]" />
                    <input
                      type="time"
                      value={newTimeIst}
                      onChange={(e) => setNewTimeIst(e.target.value)}
                      className="min-h-[44px] rounded-lg border border-[var(--k-line)] bg-[var(--k-bg)] px-3 text-[13px] text-[var(--k-t1)]"
                    />
                    <span className="text-[11px] text-[var(--k-t3)]">IST daily</span>
                  </div>
                ) : null}
                <input
                  value={newDetail}
                  onChange={(e) => setNewDetail(e.target.value)}
                  placeholder={
                    recordKind === 'slash_command'
                      ? 'Prompt template to run…'
                      : 'Details / notes (optional)'
                  }
                  className="min-h-[44px] w-full rounded-lg border border-[var(--k-line)] bg-[var(--k-bg)] px-3 text-[16px] text-[var(--k-t1)] sm:text-[13px]"
                />
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={busy || newTitle.trim().length < 2}
                  onClick={() => void createRecord()}
                >
                  <Plus size={14} />
                  Add {KIND_LABELS[recordKind].slice(0, -1)}
                </Button>
              </div>

              <div className="space-y-2">
                {records.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[var(--k-line)] p-4 text-center text-[12px] text-[var(--k-t3)]">
                    No {KIND_LABELS[recordKind].toLowerCase()} saved yet.
                  </div>
                ) : (
                  records.map((rec) => (
                    <div
                      key={rec.id}
                      className={cx(
                        'rounded-lg border p-3',
                        rec.deletedAt
                          ? 'border-[var(--k-line)]/50 bg-[var(--k-inset)]/30 opacity-65'
                          : 'border-[var(--k-line)] bg-[var(--k-inset)]/60',
                      )}
                    >
                      {editingId === rec.id ? (
                        <div className="flex gap-2">
                          <input
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            className="min-h-[40px] flex-1 rounded-md border border-[var(--k-line)] bg-[var(--k-bg)] px-2 text-[13px] text-[var(--k-t1)]"
                          />
                          <Button size="sm" variant="primary" onClick={() => void saveEdit(rec.id)}>Save</Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>Cancel</Button>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-medium text-[var(--k-t1)]">{rec.title}</div>
                            <div className="k-mono mt-0.5 text-[10.5px] text-[var(--k-t3)]">
                              {rec.deletedAt ? 'Deleted · recoverable' : rec.status}
                              {rec.data.timeIst ? ` · ${String(rec.data.timeIst)} IST` : ''}
                              {rec.data.command ? ` · ${String(rec.data.command)}` : ''}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {rec.deletedAt ? (
                              <Button size="sm" variant="ghost" onClick={() => void restoreRecord(rec.id)}>
                                <RotateCcw size={13} /> Restore
                              </Button>
                            ) : confirmDeleteId === rec.id ? (
                              <>
                                <Button size="sm" variant="primary" onClick={() => void deleteRecord(rec.id)}>Confirm</Button>
                                <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteId(null)}>No</Button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  aria-label="Edit record"
                                  onClick={() => {
                                    setEditingId(rec.id);
                                    setEditingTitle(rec.title);
                                  }}
                                  className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-md text-[var(--k-t3)] hover:text-[var(--k-t1)]"
                                >
                                  <Edit3 size={13} />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Delete record"
                                  onClick={() => setConfirmDeleteId(rec.id)}
                                  className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-md text-[var(--k-t3)] hover:text-rose-400"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          ) : null}

          {tab === 'actions' ? (
            <div className="space-y-4">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[var(--k-t1)]">Flux Action History</span>
                  <Button size="sm" variant="ghost" onClick={() => void loadActionsAndAudit()}>
                    <RefreshCw size={12} /> Refresh
                  </Button>
                </div>
                <div className="space-y-2">
                  {actions.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[var(--k-line)] p-3 text-[12px] text-[var(--k-t3)]">
                      No previewed or executed actions yet. Use /task, /goal, or /note in chat.
                    </div>
                  ) : (
                    actions.map((a) => (
                      <div key={a.id} className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)]/60 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Chip tone={a.status === 'executed' ? 'cyan' : a.status === 'undone' ? 'amber' : 'neutral'}>
                                {a.status}
                              </Chip>
                              <span className="k-mono text-[10.5px] text-[var(--k-t3)]">
                                {a.targetSystem.toUpperCase()} · {a.operation}
                              </span>
                            </div>
                            <div className="mt-1 text-[12.5px] text-[var(--k-t1)]">{a.summary}</div>
                          </div>
                          {a.status === 'executed' && a.targetSystem === 'karm' ? (
                            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void undoAction(a.id)}>
                              <RotateCcw size={12} /> Undo
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <div className="mb-2 text-[12px] font-semibold text-[var(--k-t1)]">IST Security &amp; Audit Log</div>
                <div className="space-y-1.5">
                  {auditEntries.length === 0 ? (
                    <div className="text-[12px] text-[var(--k-t3)]">No audit events recorded yet.</div>
                  ) : (
                    auditEntries.map((e) => (
                      <div key={e.id} className="rounded-md border border-[var(--k-line)]/70 bg-[var(--k-inset)]/40 px-2.5 py-2">
                        <div className="k-mono flex items-center justify-between text-[10px] text-[var(--k-t3)]">
                          <span>{e.timeIst}</span>
                          <span>{e.deviceId} · {e.result}</span>
                        </div>
                        <div className="mt-0.5 text-[11.5px] text-[var(--k-t1)]">{e.summary}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {tab === 'providers' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant={poolView === '13' ? 'primary' : 'ghost'} onClick={() => setPoolView('13')}>
                    13-Provider ({providers?.configuredThirteenCount ?? 0})
                  </Button>
                  <Button size="sm" variant={poolView === '10' ? 'primary' : 'ghost'} onClick={() => setPoolView('10')}>
                    10-Provider ({providers?.configuredTenCount ?? 0})
                  </Button>
                </div>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void runDryRun()}>
                  <Terminal size={12} /> Dry-run 429
                </Button>
              </div>
              {providers ? (
                <div className="flex flex-wrap gap-2 text-[11px]">
                  <Chip tone={providers.aiFreeOnly ? 'cyan' : 'amber'}>
                    {providers.aiFreeOnly ? '$0 Free-Only' : 'Paid Enabled'}
                  </Chip>
                  <Chip tone={providers.allowTrialProviders ? 'amber' : 'neutral'}>
                    {providers.allowTrialProviders ? 'Trial Allowed' : 'Trial Blocked'}
                  </Chip>
                  <Chip tone="violet">Active Mode: {providers.activeMode}</Chip>
                </div>
              ) : null}
              <div className="space-y-1.5">
                {displayedProviders.map((p) => (
                  <div key={p.id} className="flex items-center justify-between rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)]/50 px-3 py-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[12.5px] font-medium text-[var(--k-t1)]">
                        <span className="k-mono text-[10.5px] text-[var(--k-t4)]">#{p.priority}</span>
                        <span>{p.name}</span>
                      </div>
                      <div className="k-mono truncate text-[10.5px] text-[var(--k-t3)]">
                        {p.model} · {p.keyCount} key(s)
                        {p.isTrialOnlyInProd ? ' · trial-only' : ''}
                        {p.mayTrainOnPrompts ? ' · PII-filtered' : ''}
                      </div>
                    </div>
                    <Chip tone={p.configured ? 'cyan' : 'neutral'}>
                      {p.configured ? 'Ready' : 'Unset'}
                    </Chip>
                  </div>
                ))}
              </div>
              {dryRunResult ? (
                <pre className="k-mono max-h-48 overflow-auto rounded-lg border border-[var(--k-line)] bg-black/30 p-3 text-[10.5px] text-[var(--k-t2)]">
                  {dryRunResult}
                </pre>
              ) : null}
            </div>
          ) : null}

          {tab === 'zoho' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[13px] font-semibold text-[var(--k-t1)]">Zoho Books Sandbox Acceptance</div>
                  <div className="text-[11px] text-[var(--k-t3)]">
                    Mode: {zohoMode.toUpperCase()} {zohoCheckedAt ? `· ${zohoCheckedAt}` : ''}
                  </div>
                </div>
                <Button size="sm" variant="primary" disabled={busy} onClick={() => void runZohoAcceptance()}>
                  <RefreshCw size={12} className={busy ? 'animate-spin' : ''} />
                  Run Checks
                </Button>
              </div>
              <div className="space-y-2">
                {zohoChecks.map((c) => (
                  <div key={c.name} className="flex items-start gap-2.5 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)]/50 p-3">
                    {c.ok ? (
                      <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[var(--k-cyan)]" />
                    ) : (
                      <XCircle size={15} className="mt-0.5 shrink-0 text-amber-400" />
                    )}
                    <div>
                      <div className="k-mono text-[11.5px] font-medium text-[var(--k-t1)]">{c.name}</div>
                      <div className="text-[11.5px] text-[var(--k-t3)]">{c.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
