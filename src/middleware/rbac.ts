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
}

/**
 * Pure role resolution helper (unit-testable without DB or Express).
 * Priority order:
 * 1. Verified owner email (requires email_verified === true to prevent spoofing)
 * 2. Active PostgreSQL workspace_members record (when supplied)
 * 3. Verified Firebase custom claim `role` (ONLY if explicitly present and valid)
 * 4. Least-privilege default: `staff`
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

export async function attachRbacRole(req: RbacRequest, _res: Response, next: NextFunction): Promise<void> {
  if (!req.user) {
    next();
    return;
  }

  let dbMemberRole: string | null = null;
  if (isPostgresConfigured() && req.user.email && req.user.email_verified === true) {
    try {
      const workspace = await ensureBusinessWorkspace();
      const member = await getWorkspaceMemberByEmail(workspace.id, req.user.email);
      dbMemberRole = member?.role ?? null;
    } catch (err) {
      console.error('RBAC database lookup failed; falling back to least-privilege check:', err);
    }
  }

  req.userRole = resolveEffectiveRole({
    email: req.user.email,
    emailVerified: req.user.email_verified,
    dbMemberRole,
    customClaimRole: (req.user as Record<string, unknown>).role,
  });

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
