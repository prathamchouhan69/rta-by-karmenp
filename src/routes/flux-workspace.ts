/**
 * Advanced Flux Workspace API (`/api/flux-workspace`).
 *
 * Provides:
 * - Confirmed CRUD on internal KARM records (task, goal, note, slash_command, briefing_schedule)
 * - Action Preview -> Confirm -> Execute -> Undo flow (Zoho writes remain strictly preview + approval-gated)
 * - IST security & action audit log viewer
 * - Live AI provider health console (10- and 13-provider pools + secret-free failover dry-run)
 * - Zoho Books sandbox read-only acceptance checker
 */
import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import type { RbacRequest } from '../middleware/rbac.ts';
import {
  BUILTIN_SLASH_COMMANDS,
  formatIstTimestamp,
  getKarmDurableStore,
  verifyActionApprovalToken,
  type WorkspaceRecordKind,
} from '../lib/karm-durable-pg.ts';
import {
  describeTenProviders,
  describeUnifiedProviders,
} from '../lib/ten-provider-router.ts';
import { getPublicRoutingSnapshot, simulateFailoverScenario } from '../lib/ai-router.ts';

const RECORD_KINDS = ['task', 'goal', 'note', 'slash_command', 'briefing_schedule'] as const;
const recordKindSchema = z.enum(RECORD_KINDS);

const createRecordBodySchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    status: z.string().trim().min(1).max(40).optional(),
    data: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

const updateRecordBodySchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    status: z.string().trim().min(1).max(40).optional(),
    data: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

const previewActionSchema = z
  .object({
    targetSystem: z.enum(['karm', 'zoho']),
    operation: z.enum(['create', 'edit', 'delete']),
    resourceKind: z.enum([...RECORD_KINDS, 'zoho_draft']),
    resourceId: z.string().trim().max(120).optional(),
    title: z.string().trim().max(200).optional(),
    status: z.string().trim().max(40).optional(),
    summary: z.string().trim().min(3).max(300),
    data: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

const confirmActionSchema = z
  .object({
    approvalToken: z.string().trim().min(8).max(128),
    confirmed: z.literal(true),
  })
  .strict();

const dryRunSchema = z
  .object({
    taskType: z.enum(['chat', 'analysis', 'extraction', 'coding', 'summary']).default('chat'),
    providerId: z.string().trim().max(40).optional(),
    simulate429Count: z.number().int().min(0).max(5).default(1),
  })
  .strict();

function resolveActor(req: Request): { actorKey: string; deviceId: string } {
  const rbacReq = req as RbacRequest;
  const raw = rbacReq.user?.email || rbacReq.user?.uid || 'anonymous-local';
  const actorKey = raw.trim().toLowerCase().slice(0, 120);
  const deviceId = String(req.headers['x-device-id'] || 'web').slice(0, 64);
  return { actorKey, deviceId };
}

function getZohoSandboxStatus() {
  const mode = (process.env.ZOHO_MODE || 'mock').trim().toLowerCase();
  const dc = (process.env.ZOHO_DC || 'in').trim().toLowerCase();
  const required = ['ZOHO_CLIENT_ID', 'ZOHO_CLIENT_SECRET', 'ZOHO_REFRESH_TOKEN', 'ZOHO_ORG_ID'] as const;
  const missing = required.filter((k) => {
    const v = (process.env[k] || '').trim();
    return !v || v.startsWith('replace-') || v.startsWith('MY_');
  });
  return {
    mode: mode === 'live' ? 'live' : 'practice',
    dc,
    configured: missing.length === 0,
    missingEnvVars: missing,
    writeEnabled: process.env.ZOHO_WRITE_ENABLED === 'true',
  };
}

export function createFluxWorkspaceRouter(): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: '128kb' }));

  // Durable store summary & built-in commands
  router.get('/meta', async (req: Request, res: Response) => {
    const store = getKarmDurableStore();
    const { actorKey } = resolveActor(req);
    const [customCommands, schedules, recentActions] = await Promise.all([
      store.listRecords('slash_command', actorKey),
      store.listRecords('briefing_schedule', actorKey),
      store.listActions(actorKey, 15),
    ]);
    res.json({
      ok: true,
      storageBackend: store.backend,
      timeIst: formatIstTimestamp(),
      builtinCommands: BUILTIN_SLASH_COMMANDS,
      customCommands,
      schedules,
      recentActions: recentActions.map(({ approvalTokenHash: _h, ...safe }) => safe),
      zoho: getZohoSandboxStatus(),
    });
  });

  // Live AI provider health (10 + 13 pools together, secret-free)
  router.get('/providers/health', (_req: Request, res: Response) => {
    const tenPool = describeTenProviders();
    const thirteenPool = describeUnifiedProviders();
    const routing = getPublicRoutingSnapshot();
    const activeMode = process.env.FLUX_PROVIDER_MODE === '10' ? '10' : '13';
    res.json({
      ok: true,
      timeIst: formatIstTimestamp(),
      activeMode,
      aiFreeOnly: process.env.AI_FREE_ONLY !== 'false',
      allowTrialProviders: process.env.ALLOW_TRIAL_PROVIDERS === 'true',
      configuredTenCount: tenPool.filter((p) => p.configured).length,
      configuredThirteenCount: thirteenPool.filter((p) => p.configured).length,
      tenProviders: tenPool,
      thirteenProviders: thirteenPool,
      routing,
    });
  });

  router.post('/providers/dry-run', (req: Request, res: Response) => {
    const parsed = dryRunSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(422).json({ ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid dry-run payload.' });
      return;
    }
    const result = simulateFailoverScenario(parsed.data.providerId);
    res.json({ ok: true, timeIst: formatIstTimestamp(), result });
  });

  // Zoho Books sandbox acceptance checks (strictly read-only!)
  router.get('/zoho/acceptance', (_req: Request, res: Response) => {
    const status = getZohoSandboxStatus();
    res.json({
      ok: true,
      checkedAtIst: formatIstTimestamp(),
      ...status,
      checks: [
        {
          name: 'env_credentials',
          ok: status.configured,
          detail: status.configured
            ? `All 4 Zoho OAuth variables set (DC=${status.dc})`
            : `Missing: ${status.missingEnvVars.join(', ')}`,
        },
        {
          name: 'write_safety_lock',
          ok: true,
          detail: status.writeEnabled
            ? 'Zoho draft-write enabled (still requires human confirmation token)'
            : 'Zoho write locked to read-only / preview mode',
        },
      ],
    });
  });

  router.post('/zoho/acceptance/run', async (req: Request, res: Response) => {
    const { actorKey, deviceId } = resolveActor(req);
    const status = getZohoSandboxStatus();
    const store = getKarmDurableStore();
    const checks: Array<{ name: string; ok: boolean; detail: string }> = [
      {
        name: 'env_credentials',
        ok: status.configured,
        detail: status.configured
          ? `All 4 Zoho OAuth variables set (DC=${status.dc})`
          : `Missing: ${status.missingEnvVars.join(', ')}`,
      },
    ];

    if (status.configured) {
      try {
        const { ZohoBooksClient, selectZohoOrganization } = await import('../../apps/proxy/src/zoho-client.mjs');
        const client = new ZohoBooksClient(process.env);
        const orgRes = (await client.request('GET', 'organizations', { includeOrganization: false })) as {
          organizations?: Array<{ name?: string; organization_id?: string }>;
        };
        const org = selectZohoOrganization(orgRes.organizations, process.env.ZOHO_ORG_ID);
        checks.push({
          name: 'organization_read',
          ok: Boolean(org),
          detail: org ? `Matched "${org.name ?? 'organization'}"` : 'Configured ZOHO_ORG_ID not found',
        });
        for (const [label, path] of [
          ['contacts_read', 'contacts'],
          ['items_read', 'items'],
          ['taxes_read', 'settings/taxes'],
          ['invoices_read', 'invoices'],
        ] as const) {
          try {
            const payload = (await client.request('GET', path, { query: { per_page: 5 } })) as Record<string, unknown>;
            const key = path.split('/').pop() ?? path;
            const rows = Array.isArray(payload[key]) ? payload[key] : [];
            checks.push({ name: label, ok: true, detail: `Read ${rows.length} record(s) (verbatim strings preserved)` });
          } catch (err) {
            checks.push({
              name: label,
              ok: false,
              detail: err instanceof Error ? err.message : `Failed to read ${path}`,
            });
          }
        }
      } catch (err) {
        checks.push({
          name: 'organization_read',
          ok: false,
          detail: err instanceof Error ? err.message : 'Zoho OAuth connection failed',
        });
      }
    } else {
      checks.push({
        name: 'sandbox_skipped',
        ok: true,
        detail: 'Running in practice mode; add Zoho sandbox keys to run live read checks.',
      });
    }

    await store.recordAudit({
      deviceId,
      route: '/api/flux-workspace/zoho/acceptance/run',
      actor: actorKey,
      action: 'zoho_acceptance_run',
      resource: 'zoho',
      result: checks.every((c) => c.ok) ? 'pass' : 'warn',
      summary: `Ran ${checks.length} read-only Zoho acceptance checks`,
    });

    res.json({
      ok: checks.every((c) => c.ok),
      checkedAtIst: formatIstTimestamp(),
      mode: status.mode,
      checks,
    });
  });

  // IST Audit log endpoint
  router.get('/audit', async (req: Request, res: Response) => {
    const store = getKarmDurableStore();
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const entries = await store.listAudit(limit);
    res.json({ ok: true, backend: store.backend, entries });
  });

  // Internal KARM Records CRUD (task, goal, note, slash_command, briefing_schedule)
  router.get('/records/:kind', async (req: Request, res: Response) => {
    const kindParsed = recordKindSchema.safeParse(req.params.kind);
    if (!kindParsed.success) {
      res.status(400).json({ ok: false, error: 'Unsupported record kind.' });
      return;
    }
    const { actorKey } = resolveActor(req);
    const includeDeleted = req.query.includeDeleted === 'true';
    const records = await getKarmDurableStore().listRecords(kindParsed.data, actorKey, includeDeleted);
    res.json({ ok: true, backend: getKarmDurableStore().backend, records });
  });

  router.post('/records/:kind', async (req: Request, res: Response) => {
    const kindParsed = recordKindSchema.safeParse(req.params.kind);
    if (!kindParsed.success) {
      res.status(400).json({ ok: false, error: 'Unsupported record kind.' });
      return;
    }
    const bodyParsed = createRecordBodySchema.safeParse(req.body ?? {});
    if (!bodyParsed.success) {
      res.status(422).json({ ok: false, error: bodyParsed.error.issues[0]?.message ?? 'Invalid record payload.' });
      return;
    }
    const { actorKey, deviceId } = resolveActor(req);
    const store = getKarmDurableStore();
    const record = await store.createRecord({
      kind: kindParsed.data,
      ownerKey: actorKey,
      title: bodyParsed.data.title,
      ...(bodyParsed.data.status ? { status: bodyParsed.data.status } : {}),
      ...(bodyParsed.data.data ? { data: bodyParsed.data.data } : {}),
    });
    await store.recordAudit({
      deviceId,
      route: `/api/flux-workspace/records/${kindParsed.data}`,
      actor: actorKey,
      action: 'create',
      resource: `${kindParsed.data}:${record.id}`,
      result: 'ok',
      summary: `Created ${kindParsed.data}: ${record.title}`,
    });
    res.status(201).json({ ok: true, record });
  });

  router.put('/records/:kind/:id', async (req: Request, res: Response) => {
    const kindParsed = recordKindSchema.safeParse(req.params.kind);
    if (!kindParsed.success) {
      res.status(400).json({ ok: false, error: 'Unsupported record kind.' });
      return;
    }
    const bodyParsed = updateRecordBodySchema.safeParse(req.body ?? {});
    if (!bodyParsed.success) {
      res.status(422).json({ ok: false, error: bodyParsed.error.issues[0]?.message ?? 'Invalid update payload.' });
      return;
    }
    const { actorKey, deviceId } = resolveActor(req);
    const store = getKarmDurableStore();
    const existing = await store.getRecord(String(req.params.id));
    if (!existing || existing.kind !== kindParsed.data || existing.ownerKey !== actorKey) {
      res.status(404).json({ ok: false, error: 'Record not found.' });
      return;
    }
    const record = await store.updateRecord(existing.id, {
      ...(bodyParsed.data.title !== undefined ? { title: bodyParsed.data.title } : {}),
      ...(bodyParsed.data.status !== undefined ? { status: bodyParsed.data.status } : {}),
      ...(bodyParsed.data.data !== undefined ? { data: bodyParsed.data.data } : {}),
    });
    await store.recordAudit({
      deviceId,
      route: `/api/flux-workspace/records/${kindParsed.data}/${existing.id}`,
      actor: actorKey,
      action: 'edit',
      resource: `${kindParsed.data}:${existing.id}`,
      result: 'ok',
      summary: `Updated ${kindParsed.data}: ${record?.title ?? existing.title}`,
    });
    res.json({ ok: true, record });
  });

  router.delete('/records/:kind/:id', async (req: Request, res: Response) => {
    const kindParsed = recordKindSchema.safeParse(req.params.kind);
    if (!kindParsed.success) {
      res.status(400).json({ ok: false, error: 'Unsupported record kind.' });
      return;
    }
    const { actorKey, deviceId } = resolveActor(req);
    const store = getKarmDurableStore();
    const existing = await store.getRecord(String(req.params.id));
    if (!existing || existing.kind !== kindParsed.data || existing.ownerKey !== actorKey) {
      res.status(404).json({ ok: false, error: 'Record not found.' });
      return;
    }
    const record = await store.softDeleteRecord(existing.id);
    await store.recordAudit({
      deviceId,
      route: `/api/flux-workspace/records/${kindParsed.data}/${existing.id}`,
      actor: actorKey,
      action: 'delete',
      resource: `${kindParsed.data}:${existing.id}`,
      result: 'ok',
      summary: `Deleted ${kindParsed.data}: ${existing.title} (recoverable via Undo)`,
    });
    res.json({ ok: true, record });
  });

  router.post('/records/:kind/:id/restore', async (req: Request, res: Response) => {
    const kindParsed = recordKindSchema.safeParse(req.params.kind);
    if (!kindParsed.success) {
      res.status(400).json({ ok: false, error: 'Unsupported record kind.' });
      return;
    }
    const { actorKey, deviceId } = resolveActor(req);
    const store = getKarmDurableStore();
    const existing = await store.getRecord(String(req.params.id));
    if (!existing || existing.kind !== kindParsed.data || existing.ownerKey !== actorKey) {
      res.status(404).json({ ok: false, error: 'Record not found.' });
      return;
    }
    const record = await store.restoreRecord(existing.id);
    await store.recordAudit({
      deviceId,
      route: `/api/flux-workspace/records/${kindParsed.data}/${existing.id}/restore`,
      actor: actorKey,
      action: 'restore',
      resource: `${kindParsed.data}:${existing.id}`,
      result: 'ok',
      summary: `Restored ${kindParsed.data}: ${existing.title}`,
    });
    res.json({ ok: true, record });
  });

  // Action Preview -> Confirm -> Execute -> Undo workflow
  router.get('/actions', async (req: Request, res: Response) => {
    const { actorKey } = resolveActor(req);
    const actions = await getKarmDurableStore().listActions(actorKey, 50);
    res.json({
      ok: true,
      backend: getKarmDurableStore().backend,
      actions: actions.map(({ approvalTokenHash: _h, ...safe }) => safe),
    });
  });

  router.post('/actions/preview', async (req: Request, res: Response) => {
    const parsed = previewActionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(422).json({ ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid action preview payload.' });
      return;
    }
    const { actorKey, deviceId } = resolveActor(req);
    const store = getKarmDurableStore();
    let beforeState: Record<string, unknown> | null = null;
    if (parsed.data.targetSystem === 'karm' && parsed.data.resourceId) {
      const existing = await store.getRecord(parsed.data.resourceId);
      if (existing && existing.ownerKey === actorKey) {
        beforeState = {
          id: existing.id,
          kind: existing.kind,
          title: existing.title,
          status: existing.status,
          data: existing.data,
          deletedAt: existing.deletedAt,
        };
      }
    }
    const previewPayload: Record<string, unknown> = {
      title: parsed.data.title ?? null,
      status: parsed.data.status ?? null,
      data: parsed.data.data ?? {},
      ...(parsed.data.targetSystem === 'zoho'
        ? { safetyNote: 'Zoho Books writes require explicit owner approval and remain draft-only until verified in Zoho.' }
        : {}),
    };
    const { action, approvalToken } = await store.createActionPreview({
      actorKey,
      targetSystem: parsed.data.targetSystem,
      operation: parsed.data.operation,
      resourceKind: parsed.data.resourceKind,
      resourceId: parsed.data.resourceId ?? null,
      summary: parsed.data.summary,
      preview: previewPayload,
      beforeState,
    });
    await store.recordAudit({
      deviceId,
      route: '/api/flux-workspace/actions/preview',
      actor: actorKey,
      action: `preview_${action.operation}`,
      resource: `${action.targetSystem}:${action.resourceKind}`,
      result: 'pending',
      summary: action.summary,
    });
    const safeAction = { ...action, approvalTokenHash: undefined };
    delete safeAction.approvalTokenHash;
    res.status(201).json({ ok: true, action: safeAction, approvalToken });
  });

  router.post('/actions/:id/confirm', async (req: Request, res: Response) => {
    const parsed = confirmActionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(422).json({ ok: false, error: 'Explicit confirmation and approvalToken are required.' });
      return;
    }
    const { actorKey, deviceId } = resolveActor(req);
    const store = getKarmDurableStore();
    const action = await store.getAction(String(req.params.id));
    if (!action || action.actorKey !== actorKey) {
      res.status(404).json({ ok: false, error: 'Action preview not found.' });
      return;
    }
    if (action.status !== 'preview') {
      res.status(409).json({ ok: false, error: `Action is already ${action.status}.` });
      return;
    }
    if (!verifyActionApprovalToken(action, parsed.data.approvalToken)) {
      res.status(403).json({ ok: false, error: 'Invalid approval token for this action.' });
      return;
    }

    // Zoho writes remain gated — store confirmed approval record without mutating live books automatically.
    if (action.targetSystem === 'zoho') {
      const updated = await store.markActionStatus(action.id, 'executed', {
        zohoStatus: 'approval_recorded_draft_only',
        note: 'Approved for Zoho Books draft workflow. Open Documents Hub to review totals calculated by Zoho Books.',
      });
      await store.recordAudit({
        deviceId,
        route: `/api/flux-workspace/actions/${action.id}/confirm`,
        actor: actorKey,
        action: `confirm_zoho_${action.operation}`,
        resource: `zoho:${action.resourceId ?? 'draft'}`,
        result: 'approved',
        summary: `Owner approved Zoho draft preview: ${action.summary}`,
      });
      const safeAction = { ...updated!, approvalTokenHash: undefined };
      delete safeAction.approvalTokenHash;
      res.json({ ok: true, action: safeAction, zohoDraftOnly: true });
      return;
    }

    // Confirmed CRUD on internal KARM records
    const kind = action.resourceKind as WorkspaceRecordKind;
    let affectedRecord: Record<string, unknown> | null = null;
    if (action.operation === 'create') {
      const created = await store.createRecord({
        kind,
        ownerKey: actorKey,
        title: String(action.preview.title || action.summary),
        status: String(action.preview.status || 'open'),
        data: (action.preview.data as Record<string, unknown> | undefined) ?? {},
      });
      affectedRecord = created as unknown as Record<string, unknown>;
    } else if (action.operation === 'edit' && action.resourceId) {
      const edited = await store.updateRecord(action.resourceId, {
        ...(action.preview.title ? { title: String(action.preview.title) } : {}),
        ...(action.preview.status ? { status: String(action.preview.status) } : {}),
        ...(action.preview.data ? { data: action.preview.data as Record<string, unknown> } : {}),
      });
      affectedRecord = edited as unknown as Record<string, unknown> | null;
    } else if (action.operation === 'delete' && action.resourceId) {
      const deleted = await store.softDeleteRecord(action.resourceId);
      affectedRecord = deleted as unknown as Record<string, unknown> | null;
    }

    const updated = await store.markActionStatus(action.id, 'executed', affectedRecord);
    await store.recordAudit({
      deviceId,
      route: `/api/flux-workspace/actions/${action.id}/confirm`,
      actor: actorKey,
      action: `execute_${action.operation}`,
      resource: `karm:${kind}`,
      result: 'ok',
      summary: `Executed ${action.operation}: ${action.summary}`,
    });
    const safeAction = { ...updated!, approvalTokenHash: undefined };
    delete safeAction.approvalTokenHash;
    res.json({ ok: true, action: safeAction, record: affectedRecord });
  });

  router.post('/actions/:id/undo', async (req: Request, res: Response) => {
    const { actorKey, deviceId } = resolveActor(req);
    const store = getKarmDurableStore();
    const action = await store.getAction(String(req.params.id));
    if (!action || action.actorKey !== actorKey) {
      res.status(404).json({ ok: false, error: 'Action not found.' });
      return;
    }
    if (action.status !== 'executed') {
      res.status(409).json({ ok: false, error: 'Only executed actions can be undone.' });
      return;
    }

    if (action.targetSystem === 'karm') {
      if (action.operation === 'create' && action.afterState?.id) {
        await store.softDeleteRecord(String(action.afterState.id));
      } else if (action.operation === 'delete' && action.resourceId) {
        await store.restoreRecord(action.resourceId);
      } else if (action.operation === 'edit' && action.resourceId && action.beforeState) {
        await store.updateRecord(action.resourceId, {
          ...(action.beforeState.title !== undefined ? { title: String(action.beforeState.title) } : {}),
          ...(action.beforeState.status !== undefined ? { status: String(action.beforeState.status) } : {}),
          ...(action.beforeState.data ? { data: action.beforeState.data as Record<string, unknown> } : {}),
        });
      }
    }

    const updated = await store.markActionStatus(action.id, 'undone');
    await store.recordAudit({
      deviceId,
      route: `/api/flux-workspace/actions/${action.id}/undo`,
      actor: actorKey,
      action: `undo_${action.operation}`,
      resource: `${action.targetSystem}:${action.resourceKind}`,
      result: 'ok',
      summary: `Undid ${action.operation}: ${action.summary}`,
    });
    const safeAction = { ...updated!, approvalTokenHash: undefined };
    delete safeAction.approvalTokenHash;
    res.json({ ok: true, action: safeAction });
  });

  router.post('/actions/:id/cancel', async (req: Request, res: Response) => {
    const { actorKey } = resolveActor(req);
    const store = getKarmDurableStore();
    const action = await store.getAction(String(req.params.id));
    if (!action || action.actorKey !== actorKey) {
      res.status(404).json({ ok: false, error: 'Action not found.' });
      return;
    }
    const updated = await store.markActionStatus(action.id, 'cancelled');
    const safeAction = { ...updated!, approvalTokenHash: undefined };
    delete safeAction.approvalTokenHash;
    res.json({ ok: true, action: safeAction });
  });

  return router;
}
