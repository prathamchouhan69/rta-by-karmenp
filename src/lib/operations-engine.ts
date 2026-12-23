export const OPERATIONAL_DOMAINS = [
  'invoice',
  'project',
  'vehicle',
  'material',
  'gate',
  'person',
  'client',
  'document',
] as const;

export type OperationalDomain = (typeof OPERATIONAL_DOMAINS)[number];

export const ROLE_TIERS = ['owner', 'manager', 'staff'] as const;
export type RoleTier = (typeof ROLE_TIERS)[number];

export const MEMBER_ROLES = [
  'owner',
  'manager',
  'staff',
  'admin',
  'accountant',
  'finance',
  'operations',
  'viewer',
] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export const ROLE_RANK: Record<RoleTier, number> = {
  staff: 1,
  manager: 2,
  owner: 3,
};

/**
 * Maps canonical or legacy role strings to the strict 3-tier RBAC model:
 * - owner: full read/write/modify/admin access
 * - manager: oversee workflows, edit records, moderate tasks & approvals
 * - staff: restricted to viewing, editing, and managing assigned operational tasks
 */
export function normalizeMemberRole(role: string | undefined | null): RoleTier {
  const clean = (role ?? '').trim().toLowerCase();
  if (clean === 'owner' || clean === 'admin') return 'owner';
  if (clean === 'manager' || clean === 'accountant' || clean === 'finance' || clean === 'operations') {
    return 'manager';
  }
  return 'staff';
}

export function hasMinimumRole(role: string | undefined | null, required: RoleTier): boolean {
  const actualTier = normalizeMemberRole(role);
  return ROLE_RANK[actualTier] >= ROLE_RANK[required];
}

export function canAccessAssignedTask(
  role: string | undefined | null,
  userEmail: string | undefined | null,
  taskAssignedEmail: string | undefined | null,
): boolean {
  const tier = normalizeMemberRole(role);
  if (tier === 'owner' || tier === 'manager') return true;
  if (!userEmail || !taskAssignedEmail) return false;
  return userEmail.trim().toLowerCase() === taskAssignedEmail.trim().toLowerCase();
}

export type RoleAction =
  | 'view_workspace'
  | 'view_bank_balances'
  | 'edit_operations'
  | 'edit_assigned_tasks'
  | 'edit_finance'
  | 'approve_gates'
  | 'manage_team'
  | 'approve_live_writes'
  | 'manage_secrets';

export const ROLE_PERMISSIONS: Record<MemberRole, readonly RoleAction[]> = {
  owner: [
    'view_workspace',
    'view_bank_balances',
    'edit_operations',
    'edit_assigned_tasks',
    'edit_finance',
    'approve_gates',
    'manage_team',
    'approve_live_writes',
    'manage_secrets',
  ],
  manager: [
    'view_workspace',
    'view_bank_balances',
    'edit_operations',
    'edit_assigned_tasks',
    'edit_finance',
    'approve_gates',
  ],
  staff: ['view_workspace', 'edit_assigned_tasks'],
  admin: [
    'view_workspace',
    'view_bank_balances',
    'edit_operations',
    'edit_assigned_tasks',
    'edit_finance',
    'approve_gates',
    'manage_team',
    'approve_live_writes',
    'manage_secrets',
  ],
  accountant: ['view_workspace', 'view_bank_balances', 'edit_assigned_tasks', 'edit_finance', 'approve_gates'],
  finance: ['view_workspace', 'view_bank_balances', 'edit_assigned_tasks', 'edit_finance', 'approve_gates'],
  operations: ['view_workspace', 'edit_assigned_tasks', 'edit_operations', 'approve_gates'],
  viewer: ['view_workspace'],
};

export function canPerformRoleAction(role: MemberRole, action: RoleAction): boolean {
  const allowed = ROLE_PERMISSIONS[role];
  return Boolean(allowed && allowed.includes(action));
}

export interface TeamMemberGuardInput {
  id: number;
  role: string;
  status: string;
}

export function canModifyOrRevokeMember(
  members: TeamMemberGuardInput[],
  targetId: number,
  nextRole?: MemberRole,
  nextStatus?: string,
): { ok: boolean; reason?: string } {
  const target = members.find((m) => m.id === targetId);
  if (!target) {
    return { ok: false, reason: 'Member not found.' };
  }
  const activeOwners = members.filter((m) => m.role === 'owner' && m.status === 'active');
  const isTargetActiveOwner = target.role === 'owner' && target.status === 'active';
  const removingOwnerPrivileges =
    (nextRole !== undefined && nextRole !== 'owner') ||
    (nextStatus !== undefined && nextStatus !== 'active') ||
    (nextRole === undefined && nextStatus === undefined);

  if (isTargetActiveOwner && removingOwnerPrivileges && activeOwners.length <= 1) {
    return {
      ok: false,
      reason: 'Cannot demote or revoke the last active workspace owner.',
    };
  }
  return { ok: true };
}

export interface PersistedRecordRow {
  externalId: string;
  payload: Record<string, unknown>;
}

export function mergeOperationalRecords<T extends { id: string }>(
  baseItems: readonly T[],
  persistedRows: readonly PersistedRecordRow[],
): T[] {
  if (!persistedRows.length) return [...baseItems];

  const byId = new Map<string, Record<string, unknown>>();
  for (const row of persistedRows) {
    byId.set(row.externalId, row.payload);
  }

  const seen = new Set<string>();
  const mergedExisting = baseItems.map((item) => {
    const override = byId.get(item.id);
    seen.add(item.id);
    if (!override) return item;
    return { ...item, ...override, id: item.id } as T;
  });

  const newlyCreated: T[] = [];
  for (const row of persistedRows) {
    if (!seen.has(row.externalId)) {
      newlyCreated.push({ ...row.payload, id: row.externalId } as T);
      seen.add(row.externalId);
    }
  }

  return [...newlyCreated, ...mergedExisting];
}

export interface ReadinessCheckItem {
  id: string;
  label: string;
  category: 'infrastructure' | 'security' | 'ai' | 'integrations' | 'mobile';
  status: 'ready' | 'configured' | 'action_needed';
  weight: number;
  detail: string;
  actionHint?: string;
}

export function computeReadinessSummary(checks: ReadinessCheckItem[]): {
  scorePct: number;
  readyCount: number;
  totalCount: number;
  tier: 'production_ready' | 'live_with_optional_connectors' | 'setup_required';
} {
  const totalWeight = checks.reduce((sum, item) => sum + item.weight, 0);
  if (totalWeight <= 0) {
    return { scorePct: 0, readyCount: 0, totalCount: 0, tier: 'setup_required' };
  }
  let earned = 0;
  let readyCount = 0;
  for (const check of checks) {
    if (check.status === 'ready') {
      earned += check.weight;
      readyCount += 1;
    } else if (check.status === 'configured') {
      earned += check.weight * 0.7;
    }
  }
  const scorePct = Math.round((earned / totalWeight) * 100);
  const tier =
    scorePct >= 95
      ? 'production_ready'
      : scorePct >= 80
        ? 'live_with_optional_connectors'
        : 'setup_required';
  return { scorePct, readyCount, totalCount: checks.length, tier };
}
