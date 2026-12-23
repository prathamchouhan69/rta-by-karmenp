import { normalizeMemberRole, type RoleTier } from './operations-engine.ts';

export interface VerifiedActor {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  role: RoleTier;
  status: 'active' | 'pending_approval' | 'invited' | 'revoked';
  canViewBankBalances: boolean;
}

export type ApprovalActionType =
  | 'staff_draft_create'
  | 'invoice_send'
  | 'invoice_void'
  | 'zoho_record_delete'
  | 'file_delete';

export type ZohoResourceType =
  | 'invoice'
  | 'bill'
  | 'customer'
  | 'vendor'
  | 'estimate'
  | 'purchaseorder'
  | 'item'
  | 'bank_account'
  | 'payment';

/**
 * Zoho Books API resources where a safe delete operation is supported.
 * Any resource NOT listed here must fail explicitly instead of faking deletion.
 */
export const ZOHO_DELETABLE_RESOURCES: ReadonlySet<ZohoResourceType> = new Set([
  'invoice',
  'bill',
  'estimate',
  'purchaseorder',
  'item',
  'customer',
  'vendor',
]);

export function supportsZohoDelete(resourceType: string): boolean {
  return ZOHO_DELETABLE_RESOURCES.has(resourceType.trim().toLowerCase() as ZohoResourceType);
}

/**
 * Derives an authenticated actor strictly from verified Firebase token + persisted membership.
 * Never trusts client-supplied userId, email, role, or assignment.
 */
export function deriveVerifiedActor(input: {
  token?: { uid?: string | undefined; email?: string | undefined; email_verified?: boolean | undefined; name?: string | undefined } | undefined;
  membership?: {
    role?: string | null;
    status?: string | null;
    displayName?: string | null;
    canViewBankBalances?: boolean | null;
  } | null;
  ownerEmails: readonly string[];
}): { ok: true; actor: VerifiedActor } | { ok: false; status: 401 | 403; code: string; error: string } {
  const uid = input.token?.uid?.trim() ?? '';
  const email = input.token?.email?.trim().toLowerCase() ?? '';
  const emailVerified = input.token?.email_verified === true;

  if (!uid || !email) {
    return {
      ok: false,
      status: 401,
      code: 'AUTH_REQUIRED',
      error: 'A verified Google/Firebase identity is required.',
    };
  }
  if (!emailVerified) {
    return {
      ok: false,
      status: 403,
      code: 'EMAIL_NOT_VERIFIED',
      error: 'Please verify your email address before accessing KARM OS.',
    };
  }

  const normalizedOwners = new Set(input.ownerEmails.map((e) => e.trim().toLowerCase()).filter(Boolean));
  if (normalizedOwners.has(email)) {
    return {
      ok: true,
      actor: {
        uid,
        email,
        emailVerified: true,
        displayName: input.membership?.displayName?.trim() || input.token?.name?.trim() || email,
        role: 'owner',
        status: 'active',
        canViewBankBalances: true,
      },
    };
  }

  if (!input.membership) {
    return {
      ok: false,
      status: 403,
      code: 'ACCOUNT_NOT_APPROVED',
      error: 'Your Google account is pending approval by an Owner or Manager.',
    };
  }

  const status = (input.membership.status ?? 'pending_approval').trim().toLowerCase();
  if (status !== 'active') {
    return {
      ok: false,
      status: 403,
      code: status === 'revoked' ? 'ACCOUNT_REVOKED' : 'ACCOUNT_NOT_APPROVED',
      error:
        status === 'revoked'
          ? 'Your access to KARM OS has been revoked.'
          : 'Your account must be approved by an Owner or Manager before access is granted.',
    };
  }

  const role = normalizeMemberRole(input.membership.role);
  return {
    ok: true,
    actor: {
      uid,
      email,
      emailVerified: true,
      displayName: input.membership.displayName?.trim() || input.token?.name?.trim() || email,
      role,
      status: 'active',
      canViewBankBalances: role === 'owner' || role === 'manager' || input.membership.canViewBankBalances === true,
    },
  };
}

export function canManageMemberRoleChange(input: {
  actorRole: RoleTier;
  targetCurrentRole: RoleTier;
  nextRole: RoleTier;
  activeOwnerCount: number;
  isRevokingOrDeleting?: boolean;
}): { ok: boolean; error?: string } {
  const { actorRole, targetCurrentRole, nextRole, activeOwnerCount, isRevokingOrDeleting } = input;

  if (actorRole === 'staff') {
    return { ok: false, error: 'Staff cannot manage team members or permissions.' };
  }

  if (actorRole === 'manager') {
    if (targetCurrentRole === 'owner' || targetCurrentRole === 'manager') {
      return { ok: false, error: 'Managers cannot modify Owner or Manager accounts.' };
    }
    if (nextRole !== 'staff') {
      return { ok: false, error: 'Managers can only approve or onboard Staff accounts (cannot promote to Manager or Owner).' };
    }
    return { ok: true };
  }

  // Owner safeguards: never remove or demote last active Owner
  if (
    targetCurrentRole === 'owner' &&
    activeOwnerCount <= 1 &&
    (isRevokingOrDeleting || nextRole !== 'owner')
  ) {
    return { ok: false, error: 'Cannot demote or revoke the last active Owner.' };
  }

  return { ok: true };
}

export function evaluateRecordEditPermission(input: {
  actor: VerifiedActor;
  recordAssignedEmail?: string | null;
  isNewRecord: boolean;
  isZohoWrite: boolean;
  explicitConfirmation: boolean;
}): {
  allowed: boolean;
  requiresApprovalRole: 'manager' | 'owner' | null;
  storeAsKarmDraft: boolean;
  reason?: string;
} {
  const { actor, recordAssignedEmail, isNewRecord, isZohoWrite, explicitConfirmation } = input;

  if (actor.status !== 'active') {
    return { allowed: false, requiresApprovalRole: null, storeAsKarmDraft: false, reason: 'Account is not active.' };
  }

  if (actor.role === 'owner' || actor.role === 'manager') {
    if (isZohoWrite && !explicitConfirmation) {
      return {
        allowed: false,
        requiresApprovalRole: null,
        storeAsKarmDraft: false,
        reason: 'Explicit confirmation is required before modifying Zoho Books.',
      };
    }
    return { allowed: true, requiresApprovalRole: null, storeAsKarmDraft: false };
  }

  // Staff rules
  if (isNewRecord) {
    if (isZohoWrite) {
      return {
        allowed: false,
        requiresApprovalRole: 'manager',
        storeAsKarmDraft: true,
        reason: 'Staff-created records stay as KARM drafts until approved by a Manager.',
      };
    }
    return { allowed: true, requiresApprovalRole: 'manager', storeAsKarmDraft: true };
  }

  const assigned = (recordAssignedEmail ?? '').trim().toLowerCase();
  if (!assigned || assigned !== actor.email.toLowerCase()) {
    return {
      allowed: false,
      requiresApprovalRole: null,
      storeAsKarmDraft: false,
      reason: 'Staff may edit only records assigned to them.',
    };
  }

  if (isZohoWrite && !explicitConfirmation) {
    return {
      allowed: false,
      requiresApprovalRole: null,
      storeAsKarmDraft: false,
      reason: 'Explicit confirmation by the assigned Staff member is required before updating Zoho Books.',
    };
  }

  return { allowed: true, requiresApprovalRole: null, storeAsKarmDraft: false };
}

export function canViewSensitiveBankData(actor: VerifiedActor): boolean {
  if (actor.status !== 'active') return false;
  if (actor.role === 'owner' || actor.role === 'manager') return true;
  return actor.canViewBankBalances === true;
}

const SENSITIVE_RECORD_TYPE_RE = /(bank|statement|financial_report|cashflow|balance_sheet|profit_loss|pnl|ledger|treasury)/i;

export function isSensitiveLinkedRecordType(recordType: string | null | undefined): boolean {
  return SENSITIVE_RECORD_TYPE_RE.test((recordType ?? '').trim());
}

export function evaluateApprovalRequestPolicy(input: {
  requester: VerifiedActor;
  actionType: ApprovalActionType;
  resourceType?: string;
}): {
  ok: boolean;
  requiredApproverRole: 'manager' | 'owner';
  directExecuteAllowed: boolean;
  error?: string;
} {
  const { requester, actionType, resourceType } = input;

  if (actionType === 'zoho_record_delete' && resourceType && !supportsZohoDelete(resourceType)) {
    return {
      ok: false,
      requiredApproverRole: 'owner',
      directExecuteAllowed: false,
      error: `Safe delete is not supported for Zoho resource type "${resourceType}".`,
    };
  }

  if (actionType === 'staff_draft_create') {
    if (requester.role === 'owner' || requester.role === 'manager') {
      return { ok: true, requiredApproverRole: 'manager', directExecuteAllowed: true };
    }
    return { ok: true, requiredApproverRole: 'manager', directExecuteAllowed: false };
  }

  // invoice_send, invoice_void, zoho_record_delete, file_delete
  if (requester.role === 'staff' && (actionType === 'zoho_record_delete' || actionType === 'file_delete')) {
    return {
      ok: false,
      requiredApproverRole: 'owner',
      directExecuteAllowed: false,
      error: 'Staff cannot delete Zoho records or files.',
    };
  }

  if (requester.role === 'owner') {
    return { ok: true, requiredApproverRole: 'owner', directExecuteAllowed: true };
  }

  return { ok: true, requiredApproverRole: 'owner', directExecuteAllowed: false };
}

export function canApproveRequest(input: {
  approver: VerifiedActor;
  requesterEmail: string;
  requiredApproverRole: 'manager' | 'owner';
}): { ok: boolean; error?: string } {
  const { approver, requesterEmail, requiredApproverRole } = input;

  if (approver.status !== 'active') {
    return { ok: false, error: 'Approver account is not active.' };
  }
  if (requiredApproverRole === 'owner' && approver.role !== 'owner') {
    return { ok: false, error: 'Explicit Owner approval is required for this action.' };
  }
  if (requiredApproverRole === 'manager' && approver.role === 'staff') {
    return { ok: false, error: 'Manager or Owner approval is required for this action.' };
  }
  if (approver.email.toLowerCase() === requesterEmail.trim().toLowerCase() && approver.role !== 'owner') {
    return { ok: false, error: 'Self-approval is not allowed.' };
  }
  return { ok: true };
}
