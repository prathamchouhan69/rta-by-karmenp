import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { getFirebaseIdToken } from '../../../lib/firebase';
import { Button, Chip, Panel, SectionHead } from '../../ui';

type NotifyFn = (message: string, tone?: 'info' | 'warning' | 'success') => void;

interface LaunchControlsPanelProps {
  notify: NotifyFn;
}

interface ApprovalRow {
  id: number;
  actionType: string;
  resourceType: string;
  resourceId: string;
  previewSummary: string;
  requesterEmail: string;
  requiredApproverRole: string;
  status: string;
  createdAt: string;
}

interface MemberRow {
  id: number;
  email: string;
  displayName: string;
  role: string;
  status: string;
  canViewBankBalances: boolean;
  approvedBy?: string | null;
}

interface AssignmentRow {
  domain: string;
  externalId: string;
  assignedEmail: string | null;
  updatedBy: string;
  updatedAt: string;
}

interface FileRow {
  id: number;
  fileName: string;
  mimeType: string;
  sizeBytes: string;
  linkedRecordType: string;
  linkedRecordId: string;
  uploadStatus: string;
  orphanWarning?: string | null;
  uploadedByEmail: string;
}

interface AuditRow {
  id: number;
  actor: string;
  role: string;
  category: string;
  action: string;
  detail: string;
  createdAt: string;
}

interface QuotaResponse {
  error?: string;
  postgres?: {
    status?: string;
    usagePct?: number;
    usedBytes?: number;
    limitBytes?: number;
    ownerAlert?: string | null;
    computeQuota?: { note?: string };
  };
  drive?: {
    status?: string;
    usagePct?: number | null;
    ownerAlert?: string | null;
  };
}

interface BackupStatusResponse {
  objectName?: string;
  encryptionKeyConfigured?: boolean;
  driveConfigured?: boolean;
  singlePointOfFailureNotice?: string;
  status?: {
    ownerWarningActive?: boolean;
    ownerWarningMessage?: string | null;
  } | null;
}

interface AiPolicyResponse {
  freeOnlyMode?: boolean;
  promptRedactionActive?: boolean;
  keyRotationAllowed?: boolean;
  freeQuotaGuaranteeNote?: string;
}

interface ApiActionResponse {
  ok?: boolean;
  error?: string;
  ownerWarning?: string;
  message?: string;
  requiresOwnerApproval?: boolean;
  items?: ApprovalRow[];
  members?: MemberRow[];
  assignments?: AssignmentRow[];
  logs?: AuditRow[];
}

interface FilesListResponse {
  items?: FileRow[];
}

async function launchFetch<T>(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: T }> {
  const token = await getFirebaseIdToken();
  const headers = new Headers(init?.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init?.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const res = await fetch(path, { ...init, headers });
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

export const LaunchControlsPanel: React.FC<LaunchControlsPanelProps> = ({ notify }) => {
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [quota, setQuota] = useState<QuotaResponse | null>(null);
  const [backup, setBackup] = useState<BackupStatusResponse | null>(null);
  const [aiPolicy, setAiPolicy] = useState<AiPolicyResponse | null>(null);
  const [approvals, setApprovals] = useState<ApprovalRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [files, setFiles] = useState<FileRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [assignDomain, setAssignDomain] = useState('invoice');
  const [assignExternalId, setAssignExternalId] = useState('');
  const [assignEmail, setAssignEmail] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setAuthError(null);
    try {
      const [qRes, bRes, aiRes, apRes, mRes, asRes, fRes, auRes] = await Promise.all([
        launchFetch<QuotaResponse>('/api/launch/storage/quota'),
        launchFetch<BackupStatusResponse>('/api/launch/backups/status'),
        launchFetch<AiPolicyResponse>('/api/launch/ai/policy'),
        launchFetch<ApiActionResponse>('/api/launch/approvals'),
        launchFetch<ApiActionResponse>('/api/launch/members'),
        launchFetch<ApiActionResponse>('/api/launch/records/assignments'),
        launchFetch<FilesListResponse>('/api/launch/files'),
        launchFetch<ApiActionResponse>('/api/launch/audit'),
      ]);

      if (apRes.status === 401 || apRes.status === 403) {
        setAuthError(apRes.data.error || 'Sign in with an approved Google account to access Launch Controls.');
        return;
      }

      if (qRes.ok) setQuota(qRes.data);
      if (bRes.ok) setBackup(bRes.data);
      if (aiRes.ok) setAiPolicy(aiRes.data);
      if (apRes.ok && Array.isArray(apRes.data.items)) setApprovals(apRes.data.items);
      if (mRes.ok && Array.isArray(mRes.data.members)) setMembers(mRes.data.members);
      if (asRes.ok && Array.isArray(asRes.data.assignments)) setAssignments(asRes.data.assignments);
      if (fRes.ok && Array.isArray(fRes.data.items)) setFiles(fRes.data.items);
      if (auRes.ok && Array.isArray(auRes.data.logs)) setAuditLogs(auRes.data.logs);
    } catch {
      setAuthError('Could not reach /api/launch endpoints. Check your connection.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleApprovalDecision = async (id: number, decision: 'approve' | 'reject') => {
    setBusyId(`ap-${id}`);
    try {
      const body = decision === 'reject' ? JSON.stringify({ reason: 'Rejected in Launch Controls.' }) : undefined;
      const res = await launchFetch<ApiActionResponse>(`/api/launch/approvals/${id}/${decision}`, {
        method: 'POST',
        ...(body ? { body } : {}),
      });
      if (!res.ok) {
        notify(res.data.error || 'Approval action denied.', 'warning');
        return;
      }
      notify(`Request #${id} ${decision === 'approve' ? 'approved' : 'rejected'}.`, 'success');
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveMember = async (id: number) => {
    setBusyId(`mem-${id}`);
    try {
      const res = await launchFetch<ApiActionResponse>(`/api/launch/members/${id}/approve`, { method: 'POST' });
      if (!res.ok) {
        notify(res.data.error || 'Member approval failed.', 'warning');
        return;
      }
      notify('Member approved.', 'success');
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleBankAccess = async (member: MemberRow) => {
    setBusyId(`bank-${member.id}`);
    try {
      const res = await launchFetch<ApiActionResponse>(`/api/launch/members/${member.id}/bank-access`, {
        method: 'POST',
        body: JSON.stringify({ allowed: !member.canViewBankBalances }),
      });
      if (!res.ok) {
        notify(res.data.error || 'Could not update bank balance permission.', 'warning');
        return;
      }
      notify(`Bank access ${!member.canViewBankBalances ? 'granted' : 'revoked'} for ${member.email}.`, 'success');
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignExternalId.trim()) return;
    setBusyId('assign');
    try {
      const res = await launchFetch<ApiActionResponse>('/api/launch/records/assign', {
        method: 'POST',
        body: JSON.stringify({
          domain: assignDomain,
          externalId: assignExternalId.trim(),
          assignedEmail: assignEmail.trim() || null,
        }),
      });
      if (!res.ok) {
        notify(res.data.error || 'Could not assign record.', 'warning');
        return;
      }
      notify(`Assigned ${assignDomain}:${assignExternalId.trim()} in KARM.`, 'success');
      setAssignExternalId('');
      setAssignEmail('');
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadFile = async (file: FileRow) => {
    setBusyId(`dl-${file.id}`);
    try {
      const token = await getFirebaseIdToken();
      const res = await fetch(`/api/launch/files/${file.id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as { error?: string };
        notify(err.error || 'Download denied.', 'warning');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify(`Downloaded ${file.fileName}.`, 'success');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteFile = async (file: FileRow) => {
    setBusyId(`del-${file.id}`);
    try {
      const res = await launchFetch<ApiActionResponse>(`/api/launch/files/${file.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirmed: true }),
      });
      if (!res.ok) {
        notify(res.data.error || 'Delete denied.', 'warning');
        return;
      }
      notify(res.data.message || `Deleted ${file.fileName}.`, res.data.requiresOwnerApproval ? 'info' : 'success');
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleRunBackup = async () => {
    setBusyId('backup');
    try {
      const res = await launchFetch<ApiActionResponse>('/api/launch/backups/trigger', { method: 'POST' });
      if (!res.ok) {
        notify(res.data.error || res.data.ownerWarning || 'Backup failed.', 'warning');
        return;
      }
      notify('Verified encrypted single-latest backup completed.', 'success');
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="k-eyebrow">Live Launch Operations</div>
          <h3 className="text-base font-semibold text-[var(--k-t1)]">
            Approvals, RBAC, Drive Files, Backups & Quota Guards
          </h3>
        </div>
        <Button onClick={() => void loadAll()} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'k-spin' : ''} /> Refresh
        </Button>
      </div>

      {authError ? (
        <Panel className="p-4 border border-[var(--k-line)]">
          <div className="flex items-start gap-2.5 text-sm text-[var(--k-t2)]">
            <ShieldAlert size={16} className="mt-0.5 shrink-0 text-amber-500" />
            <span>{authError}</span>
          </div>
        </Panel>
      ) : null}

      {backup?.status?.ownerWarningActive ? (
        <Panel className="p-4 border border-rose-500/40 bg-rose-500/10">
          <div className="flex items-start gap-2.5 text-sm text-rose-200">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-rose-400" />
            <div>
              <div className="font-semibold">Backup Failure Warning</div>
              <div className="text-xs opacity-90">{backup.status.ownerWarningMessage}</div>
            </div>
          </div>
        </Panel>
      ) : null}

      {quota ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Panel className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold text-[var(--k-t1)]">
                <Database size={14} /> Neon PostgreSQL Storage
              </span>
              <Chip tone={quota.postgres?.status === 'ok' ? 'sage' : quota.postgres?.status === 'warning' ? 'amber' : 'neutral'}>
                {quota.postgres?.status ?? 'unconfigured'}
              </Chip>
            </div>
            <div className="text-xs text-[var(--k-t2)]">
              {typeof quota.postgres?.usagePct === 'number'
                ? `${quota.postgres.usagePct}% used (${Math.round((quota.postgres.usedBytes ?? 0) / (1024 * 1024))} MB / ${Math.round((quota.postgres.limitBytes ?? 0) / (1024 * 1024))} MB)`
                : quota.postgres?.ownerAlert || 'Configure DATABASE_URL to measure storage.'}
            </div>
            <div className="text-[11px] text-[var(--k-t3)]">
              {quota.postgres?.computeQuota?.note}
            </div>
          </Panel>

          <Panel className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold text-[var(--k-t1)]">
                <HardDrive size={14} /> Google Workspace Drive Quota
              </span>
              <Chip tone={quota.drive?.status === 'ok' ? 'sage' : quota.drive?.status === 'paused_quota_80pct' ? 'rose' : 'amber'}>
                {quota.drive?.status ?? 'unknown'}
              </Chip>
            </div>
            <div className="text-xs text-[var(--k-t2)]">
              {typeof quota.drive?.usagePct === 'number'
                ? `${quota.drive.usagePct}% used (uploads pause at 80%)`
                : quota.drive?.ownerAlert || 'Connect Google Drive OAuth to measure quota.'}
            </div>
          </Panel>
        </div>
      ) : null}

      <Panel className="p-4 space-y-3">
        <SectionHead
          eyebrow="Approvals"
          title="In-App Approval Queue"
          subtitle={`${approvals.filter((a) => a.status === 'pending').length} pending`}
        />
        {approvals.length === 0 ? (
          <div className="text-xs text-[var(--k-t3)]">No durable approval requests queued.</div>
        ) : (
          <div className="space-y-2">
            {approvals.map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--k-line)] p-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-[var(--k-t1)]">
                    #{row.id} · {row.actionType} ({row.resourceType}:{row.resourceId})
                  </div>
                  <div className="text-[11px] text-[var(--k-t2)]">{row.previewSummary}</div>
                  <div className="text-[10px] text-[var(--k-t3)]">
                    By {row.requesterEmail} · Requires {row.requiredApproverRole} · Status: {row.status}
                  </div>
                </div>
                {row.status === 'pending' ? (
                  <div className="flex gap-2">
                    <Button disabled={busyId === `ap-${row.id}`} onClick={() => void handleApprovalDecision(row.id, 'approve')}>
                      <CheckCircle2 size={13} /> Approve
                    </Button>
                    <Button disabled={busyId === `ap-${row.id}`} onClick={() => void handleApprovalDecision(row.id, 'reject')}>
                      Reject
                    </Button>
                  </div>
                ) : (
                  <Chip tone={row.status === 'approved' ? 'sage' : 'neutral'}>{row.status}</Chip>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel className="p-4 space-y-3">
        <SectionHead eyebrow="RBAC" title="Team Members & Bank Balance Grants" subtitle={`${members.length} members`} />
        {members.length === 0 ? (
          <div className="text-xs text-[var(--k-t3)]">No persisted members returned yet (Owner/Manager only, requires migrated Neon DB).</div>
        ) : (
          <div className="space-y-2">
            {members.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--k-line)] p-3">
                <div>
                  <div className="text-xs font-semibold text-[var(--k-t1)]">{m.displayName} ({m.email})</div>
                  <div className="text-[11px] text-[var(--k-t3)]">
                    Role: {m.role} · Status: {m.status} · Bank balances: {m.canViewBankBalances ? 'Allowed' : 'Hidden'}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {m.status !== 'active' ? (
                    <Button disabled={busyId === `mem-${m.id}`} onClick={() => void handleApproveMember(m.id)}>
                      <UserCheck size={13} /> Approve
                    </Button>
                  ) : null}
                  {m.role === 'staff' ? (
                    <Button disabled={busyId === `bank-${m.id}`} onClick={() => void handleToggleBankAccess(m)}>
                      {m.canViewBankBalances ? 'Revoke bank access' : 'Grant bank access'}
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel className="p-4 space-y-3">
        <SectionHead eyebrow="Assignments" title="KARM Record Assignments (Overrides Zoho)" subtitle={`${assignments.length} tracked`} />
        <form onSubmit={(e) => void handleAssignRecord(e)} className="grid gap-2 md:grid-cols-[140px_1fr_1fr_auto]">
          <select
            value={assignDomain}
            onChange={(e) => setAssignDomain(e.target.value)}
            className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-2 text-xs text-[var(--k-t1)]"
          >
            <option value="invoice">invoice</option>
            <option value="bill">bill</option>
            <option value="customer">customer</option>
            <option value="vendor">vendor</option>
            <option value="estimate">estimate</option>
            <option value="project">project</option>
          </select>
          <input
            value={assignExternalId}
            onChange={(e) => setAssignExternalId(e.target.value)}
            placeholder="Record ID (e.g. inv-123)"
            className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-2 text-xs text-[var(--k-t1)]"
          />
          <input
            value={assignEmail}
            onChange={(e) => setAssignEmail(e.target.value)}
            placeholder="Staff email (blank to unassign)"
            className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-2 text-xs text-[var(--k-t1)]"
          />
          <Button type="submit" disabled={busyId === 'assign'}>Assign</Button>
        </form>
        {assignments.length > 0 ? (
          <div className="space-y-1.5">
            {assignments.slice(0, 12).map((a) => (
              <div key={`${a.domain}-${a.externalId}`} className="flex items-center justify-between text-xs text-[var(--k-t2)]">
                <span>{a.domain}:{a.externalId}</span>
                <span>{a.assignedEmail || 'unassigned'}</span>
              </div>
            ))}
          </div>
        ) : null}
      </Panel>

      <Panel className="p-4 space-y-3">
        <SectionHead eyebrow="Storage" title="Private Drive Files" subtitle={`${files.length} files`} />
        {files.length === 0 ? (
          <div className="text-xs text-[var(--k-t3)]">No private Drive files indexed yet.</div>
        ) : (
          <div className="space-y-2">
            {files.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--k-line)] p-3">
                <div>
                  <div className="text-xs font-semibold text-[var(--k-t1)]">{f.fileName}</div>
                  <div className="text-[11px] text-[var(--k-t3)]">
                    Linked: {f.linkedRecordType}:{f.linkedRecordId} · {f.uploadStatus} · By {f.uploadedByEmail}
                  </div>
                  {f.orphanWarning ? <div className="text-[11px] text-amber-400">{f.orphanWarning}</div> : null}
                </div>
                <div className="flex gap-2">
                  <Button disabled={busyId === `dl-${f.id}`} onClick={() => void handleDownloadFile(f)}>
                    <Download size={13} /> Download
                  </Button>
                  <Button disabled={busyId === `del-${f.id}`} onClick={() => void handleDeleteFile(f)}>
                    <Trash2 size={13} /> Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <div className="grid gap-3 md:grid-cols-2">
        <Panel className="p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-semibold text-[var(--k-t1)]">
              <ShieldCheck size={14} /> Single-Latest Encrypted Backup
            </span>
            <Button disabled={busyId === 'backup'} onClick={() => void handleRunBackup()}>Run backup now</Button>
          </div>
          <div className="text-xs text-[var(--k-t2)]">
            Object: <code>{backup?.objectName || 'karm-os-latest-backup.enc'}</code> · Drive: {backup?.driveConfigured ? 'Configured' : 'Pending OAuth'} · Key: {backup?.encryptionKeyConfigured ? 'Set' : 'Missing'}
          </div>
          <div className="text-[11px] text-[var(--k-t3)]">
            {backup?.singlePointOfFailureNotice || 'Backups reside in the same Google Workspace Drive account as uploaded files.'}
          </div>
        </Panel>

        <Panel className="p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-semibold text-[var(--k-t1)]">
              <Sparkles size={14} /> AI $0 Free-Only Policy
            </span>
            <Chip tone={aiPolicy?.freeOnlyMode ? 'sage' : 'amber'}>
              {aiPolicy?.freeOnlyMode ? 'Free-only active' : 'Verify config'}
            </Chip>
          </div>
          <div className="text-xs text-[var(--k-t2)]">
            Paid fallback: blocked · Prompt redaction: {aiPolicy?.promptRedactionActive ? 'active' : 'unknown'} · Key rotation: {aiPolicy?.keyRotationAllowed ? 'enabled' : 'disabled'}
          </div>
          <div className="text-[11px] text-[var(--k-t3)]">
            {aiPolicy?.freeQuotaGuaranteeNote || 'AI pauses when configured free allowances are exhausted or uncertain.'}
          </div>
        </Panel>
      </div>

      <Panel className="p-4 space-y-2">
        <SectionHead eyebrow="History" title="Indefinite Audit Log" subtitle={`${auditLogs.length} recent events`} />
        {auditLogs.length === 0 ? (
          <div className="text-xs text-[var(--k-t3)]">No audit records returned yet (Owner/Manager only, retained indefinitely).</div>
        ) : (
          <div className="max-h-56 space-y-1.5 overflow-y-auto">
            {auditLogs.slice(0, 25).map((log) => (
              <div key={log.id} className="rounded border border-[var(--k-line)] px-2.5 py-1.5 text-[11px] text-[var(--k-t2)]">
                <span className="font-semibold text-[var(--k-t1)]">{log.actor}</span> ({log.role}) · {log.action} — {log.detail}
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
};
