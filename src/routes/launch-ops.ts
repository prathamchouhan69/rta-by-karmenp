import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import express, { Router, type Request, type Response } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, isPostgresConfigured } from '../db/index.ts';
import {
  aiProviderQuotas,
  aiUsageLogs,
  businessAuditLogs,
  businessWorkspaces,
  karmApprovalRequests,
  karmBackupStatus,
  karmFiles,
  operationalRecords,
  workspaceMembers,
} from '../db/schema.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { DEFAULT_OWNER_EMAILS, type RbacRequest } from '../middleware/rbac.ts';
import {
  canApproveRequest,
  canManageMemberRoleChange,
  canViewSensitiveBankData,
  deriveVerifiedActor,
  evaluateApprovalRequestPolicy,
  evaluateRecordEditPermission,
  isSensitiveLinkedRecordType,
  supportsZohoDelete,
  type ApprovalActionType,
  type VerifiedActor,
} from '../lib/policy-engine.ts';
import { checkNeonWriteQuota, measurePostgresStorage } from '../lib/neon-storage-guard.ts';
import {
  classifyUploadOutcome,
  evaluateDriveQuota,
  MAX_UPLOAD_BYTES,
  validateUploadFile,
} from '../lib/drive-storage.ts';
import {
  runSafeSingleBackupReplacement,
  SINGLE_BACKUP_OBJECT_NAME,
  type BackupDriveAdapter,
} from '../lib/backup-engine.ts';
import { getPublicRoutingSnapshot } from '../lib/ai-router.ts';
import { shouldAllowAccountRotation } from '../lib/ai-privacy-guard.ts';
import {
  createInMemoryQuotaStore,
  getFourAgentStatusSnapshot,
  runFourAgentAdvisoryCompletion,
  type AiProviderCategory,
  type FourAgentQuotaStatus,
  type QuotaStoreAdapter,
} from '../lib/four-agent-router.ts';
import { getPoolSafe } from './launch-ops-pool.ts';

const APPROVAL_ACTION_TYPES = [
  'staff_draft_create',
  'invoice_send',
  'invoice_void',
  'zoho_record_delete',
  'file_delete',
] as const;

const createApprovalSchema = z.object({
  actionType: z.enum(APPROVAL_ACTION_TYPES),
  resourceType: z.string().min(1).max(64),
  resourceId: z.string().min(1).max(160),
  idempotencyKey: z.string().min(8).max(160).optional(),
  previewSummary: z.string().min(3).max(500),
  payload: z.record(z.string(), z.unknown()).default({}),
});

const rejectApprovalSchema = z.object({
  reason: z.string().min(1).max(400).default('Rejected by reviewer.'),
});

const validateUploadSchema = z.object({
  fileName: z.string().min(1).max(180),
  declaredMimeType: z.string().max(128).default(''),
  contentBase64: z.string().min(1).max(Math.ceil((MAX_UPLOAD_BYTES * 4) / 3) + 64),
  linkedRecordType: z.string().min(1).max(64),
  linkedRecordId: z.string().min(1).max(160),
});

const deleteFileSchema = z.object({
  confirmed: z.boolean().optional(),
});

function paramString(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
}

function constantTimeMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = createHash('sha256').update(provided).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

function isDriveConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_DRIVE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim() &&
      process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim() &&
      process.env.GOOGLE_DRIVE_FOLDER_ID?.trim(),
  );
}

function getOwnerEmails(): string[] {
  const raw = process.env.KARM_OWNER_EMAIL?.trim();
  const extra = process.env.OWNER_EMAILS?.trim();
  const combined = [raw, extra].filter(Boolean).join(',');
  if (!combined) return DEFAULT_OWNER_EMAILS;
  return Array.from(
    new Set(
      combined
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  );
}

async function resolveDefaultWorkspaceId(): Promise<number | null> {
  if (!isPostgresConfigured()) return null;
  const [ws] = await db
    .select({ id: businessWorkspaces.id })
    .from(businessWorkspaces)
    .orderBy(businessWorkspaces.id)
    .limit(1);
  return ws?.id ?? null;
}

async function resolveVerifiedActor(
  req: Request,
): Promise<{ ok: true; actor: VerifiedActor; workspaceId: number | null } | { ok: false; status: 401 | 403; code: string; error: string }> {
  const authReq = req as AuthRequest & RbacRequest;
  const token = authReq.user;
  const ownerEmails = getOwnerEmails();
  const workspaceId = await resolveDefaultWorkspaceId().catch(() => null);

  let membership: {
    role?: string | null;
    status?: string | null;
    displayName?: string | null;
    canViewBankBalances?: boolean | null;
  } | null = null;

  if (token?.email && isPostgresConfigured() && workspaceId !== null) {
    const email = token.email.trim().toLowerCase();
    const rows = await db
      .select({
        role: workspaceMembers.role,
        status: workspaceMembers.status,
        displayName: workspaceMembers.displayName,
        canViewBankBalances: workspaceMembers.canViewBankBalances,
      })
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.email, email)))
      .limit(1)
      .catch(() => []);
    membership = rows[0] ?? null;
  }

  const tokenName = token && typeof (token as unknown as { name?: unknown }).name === 'string'
    ? (token as unknown as { name: string }).name
    : undefined;
  const derived = deriveVerifiedActor({
    token: token
      ? {
          uid: token.uid,
          email: token.email,
          email_verified: token.email_verified,
          ...(tokenName ? { name: tokenName } : {}),
        }
      : undefined,
    membership,
    ownerEmails,
  });
  if (!derived.ok) return derived;
  return { ok: true, actor: derived.actor, workspaceId };
}

async function writeAudit(input: {
  workspaceId: number | null;
  actor: VerifiedActor;
  category: string;
  action: string;
  detail: string;
  metadata?: Record<string, unknown>;
}) {
  if (!isPostgresConfigured() || input.workspaceId === null) return;
  try {
    await db.insert(businessAuditLogs).values({
      workspaceId: input.workspaceId,
      actor: input.actor.email,
      role: input.actor.role,
      category: input.category,
      action: input.action,
      detail: input.detail.slice(0, 600),
      metadata: input.metadata ?? null,
    });
  } catch {
    /* non-fatal when DB migration is pending */
  }
}

async function getDriveAccessToken(): Promise<string> {
  const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID?.trim() ?? '';
  const clientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim() ?? '';
  const refreshToken = process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim() ?? '';
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) {
    throw new Error(`Google Drive token refresh failed (${res.status}).`);
  }
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('Google Drive OAuth response omitted access_token.');
  }
  return data.access_token;
}

function createGoogleDriveBackupAdapter(folderId: string): BackupDriveAdapter {
  const authHeader = async () => ({ Authorization: `Bearer ${await getDriveAccessToken()}` });
  return {
    async findLatest() {
      const q = encodeURIComponent(`name='${SINGLE_BACKUP_OBJECT_NAME}' and '${folderId}' in parents and trashed=false`);
      const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=5`, {
        headers: await authHeader(),
      });
      if (!res.ok) return null;
      const body = (await res.json()) as { files?: Array<{ id: string }> };
      return body.files?.[0] ? { id: body.files[0].id } : null;
    },
    async uploadStaging(name, content) {
      const boundary = `karm_${randomUUID()}`;
      const metadata = JSON.stringify({ name, parents: [folderId], mimeType: 'application/octet-stream' });
      const multipart =
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
        `--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n${content}\r\n` +
        `--${boundary}--`;
      const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
        method: 'POST',
        headers: {
          ...(await authHeader()),
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipart,
      });
      if (!res.ok) throw new Error(`Drive staging upload failed (${res.status}).`);
      const body = (await res.json()) as { id?: string };
      if (!body.id) throw new Error('Drive staging upload returned no file ID.');
      return { id: body.id };
    },
    async downloadObject(id) {
      const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media`, {
        headers: await authHeader(),
      });
      if (!res.ok) throw new Error(`Drive read-back verification failed (${res.status}).`);
      return res.text();
    },
    async renameToLatest(id, targetName) {
      const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          ...(await authHeader()),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: targetName }),
      });
      if (!res.ok) throw new Error(`Drive backup promotion failed (${res.status}).`);
    },
    async deleteObject(id) {
      await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: await authHeader(),
      });
    },
  };
}

async function fetchDriveQuota() {
  if (!isDriveConfigured()) {
    return evaluateDriveQuota(undefined);
  }
  try {
    const token = await getDriveAccessToken();
    const res = await fetch('https://www.googleapis.com/drive/v3/about?fields=storageQuota', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return evaluateDriveQuota(undefined);
    const body = (await res.json()) as { storageQuota?: { usage?: string; limit?: string } };
    const used = body.storageQuota?.usage ? Number(body.storageQuota.usage) : NaN;
    const limit = body.storageQuota?.limit ? Number(body.storageQuota.limit) : NaN;
    return evaluateDriveQuota({ usedBytes: used, limitBytes: limit });
  } catch {
    return evaluateDriveQuota(undefined);
  }
}

export const MODULE_COVERAGE_MATRIX = [
  { module: 'Dashboard / BI Home', surface: 'web+mobile', source: 'Zoho Books proxy + KARM Neon', permission: 'staff+ (bank masked without grant)', status: 'live_when_configured' },
  { module: 'Money / Banking', surface: 'web', source: 'Zoho Books proxy', permission: 'owner/manager or Staff with canViewBankBalances', status: 'gated_permission' },
  { module: 'Customers / Clients', surface: 'web', source: 'Zoho Books proxy + KARM Neon', permission: 'staff view; assigned edit; manager/owner edit', status: 'live_when_configured' },
  { module: 'Vendors', surface: 'web', source: 'Zoho Books proxy + KARM Neon', permission: 'staff view; assigned edit; manager/owner edit', status: 'live_when_configured' },
  { module: 'Documents / Files', surface: 'web', source: 'Google Workspace Drive + karm_files', permission: 'record-linked; manager delete needs Owner approval', status: 'setup_required_drive_oauth' },
  { module: 'Approvals Queue', surface: 'web', source: 'karm_approval_requests (Neon)', permission: 'manager/owner; send/void/delete need Owner', status: 'ready_after_db_migration' },
  { module: 'Projects / Fleet / Materials / Gates / People', surface: 'web', source: 'operational_records (Neon)', permission: 'staff view + assigned edit; drafts need Manager', status: 'ready_after_db_migration' },
  { module: 'Flux AI / AI Suite', surface: 'web+mobile', source: 'Free-tier-only AI router + redaction', permission: 'advisory only; no direct Zoho writes', status: 'free_only_guard_active' },
  { module: 'ZohoParity / CommandDeck / Workspace', surface: 'web', source: 'Zoho Books + KARM Neon', permission: 'owner/manager (staff read-only)', status: 'live_when_configured' },
  { module: 'Atlas / Charts / Gallery / MotionLab / SelfTest / WebVitals', surface: 'web', source: 'Client diagnostics / internal UI', permission: 'staff+ (no mock KPIs presented as live)', status: 'internal_utility' },
  { module: 'Settings / Lock / Login', surface: 'web+mobile', source: 'Firebase Auth + workspace_members', permission: 'verified Google account + approved membership', status: 'requires_firebase_console_check' },
  { module: 'Pipeline / Meetings / MoreSettings', surface: 'mobile', source: 'Configurable EXPO_PUBLIC_API_URL + KARM API', permission: 'verified Firebase token', status: 'requires_render_url_config' },
] as const;

export function createLaunchOpsRouter(): Router {
  const router = Router();
  // 16mb accommodates up to 10MB binary files encoded as base64 (~13.4MB JSON body)
  router.use(express.json({ limit: '16mb' }));

  // 1. Storage & free-tier quota status
  router.get('/storage/quota', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    if (auth.actor.role === 'staff') {
      res.status(403).json({ ok: false, code: 'FORBIDDEN', error: 'Storage telemetry is restricted to Owner and Manager.' });
      return;
    }

    let postgres: Awaited<ReturnType<typeof measurePostgresStorage>> | null = null;
    let postgresError: string | null = null;
    if (isPostgresConfigured()) {
      try {
        const pool = getPoolSafe();
        postgres = await measurePostgresStorage((sqlText) => pool.query(sqlText));
      } catch (err) {
        postgresError = err instanceof Error ? err.message : 'Unable to query pg_database_size.';
      }
    }
    const drive = await fetchDriveQuota();
    res.json({
      ok: true,
      postgres: postgres ?? {
        status: 'unconfigured',
        ownerAlert: postgresError ?? 'Configure DATABASE_URL (Neon Free PostgreSQL) to measure storage usage.',
        computeQuota: {
          status: 'unmeasurable_from_app',
          note: 'Neon remaining free-tier compute hours cannot be read from standard SQL; check Neon Console → Usage.',
        },
      },
      drive,
    });
  });

  // 2. Explicit bank-balance permission check for Staff UI gating
  router.get('/bank-balances/access', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    const allowed = canViewSensitiveBankData(auth.actor);
    if (!allowed) {
      res.status(403).json({
        ok: false,
        code: 'BANK_BALANCE_FORBIDDEN',
        allowed: false,
        error: 'Bank balances and sensitive financial reports require explicit Owner or Manager permission.',
      });
      return;
    }
    res.json({ ok: true, allowed: true, role: auth.actor.role });
  });

  // 3. Durable in-app approval queue
  router.get('/approvals', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    if (!isPostgresConfigured() || auth.workspaceId === null) {
      res.json({ ok: true, persisted: false, setupRequired: 'Run Neon PostgreSQL migration for karm_approval_requests.', items: [] });
      return;
    }
    try {
      const rows = await db
        .select()
        .from(karmApprovalRequests)
        .where(eq(karmApprovalRequests.workspaceId, auth.workspaceId))
        .orderBy(desc(karmApprovalRequests.createdAt))
        .limit(100);
      const visible =
        auth.actor.role === 'staff'
          ? rows.filter((r) => r.requesterEmail.toLowerCase() === auth.actor.email.toLowerCase())
          : rows;
      res.json({ ok: true, persisted: true, items: visible });
    } catch {
      res.status(503).json({
        ok: false,
        code: 'MIGRATION_REQUIRED',
        error: 'Approval table karm_approval_requests is not yet migrated in PostgreSQL.',
      });
    }
  });

  router.post('/approvals', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    const parsed = createApprovalSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid approval request payload.', details: parsed.error.flatten() });
      return;
    }
    const policy = evaluateApprovalRequestPolicy({
      requester: auth.actor,
      actionType: parsed.data.actionType as ApprovalActionType,
      resourceType: parsed.data.resourceType,
    });
    if (!policy.ok) {
      res.status(403).json({ ok: false, code: 'POLICY_DENIED', error: policy.error });
      return;
    }
    if (parsed.data.actionType === 'zoho_record_delete' && !supportsZohoDelete(parsed.data.resourceType)) {
      res.status(400).json({ ok: false, code: 'UNSUPPORTED_DELETE_TYPE', error: 'Safe delete is not supported for this Zoho resource type.' });
      return;
    }
    if (!isPostgresConfigured() || auth.workspaceId === null) {
      res.status(503).json({
        ok: false,
        code: 'DB_UNCONFIGURED',
        error: 'Configure and migrate Neon PostgreSQL before creating persistent approval requests.',
      });
      return;
    }

    const idempotencyKey = parsed.data.idempotencyKey ?? `req-${randomUUID()}`;
    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify({
          actionType: parsed.data.actionType,
          resourceType: parsed.data.resourceType,
          resourceId: parsed.data.resourceId,
          payload: parsed.data.payload,
          requester: auth.actor.email,
        }),
      )
      .digest('hex');

    try {
      const guard = await checkNeonWriteQuota((sqlText) => getPoolSafe().query(sqlText));
      if (!guard.allowed) {
        res.status(507).json({
          ok: false,
          code: 'NEON_STORAGE_WRITE_BLOCKED',
          error: guard.assessment.ownerAlert,
          quota: guard.assessment,
        });
        return;
      }
    } catch {
      /* continue to surface exact DB error below if unmigrated */
    }

    try {
      const [inserted] = await db
        .insert(karmApprovalRequests)
        .values({
          workspaceId: auth.workspaceId,
          requestKey: idempotencyKey,
          actionType: parsed.data.actionType,
          resourceType: parsed.data.resourceType,
          resourceId: parsed.data.resourceId,
          idempotencyKey,
          requestFingerprint: fingerprint,
          payload: parsed.data.payload,
          previewSummary: parsed.data.previewSummary,
          requesterEmail: auth.actor.email,
          requesterRole: auth.actor.role,
          requiredApproverRole: policy.requiredApproverRole,
          status: 'pending',
        })
        .returning();

      await writeAudit({
        workspaceId: auth.workspaceId,
        actor: auth.actor,
        category: 'approval',
        action: 'request_created',
        detail: `Queued ${parsed.data.actionType} for ${parsed.data.resourceType}:${parsed.data.resourceId} (needs ${policy.requiredApproverRole})`,
        metadata: { requestId: inserted?.id, idempotencyKey, requiredApproverRole: policy.requiredApproverRole },
      });

      res.status(201).json({ ok: true, item: inserted, directExecuteAllowed: policy.directExecuteAllowed });
    } catch (err) {
      const pgCode =
        (err as { code?: string; cause?: { code?: string } } | null)?.code ??
        (err as { code?: string; cause?: { code?: string } } | null)?.cause?.code;
      if (pgCode === '23505') {
        const [existing] = await db
          .select()
          .from(karmApprovalRequests)
          .where(
            and(
              eq(karmApprovalRequests.workspaceId, auth.workspaceId),
              eq(karmApprovalRequests.requestKey, idempotencyKey),
            ),
          )
          .limit(1)
          .catch(() => []);
        if (existing) {
          res.status(200).json({
            ok: true,
            deduplicated: true,
            item: existing,
            directExecuteAllowed: policy.directExecuteAllowed,
          });
          return;
        }
      }
      res.status(503).json({
        ok: false,
        code: 'APPROVAL_PERSIST_FAILED',
        error: 'Could not save approval request (ensure karm_approval_requests migration has been applied).',
      });
    }
  });

  router.post('/approvals/:id/approve', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    const id = Number.parseInt(paramString(req.params.id), 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid approval ID.' });
      return;
    }
    if (!isPostgresConfigured() || auth.workspaceId === null) {
      res.status(503).json({ ok: false, code: 'DB_UNCONFIGURED', error: 'Neon PostgreSQL is not configured.' });
      return;
    }
    const [existing] = await db
      .select()
      .from(karmApprovalRequests)
      .where(and(eq(karmApprovalRequests.id, id), eq(karmApprovalRequests.workspaceId, auth.workspaceId)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Approval request not found.' });
      return;
    }
    if (existing.status !== 'pending') {
      res.status(409).json({ ok: false, error: `Approval request is already ${existing.status}.` });
      return;
    }
    const decision = canApproveRequest({
      approver: auth.actor,
      requesterEmail: existing.requesterEmail,
      requiredApproverRole: existing.requiredApproverRole === 'owner' ? 'owner' : 'manager',
    });
    if (!decision.ok) {
      res.status(403).json({ ok: false, code: 'APPROVAL_DENIED', error: decision.error });
      return;
    }
    const [updated] = await db
      .update(karmApprovalRequests)
      .set({
        status: 'approved',
        approvedByEmail: auth.actor.email,
        approvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(karmApprovalRequests.id, id),
          eq(karmApprovalRequests.workspaceId, auth.workspaceId),
          eq(karmApprovalRequests.status, 'pending'),
        ),
      )
      .returning();

    if (!updated) {
      res.status(409).json({
        ok: false,
        code: 'APPROVAL_CONFLICT',
        error: 'Approval request was already decided by another request.',
      });
      return;
    }

    await writeAudit({
      workspaceId: auth.workspaceId,
      actor: auth.actor,
      category: 'approval',
      action: 'request_approved',
      detail: `Approved ${existing.actionType} #${id} (${existing.resourceType}:${existing.resourceId})`,
      metadata: { requestId: id, requesterEmail: existing.requesterEmail, note: 'Execution remains manual/live-gated; no live Zoho write auto-executed.' },
    });
    res.json({ ok: true, item: updated });
  });

  router.post('/approvals/:id/reject', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    const id = Number.parseInt(paramString(req.params.id), 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid approval ID.' });
      return;
    }
    const parsed = rejectApprovalSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid rejection payload.' });
      return;
    }
    if (!isPostgresConfigured() || auth.workspaceId === null) {
      res.status(503).json({ ok: false, code: 'DB_UNCONFIGURED', error: 'Neon PostgreSQL is not configured.' });
      return;
    }
    const [existing] = await db
      .select()
      .from(karmApprovalRequests)
      .where(and(eq(karmApprovalRequests.id, id), eq(karmApprovalRequests.workspaceId, auth.workspaceId)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Approval request not found.' });
      return;
    }
    if (existing.status !== 'pending') {
      res.status(409).json({ ok: false, error: `Approval request is already ${existing.status}.` });
      return;
    }
    if (auth.actor.role === 'staff' || (existing.requiredApproverRole === 'owner' && auth.actor.role !== 'owner')) {
      res.status(403).json({ ok: false, error: 'Insufficient role to reject this approval request.' });
      return;
    }
    const [updated] = await db
      .update(karmApprovalRequests)
      .set({
        status: 'rejected',
        approvedByEmail: auth.actor.email,
        rejectedReason: parsed.data.reason,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(karmApprovalRequests.id, id),
          eq(karmApprovalRequests.workspaceId, auth.workspaceId),
          eq(karmApprovalRequests.status, 'pending'),
        ),
      )
      .returning();

    if (!updated) {
      res.status(409).json({
        ok: false,
        code: 'APPROVAL_CONFLICT',
        error: 'Approval request was already decided by another request.',
      });
      return;
    }

    await writeAudit({
      workspaceId: auth.workspaceId,
      actor: auth.actor,
      category: 'approval',
      action: 'request_rejected',
      detail: `Rejected ${existing.actionType} #${id}: ${parsed.data.reason}`,
    });
    res.json({ ok: true, item: updated });
  });

  // 4. Private Drive files metadata, validation, quota guard & role-gated deletion
  router.get('/files', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    if (!isPostgresConfigured() || auth.workspaceId === null) {
      res.json({ ok: true, driveConfigured: isDriveConfigured(), persisted: false, items: [] });
      return;
    }
    try {
      const rows = await db
        .select({
          id: karmFiles.id,
          fileName: karmFiles.fileName,
          mimeType: karmFiles.mimeType,
          extension: karmFiles.extension,
          sizeBytes: karmFiles.sizeBytes,
          linkedRecordType: karmFiles.linkedRecordType,
          linkedRecordId: karmFiles.linkedRecordId,
          uploadStatus: karmFiles.uploadStatus,
          orphanWarning: karmFiles.orphanWarning,
          uploadedByEmail: karmFiles.uploadedByEmail,
          createdAt: karmFiles.createdAt,
        })
        .from(karmFiles)
        .where(eq(karmFiles.workspaceId, auth.workspaceId))
        .orderBy(desc(karmFiles.createdAt))
        .limit(100);
      // File access follows the linked record's permissions; never expose public Drive URLs
      const canSeeSensitive = canViewSensitiveBankData(auth.actor);
      const visible = rows
        .filter((r) => r.uploadStatus !== 'deleted')
        .filter((r) => canSeeSensitive || !isSensitiveLinkedRecordType(r.linkedRecordType));
      res.json({
        ok: true,
        driveConfigured: isDriveConfigured(),
        persisted: true,
        items: visible.map((r) => ({ ...r, sizeBytes: r.sizeBytes.toString() })),
      });
    } catch {
      res.status(503).json({ ok: false, code: 'MIGRATION_REQUIRED', error: 'karm_files table is not migrated yet.' });
    }
  });

  // Private authorized download proxy — streams from Google Drive, never exposes public URLs
  router.get('/files/:id/download', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    const id = Number.parseInt(paramString(req.params.id), 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid file ID.' });
      return;
    }
    if (!isDriveConfigured() || !isPostgresConfigured() || auth.workspaceId === null) {
      res.status(503).json({
        ok: false,
        code: 'DOWNLOAD_STORAGE_NOT_CONFIGURED',
        error: 'Configure private GOOGLE_DRIVE_* OAuth credentials and Neon PostgreSQL to download files.',
      });
      return;
    }
    const [fileRow] = await db
      .select()
      .from(karmFiles)
      .where(and(eq(karmFiles.id, id), eq(karmFiles.workspaceId, auth.workspaceId)))
      .limit(1);
    if (!fileRow || fileRow.uploadStatus === 'deleted' || !fileRow.driveFileId) {
      res.status(404).json({ ok: false, error: 'File not found or unavailable.' });
      return;
    }
    if (isSensitiveLinkedRecordType(fileRow.linkedRecordType) && !canViewSensitiveBankData(auth.actor)) {
      res.status(403).json({
        ok: false,
        code: 'LINKED_RECORD_FORBIDDEN',
        error: 'This attachment is linked to a sensitive financial record that requires explicit Owner or Manager permission.',
      });
      return;
    }
    try {
      const token = await getDriveAccessToken();
      const driveRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileRow.driveFileId)}?alt=media`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (!driveRes.ok) {
        res.status(driveRes.status === 404 ? 404 : 502).json({
          ok: false,
          code: 'DRIVE_DOWNLOAD_FAILED',
          error: `Google Drive returned HTTP ${driveRes.status}.`,
        });
        return;
      }
      const bytes = Buffer.from(await driveRes.arrayBuffer());
      const safeDownloadName = fileRow.fileName.replace(/["\r\n]/g, '_');
      res.setHeader('Content-Type', fileRow.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.send(bytes);
    } catch (err) {
      res.status(502).json({
        ok: false,
        code: 'DRIVE_DOWNLOAD_ERROR',
        error: err instanceof Error ? err.message : 'Unable to stream file from Google Drive.',
      });
    }
  });

  router.post('/files/validate', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    const parsed = validateUploadSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid upload request.' });
      return;
    }
    const quota = await fetchDriveQuota();
    if (!quota.allowUpload) {
      res.status(507).json({ ok: false, code: 'DRIVE_QUOTA_PAUSED', error: quota.ownerAlert, quota });
      return;
    }
    const bytes = Buffer.from(parsed.data.contentBase64, 'base64');
    const validation = validateUploadFile({
      fileName: parsed.data.fileName,
      declaredMimeType: parsed.data.declaredMimeType,
      bytes,
      linkedRecordType: parsed.data.linkedRecordType,
      linkedRecordId: parsed.data.linkedRecordId,
    });
    if (!validation.ok) {
      res.status(400).json({ ok: false, code: 'FILE_VALIDATION_FAILED', error: validation.error });
      return;
    }
    const outcome = classifyUploadOutcome({
      driveFileId: null,
      zohoAttachmentId: null,
      metadataSaved: false,
      zohoAttachSupported: false,
    });
    res.json({
      ok: true,
      validation,
      driveConfigured: isDriveConfigured(),
      quota,
      uploadReady: isDriveConfigured(),
      note: isDriveConfigured()
        ? 'Validated and ready for private Google Workspace Drive upload.'
        : 'Validated locally. Configure GOOGLE_DRIVE_* OAuth env vars to store privately in Google Workspace Drive.',
      outcomePreview: outcome.status,
    });
  });

  // Q28/Q29: Private Google Workspace Drive upload + KARM metadata (zero public URLs)
  router.post('/files', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    const parsed = validateUploadSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid upload request.' });
      return;
    }
    if (isPostgresConfigured()) {
      try {
        const pool = getPoolSafe();
        const guard = await checkNeonWriteQuota((sqlText) => pool.query(sqlText));
        if (!guard.allowed) {
          res.status(507).json({ ok: false, code: 'NEON_STORAGE_WRITE_BLOCKED', error: guard.assessment.ownerAlert, quota: guard.assessment });
          return;
        }
      } catch {
        /* allow route to report exact DB state below */
      }
    }
    const quota = await fetchDriveQuota();
    if (!quota.allowUpload) {
      res.status(507).json({ ok: false, code: 'DRIVE_QUOTA_PAUSED', error: quota.ownerAlert, quota });
      return;
    }
    const bytes = Buffer.from(parsed.data.contentBase64, 'base64');
    const validation = validateUploadFile({
      fileName: parsed.data.fileName,
      declaredMimeType: parsed.data.declaredMimeType,
      bytes,
      linkedRecordType: parsed.data.linkedRecordType,
      linkedRecordId: parsed.data.linkedRecordId,
    });
    if (!validation.ok || !validation.sanitizedFileName || !validation.extension || !validation.mimeType || !validation.sizeBytes) {
      res.status(400).json({ ok: false, code: 'FILE_VALIDATION_FAILED', error: validation.error });
      return;
    }
    if (!isDriveConfigured() || !isPostgresConfigured() || auth.workspaceId === null) {
      res.status(503).json({
        ok: false,
        code: 'UPLOAD_STORAGE_NOT_CONFIGURED',
        error: 'Configure private GOOGLE_DRIVE_* OAuth credentials and migrated Neon PostgreSQL before storing files.',
      });
      return;
    }

    let driveFileId: string | null = null;
    try {
      const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID!.trim();
      const token = await getDriveAccessToken();
      const boundary = `karm_file_${randomUUID()}`;
      const metadata = JSON.stringify({
        name: validation.sanitizedFileName,
        parents: [folderId],
        mimeType: validation.mimeType,
      });
      const prefix = Buffer.from(
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
          `--${boundary}\r\nContent-Type: ${validation.mimeType}\r\n\r\n`,
        'utf8',
      );
      const suffix = Buffer.from(`\r\n--${boundary}--`, 'utf8');
      const body = Buffer.concat([prefix, bytes, suffix]);
      const uploadRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body,
      });
      if (!uploadRes.ok) {
        throw new Error(`Drive upload returned HTTP ${uploadRes.status}.`);
      }
      const uploadedJson = (await uploadRes.json()) as { id?: string };
      driveFileId = uploadedJson.id ?? null;
    } catch (err) {
      res.status(502).json({
        ok: false,
        code: 'DRIVE_UPLOAD_FAILED',
        error: err instanceof Error ? err.message : 'Google Drive upload failed.',
      });
      return;
    }

    const zohoAttachSupported = ['invoice', 'bill', 'estimate', 'purchaseorder', 'customer', 'vendor'].includes(
      parsed.data.linkedRecordType.trim().toLowerCase(),
    );
    let metadataSaved = false;
    let savedRow: { id: number } | undefined;
    const outcome = classifyUploadOutcome({
      driveFileId,
      zohoAttachmentId: null,
      metadataSaved: true,
      zohoAttachSupported,
    });
    try {
      const [inserted] = await db
        .insert(karmFiles)
        .values({
          workspaceId: auth.workspaceId,
          fileName: validation.sanitizedFileName,
          mimeType: validation.mimeType,
          extension: validation.extension,
          sizeBytes: BigInt(validation.sizeBytes),
          linkedRecordType: parsed.data.linkedRecordType.trim().toLowerCase(),
          linkedRecordId: parsed.data.linkedRecordId.trim(),
          driveFileId,
          zohoAttachmentId: null,
          uploadStatus: outcome.status === 'complete' ? 'complete' : 'partial_orphan',
          orphanWarning: outcome.orphanWarning,
          uploadedByEmail: auth.actor.email,
        })
        .returning({ id: karmFiles.id });
      savedRow = inserted;
      metadataSaved = Boolean(inserted);
    } catch {
      let rolledBack = false;
      if (driveFileId && isDriveConfigured()) {
        try {
          const rollbackToken = await getDriveAccessToken();
          const delRes = await fetch(
            `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}`,
            {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${rollbackToken}` },
            },
          );
          rolledBack = delRes.ok || delRes.status === 404;
        } catch {
          rolledBack = false;
        }
      }
      if (rolledBack) {
        res.status(500).json({
          ok: false,
          code: 'DB_METADATA_FAILED',
          error: 'Could not save file metadata in PostgreSQL. The uploaded Drive copy was rolled back cleanly.',
        });
        return;
      }
      const orphan = classifyUploadOutcome({
        driveFileId,
        zohoAttachmentId: null,
        metadataSaved: false,
        zohoAttachSupported,
      });
      res.status(500).json({
        ok: false,
        code: 'PARTIAL_UPLOAD_ORPHAN',
        status: orphan.status,
        error: orphan.orphanWarning,
      });
      return;
    }

    await writeAudit({
      workspaceId: auth.workspaceId,
      actor: auth.actor,
      category: 'files',
      action: metadataSaved ? 'file_uploaded' : 'file_upload_orphan',
      detail: `Uploaded ${validation.sanitizedFileName} (${validation.sizeBytes} bytes) linked to ${parsed.data.linkedRecordType}:${parsed.data.linkedRecordId}`,
      metadata: { fileId: savedRow?.id, driveFileId, status: outcome.status },
    });

    res.status(outcome.status === 'complete' ? 201 : 207).json({
      ok: outcome.status === 'complete',
      id: savedRow?.id,
      status: outcome.status,
      orphanWarning: outcome.orphanWarning,
      quota,
    });
  });

  router.delete('/files/:id', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    if (auth.actor.role === 'staff') {
      res.status(403).json({ ok: false, code: 'STAFF_DELETE_FORBIDDEN', error: 'Staff cannot delete files.' });
      return;
    }
    const id = Number.parseInt(paramString(req.params.id), 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid file ID.' });
      return;
    }
    if (auth.actor.role === 'manager') {
      res.status(202).json({
        ok: true,
        requiresOwnerApproval: true,
        message: 'Manager file deletions require Owner approval. Submit a file_delete request in /api/launch/approvals.',
      });
      return;
    }
    const parsed = deleteFileSchema.safeParse(req.body ?? {});
    if (!parsed.success || parsed.data.confirmed !== true) {
      res.status(400).json({ ok: false, code: 'CONFIRMATION_REQUIRED', error: 'Explicit Owner confirmation (confirmed: true) is required before deleting a file.' });
      return;
    }
    if (!isPostgresConfigured() || auth.workspaceId === null) {
      res.status(503).json({ ok: false, code: 'DB_UNCONFIGURED', error: 'Neon PostgreSQL is not configured.' });
      return;
    }
    const [existingFile] = await db
      .select({
        id: karmFiles.id,
        fileName: karmFiles.fileName,
        driveFileId: karmFiles.driveFileId,
      })
      .from(karmFiles)
      .where(and(eq(karmFiles.id, id), eq(karmFiles.workspaceId, auth.workspaceId)))
      .limit(1);
    if (!existingFile) {
      res.status(404).json({ ok: false, error: 'File metadata record not found.' });
      return;
    }

    let driveDeleted = false;
    let driveDeleteWarning: string | null = null;
    if (existingFile.driveFileId && isDriveConfigured()) {
      try {
        const token = await getDriveAccessToken();
        const delRes = await fetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existingFile.driveFileId)}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          },
        );
        if (delRes.ok || delRes.status === 404) {
          driveDeleted = true;
        } else {
          driveDeleteWarning = `Google Drive delete returned HTTP ${delRes.status}; metadata marked deleted but Drive object may remain.`;
        }
      } catch (err) {
        driveDeleteWarning = `Google Drive delete failed (${err instanceof Error ? err.message : 'network error'}); metadata marked deleted but Drive object may remain.`;
      }
    } else if (existingFile.driveFileId) {
      driveDeleteWarning = 'Google Drive credentials are not configured; only metadata was marked deleted.';
    }

    const [updated] = await db
      .update(karmFiles)
      .set({ uploadStatus: 'deleted', deletedAt: new Date() })
      .where(and(eq(karmFiles.id, id), eq(karmFiles.workspaceId, auth.workspaceId)))
      .returning({ id: karmFiles.id, fileName: karmFiles.fileName });
    if (!updated) {
      res.status(404).json({ ok: false, error: 'File metadata record not found.' });
      return;
    }
    await writeAudit({
      workspaceId: auth.workspaceId,
      actor: auth.actor,
      category: 'files',
      action: 'file_deleted',
      detail: `Owner deleted file #${updated.id} (${updated.fileName}); driveDeleted=${driveDeleted}`,
      metadata: { driveDeleted, ...(driveDeleteWarning ? { warning: driveDeleteWarning } : {}) },
    });
    res.json({
      ok: true,
      deletedId: updated.id,
      driveDeleted,
      ...(driveDeleteWarning ? { warning: driveDeleteWarning } : {}),
    });
  });

  // 5. Encrypted single-latest verified backup status & trigger (Owner OR X-Backup-Cron-Secret)
  router.get('/backups/status', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    if (auth.actor.role !== 'owner') {
      res.status(403).json({ ok: false, error: 'Backup status and recovery controls are restricted to the Owner.' });
      return;
    }
    let persistedStatus: Record<string, unknown> | null = null;
    if (isPostgresConfigured() && auth.workspaceId !== null) {
      const rows = await db
        .select()
        .from(karmBackupStatus)
        .where(eq(karmBackupStatus.workspaceId, auth.workspaceId))
        .limit(1)
        .catch(() => []);
      persistedStatus = (rows[0] as Record<string, unknown> | undefined) ?? null;
    }
    res.json({
      ok: true,
      objectName: SINGLE_BACKUP_OBJECT_NAME,
      encryptionKeyConfigured: Boolean(process.env.BACKUP_ENCRYPTION_KEY && process.env.BACKUP_ENCRYPTION_KEY.length >= 16),
      cronSecretConfigured: Boolean(process.env.BACKUP_CRON_SECRET && process.env.BACKUP_CRON_SECRET.length >= 16),
      driveConfigured: isDriveConfigured(),
      status: persistedStatus,
      singlePointOfFailureNotice:
        'Backups reside in the same Google Workspace Drive account as uploaded files. Account deletion/loss affects both copies.',
    });
  });

  router.post('/backups/trigger', async (req: Request, res: Response) => {
    const cronSecret = process.env.BACKUP_CRON_SECRET?.trim() ?? '';
    const providedCron = (req.get('x-backup-cron-secret') ?? '').trim();
    const isValidCron = cronSecret.length >= 16 && constantTimeMatch(providedCron, cronSecret);

    let workspaceId: number | null = null;
    let actor: VerifiedActor | null = null;
    if (isValidCron) {
      workspaceId = await resolveDefaultWorkspaceId().catch(() => null);
    } else {
      const auth = await resolveVerifiedActor(req);
      if (!auth.ok) {
        res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
        return;
      }
      if (auth.actor.role !== 'owner') {
        res.status(403).json({ ok: false, error: 'Only the Owner or verified backup scheduler may trigger backups.' });
        return;
      }
      actor = auth.actor;
      workspaceId = auth.workspaceId;
    }

    const encKey = process.env.BACKUP_ENCRYPTION_KEY ?? '';
    const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID?.trim() ?? '';
    if (encKey.length < 16 || !isDriveConfigured() || !folderId) {
      res.status(503).json({
        ok: false,
        code: 'BACKUP_NOT_CONFIGURED',
        error: 'Configure BACKUP_ENCRYPTION_KEY (16+ chars) and GOOGLE_DRIVE_* secrets before running live Drive backups.',
      });
      return;
    }

    const tables: Record<string, unknown[]> = {};
    if (isPostgresConfigured() && workspaceId !== null) {
      const [members, approvals, files, audits] = await Promise.all([
        db.select().from(workspaceMembers).where(eq(workspaceMembers.workspaceId, workspaceId)).catch(() => []),
        db.select().from(karmApprovalRequests).where(eq(karmApprovalRequests.workspaceId, workspaceId)).catch(() => []),
        db.select().from(karmFiles).where(eq(karmFiles.workspaceId, workspaceId)).catch(() => []),
        db.select().from(businessAuditLogs).where(eq(businessAuditLogs.workspaceId, workspaceId)).catch(() => []),
      ]);
      tables.workspace_members = members;
      tables.karm_approval_requests = approvals;
      tables.karm_files = files;
      tables.business_audit_logs = audits;
    }

    const outcome = await runSafeSingleBackupReplacement({
      adapter: createGoogleDriveBackupAdapter(folderId),
      encryptionKey: encKey,
      tables,
      safeConfig: { zohoWriteEnabled: process.env.ZOHO_WRITE_ENABLED === 'true', aiFreeOnly: process.env.AI_FREE_ONLY !== 'false' },
    });

    if (isPostgresConfigured() && workspaceId !== null) {
      try {
        await db
          .insert(karmBackupStatus)
          .values({
            workspaceId,
            lastAttemptAt: new Date(outcome.completedAt),
            lastVerifiedAt: outcome.ok ? new Date(outcome.completedAt) : null,
            lastVerifiedBackupId: outcome.verifiedBackupId ?? outcome.preservedPreviousBackupId,
            lastRecordCount: outcome.recordCount,
            ownerWarningActive: !outcome.ok,
            ownerWarningMessage: outcome.ownerWarning,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: karmBackupStatus.workspaceId,
            set: {
              lastAttemptAt: new Date(outcome.completedAt),
              ...(outcome.ok
                ? {
                    lastVerifiedAt: new Date(outcome.completedAt),
                    lastVerifiedBackupId: outcome.verifiedBackupId,
                    lastRecordCount: outcome.recordCount,
                    ownerWarningActive: false,
                    ownerWarningMessage: null,
                  }
                : {
                    ownerWarningActive: true,
                    ownerWarningMessage: outcome.ownerWarning,
                  }),
              updatedAt: new Date(),
            },
          });
      } catch {
        /* non-fatal if migration pending */
      }
      if (actor) {
        await writeAudit({
          workspaceId,
          actor,
          category: 'backup',
          action: outcome.ok ? 'backup_verified' : 'backup_failed',
          detail: outcome.ok
            ? `Verified single backup (${outcome.recordCount} records) replaced ${SINGLE_BACKUP_OBJECT_NAME}`
            : outcome.ownerWarning ?? 'Backup failed',
        });
      }
    }

    res.status(outcome.ok ? 200 : 500).json(outcome);
  });

  // 6. AI policy, 4-agent free-tier router & safe usage metadata (no prompts, no secrets)
  const fallbackQuotaStore = createInMemoryQuotaStore();

  const advisoryPromptSchema = z.object({
    prompt: z.string().min(1).max(8000),
    systemPrompt: z.string().max(1500).optional(),
    maxTokens: z.number().int().min(64).max(2048).optional(),
  });

  function createQuotaStoreForWorkspace(workspaceId: number | null): QuotaStoreAdapter {
    if (!isPostgresConfigured() || workspaceId === null) {
      return fallbackQuotaStore;
    }
    return {
      persisted: true,
      async loadSlot(provider, slotId) {
        try {
          const [row] = await db
            .select()
            .from(aiProviderQuotas)
            .where(
              and(
                eq(aiProviderQuotas.workspaceId, workspaceId),
                eq(aiProviderQuotas.provider, provider),
                eq(aiProviderQuotas.slotId, slotId),
              ),
            )
            .limit(1);
          if (!row) return null;
          return {
            provider,
            slotId: row.slotId,
            keyFingerprint: row.keyFingerprint,
            providerCategory: row.providerCategory as AiProviderCategory,
            supportsCommercialUse: row.supportsCommercialUse,
            dataTrainingWarning: row.dataTrainingWarning,
            devPrototypeOnly: row.devPrototypeOnly,
            requestsUsedDaily: row.requestsUsedDaily,
            requestsLimitDaily: row.requestsLimitDaily,
            dailyResetAt: row.dailyResetAt.toISOString(),
            requestsUsedWeekly: row.requestsUsedWeekly,
            requestsLimitWeekly: row.requestsLimitWeekly,
            weeklyResetAt: row.weeklyResetAt.toISOString(),
            requestsUsedMonthly: row.requestsUsedMonthly,
            requestsLimitMonthly: row.requestsLimitMonthly,
            monthlyResetAt: row.monthlyResetAt.toISOString(),
            tokensUsedDaily: row.tokensUsedDaily,
            tokensLimitDaily: row.tokensLimitDaily,
            cooldownUntil: row.cooldownUntil ? row.cooldownUntil.toISOString() : null,
            disabledReason: row.disabledReason ?? null,
            status: row.status as FourAgentQuotaStatus,
            lastError: row.lastError ?? null,
          };
        } catch {
          return fallbackQuotaStore.loadSlot(provider, slotId);
        }
      },
      async saveSlot(record) {
        try {
          await db
            .insert(aiProviderQuotas)
            .values({
              workspaceId,
              provider: record.provider,
              slotId: record.slotId,
              keyFingerprint: record.keyFingerprint,
              providerCategory: record.providerCategory,
              supportsCommercialUse: record.supportsCommercialUse,
              dataTrainingWarning: record.dataTrainingWarning,
              devPrototypeOnly: record.devPrototypeOnly,
              requestsUsedDaily: record.requestsUsedDaily,
              requestsLimitDaily: record.requestsLimitDaily,
              dailyResetAt: new Date(record.dailyResetAt),
              requestsUsedWeekly: record.requestsUsedWeekly,
              requestsLimitWeekly: record.requestsLimitWeekly,
              weeklyResetAt: new Date(record.weeklyResetAt),
              requestsUsedMonthly: record.requestsUsedMonthly,
              requestsLimitMonthly: record.requestsLimitMonthly,
              monthlyResetAt: new Date(record.monthlyResetAt),
              tokensUsedDaily: record.tokensUsedDaily,
              tokensLimitDaily: record.tokensLimitDaily,
              cooldownUntil: record.cooldownUntil ? new Date(record.cooldownUntil) : null,
              disabledReason: record.disabledReason,
              status: record.status,
              lastError: record.lastError,
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: [
                aiProviderQuotas.workspaceId,
                aiProviderQuotas.provider,
                aiProviderQuotas.slotId,
              ],
              set: {
                keyFingerprint: record.keyFingerprint,
                providerCategory: record.providerCategory,
                supportsCommercialUse: record.supportsCommercialUse,
                dataTrainingWarning: record.dataTrainingWarning,
                devPrototypeOnly: record.devPrototypeOnly,
                requestsUsedDaily: record.requestsUsedDaily,
                requestsLimitDaily: record.requestsLimitDaily,
                dailyResetAt: new Date(record.dailyResetAt),
                requestsUsedWeekly: record.requestsUsedWeekly,
                requestsLimitWeekly: record.requestsLimitWeekly,
                weeklyResetAt: new Date(record.weeklyResetAt),
                requestsUsedMonthly: record.requestsUsedMonthly,
                requestsLimitMonthly: record.requestsLimitMonthly,
                monthlyResetAt: new Date(record.monthlyResetAt),
                tokensUsedDaily: record.tokensUsedDaily,
                tokensLimitDaily: record.tokensLimitDaily,
                cooldownUntil: record.cooldownUntil ? new Date(record.cooldownUntil) : null,
                disabledReason: record.disabledReason,
                status: record.status,
                lastError: record.lastError,
                updatedAt: new Date(),
              },
            });
        } catch {
          await fallbackQuotaStore.saveSlot(record);
        }
      },
      async logUsage(entry) {
        try {
          await db.insert(aiUsageLogs).values({
            workspaceId,
            provider: entry.provider,
            model: entry.model,
            costTier: entry.costTier,
            latencyMs: entry.latencyMs,
            redactionCount: entry.redactionCount,
            promptLength: entry.promptLength,
            succeeded: entry.succeeded,
          });
        } catch {
          /* non-fatal if migration pending */
        }
      },
    };
  }

  router.get('/ai/agents/status', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    const quotaStore = createQuotaStoreForWorkspace(auth.workspaceId);
    const snapshot = await getFourAgentStatusSnapshot({ quotaStore });
    res.json({
      ok: true,
      advisoryOnly: true,
      envOnlyKeys: true,
      freeOnlyMode: process.env.AI_FREE_ONLY !== 'false',
      keyRotationAllowed: shouldAllowAccountRotation(),
      ...snapshot,
    });
  });

  router.post('/ai/agents/advisory', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    const parsed = advisoryPromptSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, code: 'INVALID_PROMPT', error: 'Provide a prompt between 1 and 8000 characters.' });
      return;
    }
    const quotaStore = createQuotaStoreForWorkspace(auth.workspaceId);
    const result = await runFourAgentAdvisoryCompletion({
      prompt: parsed.data.prompt,
      systemPrompt: parsed.data.systemPrompt,
      maxTokens: parsed.data.maxTokens,
      quotaStore,
    });
    if (!result.ok) {
      const status =
        result.code === 'AI_NOT_CONFIGURED'
          ? 503
          : result.paused
            ? 429
            : 400;
      res.status(status).json(result);
      return;
    }
    res.json(result);
  });

  router.get('/ai/policy', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    const routing = getPublicRoutingSnapshot();
    const fourAgents = await getFourAgentStatusSnapshot({
      quotaStore: createQuotaStoreForWorkspace(auth.workspaceId),
    });
    let recentUsage: Array<Record<string, unknown>> = [];
    if (isPostgresConfigured() && auth.workspaceId !== null) {
      recentUsage = (await db
        .select({
          provider: aiUsageLogs.provider,
          model: aiUsageLogs.model,
          costTier: aiUsageLogs.costTier,
          latencyMs: aiUsageLogs.latencyMs,
          redactionCount: aiUsageLogs.redactionCount,
          promptLength: aiUsageLogs.promptLength,
          succeeded: aiUsageLogs.succeeded,
          createdAt: aiUsageLogs.createdAt,
        })
        .from(aiUsageLogs)
        .where(eq(aiUsageLogs.workspaceId, auth.workspaceId))
        .orderBy(desc(aiUsageLogs.createdAt))
        .limit(25)
        .catch(() => [])) as Array<Record<string, unknown>>;
    }
    res.json({
      ok: true,
      freeOnlyMode: process.env.AI_FREE_ONLY !== 'false',
      allowTrialCredits: process.env.AI_ALLOW_TRIAL_CREDITS === 'true',
      keyRotationAllowed: shouldAllowAccountRotation(),
      paidProvidersBlocked: true,
      promptRedactionActive: true,
      auditRetentionPolicy: 'indefinite',
      freeQuotaGuaranteeNote: 'Provider free quotas can change at any time; AI pauses with the earliest reset timestamp when free allowances are exhausted or uncertain. Cross-provider failover prefers free_forever and OmniRoute before free_trial caps, with zero paid fallback or account rotation.',
      fourAgentRouter: fourAgents,
      providerRegistry: fourAgents.agents,
      excludedDiscontinuedProviders: fourAgents.excludedDiscontinuedProviders,
      eligibleConfiguredProviders: routing.providers
        .filter((p) => p.configured && p.costTier !== 'paid')
        .map((p) => ({
          id: p.id,
          name: p.name,
          costTier: p.costTier,
          circuitState: p.failover.circuitState,
          circuitOpenUntil: p.failover.circuitOpenUntil || null,
          healthySlots: p.failover.healthySlots,
          coolingSlots: p.failover.coolingSlots,
          rateLimits: p.failover.rateLimits,
        })),
      recentUsage,
    });
  });

  // 7. Q14/Q17/Q18/Q19/Q23: Member onboarding approval, bank-balance grant, KARM record assignment, Staff edit audit check
  const bankAccessSchema = z.object({ allowed: z.boolean() });
  const assignRecordSchema = z.object({
    domain: z.string().min(1).max(48),
    externalId: z.string().min(1).max(160),
    assignedEmail: z.string().email().max(180).nullable(),
  });
  const staffEditCheckSchema = z.object({
    domain: z.string().min(1).max(48),
    externalId: z.string().min(1).max(160),
    isNewRecord: z.boolean().default(false),
    isZohoWrite: z.boolean().default(true),
    explicitConfirmation: z.boolean().default(false),
    previewSummary: z.string().min(3).max(400).optional(),
  });

  router.get('/members', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    if (auth.actor.role === 'staff') {
      res.status(403).json({ ok: false, error: 'Only Owner or Manager may view team memberships and permissions.' });
      return;
    }
    if (!isPostgresConfigured() || auth.workspaceId === null) {
      res.json({ ok: true, persisted: false, members: [] });
      return;
    }
    try {
      const members = await db
        .select({
          id: workspaceMembers.id,
          email: workspaceMembers.email,
          displayName: workspaceMembers.displayName,
          role: workspaceMembers.role,
          status: workspaceMembers.status,
          canViewBankBalances: workspaceMembers.canViewBankBalances,
          approvedBy: workspaceMembers.approvedBy,
          approvedAt: workspaceMembers.approvedAt,
          createdAt: workspaceMembers.createdAt,
        })
        .from(workspaceMembers)
        .where(eq(workspaceMembers.workspaceId, auth.workspaceId))
        .orderBy(workspaceMembers.email);
      res.json({ ok: true, persisted: true, members });
    } catch {
      res.status(503).json({ ok: false, code: 'MIGRATION_REQUIRED', error: 'workspace_members migration is required.' });
    }
  });

  router.get('/records/assignments', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    if (!isPostgresConfigured() || auth.workspaceId === null) {
      res.json({ ok: true, source: 'karm_only', persisted: false, assignments: [] });
      return;
    }
    try {
      const rows = await db
        .select({
          domain: operationalRecords.domain,
          externalId: operationalRecords.externalId,
          assignedEmail: operationalRecords.assignedEmail,
          updatedBy: operationalRecords.updatedBy,
          updatedAt: operationalRecords.updatedAt,
        })
        .from(operationalRecords)
        .where(eq(operationalRecords.workspaceId, auth.workspaceId))
        .orderBy(desc(operationalRecords.updatedAt))
        .limit(200);
      const visible =
        auth.actor.role === 'staff'
          ? rows.filter((r) => (r.assignedEmail ?? '').toLowerCase() === auth.actor.email.toLowerCase())
          : rows;
      res.json({ ok: true, source: 'karm_only', persisted: true, assignments: visible });
    } catch {
      res.status(503).json({ ok: false, code: 'MIGRATION_REQUIRED', error: 'operational_records assigned_email migration is required.' });
    }
  });

  router.get('/audit', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    if (auth.actor.role === 'staff') {
      res.status(403).json({ ok: false, error: 'Audit history is restricted to Owner and Manager.' });
      return;
    }
    if (!isPostgresConfigured() || auth.workspaceId === null) {
      res.json({ ok: true, retentionPolicy: 'indefinite', persisted: false, logs: [] });
      return;
    }
    try {
      const logs = await db
        .select()
        .from(businessAuditLogs)
        .where(eq(businessAuditLogs.workspaceId, auth.workspaceId))
        .orderBy(desc(businessAuditLogs.createdAt))
        .limit(200);
      res.json({ ok: true, retentionPolicy: 'indefinite', persisted: true, logs });
    } catch {
      res.status(503).json({ ok: false, code: 'MIGRATION_REQUIRED', error: 'business_audit_logs table is not migrated yet.' });
    }
  });

  router.post('/members/:id/approve', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    const memberId = Number.parseInt(paramString(req.params.id), 10);
    if (!Number.isFinite(memberId) || memberId <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid member ID.' });
      return;
    }
    if (!isPostgresConfigured() || auth.workspaceId === null) {
      res.status(503).json({ ok: false, code: 'DB_UNCONFIGURED', error: 'Neon PostgreSQL is not configured.' });
      return;
    }
    const [target] = await db
      .select()
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.id, memberId), eq(workspaceMembers.workspaceId, auth.workspaceId)))
      .limit(1);
    if (!target) {
      res.status(404).json({ ok: false, error: 'Member not found.' });
      return;
    }
    if (auth.actor.role === 'manager' && target.status === 'revoked') {
      res.status(403).json({
        ok: false,
        code: 'ROLE_GUARD_DENIED',
        error: 'Managers cannot reactivate a revoked account. Ask an Owner to approve reactivation.',
      });
      return;
    }
    const activeOwnersRows = await db
      .select({ id: workspaceMembers.id })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, auth.workspaceId),
          eq(workspaceMembers.role, 'owner'),
          eq(workspaceMembers.status, 'active'),
        ),
      );
    const activeOwnerCount = Math.max(1, activeOwnersRows.length);
    const targetRole = (target.role as 'owner' | 'manager' | 'staff');
    const nextRole: 'owner' | 'manager' | 'staff' =
      auth.actor.role === 'manager' ? 'staff' : targetRole;

    const guard = canManageMemberRoleChange({
      actorRole: auth.actor.role,
      targetCurrentRole: targetRole,
      nextRole,
      activeOwnerCount,
    });
    if (!guard.ok) {
      res.status(403).json({ ok: false, code: 'ROLE_GUARD_DENIED', error: guard.error });
      return;
    }
    const [updated] = await db
      .update(workspaceMembers)
      .set({
        status: 'active',
        role: nextRole,
        approvedBy: auth.actor.email,
        approvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(workspaceMembers.id, memberId))
      .returning();
    await writeAudit({
      workspaceId: auth.workspaceId,
      actor: auth.actor,
      category: 'rbac',
      action: 'member_approved',
      detail: `Approved member ${target.email} as ${updated?.role ?? 'staff'}`,
    });
    res.json({ ok: true, member: updated });
  });

  router.post('/members/:id/bank-access', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    if (auth.actor.role === 'staff') {
      res.status(403).json({ ok: false, error: 'Only Owner or Manager may grant bank balance access.' });
      return;
    }
    const memberId = Number.parseInt(paramString(req.params.id), 10);
    const parsed = bankAccessSchema.safeParse(req.body ?? {});
    if (!Number.isFinite(memberId) || memberId <= 0 || !parsed.success) {
      res.status(400).json({ ok: false, error: 'Valid member ID and boolean allowed field are required.' });
      return;
    }
    if (!isPostgresConfigured() || auth.workspaceId === null) {
      res.status(503).json({ ok: false, code: 'DB_UNCONFIGURED', error: 'Neon PostgreSQL is not configured.' });
      return;
    }
    const [target] = await db
      .select()
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.id, memberId), eq(workspaceMembers.workspaceId, auth.workspaceId)))
      .limit(1);
    if (!target) {
      res.status(404).json({ ok: false, error: 'Member not found.' });
      return;
    }
    if (auth.actor.role === 'manager' && target.role !== 'staff') {
      res.status(403).json({ ok: false, error: 'Managers may change bank balance grants only for Staff accounts.' });
      return;
    }
    const [updated] = await db
      .update(workspaceMembers)
      .set({ canViewBankBalances: parsed.data.allowed, updatedAt: new Date() })
      .where(eq(workspaceMembers.id, memberId))
      .returning();
    await writeAudit({
      workspaceId: auth.workspaceId,
      actor: auth.actor,
      category: 'rbac',
      action: parsed.data.allowed ? 'bank_access_granted' : 'bank_access_revoked',
      detail: `${parsed.data.allowed ? 'Granted' : 'Revoked'} bank balance visibility for ${target.email}`,
    });
    res.json({ ok: true, member: updated });
  });

  router.post('/records/assign', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    if (auth.actor.role === 'staff') {
      res.status(403).json({ ok: false, error: 'Only Owner or Manager may assign records in KARM.' });
      return;
    }
    const parsed = assignRecordSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid record assignment payload.' });
      return;
    }
    if (!isPostgresConfigured() || auth.workspaceId === null) {
      res.status(503).json({ ok: false, code: 'DB_UNCONFIGURED', error: 'Neon PostgreSQL is not configured.' });
      return;
    }
    const pool = getPoolSafe();
    const quota = await checkNeonWriteQuota((sqlText) => pool.query(sqlText)).catch(() => null);
    if (quota && !quota.allowed) {
      res.status(507).json({ ok: false, code: 'NEON_STORAGE_WRITE_BLOCKED', error: quota.assessment.ownerAlert });
      return;
    }
    const normalizedAssignee = parsed.data.assignedEmail ? parsed.data.assignedEmail.trim().toLowerCase() : null;
    const domain = parsed.data.domain.trim().toLowerCase();
    const externalId = parsed.data.externalId.trim();
    // Assignments are strictly owned by KARM (never read from Zoho's assigned_to field).
    // Upsert so live Zoho records can be assigned inside KARM even before a local row exists.
    const [updated] = await db
      .insert(operationalRecords)
      .values({
        workspaceId: auth.workspaceId,
        domain,
        externalId,
        status: 'active',
        payload: { assignmentSource: 'karm_only' },
        assignedEmail: normalizedAssignee,
        updatedBy: auth.actor.email,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [operationalRecords.workspaceId, operationalRecords.domain, operationalRecords.externalId],
        set: {
          assignedEmail: normalizedAssignee,
          updatedBy: auth.actor.email,
          updatedAt: new Date(),
        },
      })
      .returning();
    await writeAudit({
      workspaceId: auth.workspaceId,
      actor: auth.actor,
      category: 'assignment',
      action: 'record_assigned',
      detail: `Assigned ${domain}:${externalId} in KARM to ${normalizedAssignee ?? 'unassigned'}`,
      metadata: { source: 'karm_only' },
    });
    res.json({ ok: true, source: 'karm_only', record: updated });
  });

  router.post('/records/staff-edit-check', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    const parsed = staffEditCheckSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid edit permission check payload.' });
      return;
    }
    let recordAssignedEmail: string | null = null;
    if (isPostgresConfigured() && auth.workspaceId !== null && !parsed.data.isNewRecord) {
      const [rec] = await db
        .select({ assignedEmail: operationalRecords.assignedEmail })
        .from(operationalRecords)
        .where(
          and(
            eq(operationalRecords.workspaceId, auth.workspaceId),
            eq(operationalRecords.domain, parsed.data.domain.trim().toLowerCase()),
            eq(operationalRecords.externalId, parsed.data.externalId.trim()),
          ),
        )
        .limit(1)
        .catch(() => []);
      recordAssignedEmail = rec?.assignedEmail ?? null;
    }
    const decision = evaluateRecordEditPermission({
      actor: auth.actor,
      recordAssignedEmail,
      isNewRecord: parsed.data.isNewRecord,
      isZohoWrite: parsed.data.isZohoWrite,
      explicitConfirmation: parsed.data.explicitConfirmation,
    });
    if (decision.allowed && parsed.data.isZohoWrite && parsed.data.explicitConfirmation) {
      await writeAudit({
        workspaceId: auth.workspaceId,
        actor: auth.actor,
        category: 'zoho_edit',
        action: 'confirmed_edit_authorized',
        detail: `Verified ${auth.actor.role} ${auth.actor.email} confirmed edit on ${parsed.data.domain}:${parsed.data.externalId}${parsed.data.previewSummary ? ` — ${parsed.data.previewSummary}` : ''}`,
      });
    }
    res.status(decision.allowed || decision.storeAsKarmDraft ? 200 : 403).json({
      ok: decision.allowed,
      actor: { email: auth.actor.email, role: auth.actor.role },
      ...decision,
    });
  });

  // 8. Concise module coverage inventory
  router.get('/modules/coverage', async (req: Request, res: Response) => {
    const auth = await resolveVerifiedActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, code: auth.code, error: auth.error });
      return;
    }
    res.json({ ok: true, modules: MODULE_COVERAGE_MATRIX });
  });

  return router;
}
