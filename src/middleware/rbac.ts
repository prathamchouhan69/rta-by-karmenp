import type { NextFunction, Response } from 'express';
import {
  canPerformRoleAction,
  hasMinimumRole,
  normalizeMemberRole,
  type RoleAction,
  type RoleTier,
} from '../lib/operations-engine.ts';
import {
  ensureBusinessWorkspace,
  getWorkspaceMemberByEmail,
  isPostgresConfigured,
} from '../db/business-os.ts';
import type { AuthRequest } from './auth.ts';

import { deriveVerifiedActor } from '../lib/policy-engine.ts';

export type AccountAccessState = 'approved' | 'pending_approval' | 'revoked';

const FALLBACK_OWNER_EMAILS = ['prathamchouhan73@gmail.com', 'karmenterprises69@gmail.com'] as const;

export function parseOwnerEmails(raw?: string | undefined): string[] {
  const parsed = (raw ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : [...FALLBACK_OWNER_EMAILS];
}

export const DEFAULT_OWNER_EMAILS: string[] = parseOwnerEmails(process.env.KARM_OWNER_EMAIL);
export const DEFAULT_OWNER_EMAIL = DEFAULT_OWNER_EMAILS[0];

export interface RbacRequest extends AuthRequest {
  userRole?: RoleTier;
  accountAccessState?: AccountAccessState;
  canViewBankBalances?: boolean;
}

/**
 * Pure role resolution helper (kept for backwards compatibility with existing unit tests).
 * For strict launch access checks blocking unapproved accounts, use `deriveVerifiedActor()`.
 */
export function resolveEffectiveRole(input: {
  email?: string | undefined;
  emailVerified?: boolean | undefined;
  dbMemberRole?: string | null | undefined;
  customClaimRole?: unknown;
  ownerEmail?: string | undefined;
  ownerEmails?: string[] | undefined;
}): RoleTier {
  const cleanEmail = (input.email ?? '').trim().toLowerCase();
  const allowedOwners = input.ownerEmails?.length
    ? input.ownerEmails.map((entry) => entry.trim().toLowerCase()).filter(Boolean)
    : input.ownerEmail
      ? parseOwnerEmails(input.ownerEmail)
      : DEFAULT_OWNER_EMAILS;

  if (cleanEmail && input.emailVerified === true && allowedOwners.includes(cleanEmail)) {
    return 'owner';
  }

  if (input.dbMemberRole) {
    return normalizeMemberRole(input.dbMemberRole);
  }

  if (typeof input.customClaimRole === 'string' && input.customClaimRole.trim()) {
    return normalizeMemberRole(input.customClaimRole);
  }

  return 'staff';
}

export async function attachRbacRole(req: RbacRequest, res: Response, next: NextFunction): Promise<void> {
  if (!req.user) {
    next();
    return;
  }

  let dbMembership: {
    role?: string | null;
    status?: string | null;
    displayName?: string | null;
    canViewBankBalances?: boolean | null;
  } | null = null;

  if (isPostgresConfigured() && req.user.email && req.user.email_verified === true) {
    try {
      const workspace = await ensureBusinessWorkspace();
      const member = await getWorkspaceMemberByEmail(workspace.id, req.user.email);
      if (member) {
        dbMembership = {
          role: member.role,
          status: member.status,
          displayName: member.displayName ?? null,
          canViewBankBalances: Boolean(member.canViewBankBalances),
        };
      }
    } catch (err) {
      console.error('RBAC database lookup failed; failing closed:', err);
    }
  }

  // Strictly block unverified, unapproved, or revoked Google accounts once Neon membership DB is active
  if (isPostgresConfigured()) {
    const tokenName =
      typeof (req.user as unknown as { name?: unknown }).name === 'string'
        ? (req.user as unknown as { name: string }).name
        : undefined;
    const derived = deriveVerifiedActor({
      token: {
        uid: req.user.uid,
        email: req.user.email,
        email_verified: req.user.email_verified,
        ...(tokenName ? { name: tokenName } : {}),
      },
      membership: dbMembership,
      ownerEmails: DEFAULT_OWNER_EMAILS,
    });

    if (!derived.ok) {
      req.accountAccessState = derived.code === 'ACCOUNT_REVOKED' ? 'revoked' : 'pending_approval';
      req.canViewBankBalances = false;
      res.status(derived.status).json({
        ok: false,
        code: derived.code,
        error: derived.error,
      });
      return;
    }

    req.accountAccessState = 'approved';
    req.userRole = derived.actor.role;
    req.canViewBankBalances = derived.actor.canViewBankBalances;
    next();
    return;
  }

  req.accountAccessState = 'approved';
  req.userRole = resolveEffectiveRole({
    email: req.user.email,
    emailVerified: req.user.email_verified,
    dbMemberRole: dbMembership?.role ?? null,
    customClaimRole: (req.user as Record<string, unknown>).role,
  });
  req.canViewBankBalances = req.userRole === 'owner' || req.userRole === 'manager';
  next();
}

export function requireRole(minimumRole: RoleTier) {
  return (req: RbacRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ ok: false, error: 'Unauthorized: Authentication required.' });
      return;
    }
    const actualRole = req.userRole ?? 'staff';
    if (!hasMinimumRole(actualRole, minimumRole)) {
      res.status(403).json({
        ok: false,
        error: `Forbidden: "${minimumRole}" access required (current role: "${actualRole}").`,
      });
      return;
    }
    next();
  };
}

export function requireAction(action: RoleAction) {
  return (req: RbacRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ ok: false, error: 'Unauthorized: Authentication required.' });
      return;
    }
    const actualRole = req.userRole ?? 'staff';
    if (!canPerformRoleAction(actualRole, action)) {
      res.status(403).json({
        ok: false,
        error: `Forbidden: role "${actualRole}" cannot perform "${action}".`,
      });
      return;
    }
    next();
  };
}
