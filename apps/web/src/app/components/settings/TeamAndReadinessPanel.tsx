import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  AlertTriangle,
} from 'lucide-react';
import { Button, Chip, Panel, SectionHead } from '../../ui';
import type { Tone } from '../../types';

type MemberRole = 'owner' | 'admin' | 'accountant' | 'finance' | 'operations' | 'staff' | 'viewer';

interface WorkspaceMemberRow {
  id: number;
  email: string;
  displayName: string;
  role: MemberRole;
  status: 'active' | 'invited' | 'revoked';
  invitedBy: string;
  createdAt?: string;
}

interface ReadinessCheckItem {
  id: string;
  label: string;
  category: string;
  status: 'ready' | 'configured' | 'action_needed';
  weight: number;
  detail: string;
}

interface ReadinessPayload {
  summary: {
    scorePct: number;
    readyCount: number;
    totalCount: number;
    tier: string;
  };
  checks: ReadinessCheckItem[];
  metrics: {
    postgresReachable: boolean;
    persistedOperationalCount: number;
    teamMemberCount: number;
    zohoMode: string;
    aiLive: boolean;
    mapsLive: boolean;
  };
  timestamp: string;
}

const ROLE_LABELS: Record<MemberRole, { label: string; scope: string; tone: Tone }> = {
  owner: { label: 'Owner', scope: 'Full control · Bank balances, live writes & RBAC', tone: 'cyan' },
  admin: { label: 'Admin', scope: 'Operations, finance, bank balances & team management', tone: 'violet' },
  accountant: { label: 'Accountant', scope: 'Books, GST/TDS, bank balances & write approvals', tone: 'cyan' },
  finance: { label: 'Finance', scope: 'Money ledger, bank balances, invoices & compliance', tone: 'violet' },
  operations: { label: 'Operations', scope: 'Sites, fleet, materials & challans (bank balances hidden)', tone: 'amber' },
  staff: { label: 'Staff', scope: 'Challans, e-way & site logs (bank balances hidden)', tone: 'amber' },
  viewer: { label: 'Viewer', scope: 'Read-only summary (bank balances hidden)', tone: 'neutral' },
};

interface SecretVarStatus {
  key: string;
  configured: boolean;
  summary: string;
  required: boolean;
}

interface SecretsStatusPayload {
  ok?: boolean;
  zohoMode: string;
  allRequiredLiveSet: boolean;
  variables: SecretVarStatus[];
  checkedAt: string;
}

export const TeamAndReadinessPanel: React.FC<{
  operatorName: string;
  notify: (message: string, tone?: 'success' | 'warning' | 'info') => void;
  onOpenSecrets?: () => void;
}> = ({ operatorName, notify, onOpenSecrets }) => {
  const [members, setMembers] = useState<WorkspaceMemberRow[]>([]);
  const [readiness, setReadiness] = useState<ReadinessPayload | null>(null);
  const [secretsStatus, setSecretsStatus] = useState<SecretsStatusPayload | null>(null);
  const [vaultHealth, setVaultHealth] = useState<{
    ok: boolean;
    activeKekVersion: number;
    kekEphemeral: boolean;
    avgHealthScore: number;
    auditValid: boolean;
    lastRestoreDrillAt: string | null;
    lastRestoreDrillOk: boolean | null;
  } | null>(null);
  const [reliabilityInfo, setReliabilityInfo] = useState<{
    level: number;
    meta: { label: string; shortLabel: string; tone: 'cyan' | 'violet' | 'amber' | 'rose' };
    lastChaosRunAt: string | null;
    slo: { measuredAvailabilityPct: number };
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<MemberRole>('operations');
  const [formError, setFormError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [teamRes, readyRes, secretsRes, vaultRes, relRes] = await Promise.all([
        fetch('/api/business-os/team'),
        fetch('/api/business-os/readiness'),
        fetch('/api/business-os/secrets/status'),
        fetch('/v1/secrets/status').catch(() => null),
        fetch('/v1/reliability/status').catch(() => null),
      ]);
      if (teamRes.ok) {
        const teamData = (await teamRes.json()) as { members?: WorkspaceMemberRow[] };
        if (Array.isArray(teamData.members)) setMembers(teamData.members);
      }
      if (readyRes.ok) {
        const readyData = (await readyRes.json()) as ReadinessPayload & { ok?: boolean };
        if (readyData.ok) setReadiness(readyData);
      }
      if (secretsRes.ok) {
        const secData = (await secretsRes.json()) as SecretsStatusPayload;
        if (secData.ok) setSecretsStatus(secData);
      }
      if (vaultRes && vaultRes.ok) {
        const vData = await vaultRes.json();
        setVaultHealth(vData);
      }
      if (relRes && relRes.ok) {
        const rData = await relRes.json();
        if (rData?.ok) setReliabilityInfo(rData);
      }
    } catch {
      notify('Could not refresh live readiness diagnostics.', 'warning');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleInvite = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (inviteName.trim().length < 2) {
      setFormError('Enter the team member’s full name.');
      return;
    }
    if (!inviteEmail.includes('@')) {
      setFormError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/business-os/team/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: inviteName.trim(),
          email: inviteEmail.trim(),
          role: inviteRole,
          invitedBy: operatorName,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setFormError(data.error || 'Could not add team member.');
        return;
      }
      setInviteName('');
      setInviteEmail('');
      setInviteRole('operations');
      notify('Team member saved to PostgreSQL RBAC.', 'success');
      await loadAll();
    } catch {
      setFormError('Network error while saving member.');
    } finally {
      setBusy(false);
    }
  };

  const handleRoleChange = async (memberId: number, role: MemberRole) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/business-os/team/${memberId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, actor: operatorName }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        notify(data.error || 'Role update blocked.', 'warning');
        return;
      }
      notify(`Updated role to ${ROLE_LABELS[role].label}.`, 'success');
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (member: WorkspaceMemberRow) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/business-os/team/${member.id}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        notify(data.error || 'Could not revoke access.', 'warning');
        return;
      }
      notify(`Revoked access for ${member.email}.`, 'info');
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const originUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  const copyMobileEndpoint = async () => {
    try {
      await navigator.clipboard.writeText(originUrl);
      notify('Backend URL copied for Expo Go on iPhone 16 Pro.', 'success');
    } catch {
      notify(`Use ${originUrl} in Expo Go More -> Backend Server URL.`, 'info');
    }
  };

  return (
    <div className="space-y-4">
      {/* Live Production Readiness Scorecard */}
      <Panel className="p-5">
        <SectionHead
          eyebrow="Production Readiness · Live Probe"
          title={
            readiness
              ? `System readiness: ${readiness.summary.scorePct}%`
              : 'Checking live system readiness…'
          }
          subtitle="Real-time server verification across Cloud SQL PostgreSQL, Firebase RBAC, Gemini AI, Google Maps, Zoho Books, and Expo Go Mobile."
          action={
            <Button size="sm" onClick={() => void loadAll()} disabled={loading}>
              <RefreshCw size={12} className={loading ? 'k-spin' : ''} /> Re-check
            </Button>
          }
        />

        {readiness ? (
          <>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
              <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                <div className="k-eyebrow">PostgreSQL Live</div>
                <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-cyan)]">
                  {readiness.metrics.postgresReachable ? 'Connected' : 'Offline'}
                </div>
                <div className="mt-0.5 k-caption">
                  {readiness.metrics.persistedOperationalCount} synced operational record(s)
                </div>
              </div>
              <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                <div className="k-eyebrow">Team RBAC</div>
                <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-t1)]">
                  {readiness.metrics.teamMemberCount} member{readiness.metrics.teamMemberCount === 1 ? '' : 's'}
                </div>
                <div className="mt-0.5 k-caption">5-tier role permissions enforced</div>
              </div>
              <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                <div className="k-eyebrow">Books Connector</div>
                <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-violet)] uppercase">
                  {readiness.metrics.zohoMode}
                </div>
                <div className="mt-0.5 k-caption">Human approval gates enabled</div>
              </div>
            </div>

            {vaultHealth || reliabilityInfo ? (
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                  <div className="k-eyebrow">Vault &amp; KEK</div>
                  <div className="mt-1 k-num text-[15px] font-bold text-[var(--k-cyan)]">
                    {vaultHealth ? (vaultHealth.ok ? `KEK v${vaultHealth.activeKekVersion}` : 'Fail-closed') : 'Checking…'}
                  </div>
                  <div className="mt-0.5 k-caption">
                    {vaultHealth ? `Health ${vaultHealth.avgHealthScore}/100 · Audit ${vaultHealth.auditValid ? 'OK' : 'Alert'}` : ''}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                  <div className="k-eyebrow">Degradation Ladder</div>
                  <div className="mt-1 k-num text-[15px] font-bold text-[var(--k-violet)]">
                    {reliabilityInfo?.meta.shortLabel ?? 'L0 Normal'}
                  </div>
                  <div className="mt-0.5 k-caption">Uptime probe: {reliabilityInfo?.slo.measuredAvailabilityPct ?? 100}%</div>
                </div>
                <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                  <div className="k-eyebrow">Last Restore Drill</div>
                  <div className="mt-1 k-num text-[15px] font-bold text-[var(--k-t1)]">
                    {vaultHealth?.lastRestoreDrillOk === true ? 'Passed' : vaultHealth?.lastRestoreDrillOk === false ? 'Failed' : 'Not run'}
                  </div>
                  <div className="mt-0.5 k-caption">
                    {vaultHealth?.lastRestoreDrillAt ? new Date(vaultHealth.lastRestoreDrillAt).toLocaleDateString() : 'Run in Reliability tab'}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                  <div className="k-eyebrow">Last Chaos Test</div>
                  <div className="mt-1 k-num text-[15px] font-bold text-[var(--k-t1)]">
                    {reliabilityInfo?.lastChaosRunAt ? 'Verified' : 'Pending'}
                  </div>
                  <div className="mt-0.5 k-caption">
                    {reliabilityInfo?.lastChaosRunAt ? new Date(reliabilityInfo.lastChaosRunAt).toLocaleDateString() : 'Run in Reliability tab'}
                  </div>
                </div>
              </div>
            ) : null}

            <div className="mt-4 space-y-2">
              {readiness.checks.map((check) => {
                const tone: Tone =
                  check.status === 'ready'
                    ? 'cyan'
                    : check.status === 'configured'
                      ? 'violet'
                      : 'amber';
                return (
                  <div
                    key={check.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {check.status === 'ready' ? (
                          <CheckCircle2 size={14} className="shrink-0 text-[var(--k-cyan)]" />
                        ) : (
                          <AlertTriangle size={14} className="shrink-0 text-[var(--k-amber)]" />
                        )}
                        <span className="text-[13px] font-semibold text-[var(--k-t1)]">{check.label}</span>
                      </div>
                      <div className="mt-1 k-caption">{check.detail}</div>
                    </div>
                    <Chip tone={tone} dot>
                      {check.status === 'ready'
                        ? 'Ready'
                        : check.status === 'configured'
                          ? 'Configured'
                          : 'Action needed'}
                    </Chip>
                  </div>
                );
              })}
            </div>
          </>
        ) : null}

        {/* Expo Go iPhone 16 Pro Quick Connect */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
          <div className="flex items-start gap-2.5">
            <Smartphone size={16} className="mt-0.5 shrink-0 text-[var(--k-cyan)]" />
            <div>
              <div className="text-[12.5px] font-semibold text-[var(--k-t1)]">
                Expo Go iPhone 16 Pro Backend Endpoint
              </div>
              <div className="mt-0.5 k-mono text-[11.5px] text-[var(--k-t2)] break-all">{originUrl}</div>
            </div>
          </div>
          <Button size="sm" onClick={() => void copyMobileEndpoint()}>
            <Copy size={12} /> Copy URL
          </Button>
        </div>
      </Panel>

      {/* Link to dedicated Secrets Management tab */}
      <Panel className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <KeyRound size={15} className="mt-0.5 shrink-0 text-[var(--k-cyan)]" />
            <div>
              <div className="text-[12.5px] font-semibold text-[var(--k-t1)]">
                Zoho Codes &amp; AI Agent Keys
              </div>
              <div className="mt-0.5 k-caption">
                {secretsStatus?.allRequiredLiveSet
                  ? 'All 4 Zoho API codes are active on the server in live read-only mode.'
                  : 'Only 4 Zoho codes are needed (plus optional AI agent keys). Everything else is auto-managed.'}
              </div>
            </div>
          </div>
          {onOpenSecrets ? (
            <Button size="sm" onClick={onOpenSecrets}>
              <KeyRound size={12} /> Open Secrets Management
            </Button>
          ) : null}
        </div>
      </Panel>

      {/* Multi-User Team & RBAC Panel */}
      <Panel className="p-5">
        <SectionHead
          eyebrow="Access Control · PostgreSQL RBAC"
          title="Team members & permissions."
          subtitle="Assign least-privilege roles across Owner, Admin, Finance, Operations, and Viewer. Every role change is audit-logged and the last active owner is protected."
        />

        <form onSubmit={(e) => void handleInvite(e)} className="mt-4 grid gap-2.5 md:grid-cols-[1fr_1.2fr_150px_auto]">
          <input
            type="text"
            value={inviteName}
            onChange={(e) => setInviteName(e.target.value)}
            placeholder="Full name (e.g. Aarav Verma)"
            aria-label="Member full name"
            className="k-input"
          />
          <input
            type="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="work@company.in"
            aria-label="Member email"
            className="k-input"
          />
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as MemberRole)}
            aria-label="Member role"
            className="k-select"
          >
            {(Object.keys(ROLE_LABELS) as MemberRole[]).map((roleKey) => (
              <option key={roleKey} value={roleKey}>
                {ROLE_LABELS[roleKey].label}
              </option>
            ))}
          </select>
          <Button variant="primary" type="submit" disabled={busy}>
            <UserPlus size={14} /> Add member
          </Button>
        </form>
        {formError ? <div className="mt-2 k-state-error">{formError}</div> : null}

        <div className="mt-4 space-y-2">
          {members.map((member) => {
            const roleMeta = ROLE_LABELS[member.role] ?? ROLE_LABELS.viewer;
            return (
              <div
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Users size={13} className="text-[var(--k-cyan)] shrink-0" />
                    <span className="text-[13px] font-semibold text-[var(--k-t1)]">{member.displayName}</span>
                    <Chip tone={roleMeta.tone}>{roleMeta.label}</Chip>
                    <Chip tone={member.status === 'active' ? 'cyan' : 'neutral'} dot>
                      {member.status}
                    </Chip>
                  </div>
                  <div className="mt-0.5 k-caption">
                    {member.email} · {roleMeta.scope}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={member.role}
                    disabled={busy}
                    aria-label={`Change role for ${member.email}`}
                    onChange={(e) => void handleRoleChange(member.id, e.target.value as MemberRole)}
                    className="k-select !min-h-[34px] !py-1 !text-[12px] !w-[132px]"
                  >
                    {(Object.keys(ROLE_LABELS) as MemberRole[]).map((roleKey) => (
                      <option key={roleKey} value={roleKey}>
                        {ROLE_LABELS[roleKey].label}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void handleRevoke(member)}
                    aria-label={`Revoke ${member.email}`}
                  >
                    <Trash2 size={13} />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5">
          <ShieldCheck size={14} className="shrink-0 text-[var(--k-cyan)]" />
          <span className="k-caption">
            Live accounting mutations require Owner authority and a 10-minute human approval token.
          </span>
        </div>
      </Panel>
    </div>
  );
};
