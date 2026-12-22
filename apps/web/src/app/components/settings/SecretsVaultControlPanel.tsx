import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  KeyRound,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  Wifi,
} from 'lucide-react';
import { Button, Chip, Modal, Panel, SectionHead, Switch } from '../../ui';
import { cx } from '../../format';

interface DependencyEntry {
  kind: 'agent' | 'feature' | 'route';
  id: string;
  name: string;
  criticality: 'high' | 'medium' | 'low';
  fallback: string;
}

interface CredentialHealthScore {
  score: number;
  grade: 'strong' | 'fair' | 'attention' | 'critical';
  factors: Array<{ label: string; delta: number; note: string }>;
}

interface VaultSecretView {
  id: string;
  label: string;
  provider: string;
  category: string;
  environment: 'development' | 'staging' | 'production';
  kind: 'secret' | 'public';
  purpose: string;
  billingStatus: 'free' | 'billing_enabled' | 'unknown';
  state: string;
  lastFour: string;
  versionNumber: number;
  versionCount: number;
  hasPreviousRollback: boolean;
  rollbackUntil: string | null;
  canaryVersionId: string | null;
  canaryWeightPct: number;
  quarantined: boolean;
  compromised: boolean;
  kekVersion: number;
  testedAt: string | null;
  testResult: 'ok' | 'failed' | 'untested';
  testMessage: string | null;
  updatedAt: string;
  healthScore: CredentialHealthScore;
  dependents: DependencyEntry[];
}

interface VaultStatusSummary {
  ok: boolean;
  failClosed: boolean;
  vaultVersion: number;
  activeKekVersion: number;
  kekEphemeral: boolean;
  twoPersonRuleEnabled: boolean;
  totalSecrets: number;
  activeCount: number;
  quarantinedCount: number;
  compromisedCount: number;
  canaryCount: number;
  avgHealthScore: number;
  auditValid: boolean;
  auditEntries: number;
  lastBackupAt: string | null;
  lastRestoreDrillAt: string | null;
  lastRestoreDrillOk: boolean | null;
  lastLeakScanAt: string | null;
  lastLeakScanFindings: number;
  recoveryCodes: { total: number; unused: number };
  decoyCount: number;
  openIncidents: number;
  missingChecklist: Array<{ id: string; label: string; configured: boolean; impact: string }>;
}

interface ProviderGuideSpec {
  id: string;
  name: string;
  category: string;
  consoleUrl: string;
  requiredFields: string[];
  freeTierNote: string;
  defaultBilling: 'free' | 'billing_enabled' | 'unknown';
}

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'ai_models', label: 'AI Models' },
  { id: 'agentic', label: 'Agentic' },
  { id: 'accounting_read', label: 'Zoho Read' },
  { id: 'accounting_write', label: 'Zoho Write' },
  { id: 'maps', label: 'Maps' },
  { id: 'webhooks', label: 'Webhooks' },
  { id: 'database', label: 'Database' },
  { id: 'messaging', label: 'Messaging' },
  { id: 'storage', label: 'Storage' },
  { id: 'research', label: 'Research' },
  { id: 'monitoring', label: 'Monitoring' },
  { id: 'other', label: 'Other' },
];

export const SecretsVaultControlPanel: React.FC<{
  notify: (message: string, tone?: 'success' | 'warning' | 'info') => void;
}> = ({ notify }) => {
  const [secrets, setSecrets] = useState<VaultSecretView[]>([]);
  const [status, setStatus] = useState<VaultStatusSummary | null>(null);
  const [guides, setGuides] = useState<ProviderGuideSpec[]>([]);
  const [loading, setLoading] = useState(true);
  const [reauthToken, setReauthToken] = useState<string | null>(null);
  const [reauthExpiresAt, setReauthExpiresAt] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Add / Replace modal state (never persisted in browser storage!)
  const [addOpen, setAddOpen] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState<VaultSecretView | null>(null);
  const [formLabel, setFormLabel] = useState('');
  const [formProvider, setFormProvider] = useState('openrouter');
  const [formCategory, setFormCategory] = useState('ai_models');
  const [formEnv, setFormEnv] = useState<'development' | 'staging' | 'production'>('production');
  const [formPurpose, setFormPurpose] = useState('');
  const [formBilling, setFormBilling] = useState<'free' | 'billing_enabled' | 'unknown'>('unknown');
  const [formValue, setFormValue] = useState('');
  const [formCanaryPct, setFormCanaryPct] = useState(0);
  const [formWriteConfirmed, setFormWriteConfirmed] = useState(false);
  const [detectedProvider, setDetectedProvider] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Security actions state
  const [recoveryCodesOnce, setRecoveryCodesOnce] = useState<string[] | null>(null);
  const [decoyOnce, setDecoyOnce] = useState<string | null>(null);
  const [leakFindings, setLeakFindings] = useState<Array<{ file: string; line: number; rule: string; risk: string }> | null>(null);
  const [auditRows, setAuditRows] = useState<Array<{ seq: number; at: string; actor: string; action: string; result: string; detail: string }> | null>(null);
  const [auditModalTitle, setAuditModalTitle] = useState('');

  // Encrypted backup modal state (passphrase never persisted)
  const [backupOpen, setBackupOpen] = useState(false);
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [backupConfirm, setBackupConfirm] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);

  // Key pool editor modal state
  const [poolOpen, setPoolOpen] = useState(false);
  const [pools, setPools] = useState<Array<{ id: string; name: string; scope: string; scopeId: string; strategy: string; members: Array<{ secretId: string; priority: number; weight: number; status: string }> }>>([]);
  const [poolName, setPoolName] = useState('');
  const [poolScope, setPoolScope] = useState<'provider' | 'agent' | 'role'>('provider');
  const [poolScopeId, setPoolScopeId] = useState('groq');
  const [poolStrategy, setPoolStrategy] = useState<'priority' | 'weighted_round_robin' | 'least_loaded'>('priority');
  const [poolMemberIds, setPoolMemberIds] = useState<string[]>([]);
  const [poolBusy, setPoolBusy] = useState(false);

  // Two-person approvals modal state
  const [approvalsOpen, setApprovalsOpen] = useState(false);
  const [approvalRequests, setApprovalRequests] = useState<Array<{ id: string; action: string; secretId: string | null; requestedBy: string; requestedAt: string; approvedBy: string | null; status: string; expiresAt: string }>>([]);
  const [newApprovalAction, setNewApprovalAction] = useState('rotate_production_key');
  const [approverActor, setApproverActor] = useState('co-owner');
  const [approvalBusy, setApprovalBusy] = useState(false);

  // Clear any half-typed secret or backup passphrase if app backgrounds / loses visibility
  useEffect(() => {
    const clearDraftSecret = () => {
      if (document.hidden) {
        setFormValue('');
        setBackupPassphrase('');
        setBackupConfirm('');
      }
    };
    document.addEventListener('visibilitychange', clearDraftSecret);
    return () => {
      document.removeEventListener('visibilitychange', clearDraftSecret);
      setFormValue('');
      setBackupPassphrase('');
      setBackupConfirm('');
    };
  }, []);

  const loadVault = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, gRes] = await Promise.all([
        fetch('/v1/secrets'),
        fetch('/v1/secrets/guides'),
      ]);
      if (sRes.ok) {
        const data = (await sRes.json()) as { secrets?: VaultSecretView[]; status?: VaultStatusSummary };
        setSecrets(data.secrets ?? []);
        if (data.status) setStatus(data.status);
      }
      if (gRes.ok) {
        const gData = (await gRes.json()) as { guides?: ProviderGuideSpec[] };
        setGuides(gData.guides ?? []);
      }
    } catch {
      notify('Could not load encrypted vault status.', 'warning');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadVault();
  }, [loadVault]);

  const ensureReauth = async (): Promise<string | null> => {
    if (reauthToken && reauthExpiresAt && Date.parse(reauthExpiresAt) > Date.now() + 5000) {
      return reauthToken;
    }
    try {
      const res = await fetch('/v1/auth/reauth', { method: 'POST' });
      const data = (await res.json()) as { ok?: boolean; token?: string; expiresAt?: string };
      if (res.ok && data.token && data.expiresAt) {
        setReauthToken(data.token);
        setReauthExpiresAt(data.expiresAt);
        notify('5-minute privileged session unlocked.', 'success');
        return data.token;
      }
    } catch {
      // fall through
    }
    notify('Could not unlock re-authentication session.', 'warning');
    return null;
  };

  // Client-side-only prefix detection (never sends the secret anywhere)
  const handleSecretInputChange = (val: string) => {
    setFormValue(val);
    const t = val.trim();
    const matched = guides
      .flatMap((g) => (g.id === 'openrouter' ? [{ p: 'sk-or-', g }] : g.id === 'anthropic' ? [{ p: 'sk-ant-', g }] : g.id === 'groq' ? [{ p: 'gsk_', g }] : g.id === 'openai' ? [{ p: 'sk-proj-', g }, { p: 'sk-', g }] : g.id === 'gemini' ? [{ p: 'AIza', g }] : g.id === 'webhook_signing' ? [{ p: 'whsec_', g }] : []))
      .sort((a, b) => b.p.length - a.p.length)
      .find((item) => t.startsWith(item.p));
    setDetectedProvider(matched ? matched.g.name : null);
    if (matched && !replaceTarget) {
      setFormProvider(matched.g.id);
      setFormCategory(matched.g.category);
      setFormBilling(matched.g.defaultBilling);
    }
  };

  const handleSaveSecret = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await ensureReauth();
    if (!token) return;
    setSaving(true);
    try {
      if (replaceTarget) {
        const res = await fetch(`/v1/secrets/${encodeURIComponent(replaceTarget.id)}/versions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Reauth-Token': token },
          body: JSON.stringify({
            value: formValue,
            activateImmediately: formCanaryPct === 0,
            canaryWeightPct: formCanaryPct > 0 ? formCanaryPct : undefined,
          }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          notify(data.error ?? 'Could not rotate credential.', 'warning');
          return;
        }
        notify(formCanaryPct > 0 ? `Started canary switch-over at ${formCanaryPct}%.` : 'Replaced seamlessly. Previous kept for rollback.', 'success');
      } else {
        const res = await fetch('/v1/secrets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Reauth-Token': token },
          body: JSON.stringify({
            label: formLabel,
            provider: formProvider,
            category: formCategory,
            environment: formEnv,
            purpose: formPurpose || `${formProvider} integration`,
            billingStatus: formBilling,
            value: formValue,
            ownerWriteConfirmed: formCategory === 'accounting_write' ? formWriteConfirmed : undefined,
          }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string; duplicateWarning?: { label: string } | null };
        if (!res.ok || !data.ok) {
          notify(data.error ?? 'Could not store credential.', 'warning');
          return;
        }
        notify(
          data.duplicateWarning
            ? `Stored encrypted. Note: matches existing key "${data.duplicateWarning.label}".`
            : 'Stored in AES-256-GCM envelope vault. Plaintext cleared from device.',
          data.duplicateWarning ? 'warning' : 'success',
        );
      }
      setFormValue('');
      setAddOpen(false);
      setReplaceTarget(null);
      setFormWriteConfirmed(false);
      await loadVault();
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (
    url: string,
    method: 'POST' | 'DELETE',
    body: unknown,
    okMsg: string,
    needsReauth = true,
  ) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (needsReauth) {
      const token = await ensureReauth();
      if (!token) return;
      headers['X-Reauth-Token'] = token;
    }
    try {
      const init: RequestInit = { method, headers };
      if (method !== 'DELETE') init.body = JSON.stringify(body ?? {});
      const res = await fetch(url, init);
      const data = (await res.json()) as { ok?: boolean; error?: string; message?: string; codes?: string[]; tokenPreviewOnce?: string; findings?: Array<{ file: string; line: number; rule: string; risk: string }> };
      if (!res.ok || !data.ok) {
        notify(data.error ?? 'Action failed.', 'warning');
        return null;
      }
      notify(data.message ?? okMsg, 'success');
      await loadVault();
      return data;
    } catch {
      notify('Could not reach server vault.', 'warning');
      return null;
    }
  };

  const openAudit = async (secretId: string, title: string) => {
    setAuditModalTitle(title);
    const res = await fetch(`/v1/secrets/${encodeURIComponent(secretId)}/audit`);
    if (res.ok) {
      const data = (await res.json()) as { audit?: Array<{ seq: number; at: string; actor: string; action: string; result: string; detail: string }> };
      setAuditRows(data.audit ?? []);
    }
  };

  const openPools = async () => {
    setPoolOpen(true);
    try {
      const res = await fetch('/v1/pools');
      if (res.ok) {
        const data = (await res.json()) as { pools?: typeof pools };
        setPools(data.pools ?? []);
      }
    } catch {
      notify('Could not load key pools.', 'warning');
    }
  };

  const savePool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!poolName.trim() || poolMemberIds.length === 0) {
      notify('Enter a pool name and select at least one eligible credential.', 'warning');
      return;
    }
    const token = await ensureReauth();
    if (!token) return;
    setPoolBusy(true);
    try {
      const res = await fetch('/v1/pools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Reauth-Token': token },
        body: JSON.stringify({
          name: poolName.trim(),
          scope: poolScope,
          scopeId: poolScopeId.trim() || 'groq',
          strategy: poolStrategy,
          members: poolMemberIds.map((secretId, idx) => ({
            secretId,
            priority: idx + 1,
            weight: 1,
            status: idx === 0 ? 'active' : 'backup',
            rpmLimit: 60,
            dailyLimit: 1000,
          })),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        notify(data.error ?? 'Could not save key pool.', 'warning');
        return;
      }
      notify(`Saved key pool "${poolName.trim()}" (${poolMemberIds.length} member(s)).`, 'success');
      setPoolName('');
      setPoolMemberIds([]);
      await openPools();
    } finally {
      setPoolBusy(false);
    }
  };

  const openApprovals = async () => {
    setApprovalsOpen(true);
    try {
      const res = await fetch('/v1/approvals/two-person');
      if (res.ok) {
        const data = (await res.json()) as { requests?: typeof approvalRequests };
        setApprovalRequests(data.requests ?? []);
      }
    } catch {
      notify('Could not load two-person approvals queue.', 'warning');
    }
  };

  const createApprovalRequest = async () => {
    const token = await ensureReauth();
    if (!token) return;
    setApprovalBusy(true);
    try {
      const res = await fetch('/v1/approvals/two-person', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Reauth-Token': token },
        body: JSON.stringify({ action: newApprovalAction.trim() || 'rotate_production_key' }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        notify(data.error ?? 'Could not submit approval request.', 'warning');
        return;
      }
      notify('Two-person approval request queued. A second approver must sign off.', 'success');
      await openApprovals();
    } finally {
      setApprovalBusy(false);
    }
  };

  const approveRequest = async (id: string) => {
    setApprovalBusy(true);
    try {
      const res = await fetch(`/v1/approvals/two-person/${encodeURIComponent(id)}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Actor-Id': approverActor.trim() || 'co-owner' },
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        notify(data.error ?? 'Approval refused.', 'warning');
        return;
      }
      notify(`Approved by ${approverActor.trim() || 'co-owner'}.`, 'success');
      await openApprovals();
    } finally {
      setApprovalBusy(false);
    }
  };

  const handleExportBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (backupPassphrase.length < 12) {
      notify('Backup passphrase must be at least 12 characters.', 'warning');
      return;
    }
    if (backupPassphrase !== backupConfirm) {
      notify('Passphrases do not match.', 'warning');
      return;
    }
    const token = await ensureReauth();
    if (!token) return;
    setBackupBusy(true);
    try {
      const res = await fetch('/v1/secrets/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Reauth-Token': token },
        body: JSON.stringify({ passphrase: backupPassphrase }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; backup?: unknown };
      if (!res.ok || !data.ok || !data.backup) {
        notify(data.error ?? 'Could not export encrypted backup.', 'warning');
        return;
      }
      const blob = new Blob([JSON.stringify(data.backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rta-vault-backup-${new Date().toISOString().slice(0, 10)}.enc.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBackupPassphrase('');
      setBackupConfirm('');
      setBackupOpen(false);
      notify('Encrypted backup exported. Passphrase cleared from memory.', 'success');
      await loadVault();
    } finally {
      setBackupBusy(false);
    }
  };

  const poolEligibleSecrets = useMemo(
    () => secrets.filter((s) => s.category !== 'accounting_write' && s.state !== 'disabled' && s.state !== 'compromised'),
    [secrets],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return secrets
      .filter((s) => categoryFilter === 'all' || s.category === categoryFilter)
      .filter((s) => !q || s.label.toLowerCase().includes(q) || s.provider.toLowerCase().includes(q) || s.purpose.toLowerCase().includes(q));
  }, [secrets, categoryFilter, query]);

  const activeGuide = guides.find((g) => g.id === formProvider) ?? guides[0];
  const reauthActive = Boolean(reauthToken && reauthExpiresAt && Date.parse(reauthExpiresAt) > Date.now());

  return (
    <div className="space-y-4">
      <Panel className="p-5">
        <SectionHead
          eyebrow="Envelope-Encrypted Vault · Write-Only"
          title="Keys & Secrets Control Center"
          subtitle="AES-256-GCM per-version data keys wrapped by a versioned master key. Full values are never returned, stored in browser storage, or logged."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => void ensureReauth()}>
                <Lock size={12} /> {reauthActive ? 'Re-auth active (5m)' : 'Unlock 5m re-auth'}
              </Button>
              <a
                href="/v1/secrets/inventory.csv"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--k-t2)] hover:text-[var(--k-t1)]"
              >
                <Download size={12} /> Inventory CSV
              </a>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setReplaceTarget(null);
                  setFormLabel('');
                  setFormPurpose('');
                  setFormValue('');
                  setFormCanaryPct(0);
                  setAddOpen(true);
                }}
              >
                <Plus size={12} /> Add credential
              </Button>
            </div>
          }
        />

        {status ? (
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
              <div className="k-eyebrow">Credential Health</div>
              <div className={cx('mt-1 k-num text-[18px] font-bold', status.avgHealthScore >= 80 ? 'text-[var(--k-cyan)]' : 'text-[var(--k-amber)]')}>
                {status.avgHealthScore}/100
              </div>
              <div className="mt-0.5 k-caption">{status.activeCount} active · {status.totalSecrets} stored</div>
            </div>
            <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
              <div className="k-eyebrow">Vault &amp; Master Key</div>
              <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-violet)]">
                v{status.vaultVersion} · KEK v{status.activeKekVersion}
              </div>
              <div className="mt-0.5 k-caption">
                {status.kekEphemeral ? 'In-memory key (set RTA_VAULT_MASTER_KEY)' : 'Host secret manager KEK'}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
              <div className="k-eyebrow">Safety Flags</div>
              <div className={cx('mt-1 k-num text-[18px] font-bold', status.compromisedCount > 0 ? 'text-[var(--k-rose)]' : status.quarantinedCount > 0 ? 'text-[var(--k-amber)]' : 'text-[var(--k-cyan)]')}>
                {status.quarantinedCount} quar · {status.compromisedCount} comp
              </div>
              <div className="mt-0.5 k-caption">Billing-quarantined &amp; leaked checks</div>
            </div>
            <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
              <div className="k-eyebrow">Tamper-Evident Audit</div>
              <div className={cx('mt-1 k-num text-[18px] font-bold', status.auditValid ? 'text-[var(--k-cyan)]' : 'text-[var(--k-rose)]')}>
                {status.auditValid ? 'Verified' : 'Broken'}
              </div>
              <div className="mt-0.5 k-caption">{status.auditEntries} hash-chained event(s)</div>
            </div>
          </div>
        ) : null}

        {/* Missing Keys Checklist */}
        {status && status.missingChecklist.some((m) => !m.configured) ? (
          <div className="mt-4 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
            <div className="text-[12px] font-semibold text-[var(--k-t1)]">Missing Keys Checklist</div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {status.missingChecklist.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-2 rounded-lg border border-[var(--k-line)] bg-[var(--k-panel-solid)] px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-semibold text-[var(--k-t1)]">{item.label}</div>
                    <div className="text-[10.5px] text-[var(--k-t3)]">{item.configured ? 'Configured' : item.impact}</div>
                  </div>
                  <Chip tone={item.configured ? 'cyan' : 'amber'}>{item.configured ? 'Ready' : 'Needed'}</Chip>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Filter & Category bar */}
        <div className="mt-4 space-y-2.5 border-t border-[var(--k-line)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative max-w-sm flex-1">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--k-t3)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search vault labels, providers, purposes…"
                className="k-input w-full !pl-9"
              />
            </div>
            {status ? (
              <div className="flex items-center gap-2 text-[11.5px] text-[var(--k-t2)]">
                <Switch
                  checked={status.twoPersonRuleEnabled}
                  onChange={(checked) => void runAction('/v1/policy/two-person', 'POST', { enabled: checked }, `Two-person rule ${checked ? 'enabled' : 'disabled'}.`)}
                  label="Two-person rule"
                />
                <span>Two-person rule</span>
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategoryFilter(c.id)}
                className={cx(
                  'rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                  categoryFilter === c.id
                    ? 'border-[var(--k-cyan)] text-[var(--k-t1)]'
                    : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t3)] hover:text-[var(--k-t1)]',
                )}
                style={categoryFilter === c.id ? { background: 'color-mix(in srgb, var(--k-cyan) 14%, transparent)' } : undefined}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Vault Records */}
        <div className="mt-4 space-y-2.5">
          {filtered.map((sec) => {
            const expanded = expandedId === sec.id;
            const statusTone =
              sec.state === 'active'
                ? 'cyan'
                : sec.state === 'canary'
                  ? 'violet'
                  : sec.state === 'quarantined' || sec.state === 'rate_limited'
                    ? 'amber'
                    : 'rose';
            return (
              <div key={sec.id} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <KeyRound size={13} className="shrink-0 text-[var(--k-cyan)]" />
                      <span className="text-[13px] font-semibold text-[var(--k-t1)]">{sec.label}</span>
                      <span className="k-mono rounded border border-[var(--k-line)] bg-[var(--k-panel-solid)] px-1.5 py-0.5 text-[10.5px] text-[var(--k-t2)]">
                        ••••{sec.lastFour}
                      </span>
                      <Chip tone={statusTone} dot>
                        {sec.state === 'canary' ? `Canary ${sec.canaryWeightPct}%` : sec.state}
                      </Chip>
                      <Chip tone={sec.billingStatus === 'free' ? 'cyan' : 'amber'}>
                        {sec.billingStatus === 'free' ? 'Free acct' : sec.billingStatus === 'billing_enabled' ? 'Billing risk' : 'Billing unknown'}
                      </Chip>
                      <Chip tone={sec.healthScore.score >= 80 ? 'cyan' : sec.healthScore.score >= 55 ? 'amber' : 'rose'}>
                        Health {sec.healthScore.score}
                      </Chip>
                      <span className="k-mono text-[10px] text-[var(--k-t3)]">v{sec.versionNumber} · {sec.environment}</span>
                    </div>
                    <div className="text-[11.5px] text-[var(--k-t3)]">
                      {sec.provider} · {sec.purpose}
                      {sec.testResult !== 'untested' ? ` · Test: ${sec.testResult.toUpperCase()}` : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button size="sm" onClick={() => void runAction(`/v1/secrets/${sec.id}/test`, 'POST', {}, `Tested ${sec.label}`, false)}>
                      <Wifi size={11} /> Test
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        setReplaceTarget(sec);
                        setFormProvider(sec.provider);
                        setFormCategory(sec.category);
                        setFormValue('');
                        setFormCanaryPct(10);
                        setAddOpen(true);
                      }}
                    >
                      Replace / Canary
                    </Button>
                    {sec.canaryVersionId ? (
                      <Button size="sm" variant="primary" onClick={() => void runAction(`/v1/secrets/${sec.id}/canary`, 'POST', { weightPct: sec.canaryWeightPct < 50 ? 50 : 100 }, 'Stepped canary traffic.')}>
                        Step {sec.canaryWeightPct < 50 ? '50%' : '100%'}
                      </Button>
                    ) : null}
                    {sec.hasPreviousRollback ? (
                      <Button size="sm" variant="ghost" onClick={() => void runAction(`/v1/secrets/${sec.id}/rollback`, 'POST', {}, 'Rolled back to previous version.')}>
                        <RotateCcw size={11} /> Rollback
                      </Button>
                    ) : null}
                    <Button size="sm" variant="ghost" onClick={() => setExpandedId(expanded ? null : sec.id)}>
                      {expanded ? 'Hide details' : 'Map & score'}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void openAudit(sec.id, sec.label)}>
                      Audit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void runAction(`/v1/secrets/${sec.id}/${sec.state === 'disabled' ? 'enable' : 'disable'}`, 'POST', {}, `Updated ${sec.label}.`)}>
                      {sec.state === 'disabled' ? 'Enable' : 'Disable'}
                    </Button>
                    <Button size="sm" variant="ghost" aria-label={`Delete ${sec.label}`} onClick={() => void runAction(`/v1/secrets/${sec.id}`, 'DELETE', null, `Deleted ${sec.label}.`)}>
                      <Trash2 size={12} />
                    </Button>
                  </div>
                </div>

                {expanded ? (
                  <div className="mt-3 grid gap-3 border-t border-[var(--k-line)] pt-3 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <div className="k-eyebrow">Health Score Factors</div>
                      {sec.healthScore.factors.map((f) => (
                        <div key={f.label} className="flex items-center justify-between rounded-lg border border-[var(--k-line)] bg-[var(--k-panel-solid)] px-2.5 py-1.5 text-[11px]">
                          <span className="text-[var(--k-t1)]">{f.label}</span>
                          <span className="text-[var(--k-t3)]">{f.note} {f.delta < 0 ? `(${f.delta})` : ''}</span>
                        </div>
                      ))}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <Button size="sm" variant="ghost" onClick={() => void runAction(`/v1/secrets/${sec.id}/billing`, 'POST', { billingStatus: 'free', allowOnFreeRoutes: false }, 'Marked free-tier account.')}>
                          Mark Free Account
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => void runAction(`/v1/secrets/${sec.id}/compromise`, 'POST', {}, 'Flagged compromised & created incident.')}>
                          Flag Compromised
                        </Button>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div className="k-eyebrow">Dependency Map (if this key fails)</div>
                      {sec.dependents.map((d) => (
                        <div key={d.id} className="rounded-lg border border-[var(--k-line)] bg-[var(--k-panel-solid)] px-2.5 py-1.5 text-[11px]">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-[var(--k-t1)]">{d.name}</span>
                            <Chip tone={d.criticality === 'high' ? 'amber' : 'neutral'}>{d.criticality}</Chip>
                          </div>
                          <div className="mt-0.5 text-[10.5px] text-[var(--k-t3)]">Fallback: {d.fallback}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
          {!loading && filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--k-line)] bg-[var(--k-inset)] p-5 text-center text-[12px] text-[var(--k-t3)]">
              No vault credentials match your filter. Add a credential above to store it with AES-256-GCM envelope encryption.
            </div>
          ) : null}
        </div>
      </Panel>

      {/* Defense & Emergency Actions */}
      <Panel className="p-5">
        <SectionHead
          eyebrow="Defense, Decoys & Emergency Controls"
          title="KEK rotation, leak scan, honeytokens & break-glass"
          subtitle="All emergency actions require 5-minute re-authentication and create an incident record automatically."
        />
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setBackupOpen(true)}>
            <Download size={12} /> Encrypted Backup
          </Button>
          <Button size="sm" onClick={() => void openPools()}>
            <Layers size={12} /> Key Pools
          </Button>
          <Button size="sm" onClick={() => void openApprovals()}>
            <Users size={12} /> Two-Person Queue
          </Button>
          <Button size="sm" onClick={() => void runAction('/v1/secrets/kek/rotate', 'POST', {}, 'Rotated Master Key (KEK) and re-wrapped all DEKs.')}>
            <RefreshCw size={12} /> Rotate Master Key (KEK)
          </Button>
          <Button
            size="sm"
            onClick={async () => {
              const res = await fetch('/v1/security/leak-scan', { method: 'POST' });
              if (res.ok) {
                const data = (await res.json()) as { count: number; findings: Array<{ file: string; line: number; rule: string; risk: string }> };
                setLeakFindings(data.findings);
                notify(`Leak scan done: ${data.count} finding(s) (locations only).`, data.count === 0 ? 'success' : 'warning');
                await loadVault();
              }
            }}
          >
            <ShieldCheck size={12} /> Run Leak Scan
          </Button>
          <Button
            size="sm"
            onClick={async () => {
              const d = await runAction('/v1/emergency/decoys', 'POST', { label: 'Production Tripwire Key', location: '.env.backup' }, 'Decoy honeytoken created.');
              if (d?.tokenPreviewOnce) setDecoyOnce(d.tokenPreviewOnce);
            }}
          >
            <ShieldAlert size={12} /> Place Decoy Token
          </Button>
          <Button
            size="sm"
            onClick={async () => {
              const d = await runAction('/v1/emergency/recovery-codes', 'POST', {}, 'Generated 6 single-use break-glass codes.');
              if (d?.codes) setRecoveryCodesOnce(d.codes);
            }}
          >
            Generate Break-Glass Codes
          </Button>
          <Button
            size="sm"
            variant="default"
            className="border-[var(--k-rose)]/45 text-[var(--k-rose)] hover:border-[var(--k-rose)]"
            onClick={() => void runAction('/v1/emergency/revoke-all', 'POST', {}, 'Emergency revoke-all completed. System moved to L3 Read-Only.')}
          >
            <AlertTriangle size={12} /> Revoke All Keys
          </Button>
        </div>

        {leakFindings !== null ? (
          <div className="mt-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[11.5px]">
            {leakFindings.length === 0 ? (
              <div className="flex items-center gap-2 text-[var(--k-cyan)]">
                <CheckCircle2 size={14} /> Zero secret patterns found across server, web, and Flux source files.
              </div>
            ) : (
              <div className="space-y-1">
                {leakFindings.map((f, i) => (
                  <div key={i} className="k-mono text-[11px] text-[var(--k-amber)]">
                    [{f.risk}] {f.file}:{f.line} — {f.rule} (value hidden)
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {recoveryCodesOnce ? (
          <div className="mt-3 rounded-xl border border-[var(--k-amber)]/40 bg-[var(--k-inset)] p-3">
            <div className="text-[12px] font-semibold text-[var(--k-amber)]">One-time Break-Glass Codes (shown once — save offline)</div>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-3 k-mono text-[12px] text-[var(--k-t1)]">
              {recoveryCodesOnce.map((c) => (
                <div key={c} className="rounded border border-[var(--k-line)] bg-[var(--k-panel-solid)] px-2.5 py-1.5 text-center">{c}</div>
              ))}
            </div>
            <Button size="sm" variant="ghost" className="mt-2" onClick={() => setRecoveryCodesOnce(null)}>
              I have saved these — hide now
            </Button>
          </div>
        ) : null}

        {decoyOnce ? (
          <div className="mt-3 rounded-xl border border-[var(--k-violet)]/40 bg-[var(--k-inset)] p-3">
            <div className="text-[12px] font-semibold text-[var(--k-violet)]">Decoy Honeytoken (never works against any real service)</div>
            <div className="mt-1 k-mono text-[11.5px] text-[var(--k-t1)] break-all">{decoyOnce}</div>
            <Button size="sm" variant="ghost" className="mt-2" onClick={() => setDecoyOnce(null)}>
              Dismiss preview
            </Button>
          </div>
        ) : null}
      </Panel>

      {/* Guided Add / Replace Modal */}
      <Modal
        open={addOpen}
        onClose={() => {
          setFormValue('');
          setAddOpen(false);
          setReplaceTarget(null);
        }}
        title={replaceTarget ? `Replace / Canary: ${replaceTarget.label}` : 'Add Credential to Encrypted Vault'}
        subtitle="Sent once over HTTPS, encrypted with AES-256-GCM, and cleared immediately from this device."
      >
        <form onSubmit={(e) => void handleSaveSecret(e)} className="space-y-3">
          {!replaceTarget ? (
            <>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="space-y-1 text-[11.5px] text-[var(--k-t2)]">
                  <span className="font-semibold text-[var(--k-t1)]">Provider</span>
                  <select
                    value={formProvider}
                    onChange={(e) => {
                      const next = e.target.value;
                      setFormProvider(next);
                      const spec = guides.find((g) => g.id === next);
                      if (spec) {
                        setFormCategory(spec.category);
                        setFormBilling(spec.defaultBilling);
                      }
                    }}
                    className="k-select w-full"
                  >
                    {guides.map((g) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-[11.5px] text-[var(--k-t2)]">
                  <span className="font-semibold text-[var(--k-t1)]">Environment</span>
                  <select value={formEnv} onChange={(e) => setFormEnv(e.target.value as 'development' | 'staging' | 'production')} className="k-select w-full">
                    <option value="production">Production</option>
                    <option value="staging">Staging</option>
                    <option value="development">Development</option>
                  </select>
                </label>
              </div>
              {activeGuide ? (
                <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[11px] text-[var(--k-t2)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--k-t1)]">{activeGuide.name}</span>
                    {activeGuide.consoleUrl ? (
                      <a href={activeGuide.consoleUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--k-cyan)]">
                        Console <ExternalLink size={10} />
                      </a>
                    ) : null}
                  </div>
                  <div className="mt-0.5 text-[var(--k-t3)]">{activeGuide.freeTierNote}</div>
                </div>
              ) : null}
              <label className="block space-y-1 text-[11.5px] text-[var(--k-t2)]">
                <span className="font-semibold text-[var(--k-t1)]">Label</span>
                <input value={formLabel} onChange={(e) => setFormLabel(e.target.value)} required placeholder="e.g. Groq Backup Key #2" className="k-input w-full" />
              </label>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="space-y-1 text-[11.5px] text-[var(--k-t2)]">
                  <span className="font-semibold text-[var(--k-t1)]">Billing Status</span>
                  <select value={formBilling} onChange={(e) => setFormBilling(e.target.value as 'free' | 'billing_enabled' | 'unknown')} className="k-select w-full">
                    <option value="free">Free account (eligible for free routes)</option>
                    <option value="unknown">Unknown (quarantined from free routes)</option>
                    <option value="billing_enabled">Billing enabled (quarantined)</option>
                  </select>
                </label>
                <label className="space-y-1 text-[11.5px] text-[var(--k-t2)]">
                  <span className="font-semibold text-[var(--k-t1)]">Purpose</span>
                  <input value={formPurpose} onChange={(e) => setFormPurpose(e.target.value)} placeholder="e.g. Fast chat & JSON" className="k-input w-full" />
                </label>
              </div>
              {formCategory === 'accounting_write' ? (
                <label className="flex items-start gap-2 rounded-lg border border-[var(--k-amber)]/40 bg-[var(--k-inset)] p-2.5 text-[11px] text-[var(--k-amber)]">
                  <input type="checkbox" checked={formWriteConfirmed} onChange={(e) => setFormWriteConfirmed(e.target.checked)} className="mt-0.5" />
                  <span>I acknowledge this is a separate Zoho Books draft-write credential. It can never enter a key pool or be assigned to an agent.</span>
                </label>
              ) : null}
            </>
          ) : (
            <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[11.5px] text-[var(--k-t2)]">
              <div className="font-semibold text-[var(--k-t1)]">Change Preview</div>
              <div className="mt-0.5">
                Affects {replaceTarget.dependents.length} dependent feature(s). If the new key fails under canary, traffic rolls back automatically to ••••{replaceTarget.lastFour}.
              </div>
              <label className="mt-2 block space-y-1">
                <span>Canary rollout share (0% = instant hot swap with rollback window)</span>
                <select value={formCanaryPct} onChange={(e) => setFormCanaryPct(Number(e.target.value))} className="k-select w-full">
                  <option value={0}>0% — Instant hot swap (keep previous 24h for rollback)</option>
                  <option value={1}>1% — Canary start</option>
                  <option value={10}>10% — Safe canary rollout</option>
                  <option value={50}>50% — Half split</option>
                </select>
              </label>
            </div>
          )}

          <label className="block space-y-1 text-[11.5px] text-[var(--k-t2)]">
            <span className="font-semibold text-[var(--k-t1)]">
              Secret value {detectedProvider ? <span className="ml-1 text-[var(--k-cyan)]">· Detected: {detectedProvider}</span> : null}
            </span>
            <input
              type="password"
              value={formValue}
              onChange={(e) => handleSecretInputChange(e.target.value)}
              required
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="Paste API key or secret (never stored on device)"
              className="k-input w-full k-mono"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button size="sm" variant="ghost" onClick={() => { setFormValue(''); setAddOpen(false); }}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" type="submit" disabled={saving || formValue.trim().length < 8}>
              {saving ? 'Encrypting…' : replaceTarget ? 'Save & rotate securely' : 'Encrypt & store'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Audit History Modal */}
      <Modal
        open={auditRows !== null}
        onClose={() => setAuditRows(null)}
        title={`Audit History · ${auditModalTitle}`}
        subtitle="Hash-chained tamper-evident record (key IDs only, never values)."
      >
        <div className="max-h-72 space-y-1.5 overflow-y-auto">
          {(auditRows ?? []).map((row) => (
            <div key={row.seq} className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="k-mono font-semibold text-[var(--k-cyan)]">#{row.seq} · {row.action}</span>
                <span className="k-mono text-[10px] text-[var(--k-t3)]">{new Date(row.at).toLocaleTimeString()}</span>
              </div>
              <div className="mt-0.5 text-[var(--k-t2)]">{row.detail}</div>
            </div>
          ))}
        </div>
      </Modal>

      {/* Encrypted Backup Export Modal */}
      <Modal
        open={backupOpen}
        onClose={() => {
          setBackupPassphrase('');
          setBackupConfirm('');
          setBackupOpen(false);
        }}
        title="Export Encrypted Vault Backup"
        subtitle="Encrypted with your passphrase before download. Passphrase is cleared immediately and never stored."
      >
        <form onSubmit={(e) => void handleExportBackup(e)} className="space-y-3">
          <div className="rounded-lg border border-[var(--k-cyan)]/35 bg-[var(--k-inset)] px-3 py-2 text-[11px] text-[var(--k-t2)]">
            Store the downloaded <span className="k-mono text-[var(--k-t1)]">.enc.json</span> archive offline (not in shared chats or unencrypted folders). You need this exact passphrase to restore.
          </div>
          <label className="block space-y-1 text-[11.5px] text-[var(--k-t2)]">
            <span className="font-semibold text-[var(--k-t1)]">Backup passphrase (min 12 chars)</span>
            <input
              type="password"
              value={backupPassphrase}
              onChange={(e) => setBackupPassphrase(e.target.value)}
              autoComplete="new-password"
              spellCheck={false}
              required
              minLength={12}
              placeholder="Enter strong offline passphrase"
              className="k-input w-full k-mono"
            />
          </label>
          <label className="block space-y-1 text-[11.5px] text-[var(--k-t2)]">
            <span className="font-semibold text-[var(--k-t1)]">Confirm passphrase</span>
            <input
              type="password"
              value={backupConfirm}
              onChange={(e) => setBackupConfirm(e.target.value)}
              autoComplete="new-password"
              spellCheck={false}
              required
              minLength={12}
              placeholder="Re-enter passphrase"
              className="k-input w-full k-mono"
            />
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <Button size="sm" variant="ghost" onClick={() => { setBackupPassphrase(''); setBackupConfirm(''); setBackupOpen(false); }}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" type="submit" disabled={backupBusy || backupPassphrase.length < 12 || backupPassphrase !== backupConfirm}>
              <Download size={12} /> {backupBusy ? 'Encrypting…' : 'Download Encrypted Backup'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Key Pool Editor Modal */}
      <Modal
        open={poolOpen}
        onClose={() => setPoolOpen(false)}
        title="Key Pool Editor"
        subtitle="Group multiple credentials into automatic priority or weighted failover pools. Zoho write credentials are permanently excluded."
      >
        <div className="space-y-4">
          {pools.length > 0 ? (
            <div className="space-y-1.5">
              <div className="k-eyebrow">Active Pools ({pools.length})</div>
              {pools.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[11px]">
                  <div>
                    <div className="font-semibold text-[var(--k-t1)]">{p.name}</div>
                    <div className="text-[var(--k-t3)]">{p.scope}: {p.scopeId} · {p.strategy} · {p.members.length} key(s)</div>
                  </div>
                  <Chip tone="cyan">Protected</Chip>
                </div>
              ))}
            </div>
          ) : null}

          <form onSubmit={(e) => void savePool(e)} className="space-y-3 border-t border-[var(--k-line)] pt-3">
            <div className="k-eyebrow">Create / Update Pool</div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="space-y-1 text-[11.5px] text-[var(--k-t2)]">
                <span className="font-semibold text-[var(--k-t1)]">Pool name</span>
                <input value={poolName} onChange={(e) => setPoolName(e.target.value)} required placeholder="e.g. Groq Free Pool" className="k-input w-full" />
              </label>
              <label className="space-y-1 text-[11.5px] text-[var(--k-t2)]">
                <span className="font-semibold text-[var(--k-t1)]">Strategy</span>
                <select value={poolStrategy} onChange={(e) => setPoolStrategy(e.target.value as 'priority' | 'weighted_round_robin' | 'least_loaded')} className="k-select w-full">
                  <option value="priority">Priority (failover order)</option>
                  <option value="weighted_round_robin">Weighted round-robin</option>
                  <option value="least_loaded">Least loaded</option>
                </select>
              </label>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="space-y-1 text-[11.5px] text-[var(--k-t2)]">
                <span className="font-semibold text-[var(--k-t1)]">Scope</span>
                <select value={poolScope} onChange={(e) => setPoolScope(e.target.value as 'provider' | 'agent' | 'role')} className="k-select w-full">
                  <option value="provider">Provider</option>
                  <option value="role">Autopilot role</option>
                  <option value="agent">Agent</option>
                </select>
              </label>
              <label className="space-y-1 text-[11.5px] text-[var(--k-t2)]">
                <span className="font-semibold text-[var(--k-t1)]">Target ID</span>
                <input value={poolScopeId} onChange={(e) => setPoolScopeId(e.target.value)} placeholder="e.g. groq or fast" className="k-input w-full k-mono" />
              </label>
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--k-t1)]">Select eligible members (Zoho write credentials excluded)</div>
              {poolEligibleSecrets.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[11px] text-[var(--k-t3)]">
                  Add at least one active non-write credential to the vault first.
                </div>
              ) : (
                <div className="max-h-40 space-y-1 overflow-y-auto">
                  {poolEligibleSecrets.map((s) => {
                    const checked = poolMemberIds.includes(s.id);
                    return (
                      <label key={s.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-1.5 text-[11px] cursor-pointer">
                        <span className="flex items-center gap-2 text-[var(--k-t1)]">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setPoolMemberIds((prev) =>
                                e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id),
                              );
                            }}
                          />
                          {s.label} <span className="k-mono text-[var(--k-t3)]">••••{s.lastFour}</span>
                        </span>
                        <span className="text-[10px] text-[var(--k-t3)]">{s.provider}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button size="sm" variant="ghost" onClick={() => setPoolOpen(false)}>Close</Button>
              <Button size="sm" variant="primary" type="submit" disabled={poolBusy || poolMemberIds.length === 0}>
                {poolBusy ? 'Saving…' : 'Save pool'}
              </Button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Two-Person Approvals Queue Modal */}
      <Modal
        open={approvalsOpen}
        onClose={() => setApprovalsOpen(false)}
        title="Two-Person Approval Queue"
        subtitle="Self-approval is blocked on the server. A second authorised actor must approve sensitive changes."
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
            <input
              value={newApprovalAction}
              onChange={(e) => setNewApprovalAction(e.target.value)}
              placeholder="Action e.g. rotate_production_key"
              className="k-input flex-1 !min-h-[32px] !py-1 !text-[11.5px]"
            />
            <Button size="sm" variant="primary" disabled={approvalBusy} onClick={() => void createApprovalRequest()}>
              Queue request
            </Button>
          </div>
          <label className="flex items-center justify-between gap-2 text-[11px] text-[var(--k-t2)]">
            <span>Reviewing as second approver ID:</span>
            <input
              value={approverActor}
              onChange={(e) => setApproverActor(e.target.value)}
              className="k-input !w-36 !min-h-[28px] !py-0.5 !text-[11px] k-mono"
            />
          </label>
          <div className="max-h-60 space-y-1.5 overflow-y-auto">
            {approvalRequests.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-4 text-center text-[11.5px] text-[var(--k-t3)]">
                No two-person approval requests queued.
              </div>
            ) : (
              approvalRequests.map((req) => (
                <div key={req.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[11px]">
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--k-t1)]">{req.action}</div>
                    <div className="text-[10.5px] text-[var(--k-t3)]">
                      By {req.requestedBy} · {req.approvedBy ? `Approved by ${req.approvedBy}` : `Expires ${new Date(req.expiresAt).toLocaleTimeString()}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Chip tone={req.status === 'approved' ? 'cyan' : req.status === 'pending' ? 'amber' : 'neutral'}>{req.status}</Chip>
                    {req.status === 'pending' ? (
                      <Button size="sm" disabled={approvalBusy} onClick={() => void approveRequest(req.id)}>
                        Approve
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
};
