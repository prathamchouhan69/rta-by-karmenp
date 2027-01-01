import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import {
  approveBusinessMeeting,
  createBusinessMeeting,
  ensureBusinessWorkspace,
  inviteWorkspaceMember,
  isPostgresConfigured,
  listBusinessMeetings,
  listBusinessOverviewFromDb,
  listOperationalRecords,
  listWorkspaceMembers,
  recordAiInsight,
  removeWorkspaceMember,
  softDeleteOperationalRecord,
  syncSnapshotToPostgres,
  updateWorkspaceMember,
  upsertOperationalRecord,
} from '../db/business-os.ts';
import {
  canAccessAssignedTask,
  computeReadinessSummary,
  hasMinimumRole,
  MEMBER_ROLES,
  OPERATIONAL_DOMAINS,
  ROLE_PERMISSIONS,
  type OperationalDomain,
  type ReadinessCheckItem,
  type RoleTier,
} from '../lib/operations-engine.ts';
import { isValidInrDecimalInput } from '../lib/paise-validation.ts';
import { requireRole, type RbacRequest } from '../middleware/rbac.ts';
import { getOpsApprovalEngine, OPS_ACTION_KINDS } from '../lib/ops-approvals.ts';
import {
  buildBiSummary,
  type BiChannelInput,
  type BiDealInput,
  type BiGoalInput,
  type BiInvoiceInput,
  type TimeframeKey,
} from '../lib/bi-engine.ts';
import {
  runExecutiveBusinessQa,
  runForecastNarrative,
  runMeetingIntelligenceExtraction,
} from '../lib/ai-intelligence.ts';
import {
  AI_PROVIDER_SPECS,
  clearFailoverEvents,
  drainAiProvider,
  exportFailoverReport,
  getAiFailoverHealth,
  getProviderKeys,
  getPublicRoutingSnapshot,
  isPlaceholderEnvValue,
  loadAiRoutingConfig,
  probeAllConfiguredAiProviders,
  probeSingleAiProvider,
  resetAiCooldowns,
  runUnifiedAiCompletion,
  saveAiRoutingConfig,
  simulateFailoverScenario,
  updateProviderFailoverOverride,
} from '../lib/ai-router.ts';
import {
  describeTenProviders,
  describeUnifiedProviders,
  runThirteenProviderCompletion,
  TEN_PROVIDER_ENV_VARS,
  THIRTEEN_PROVIDER_ENV_VARS,
  THIRTEEN_PROVIDER_SPECS,
  TenProviderRouterError,
} from '../lib/ten-provider-router.ts';

const GEMINI_SPEC = AI_PROVIDER_SPECS.find((p) => p.id === 'gemini')!;

const exactInrSchema = z
  .number()
  .finite()
  .min(0)
  .refine((v) => isValidInrDecimalInput(v), {
    message: 'Monetary value must have at most 2 decimal places (integer-paise exact).',
  });

const dealSchema = z.object({
  id: z.string().min(1).max(120),
  companyName: z.string().min(1).max(200),
  title: z.string().min(1).max(240),
  stage: z.enum(['discovery', 'qualified', 'proposal', 'negotiation', 'won', 'lost']),
  valueInr: exactInrSchema,
  probability: z.number().finite().min(0).max(100),
  momentum: z.enum(['accelerating', 'steady', 'stalling', 'at_risk']).default('steady'),
  lastActivityDate: z.string().max(40).optional(),
  riskFlag: z.string().max(240).optional(),
});

const biSummarySchema = z.object({
  timeframe: z.enum(['30D', '90D', 'YTD']).default('90D'),
  deals: z.array(dealSchema).max(100).default([]),
  goals: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        label: z.string().min(1).max(200),
        target: z.number().finite().min(0),
        actual: z.number().finite().min(0),
        unit: z.enum(['INR', 'count', 'pct']).default('INR'),
      }),
    )
    .max(30)
    .default([]),
  channels: z
    .array(
      z.object({
        channel: z.string().min(1).max(60),
        sent: z.number().int().min(0),
        replies: z.number().int().min(0),
        meetings: z.number().int().min(0),
      }),
    )
    .max(20)
    .default([]),
  invoices: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        customer: z.string().min(1).max(200),
        balance: z.number().finite().min(0),
        status: z.string().max(40),
        dueDate: z.string().max(40).optional(),
      }),
    )
    .max(100)
    .default([]),
  monthlyTargetInr: z.number().finite().min(0).default(12_000_000),
  monthlyActualInr: z.number().finite().min(0).default(7_800_000),
  completedTasks: z.number().int().min(0).default(0),
  totalTasks: z.number().int().min(0).default(0),
});

const executiveQaSchema = z.object({
  question: z.string().trim().min(3).max(800),
  businessName: z.string().trim().min(1).max(160).default('Karm Enterprises'),
  cashInr: z.number().finite().min(0).optional(),
  receivablesInr: z.number().finite().min(0).optional(),
  monthlyTargetInr: z.number().finite().min(0).default(12_000_000),
  monthlyActualInr: z.number().finite().min(0).default(7_800_000),
  deals: z.array(dealSchema).max(100).default([]),
  invoices: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        customer: z.string().min(1).max(200),
        balance: z.number().finite().min(0),
        status: z.string().max(40),
      }),
    )
    .max(100)
    .default([]),
  channels: z
    .array(
      z.object({
        channel: z.string().min(1).max(60),
        sent: z.number().int().min(0),
        replies: z.number().int().min(0),
        meetings: z.number().int().min(0),
      }),
    )
    .max(20)
    .default([]),
  pendingTasks: z.array(z.string().max(240)).max(20).default([]),
});

const meetingExtractSchema = z.object({
  title: z.string().trim().min(2).max(200).default('Client Strategy Discussion'),
  companyName: z.string().trim().max(200).optional(),
  operatorName: z.string().trim().max(120).optional(),
  rawNotes: z.string().trim().min(12).max(15_000),
  persist: z.boolean().default(true),
});

const syncPayloadSchema = z.object({
  actor: z.string().trim().min(1).max(120).default('Operator'),
  tasks: z
    .array(
      z.object({
        externalId: z.string().min(1).max(120),
        title: z.string().min(1).max(240),
        category: z.string().max(40).optional(),
        priority: z.number().int().min(1).max(3).optional(),
        completed: z.boolean().optional(),
        assignedEmail: z.string().trim().email().max(180).optional(),
        dueDate: z.string().max(40).optional(),
      }),
    )
    .max(40)
    .optional(),
  deals: z
    .array(
      z.object({
        externalId: z.string().min(1).max(120),
        companyName: z.string().min(1).max(200),
        title: z.string().min(1).max(240),
        segment: z.string().max(80).optional(),
        stage: z.string().min(1).max(40),
        valueInr: exactInrSchema,
        probability: z.number().int().min(0).max(100),
        momentum: z.string().max(40).optional(),
        nextStep: z.string().max(300).optional(),
      }),
    )
    .max(40)
    .optional(),
  kpi: z
    .object({
      periodKey: z.string().min(1).max(40),
      cashInr: exactInrSchema,
      receivablesInr: exactInrSchema,
      revenueInr: exactInrSchema,
      weightedPipelineInr: exactInrSchema,
      tasksCompleted: z.number().int().min(0),
      outreachSent: z.number().int().min(0),
      meetingsBooked: z.number().int().min(0),
    })
    .optional(),
});

export interface BusinessOsRouterOptions {
  onZohoConfigChanged?: () => Promise<void> | void;
  openGatewaySession?: () => Promise<{
    status: number;
    setCookies: string[];
    payload: unknown;
  }>;
}

export function createBusinessOsRouter(options: BusinessOsRouterOptions = {}): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: '1mb' }));

  const enforceTier = (minRole: RoleTier): express.RequestHandler => (req, res, next) => {
    const rbacReq = req as RbacRequest;
    // When authentication is enforced (default), req.user is guaranteed by server middleware.
    // Enforce strict RBAC whenever req.user is attached.
    if (rbacReq.user) {
      const role = rbacReq.userRole ?? 'staff';
      if (!hasMinimumRole(role, minRole)) {
        res.status(403).json({
          ok: false,
          error: `Forbidden: "${minRole}" access required (current role: "${role}").`,
        });
        return;
      }
    }
    next();
  };

  // Declarative 3-tier RBAC route protections
  router.use('/team', enforceTier('owner'));
  router.use('/secrets', enforceTier('owner'));
  router.use('/ai/routing', enforceTier('owner'));
  router.use('/ai/failover', enforceTier('owner'));
  router.post('/approvals/pause', enforceTier('owner'));
  router.post('/approvals/revoke-all', enforceTier('owner'));
  router.post('/approvals/:id/execute', enforceTier('owner'));
  router.delete('/operations/:domain/:externalId', enforceTier('owner'));

  router.use('/bi', enforceTier('manager'));
  router.use('/ai', enforceTier('manager'));
  router.use('/meetings', enforceTier('manager'));
  router.use('/zoho', enforceTier('manager'));
  router.post('/operations/upsert', enforceTier('manager'));
  router.post('/approvals', enforceTier('manager'));
  router.post('/approvals/:id/approve', enforceTier('manager'));
  router.post('/approvals/:id/reject', enforceTier('manager'));

  // Mobile & web discovery endpoint (returns caller's effective RBAC tier when signed in)
  router.get('/status', async (req: Request, res: Response) => {
    const rbacReq = req as RbacRequest;
    const dbConfigured = isPostgresConfigured();
    const aiConfigured = getProviderKeys(GEMINI_SPEC).length > 0;
    res.json({
      ok: true,
      postgresConfigured: dbConfigured,
      aiConfigured,
      expoCompatible: true,
      zohoWriteEnabled: process.env.ZOHO_WRITE_ENABLED === 'true',
      zoho: {
        dc: (process.env.ZOHO_DC || 'in').trim(),
        writeEnabled: process.env.ZOHO_WRITE_ENABLED === 'true',
      },
      role: rbacReq.userRole ?? (rbacReq.user ? 'staff' : undefined),
      timestamp: new Date().toISOString(),
    });
  });

  // Normalized PostgreSQL overview (staff see only their assigned tasks)
  router.get('/overview', async (req: Request, res: Response) => {
    const rbacReq = req as RbacRequest;
    if (!isPostgresConfigured()) {
      res.json({ ok: true, persisted: false, overview: null, role: rbacReq.userRole ?? 'staff' });
      return;
    }
    try {
      const workspace = await ensureBusinessWorkspace();
      const overview = await listBusinessOverviewFromDb(workspace.id);
      const role = rbacReq.userRole ?? 'staff';
      const userEmail = rbacReq.user?.email;
      const scopedOverview =
        rbacReq.user && role === 'staff'
          ? {
              ...overview,
              tasks: overview.tasks.filter((t) => canAccessAssignedTask(role, userEmail, t.assignedEmail)),
              deals: [],
              kpis: [],
              audits: [],
            }
          : overview;
      res.json({ ok: true, persisted: true, workspace, overview: scopedOverview, role });
    } catch (error) {
      res.status(200).json({
        ok: true,
        persisted: false,
        overview: null,
        note: (error as Error).message,
      });
    }
  });

  // Offline queue & snapshot sync to PostgreSQL (staff limited to assigned tasks only)
  router.post('/sync', async (req: Request, res: Response) => {
    const rbacReq = req as RbacRequest;
    const parsed = syncPayloadSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid sync payload.' });
      return;
    }
    const role = rbacReq.userRole ?? (rbacReq.user ? 'staff' : 'owner');
    const userEmail = rbacReq.user?.email;
    const scopedData =
      rbacReq.user && role === 'staff'
        ? {
            actor: parsed.data.actor,
            actorRole: role,
            tasks: (parsed.data.tasks ?? []).filter((t) =>
              canAccessAssignedTask(role, userEmail, t.assignedEmail),
            ),
          }
        : { ...parsed.data, actorRole: role };

    if (!isPostgresConfigured()) {
      res.json({ ok: true, persisted: false, role, syncedAt: new Date().toISOString() });
      return;
    }
    try {
      const workspace = await ensureBusinessWorkspace();
      const result = await syncSnapshotToPostgres(workspace.id, scopedData);
      res.json({ ok: true, persisted: true, role, ...result });
    } catch (error) {
      res.status(200).json({
        ok: true,
        persisted: false,
        syncedAt: new Date().toISOString(),
        note: (error as Error).message,
      });
    }
  });

  // Interactive BI summary + optional AI forecast narrative
  router.post('/bi/summary', async (req: Request, res: Response) => {
    const parsed = biSummarySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid BI query.' });
      return;
    }
    const data = parsed.data;
    const summary = buildBiSummary({
      timeframe: data.timeframe as TimeframeKey,
      deals: data.deals as BiDealInput[],
      goals: data.goals as BiGoalInput[],
      channels: data.channels as BiChannelInput[],
      invoices: data.invoices as BiInvoiceInput[],
      monthlyTargetInr: data.monthlyTargetInr,
      monthlyActualInr: data.monthlyActualInr,
      completedTasks: data.completedTasks,
      totalTasks: data.totalTasks,
    });
    res.json({ ok: true, summary });
  });

  router.post('/ai/forecast', async (req: Request, res: Response) => {
    const parsed = biSummarySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid forecast input.' });
      return;
    }
    const data = parsed.data;
    const summary = buildBiSummary({
      timeframe: data.timeframe as TimeframeKey,
      deals: data.deals as BiDealInput[],
      goals: data.goals as BiGoalInput[],
      channels: data.channels as BiChannelInput[],
      invoices: data.invoices as BiInvoiceInput[],
      monthlyTargetInr: data.monthlyTargetInr,
      monthlyActualInr: data.monthlyActualInr,
      completedTasks: data.completedTasks,
      totalTasks: data.totalTasks,
    });

    const commentary = await runForecastNarrative({
      businessName: 'Karm Enterprises',
      forecastSeries: summary.forecastSeries,
      totals90d: summary.forecast90dInr,
      anomalies: summary.anomalies,
    });

    res.json({ ok: true, summary, commentary });
  });

  // Server-side grounded Executive Business Q&A
  router.post('/ai/qa', async (req: Request, res: Response) => {
    const parsed = executiveQaSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Please enter a valid question.' });
      return;
    }
    const data = parsed.data;
    const summary = buildBiSummary({
      timeframe: '90D',
      deals: data.deals as BiDealInput[],
      goals: [],
      channels: data.channels as BiChannelInput[],
      invoices: data.invoices as BiInvoiceInput[],
      monthlyTargetInr: data.monthlyTargetInr,
      monthlyActualInr: data.monthlyActualInr,
      completedTasks: 0,
      totalTasks: data.pendingTasks.length,
    });

    const qa = await runExecutiveBusinessQa({
      question: data.question,
      context: {
        businessName: data.businessName,
        ...(data.cashInr !== undefined ? { cashInr: data.cashInr } : {}),
        ...(data.receivablesInr !== undefined ? { receivablesInr: data.receivablesInr } : {}),
        monthlyTargetInr: data.monthlyTargetInr,
        monthlyActualInr: data.monthlyActualInr,
        weightedPipelineInr: summary.weightedPipelineInr,
        openDeals: data.deals
          .filter((d) => d.stage !== 'won' && d.stage !== 'lost')
          .map((d) => ({
            companyName: d.companyName,
            title: d.title,
            stage: d.stage,
            valueInr: d.valueInr,
            probability: d.probability,
            ...(d.riskFlag !== undefined ? { riskFlag: d.riskFlag } : {}),
          })),
        anomalies: summary.anomalies,
        forecast90d: summary.forecast90dInr,
        pendingTasks: data.pendingTasks,
      },
    });

    if (isPostgresConfigured()) {
      ensureBusinessWorkspace()
        .then((ws) =>
          recordAiInsight(ws.id, {
            kind: 'qa',
            title: data.question.slice(0, 140),
            body: qa.answer,
            severity: 'info',
            confidenceScore: qa.confidenceScore,
            epistemicStatus: qa.sourceMode === 'gemini' ? 'inferred' : 'verified',
            evidence: qa.citations,
          }),
        )
        .catch(() => {});
    }

    res.json({ ok: true, qa });
  });

  // Server-side Meeting Note Summarizer & Action Extractor
  router.post('/ai/meetings/extract', async (req: Request, res: Response) => {
    const parsed = meetingExtractSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'Please enter at least 12 characters of meeting notes.',
      });
      return;
    }

    const extracted = await runMeetingIntelligenceExtraction({
      rawNotes: parsed.data.rawNotes,
      ...(parsed.data.companyName !== undefined ? { companyName: parsed.data.companyName } : {}),
      ...(parsed.data.operatorName !== undefined ? { operatorName: parsed.data.operatorName } : {}),
    });

    let persistedId: number | null = null;
    if (parsed.data.persist && isPostgresConfigured()) {
      try {
        const workspace = await ensureBusinessWorkspace();
        const saved = await createBusinessMeeting(
          workspace.id,
          {
            title: parsed.data.title,
            companyName: parsed.data.companyName ?? null,
            rawNotes: parsed.data.rawNotes,
            summary: extracted.summary,
            decisions: extracted.decisions,
            extractedActions: extracted.actions,
            risks: extracted.risks,
          },
          parsed.data.operatorName || 'Operator',
        );
        persistedId = saved?.id ?? null;
      } catch {
        persistedId = null;
      }
    }

    res.json({ ok: true, persistedId, extracted });
  });

  router.get('/meetings', async (_req: Request, res: Response) => {
    if (!isPostgresConfigured()) {
      res.json({ ok: true, meetings: [] });
      return;
    }
    try {
      const workspace = await ensureBusinessWorkspace();
      const meetings = await listBusinessMeetings(workspace.id);
      res.json({ ok: true, meetings });
    } catch {
      res.json({ ok: true, meetings: [] });
    }
  });

  router.post('/meetings/:id/approve', async (req: Request, res: Response) => {
    const id = Number.parseInt(String(req.params.id ?? ''), 10);
    if (!Number.isSafeInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid meeting ID.' });
      return;
    }
    if (!isPostgresConfigured()) {
      res.json({ ok: true, approved: true });
      return;
    }
    try {
      const workspace = await ensureBusinessWorkspace();
      const updated = await approveBusinessMeeting(workspace.id, id);
      res.json({ ok: true, approved: Boolean(updated), meeting: updated });
    } catch (error) {
      res.status(500).json({ ok: false, error: (error as Error).message });
    }
  });

  // -------------------------------------------------------------------------
  // Operational Domain Persistence (/operations)
  // -------------------------------------------------------------------------

  const operationalUpsertSchema = z.object({
    domain: z.enum(OPERATIONAL_DOMAINS),
    externalId: z.string().trim().min(1).max(120),
    status: z.string().trim().min(1).max(40).optional(),
    payload: z.record(z.string(), z.unknown()),
    actor: z.string().trim().min(1).max(120).default('Operator'),
  });

  router.get('/operations', async (req: Request, res: Response) => {
    const rawDomain = typeof req.query.domain === 'string' ? req.query.domain : undefined;
    const domain =
      rawDomain && (OPERATIONAL_DOMAINS as readonly string[]).includes(rawDomain)
        ? (rawDomain as OperationalDomain)
        : undefined;

    if (!isPostgresConfigured()) {
      res.json({ ok: true, persisted: false, records: [], grouped: {} });
      return;
    }

    try {
      const workspace = await ensureBusinessWorkspace();
      const rows = await listOperationalRecords(workspace.id, domain);
      const grouped: Record<string, Array<{ externalId: string; status: string; payload: Record<string, unknown>; updatedAt: Date }>> = {};
      for (const row of rows) {
        const list = grouped[row.domain] ?? [];
        list.push({
          externalId: row.externalId,
          status: row.status,
          payload: row.payload,
          updatedAt: row.updatedAt,
        });
        grouped[row.domain] = list;
      }
      res.json({ ok: true, persisted: true, count: rows.length, records: rows, grouped });
    } catch (error) {
      res.status(200).json({
        ok: true,
        persisted: false,
        records: [],
        grouped: {},
        note: (error as Error).message,
      });
    }
  });

  router.post('/operations/upsert', async (req: Request, res: Response) => {
    const parsed = operationalUpsertSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid operational record.' });
      return;
    }
    if (!isPostgresConfigured()) {
      res.json({ ok: true, persisted: false, record: parsed.data });
      return;
    }
    try {
      const workspace = await ensureBusinessWorkspace();
      const record = await upsertOperationalRecord(workspace.id, {
        domain: parsed.data.domain,
        externalId: parsed.data.externalId,
        payload: parsed.data.payload,
        actor: parsed.data.actor,
        ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
      });
      res.json({ ok: true, persisted: true, record });
    } catch (error) {
      res.status(500).json({ ok: false, error: (error as Error).message });
    }
  });

  router.delete('/operations/:domain/:externalId', async (req: Request, res: Response) => {
    const rawDomain = String(req.params.domain ?? '');
    if (!(OPERATIONAL_DOMAINS as readonly string[]).includes(rawDomain)) {
      res.status(400).json({ ok: false, error: 'Unsupported operational domain.' });
      return;
    }
    const externalId = String(req.params.externalId ?? '').trim();
    if (!externalId || externalId.length > 120) {
      res.status(400).json({ ok: false, error: 'Invalid record identifier.' });
      return;
    }
    if (!isPostgresConfigured()) {
      res.json({ ok: true, persisted: false });
      return;
    }
    try {
      const workspace = await ensureBusinessWorkspace();
      const archived = await softDeleteOperationalRecord(
        workspace.id,
        rawDomain as OperationalDomain,
        externalId,
      );
      res.json({ ok: true, archived: Boolean(archived) });
    } catch (error) {
      res.status(500).json({ ok: false, error: (error as Error).message });
    }
  });

  // -------------------------------------------------------------------------
  // Multi-User Role-Based Access Control (/team)
  // -------------------------------------------------------------------------

  const teamInviteSchema = z.object({
    email: z.string().trim().email().max(180),
    displayName: z.string().trim().min(2).max(120),
    role: z.enum(MEMBER_ROLES).default('staff'),
    invitedBy: z.string().trim().min(1).max(120).default('Karmen Parmar'),
  });

  const teamPatchSchema = z.object({
    role: z.enum(MEMBER_ROLES).optional(),
    status: z.enum(['active', 'invited', 'revoked']).optional(),
    actor: z.string().trim().min(1).max(120).default('Karmen Parmar'),
  });

  router.get('/team', async (_req: Request, res: Response) => {
    if (!isPostgresConfigured()) {
      res.json({
        ok: true,
        persisted: false,
        roles: ROLE_PERMISSIONS,
        members: [
          {
            id: 1,
            email: 'prathamchouhan73@gmail.com',
            displayName: 'Pratham Chouhan',
            role: 'owner',
            status: 'active',
            invitedBy: 'System Bootstrap',
          },
          {
            id: 2,
            email: 'karmenterprises69@gmail.com',
            displayName: 'Karm Enterprises',
            role: 'owner',
            status: 'active',
            invitedBy: 'System Bootstrap',
          },
        ],
      });
      return;
    }
    try {
      const workspace = await ensureBusinessWorkspace();
      const members = await listWorkspaceMembers(workspace.id);
      res.json({ ok: true, persisted: true, roles: ROLE_PERMISSIONS, members });
    } catch (error) {
      res.status(500).json({ ok: false, error: (error as Error).message });
    }
  });

  router.post('/team/invite', async (req: Request, res: Response) => {
    const parsed = teamInviteSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Enter a valid team member email and name.' });
      return;
    }
    if (!isPostgresConfigured()) {
      res.json({ ok: true, persisted: false, member: { id: Date.now(), ...parsed.data, status: 'active' } });
      return;
    }
    try {
      const workspace = await ensureBusinessWorkspace();
      const member = await inviteWorkspaceMember(workspace.id, parsed.data);
      res.status(201).json({ ok: true, persisted: true, member });
    } catch (error) {
      res.status(500).json({ ok: false, error: (error as Error).message });
    }
  });

  router.patch('/team/:id', async (req: Request, res: Response) => {
    const id = Number.parseInt(String(req.params.id ?? ''), 10);
    if (!Number.isSafeInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid member ID.' });
      return;
    }
    const parsed = teamPatchSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid role update.' });
      return;
    }
    if (!isPostgresConfigured()) {
      res.json({ ok: true, persisted: false });
      return;
    }
    try {
      const workspace = await ensureBusinessWorkspace();
      const result = await updateWorkspaceMember(workspace.id, id, parsed.data);
      if (!result.ok) {
        res.status(400).json({ ok: false, error: result.error });
        return;
      }
      res.json({ ok: true, persisted: true, member: result.member });
    } catch (error) {
      res.status(500).json({ ok: false, error: (error as Error).message });
    }
  });

  router.delete('/team/:id', async (req: Request, res: Response) => {
    const id = Number.parseInt(String(req.params.id ?? ''), 10);
    if (!Number.isSafeInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid member ID.' });
      return;
    }
    if (!isPostgresConfigured()) {
      res.json({ ok: true, persisted: false });
      return;
    }
    try {
      const workspace = await ensureBusinessWorkspace();
      const result = await removeWorkspaceMember(workspace.id, id);
      if (!result.ok) {
        res.status(400).json({ ok: false, error: result.error });
        return;
      }
      res.json({ ok: true, persisted: true, removed: result.removed });
    } catch (error) {
      res.status(500).json({ ok: false, error: (error as Error).message });
    }
  });

  // -------------------------------------------------------------------------
  // Shared Zoho Books OAuth Verification & Org Discovery (zero secrets exposed)
  // -------------------------------------------------------------------------

  const ZOHO_REGIONS: Record<string, { accounts: string; api: string }> = {
    in: { accounts: 'accounts.zoho.in', api: 'www.zohoapis.in' },
    com: { accounts: 'accounts.zoho.com', api: 'www.zohoapis.com' },
    eu: { accounts: 'accounts.zoho.eu', api: 'www.zohoapis.eu' },
    au: { accounts: 'accounts.zoho.com.au', api: 'www.zohoapis.com.au' },
    'com.au': { accounts: 'accounts.zoho.com.au', api: 'www.zohoapis.com.au' },
    ca: { accounts: 'accounts.zohocloud.ca', api: 'www.zohoapis.ca' },
    jp: { accounts: 'accounts.zoho.jp', api: 'www.zohoapis.jp' },
    sa: { accounts: 'accounts.zoho.sa', api: 'www.zohoapis.sa' },
    uk: { accounts: 'accounts.zoho.uk', api: 'www.zohoapis.uk' },
  };

  interface ZohoProbeResult {
    ok: boolean;
    connected: boolean;
    mode: 'live' | 'practice';
    dc: string;
    missingKeys: string[];
    errorCode: string | null;
    organizationMatched: boolean;
    organizationName: string | null;
    currencyCode: string | null;
    country: string | null;
    timeZone: string | null;
    message: string;
    testedAt: string;
  }

  const ZOHO_PROBE_TTL_MS = 60_000;
  let lastZohoProbe: ZohoProbeResult | null = null;
  let lastZohoProbeAt = 0;
  let runtimeZohoConnected = false;
  const connectAttemptBuckets = new Map<string, { count: number; resetAt: number }>();

  const isEnvSet = (key: string) => !isPlaceholderEnvValue(process.env[key], key);

  const checkConnectRateLimit = (req: Request): boolean => {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
      .split(',')[0]!
      .trim();
    const now = Date.now();
    const current = connectAttemptBuckets.get(ip);
    if (!current || current.resetAt <= now) {
      connectAttemptBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (current.count >= 10) return false;
    current.count += 1;
    if (connectAttemptBuckets.size > 1000) {
      for (const [k, v] of connectAttemptBuckets) {
        if (v.resetAt <= now) connectAttemptBuckets.delete(k);
      }
    }
    return true;
  };

  const describeZohoOauthError = (errCode: string, dc: string): string => {
    switch (errCode) {
      case 'invalid_code':
        return `Zoho (${dc}) rejected ZOHO_REFRESH_TOKEN with "invalid_code". This usually means a short-lived Self-Client authorization code was pasted instead of an exchanged permanent refresh token (or the token expired). Exchange your code once for a refresh_token using grant_type=authorization_code, and try again.`;
      case 'invalid_client':
        return `Zoho (${dc}) returned "invalid_client". Verify your Client ID matches your Zoho API Console client and that your Region (${dc}) matches your Zoho account.`;
      case 'invalid_client_secret':
        return `Zoho (${dc}) returned "invalid_client_secret". Verify your Client Secret matches the client secret in your Zoho API Console.`;
      case 'access_denied':
        return `Zoho (${dc}) denied access ("access_denied"). Regenerate your Zoho Books Self-Client grant with ZohoBooks.fullaccess.READ scope.`;
      default:
        return `Zoho OAuth rejected the credentials (${errCode}) on accounts.zoho.${dc}. Double-check all 4 Zoho codes and region.`;
    }
  };

  const verifyZohoCredentials = async (creds: {
    organizationId: string;
    clientId: string;
    clientSecret: string;
    refreshToken: string;
    dc: string;
    mode?: 'live' | 'practice';
  }): Promise<ZohoProbeResult> => {
    const rawDc = (creds.dc || 'in').trim().toLowerCase();
    const dc = Object.prototype.hasOwnProperty.call(ZOHO_REGIONS, rawDc) ? rawDc : 'in';
    const region = ZOHO_REGIONS[dc]!;
    const mode = creds.mode ?? 'live';
    const tokenUrl = `https://${region.accounts}/oauth/v2/token`;
    try {
      const body = new URLSearchParams({
        refresh_token: creds.refreshToken.trim(),
        client_id: creds.clientId.trim(),
        client_secret: creds.clientSecret.trim(),
        grant_type: 'refresh_token',
      });

      const response = await fetch(tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: AbortSignal.timeout(7000),
      });

      const payload = (await response.json().catch(() => ({}))) as { access_token?: string; error?: string };
      if (!response.ok || !payload.access_token) {
        const errCode = payload.error || `http_${response.status}`;
        return {
          ok: true,
          connected: false,
          mode,
          dc,
          missingKeys: [],
          errorCode: errCode,
          organizationMatched: false,
          organizationName: null,
          currencyCode: null,
          country: null,
          timeZone: null,
          message: describeZohoOauthError(errCode, dc),
          testedAt: new Date().toISOString(),
        };
      }

      // Access token stays strictly local in memory; fetch non-sensitive organization metadata only.
      const orgId = creds.organizationId.trim();
      const orgUrl = `https://${region.api}/books/v3/organizations`;
      let orgRes: globalThis.Response | null = null;
      try {
        orgRes = await fetch(orgUrl, {
          method: 'GET',
          headers: { Authorization: `Zoho-oauthtoken ${payload.access_token}` },
          signal: AbortSignal.timeout(7000),
        });
      } catch {
        orgRes = null;
      }

      if (!orgRes) {
        return {
          ok: true,
          connected: true,
          mode,
          dc,
          missingKeys: [],
          errorCode: null,
          organizationMatched: false,
          organizationName: null,
          currencyCode: null,
          country: null,
          timeZone: null,
          message: `Zoho OAuth token exchange succeeded on ${region.accounts}, but organization lookup timed out.`,
          testedAt: new Date().toISOString(),
        };
      }

      const orgPayload = (await orgRes.json().catch(() => ({}))) as {
        code?: number;
        message?: string;
        organizations?: Array<{
          organization_id?: string | number;
          name?: string;
          currency_code?: string;
          country?: string;
          time_zone?: string;
        }>;
      };

      const orgList = Array.isArray(orgPayload.organizations) ? orgPayload.organizations : [];
      const matched = orgList.find((o) => String(o?.organization_id ?? '') === orgId);

      if (!matched) {
        return {
          ok: true,
          connected: false,
          mode,
          dc,
          missingKeys: [],
          errorCode: orgRes.ok ? 'org_mismatch' : `books_http_${orgRes.status}`,
          organizationMatched: false,
          organizationName: null,
          currencyCode: null,
          country: null,
          timeZone: null,
          message: orgRes.ok
            ? `OAuth succeeded, but Organization ID "${orgId}" did not match any of the ${orgList.length} organization(s) returned by Zoho Books. Verify your Organization ID in Zoho Books → Settings → Organization.`
            : `OAuth succeeded, but Zoho Books rejected the organization read (${orgPayload.message || `HTTP ${orgRes.status}`}). Ensure your refresh token includes ZohoBooks.fullaccess.READ or ZohoBooks.fullaccess.all scope.`,
          testedAt: new Date().toISOString(),
        };
      }

      return {
        ok: true,
        connected: true,
        mode,
        dc,
        missingKeys: [],
        errorCode: null,
        organizationMatched: true,
        organizationName: matched.name?.trim() || 'Zoho Books Organization',
        currencyCode: matched.currency_code?.trim() || null,
        country: matched.country?.trim() || null,
        timeZone: matched.time_zone?.trim() || null,
        message: `Connected live to Zoho Books organization "${matched.name?.trim() || orgId}" (${matched.currency_code || 'INR'} · ${dc.toUpperCase()}).`,
        testedAt: new Date().toISOString(),
      };
    } catch {
      return {
        ok: true,
        connected: false,
        mode,
        dc,
        missingKeys: [],
        errorCode: 'network_error',
        organizationMatched: false,
        organizationName: null,
        currencyCode: null,
        country: null,
        timeZone: null,
        message: `Could not reach ${region.accounts} within timeout. Check server network access and region (${dc}).`,
        testedAt: new Date().toISOString(),
      };
    }
  };

  const probeZohoBooksConnection = async (forceRefresh = false): Promise<ZohoProbeResult> => {
    const rawMode = (process.env.ZOHO_MODE || '').trim().toLowerCase();
    const explicitPractice = rawMode === 'mock' || rawMode === 'practice';
    const rawDc = (process.env.ZOHO_DC?.trim() || 'in').toLowerCase();
    const dc = Object.prototype.hasOwnProperty.call(ZOHO_REGIONS, rawDc) ? rawDc : 'in';
    const requiredKeys = ['ZOHO_ORG_ID', 'ZOHO_CLIENT_ID', 'ZOHO_CLIENT_SECRET', 'ZOHO_REFRESH_TOKEN'];
    const missingKeys = requiredKeys.filter((k) => !isEnvSet(k));
    const mode: 'live' | 'practice' = rawMode === 'live' || (!explicitPractice && missingKeys.length === 0) ? 'live' : 'practice';

    if (missingKeys.length > 0) {
      return {
        ok: true,
        connected: false,
        mode,
        dc,
        missingKeys,
        errorCode: 'missing_keys',
        organizationMatched: false,
        organizationName: null,
        currencyCode: null,
        country: null,
        timeZone: null,
        message: `Add ${missingKeys.join(', ')} or sign in with your Zoho keys to connect live Zoho Books.`,
        testedAt: new Date().toISOString(),
      };
    }

    if (explicitPractice) {
      return {
        ok: true,
        connected: false,
        mode,
        dc,
        missingKeys: [],
        errorCode: 'practice_override',
        organizationMatched: false,
        organizationName: null,
        currencyCode: null,
        country: null,
        timeZone: null,
        message: 'All 4 Zoho codes are present, but ZOHO_MODE is manually forced to practice/mock. Remove ZOHO_MODE to auto-enable live mode.',
        testedAt: new Date().toISOString(),
      };
    }

    if (!forceRefresh && lastZohoProbe && Date.now() - lastZohoProbeAt < ZOHO_PROBE_TTL_MS) {
      return lastZohoProbe;
    }

    const result = await verifyZohoCredentials({
      organizationId: process.env.ZOHO_ORG_ID!.trim(),
      clientId: process.env.ZOHO_CLIENT_ID!.trim(),
      clientSecret: process.env.ZOHO_CLIENT_SECRET!.trim(),
      refreshToken: process.env.ZOHO_REFRESH_TOKEN!.trim(),
      dc,
      mode,
    });
    lastZohoProbe = result;
    lastZohoProbeAt = Date.now();
    return result;
  };



  // -------------------------------------------------------------------------
  // Live Production Readiness Diagnostics (/readiness)
  // -------------------------------------------------------------------------

  router.get('/readiness', async (_req: Request, res: Response) => {
    const postgresConfigured = isPostgresConfigured();
    let postgresReachable = false;
    let persistedOperationalCount = 0;
    let teamMemberCount = 0;

    if (postgresConfigured) {
      try {
        const workspace = await ensureBusinessWorkspace();
        const [ops, members] = await Promise.all([
          listOperationalRecords(workspace.id),
          listWorkspaceMembers(workspace.id),
        ]);
        postgresReachable = true;
        persistedOperationalCount = ops.length;
        teamMemberCount = members.length;
      } catch {
        postgresReachable = false;
      }
    }

    const firebaseReady =
      Boolean(process.env.FIREBASE_PROJECT_ID?.trim() || process.env.VITE_FIREBASE_PROJECT_ID?.trim()) ||
      existsSync(resolve(process.cwd(), 'firebase-applet-config.json'));
    const geminiKeyCount = getProviderKeys(GEMINI_SPEC).length;
    const routingSnapshot = getPublicRoutingSnapshot();
    const aiKeyPresent = geminiKeyCount > 0 || routingSnapshot.enabledLiveCount > 0;
    const mapsKeyPresent = Boolean(
      (process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY)?.trim(),
    );
    const zohoProbe = await probeZohoBooksConnection(false);
    const expoPresent = existsSync(resolve(process.cwd(), 'apps/mobile/app.json'));

    const checks: ReadinessCheckItem[] = [
      {
        id: 'cloudsql',
        label: 'Cloud SQL PostgreSQL (Optional)',
        category: 'infrastructure',
        status: postgresReachable ? 'ready' : 'configured',
        weight: 10,
        detail: postgresReachable
          ? `Connected live · ${persistedOperationalCount} operational record(s), ${teamMemberCount} team member(s)`
          : 'Auto-managed local storage active (PostgreSQL not required)',
      },
      {
        id: 'firebase_rbac',
        label: 'Firebase Auth & Multi-User RBAC',
        category: 'security',
        status: firebaseReady && (postgresReachable ? teamMemberCount > 0 : true) ? 'ready' : 'configured',
        weight: 15,
        detail: firebaseReady
          ? `Firebase configured · 3-tier RBAC active (owner / manager / staff) (${teamMemberCount || 2} member(s))`
          : 'Firebase config not detected',
      },
      {
        id: 'ai_bi',
        label: 'Server-Side AI & Executive BI Engine',
        category: 'ai',
        status: aiKeyPresent ? 'ready' : 'configured',
        weight: 18,
        detail: aiKeyPresent
          ? geminiKeyCount > 1
            ? `Gemini server proxy active (${geminiKeyCount} keys in failover rotation) with deterministic fallback`
            : geminiKeyCount === 1
              ? 'Gemini server proxy active (shared with Flux) with deterministic fallback'
              : `${routingSnapshot.enabledLiveCount} live AI provider(s) active with deterministic fallback`
          : 'Deterministic BI & meeting extractor active; add any AI agent key in Secrets for live LLM prose',
      },
      {
        id: 'maps_spatial',
        label: 'Google Maps Spatial Operations',
        category: 'integrations',
        status: mapsKeyPresent ? 'ready' : 'configured',
        weight: 10,
        detail: mapsKeyPresent
          ? 'Google Maps API provisioned for Fleet, Sites & Atlas'
          : 'Interactive fallback maps ready',
      },
      {
        id: 'zoho_books',
        label: 'Zoho Books Main Account Connector',
        category: 'integrations',
        status: zohoProbe.connected
          ? 'ready'
          : zohoProbe.missingKeys.length > 0
            ? 'configured'
            : 'action_needed',
        weight: 32,
        detail: zohoProbe.message,
      },
      {
        id: 'expo_mobile',
        label: 'Expo Go iPhone 16 Pro Companion & Offline Sync',
        category: 'mobile',
        status: expoPresent ? 'ready' : 'action_needed',
        weight: 15,
        detail: expoPresent
          ? '5-tab Expo SDK 58 workspace ready with AsyncStorage queue & Dynamic Island Safe Area'
          : 'Mobile package missing',
      },
    ];

    const summary = computeReadinessSummary(checks);
    res.json({
      ok: true,
      summary,
      checks,
      metrics: {
        postgresReachable,
        persistedOperationalCount,
        teamMemberCount,
        zohoMode: zohoProbe.connected ? 'live' : zohoProbe.mode,
        zohoConnected: zohoProbe.connected,
        zohoOrganizationName: zohoProbe.organizationName,
        aiLive: aiKeyPresent,
        mapsLive: mapsKeyPresent,
      },
      timestamp: new Date().toISOString(),
    });
  });

  // Read-only server-side environment secret presence check (never returns secret values)
  router.get('/secrets/status', async (_req: Request, res: Response) => {
    const rawZohoMode = (process.env.ZOHO_MODE || '').trim().toLowerCase();
    const explicitPractice = rawZohoMode === 'mock' || rawZohoMode === 'practice';
    const allFourZohoPresent =
      isEnvSet('ZOHO_ORG_ID') &&
      isEnvSet('ZOHO_CLIENT_ID') &&
      isEnvSet('ZOHO_CLIENT_SECRET') &&
      isEnvSet('ZOHO_REFRESH_TOKEN');
    const zohoMode = rawZohoMode === 'live' || (!explicitPractice && allFourZohoPresent) ? 'live' : 'practice';
    const zohoDc = process.env.ZOHO_DC?.trim() || 'in';
    const writeEnabled = process.env.ZOHO_WRITE_ENABLED === 'true';

    // Run cached probe so UI reflects real OAuth + org status honestly without spamming Zoho.
    const zohoConnection = await probeZohoBooksConnection(false);

    const makeVar = (
      key: string,
      opts: { required?: boolean; sensitive?: boolean; description: string; summary?: string },
    ) => {
      const configured = opts.summary !== undefined ? true : isEnvSet(key);
      return {
        key,
        configured,
        required: opts.required ?? false,
        sensitive: opts.sensitive ?? true,
        description: opts.description,
        summary:
          opts.summary ??
          (configured
            ? opts.sensitive === false
              ? 'Configured in server env'
              : 'Set in server env'
            : opts.required
              ? 'Missing (add in Secrets)'
              : 'Not set (optional)'),
      };
    };

    const sections = [
      {
        id: 'zoho',
        title: 'Zoho Books API Codes',
        eyebrow: 'Required Only · 4 Codes',
        description:
          'Paste only these 4 Zoho Books codes in Secrets. Live mode (reads and draft writes) turns on automatically (India region "in" by default) with zero extra setup.',
        variables: [
          makeVar('ZOHO_ORG_ID', {
            required: true,
            sensitive: false,
            description: 'Your Zoho Books Organization ID (found in Zoho Books → Settings → Organization)',
          }),
          makeVar('ZOHO_CLIENT_ID', {
            required: true,
            description: 'Zoho API Console OAuth Client ID (server-only)',
          }),
          makeVar('ZOHO_CLIENT_SECRET', {
            required: true,
            description: 'Private Zoho API Console OAuth Client Secret (server-only)',
          }),
          makeVar('ZOHO_REFRESH_TOKEN', {
            required: true,
            description: 'Long-lived Zoho OAuth Refresh Token (not a short-lived Self-Client code)',
          }),
        ],
      },
      {
        id: 'ai-providers',
        title: 'AI Agent API Keys',
        eyebrow: 'Optional · 24 Providers',
        description:
          'Add one or more AI agent API keys to unlock live Flux multi-agent routing, search, and reasoning. Zero keys still runs safe deterministic fallback mode.',
        variables: [
          (() => {
            const geminiCount = getProviderKeys(GEMINI_SPEC).length;
            return {
              key: 'GEMINI_API_KEY',
              configured: geminiCount > 0,
              required: false,
              sensitive: true,
              description:
                'Google Gemini API key (supports failover via GEMINI_API_KEY_2..4 or comma-separated GEMINI_API_KEYS)',
              summary:
                geminiCount > 1
                  ? `${geminiCount} keys set (auto-failover)`
                  : geminiCount === 1
                    ? 'Set in server env'
                    : 'Not set (optional)',
            };
          })(),
          makeVar('OPENAI_API_KEY', { description: 'OpenAI API key (GPT & o-series agents)' }),
          makeVar('ANTHROPIC_API_KEY', { description: 'Anthropic API key (Claude agents)' }),
          makeVar('XAI_API_KEY', { description: 'xAI API key (Grok agents · api.x.ai)' }),
          makeVar('PERPLEXITY_API_KEY', { description: 'Perplexity Sonar live web-search agent API key' }),
          makeVar('OPENROUTER_API_KEY', { description: 'OpenRouter multi-model agent routing key' }),
          makeVar('GROQ_API_KEY', { description: 'Groq ultra-fast inference API key' }),
          makeVar('DEEPSEEK_API_KEY', { description: 'DeepSeek reasoning & coding API key' }),
          makeVar('MISTRAL_API_KEY', { description: 'Mistral AI API key (api.mistral.ai)' }),
          makeVar('COHERE_API_KEY', { description: 'Cohere Command & RAG API key' }),
          makeVar('TOGETHER_AI_API_KEY', { description: 'Together AI open-weights inference API key' }),
          makeVar('CEREBRAS_API_KEY', { description: 'Cerebras high-speed inference API key' }),
          makeVar('FIREWORKS_API_KEY', { description: 'Fireworks AI serverless model API key' }),
          makeVar('SAMBANOVA_API_KEY', { description: 'SambaNova Cloud fast inference API key' }),
          makeVar('NVIDIA_API_KEY', { description: 'NVIDIA NIM build.nvidia.com API key' }),
          makeVar('HF_TOKEN', { description: 'Hugging Face Inference Router token (router.huggingface.co)' }),
          makeVar('MOONSHOT_API_KEY', { description: 'Moonshot AI (Kimi) API key (api.moonshot.ai)' }),
          makeVar('DASHSCOPE_API_KEY', { description: 'Alibaba Qwen (DashScope International) API key' }),
          makeVar('SILICONFLOW_API_KEY', { description: 'SiliconFlow multi-model API key' }),
          makeVar('NOVITA_API_KEY', { description: 'Novita AI OpenAI-compatible API key' }),
          makeVar('AI21_API_KEY', { description: 'AI21 Labs (Jamba) enterprise agent API key' }),
          makeVar('DEEPINFRA_API_KEY', { description: 'DeepInfra open-model inference API key' }),
          makeVar('SARVAM_API_KEY', { description: 'Sarvam AI India multilingual agent API key (api.sarvam.ai)' }),
          makeVar('OMNIROUTE_API_KEY', { description: 'OmniRoute / custom OpenAI-compatible gateway key' }),
        ],
      },
    ];

    const autoManaged = [
      {
        label: 'Zoho Mode',
        value: zohoConnection.connected
          ? writeEnabled
            ? 'Live verified (create & edit)'
            : 'Live verified (read-only)'
          : zohoMode === 'live'
            ? 'Live keys set (check token)'
            : 'Practice until 4 codes set',
      },
      { label: 'Zoho Region', value: `${zohoDc} (default: India)` },
      { label: 'Zoho Writes', value: writeEnabled ? 'Enabled (confirm on submit)' : 'Off (explicitly disabled)' },
      { label: 'Flux Zoho Slot', value: 'Reuses your 4 Zoho codes' },
      { label: 'Auth & Signing Keys', value: 'Auto-generated on server' },
      { label: 'Local Data Storage', value: 'Ready without external DB' },
    ];

    const allVars = sections.flatMap((s) => s.variables);
    const zohoRequiredKeys = ['ZOHO_ORG_ID', 'ZOHO_CLIENT_ID', 'ZOHO_CLIENT_SECRET', 'ZOHO_REFRESH_TOKEN'];
    const zohoRequiredConfigured = zohoRequiredKeys.filter((k) => isEnvSet(k)).length;
    const aiProvidersConfigured = sections
      .find((s) => s.id === 'ai-providers')!
      .variables.filter((v) => v.configured).length;

    const variables = sections.find((s) => s.id === 'zoho')!.variables;
    const allRequiredLiveSet = zohoMode === 'live' && allFourZohoPresent;

    res.json({
      ok: true,
      zohoMode,
      zohoDc,
      runtimeZohoConnected,
      allRequiredLiveSet,
      zohoConnection,
      variables,
      sections,
      autoManaged,
      totals: {
        totalKeys: allVars.length,
        configuredKeys: allVars.filter((v) => v.configured).length,
        requiredMissing: allVars.filter((v) => v.required && !v.configured).length,
        sensitiveKeys: allVars.filter((v) => v.sensitive).length,
        sensitiveConfigured: allVars.filter((v) => v.sensitive && v.configured).length,
        aiProvidersConfigured,
        zohoOauthConfigured: zohoRequiredConfigured,
        zohoRequiredTotal: zohoRequiredKeys.length,
        dbConfigured: isEnvSet('DATABASE_URL') || (isEnvSet('SQL_HOST') && isEnvSet('SQL_PASSWORD')),
      },
      checkedAt: new Date().toISOString(),
    });
  });

  const enforceAuth = process.env.ENFORCE_BUSINESS_OS_AUTH !== 'false';
  const ownerOnlyGuard: express.RequestHandler = enforceAuth ? requireRole('owner') : (_req, _res, next) => next();
  const managerOrOwnerGuard: express.RequestHandler = enforceAuth
    ? requireRole('manager')
    : (_req, _res, next) => next();

  // Safe server-side Zoho OAuth token refresh + organization discovery (never returns tokens or secrets)
  router.post('/secrets/test-zoho', managerOrOwnerGuard, async (_req: Request, res: Response) => {
    const result = await probeZohoBooksConnection(true);
    res.json(result);
  });

  const zohoConnectSchema = z.object({
    organizationId: z.string().trim().min(3).max(64),
    clientId: z.string().trim().min(8).max(200),
    clientSecret: z.string().trim().min(8).max(300),
    refreshToken: z.string().trim().min(12).max(512),
    dc: z.enum(['in', 'com', 'eu', 'au', 'ca', 'jp', 'uk', 'sa']).default('in'),
    enableWrites: z.boolean().optional().default(true),
  });

  // In-app Zoho Books sign-in: verifies credentials directly with Zoho, activates them in server memory only,
  // refreshes the live proxy client, and mints a short-lived workspace session cookie/token.
  router.post('/secrets/connect-zoho', ownerOnlyGuard, async (req: Request, res: Response) => {
    if (!checkConnectRateLimit(req)) {
      res.status(429).json({
        ok: false,
        connected: false,
        errorCode: 'rate_limited',
        message: 'Too many Zoho verification attempts. Wait a minute and try again.',
      });
      return;
    }

    const parsed = zohoConnectSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        connected: false,
        errorCode: 'invalid_input',
        message: 'Enter a valid Zoho Organization ID, Client ID, Client Secret, and Refresh Token.',
      });
      return;
    }

    const { organizationId, clientId, clientSecret, refreshToken, dc, enableWrites } = parsed.data;
    const verification = await verifyZohoCredentials({
      organizationId,
      clientId,
      clientSecret,
      refreshToken,
      dc,
      mode: 'live',
    });

    if (!verification.connected || !verification.organizationMatched) {
      res.status(400).json({
        ...verification,
        ok: false,
      });
      return;
    }

    // Store strictly in server process memory — never persisted to plaintext files or echoed back.
    process.env.ZOHO_ORG_ID = organizationId;
    process.env.ZOHO_CLIENT_ID = clientId;
    process.env.ZOHO_CLIENT_SECRET = clientSecret;
    process.env.ZOHO_REFRESH_TOKEN = refreshToken;
    process.env.ZOHO_DC = dc;
    process.env.ZOHO_MODE = 'live';

    // Live draft writes use the verified Zoho OAuth credentials directly. Dedicated
    // ZOHO_WRITE_* keys, when present, are optional overrides; writes stay subject to
    // RBAC, explicit preview/confirmation tokens, and idempotency checks on submit.
    process.env.ZOHO_WRITE_CLIENT_ID = clientId;
    process.env.ZOHO_WRITE_CLIENT_SECRET = clientSecret;
    process.env.ZOHO_WRITE_REFRESH_TOKEN = refreshToken;
    process.env.ZOHO_WRITE_ENABLED = enableWrites ? 'true' : 'false';
    runtimeZohoConnected = true;
    lastZohoProbe = verification;
    lastZohoProbeAt = Date.now();

    try {
      await options.onZohoConfigChanged?.();
    } catch {
      res.status(500).json({
        ok: false,
        connected: false,
        errorCode: 'runtime_sync_failed',
        message: 'Zoho credentials verified, but the live proxy could not reload. Please retry.',
      });
      return;
    }

    let sessionData: unknown = null;
    if (options.openGatewaySession) {
      try {
        const sessionRes = await options.openGatewaySession();
        if (sessionRes.setCookies.length > 0) {
          res.setHeader('Set-Cookie', sessionRes.setCookies);
        }
        const payload = sessionRes.payload as { data?: unknown } | null;
        if (sessionRes.status >= 200 && sessionRes.status < 300 && payload?.data) {
          sessionData = payload.data;
        }
      } catch {
        /* Still allow runtime connection state to remain valid */
      }
    }

    const effectiveWriteEnabled = process.env.ZOHO_WRITE_ENABLED === 'true';
    res.json({
      ok: true,
      connected: true,
      mode: 'live',
      runtimeConnected: true,
      writeEnabled: effectiveWriteEnabled,
      writeApprovalNote: effectiveWriteEnabled
        ? null
        : 'Live reads are connected. Draft writes are turned off (ZOHO_WRITE_ENABLED is false).',
      dc: verification.dc,
      organizationMatched: true,
      organizationName: verification.organizationName,
      currencyCode: verification.currencyCode,
      country: verification.country,
      timeZone: verification.timeZone,
      message: verification.message,
      testedAt: verification.testedAt,
      data: sessionData,
    });
  });

  // Disconnect runtime-entered Zoho credentials and return server proxy to practice mode.
  router.post('/secrets/disconnect-zoho', ownerOnlyGuard, async (req: Request, res: Response) => {
    const originHeader = String(req.headers.origin || '').trim();
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '').trim();
    const hasBearer = String(req.headers.authorization || '').startsWith('Bearer ');
    if (originHeader && hostHeader) {
      try {
        const originHost = new URL(originHeader).host;
        if (originHost !== hostHeader && !hasBearer) {
          res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
          return;
        }
      } catch {
        if (!hasBearer) {
          res.status(403).json({ ok: false, error: 'Invalid Origin header.' });
          return;
        }
      }
    }

    if (!runtimeZohoConnected && !hasBearer) {
      res.status(400).json({ ok: false, error: 'No in-app Zoho key session is currently active.' });
      return;
    }

    delete process.env.ZOHO_ORG_ID;
    delete process.env.ZOHO_CLIENT_ID;
    delete process.env.ZOHO_CLIENT_SECRET;
    delete process.env.ZOHO_REFRESH_TOKEN;
    delete process.env.ZOHO_READ_CLIENT_ID;
    delete process.env.ZOHO_READ_CLIENT_SECRET;
    delete process.env.ZOHO_READ_REFRESH_TOKEN;
    delete process.env.ZOHO_WRITE_CLIENT_ID;
    delete process.env.ZOHO_WRITE_CLIENT_SECRET;
    delete process.env.ZOHO_WRITE_REFRESH_TOKEN;
    process.env.ZOHO_MODE = 'mock';
    process.env.ZOHO_WRITE_ENABLED = 'false';
    runtimeZohoConnected = false;
    lastZohoProbe = null;
    lastZohoProbeAt = 0;

    try {
      await options.onZohoConfigChanged?.();
    } catch {
      /* keep cleared state */
    }

    res.json({ ok: true, connected: false, mode: 'practice', message: 'In-app Zoho keys cleared from server memory.' });
  });

  // Safe server-side AI provider key probes (zero-cost /models auth check; never returns secrets)
  router.post('/secrets/test-ai', managerOrOwnerGuard, async (_req: Request, res: Response) => {
    const result = await probeAllConfiguredAiProviders();
    res.json(result);
  });

  // Safe per-provider real-time health ping (returns status + latencyMs; never returns secrets)
  router.post('/secrets/test-ai/:providerId', managerOrOwnerGuard, async (req: Request, res: Response) => {
    const providerId = String(req.params.providerId || '').trim();
    if (!/^[a-zA-Z0-9_-]{2,48}$/.test(providerId)) {
      res.status(400).json({ ok: false, error: 'Invalid provider identifier.' });
      return;
    }
    const result = await probeSingleAiProvider(providerId);
    if (!result) {
      res.status(404).json({ ok: false, error: 'Unknown AI provider.' });
      return;
    }
    res.json({ ok: true, result });
  });

  // Runtime AI provider routing preferences (no secret values accepted or returned)
  router.get('/ai/routing', (_req: Request, res: Response) => {
    res.json(getPublicRoutingSnapshot());
  });

  const routingPatchSchema = z.object({
    priorityOrder: z.array(z.string().min(1).max(40)).max(30).optional(),
    disabledProviders: z.array(z.string().min(1).max(40)).max(30).optional(),
    preferFreeFirst: z.boolean().optional(),
    rotationStrategy: z.enum(['priority', 'round-robin', 'least-used', 'lowest-latency']).optional(),
    defaultCooldownSec: z.number().int().min(5).max(3600).optional(),
    maxCooldownSec: z.number().int().min(5).max(7200).optional(),
    circuitBreakerThreshold: z.number().int().min(1).max(20).optional(),
    circuitBreakerOpenSec: z.number().int().min(10).max(3600).optional(),
    allowStaleKeyFallback: z.boolean().optional(),
    hedgeTimeoutMs: z.number().int().min(0).max(15000).optional(),
    proactiveRotateThresholdPct: z.number().int().min(0).max(50).optional(),
  });

  router.put('/ai/routing', (req: Request, res: Response) => {
    const parsed = routingPatchSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid AI routing preferences.' });
      return;
    }
    const patch: Parameters<typeof saveAiRoutingConfig>[0] = {};
    if (parsed.data.priorityOrder !== undefined) patch.priorityOrder = parsed.data.priorityOrder;
    if (parsed.data.disabledProviders !== undefined) patch.disabledProviders = parsed.data.disabledProviders;
    if (parsed.data.preferFreeFirst !== undefined) patch.preferFreeFirst = parsed.data.preferFreeFirst;
    if (parsed.data.rotationStrategy !== undefined) patch.rotationStrategy = parsed.data.rotationStrategy;
    if (parsed.data.defaultCooldownSec !== undefined) patch.defaultCooldownSec = parsed.data.defaultCooldownSec;
    if (parsed.data.maxCooldownSec !== undefined) patch.maxCooldownSec = parsed.data.maxCooldownSec;
    if (parsed.data.circuitBreakerThreshold !== undefined) patch.circuitBreakerThreshold = parsed.data.circuitBreakerThreshold;
    if (parsed.data.circuitBreakerOpenSec !== undefined) patch.circuitBreakerOpenSec = parsed.data.circuitBreakerOpenSec;
    if (parsed.data.allowStaleKeyFallback !== undefined) patch.allowStaleKeyFallback = parsed.data.allowStaleKeyFallback;
    if (parsed.data.hedgeTimeoutMs !== undefined) patch.hedgeTimeoutMs = parsed.data.hedgeTimeoutMs;
    if (parsed.data.proactiveRotateThresholdPct !== undefined) {
      patch.proactiveRotateThresholdPct = parsed.data.proactiveRotateThresholdPct;
    }
    saveAiRoutingConfig(patch);
    res.json(getPublicRoutingSnapshot());
  });

  // Live failover health, slot cooldowns, circuit state, and recent rotation events (zero secrets)
  router.get('/ai/failover/health', (_req: Request, res: Response) => {
    res.json(getAiFailoverHealth());
  });

  router.get('/ai/failover/export', (_req: Request, res: Response) => {
    const report = exportFailoverReport();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="rta-ai-failover-report.json"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(JSON.stringify(report, null, 2));
  });

  const resetCooldownSchema = z.object({
    providerId: z.string().trim().regex(/^[a-zA-Z0-9_-]{2,48}$/).optional(),
  });

  router.post('/ai/failover/reset', (req: Request, res: Response) => {
    const parsed = resetCooldownSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid provider identifier.' });
      return;
    }
    res.json(resetAiCooldowns(parsed.data.providerId));
  });

  const drainSchema = z.object({
    providerId: z.string().trim().regex(/^[a-zA-Z0-9_-]{2,48}$/),
    drained: z.boolean(),
  });

  router.post('/ai/failover/drain', (req: Request, res: Response) => {
    const parsed = drainSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid drain request.' });
      return;
    }
    const snap = drainAiProvider(parsed.data.providerId, parsed.data.drained);
    if (!snap) {
      res.status(404).json({ ok: false, error: 'Unknown AI provider.' });
      return;
    }
    res.json(snap);
  });

  const overrideSchema = z.object({
    providerId: z.string().trim().regex(/^[a-zA-Z0-9_-]{2,48}$/),
    override: z
      .object({
        rotationStrategy: z.enum(['priority', 'round-robin', 'least-used', 'lowest-latency']).optional(),
        defaultCooldownSec: z.number().int().min(5).max(3600).optional(),
        maxCooldownSec: z.number().int().min(5).max(7200).optional(),
        proactiveRotateThresholdPct: z.number().int().min(0).max(50).optional(),
      })
      .nullable(),
  });

  router.put('/ai/failover/override', (req: Request, res: Response) => {
    const parsed = overrideSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid provider override.' });
      return;
    }
    const cleanOverride = parsed.data.override
      ? {
          ...(parsed.data.override.rotationStrategy !== undefined
            ? { rotationStrategy: parsed.data.override.rotationStrategy }
            : {}),
          ...(parsed.data.override.defaultCooldownSec !== undefined
            ? { defaultCooldownSec: parsed.data.override.defaultCooldownSec }
            : {}),
          ...(parsed.data.override.maxCooldownSec !== undefined
            ? { maxCooldownSec: parsed.data.override.maxCooldownSec }
            : {}),
          ...(parsed.data.override.proactiveRotateThresholdPct !== undefined
            ? { proactiveRotateThresholdPct: parsed.data.override.proactiveRotateThresholdPct }
            : {}),
        }
      : null;
    const snap = updateProviderFailoverOverride(parsed.data.providerId, cleanOverride);
    if (!snap) {
      res.status(404).json({ ok: false, error: 'Unknown AI provider.' });
      return;
    }
    res.json(snap);
  });

  router.post('/ai/failover/simulate', (req: Request, res: Response) => {
    const parsed = resetCooldownSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid provider identifier.' });
      return;
    }
    res.json(simulateFailoverScenario(parsed.data.providerId));
  });

  router.delete('/ai/failover/events', (_req: Request, res: Response) => {
    res.json(clearFailoverEvents());
  });

  const aiChatSchema = z.object({
    message: z.string().trim().min(1).max(6000),
    system: z.string().trim().max(2000).optional(),
    preferredProvider: z.string().trim().max(40).optional(),
    maxTokens: z.number().int().min(64).max(3000).optional(),
  });

  router.post('/ai/chat', async (req: Request, res: Response) => {
    const parsed = aiChatSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Message is required.' });
      return;
    }
    const savedRouting = loadAiRoutingConfig();
    const canonicalOrder = [
      ...THIRTEEN_PROVIDER_SPECS.map((p) => p.id),
      ...AI_PROVIDER_SPECS.map((p) => p.id),
      ...savedRouting.priorityOrder,
    ];
    const result = await runUnifiedAiCompletion({
      system:
        parsed.data.system ||
        'You are Flux, the calm, concise business operations AI for Karm Enterprises (India). Never invent figures or credentials.',
      prompt: parsed.data.message,
      preferredProvider: parsed.data.preferredProvider,
      maxTokens: parsed.data.maxTokens ?? 900,
      config: {
        ...savedRouting,
        priorityOrder: [...new Set(canonicalOrder)],
        preferFreeFirst: process.env.AI_FREE_ONLY !== 'false',
      },
    });
    if (!result) {
      // Fall through to the unified 13-provider router (canonical 10 + Z.ai, Cohere, OmniRoute; 429/413/5xx failover + privacy guards).
      try {
        const pooled = await runThirteenProviderCompletion({
          messages: [
            {
              role: 'system',
              content:
                parsed.data.system ||
                'You are Flux, the calm, concise business operations AI for Karm Enterprises (India). Never invent figures or credentials.',
            },
            { role: 'user', content: parsed.data.message },
          ],
          maxTokens: parsed.data.maxTokens ?? 900,
        });
        res.json({
          ok: true,
          text: pooled.text,
          provider: pooled.provider,
          providerName: pooled.providerName,
          model: pooled.model,
          fallbackUsed: pooled.fallbackUsed,
          attempted: pooled.attempted,
        });
        return;
      } catch (error) {
        const code = error instanceof TenProviderRouterError ? error.code : 'ALL_FAILED';
        res.status(code === 'NO_PROVIDER' ? 503 : 502).json({
          ok: false,
          error: 'No live AI provider responded. Run Test AI keys in Settings → Secrets Management.',
          code,
        });
        return;
      }
    }
    res.json({ ok: true, ...result });
  });

  router.get('/ai/ten-providers', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      providers: describeTenProviders(),
      unifiedProviders: describeUnifiedProviders(),
      envVars: TEN_PROVIDER_ENV_VARS,
      unifiedEnvVars: THIRTEEN_PROVIDER_ENV_VARS,
    });
  });

  router.get('/ai/providers/unified', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      tenProviders: describeTenProviders(),
      thirteenProviders: describeUnifiedProviders(),
      envVars: THIRTEEN_PROVIDER_ENV_VARS,
    });
  });

  // Safe read-only live Zoho Books snapshot for the iPhone Expo Go companion app
  router.get('/zoho/mobile-snapshot', async (_req: Request, res: Response) => {
    const probe = await probeZohoBooksConnection(false);
    if (!probe.connected) {
      res.json({
        ok: true,
        connected: false,
        dc: probe.dc,
        errorCode: probe.errorCode,
        organizationName: probe.organizationName,
        message: probe.message,
        invoices: [],
        bills: [],
        overdueCount: 0,
        fetchedAt: new Date().toISOString(),
      });
      return;
    }

    const region = ZOHO_REGIONS[probe.dc] || ZOHO_REGIONS.in!;
    const orgId = process.env.ZOHO_ORG_ID!.trim();
    try {
      const tokenRes = await fetch(`https://${region.accounts}/oauth/v2/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          refresh_token: process.env.ZOHO_REFRESH_TOKEN!.trim(),
          client_id: process.env.ZOHO_CLIENT_ID!.trim(),
          client_secret: process.env.ZOHO_CLIENT_SECRET!.trim(),
          grant_type: 'refresh_token',
        }).toString(),
        signal: AbortSignal.timeout(6000),
      });
      const tokenData = (await tokenRes.json().catch(() => ({}))) as { access_token?: string };
      if (!tokenRes.ok || !tokenData.access_token) {
        res.json({
          ok: true,
          connected: false,
          dc: probe.dc,
          errorCode: 'token_refresh_failed',
          organizationName: probe.organizationName,
          message: 'Zoho token could not be refreshed for mobile snapshot.',
          invoices: [],
          bills: [],
          overdueCount: 0,
          fetchedAt: new Date().toISOString(),
        });
        return;
      }

      const headers = { Authorization: `Zoho-oauthtoken ${tokenData.access_token}` };
      const [invRes, billRes] = await Promise.all([
        fetch(`https://${region.api}/books/v3/invoices?organization_id=${encodeURIComponent(orgId)}&per_page=25&sort_column=date&sort_order=D`, {
          headers,
          signal: AbortSignal.timeout(7000),
        }).catch(() => null),
        fetch(`https://${region.api}/books/v3/bills?organization_id=${encodeURIComponent(orgId)}&per_page=15&sort_column=date&sort_order=D`, {
          headers,
          signal: AbortSignal.timeout(7000),
        }).catch(() => null),
      ]);

      const invJson = invRes && invRes.ok ? ((await invRes.json().catch(() => ({}))) as { invoices?: Array<Record<string, unknown>> }) : { invoices: [] };
      const billJson = billRes && billRes.ok ? ((await billRes.json().catch(() => ({}))) as { bills?: Array<Record<string, unknown>> }) : { bills: [] };

      const invoices = (invJson.invoices ?? []).map((inv) => ({
        id: String(inv.invoice_id || inv.invoice_number || ''),
        number: String(inv.invoice_number || 'Draft'),
        customer: String(inv.customer_name || 'Customer'),
        status: String(inv.status || 'draft').toLowerCase(),
        date: String(inv.date || ''),
        dueDate: String(inv.due_date || ''),
        total: String(inv.total_formatted || inv.total || '0.00'),
        balance: String(inv.balance_formatted || inv.balance || '0.00'),
      }));

      const bills = (billJson.bills ?? []).map((b) => ({
        id: String(b.bill_id || b.bill_number || ''),
        number: String(b.bill_number || 'Bill'),
        vendor: String(b.vendor_name || 'Vendor'),
        status: String(b.status || 'open').toLowerCase(),
        date: String(b.date || ''),
        dueDate: String(b.due_date || ''),
        total: String(b.total_formatted || b.total || '0.00'),
        balance: String(b.balance_formatted || b.balance || '0.00'),
      }));

      res.json({
        ok: true,
        connected: true,
        dc: probe.dc,
        errorCode: null,
        organizationName: probe.organizationName,
        currencyCode: probe.currencyCode || 'INR',
        message: probe.message,
        invoices,
        bills,
        overdueCount: invoices.filter((i) => i.status === 'overdue').length,
        fetchedAt: new Date().toISOString(),
      });
    } catch {
      res.json({
        ok: true,
        connected: false,
        dc: probe.dc,
        errorCode: 'snapshot_error',
        organizationName: probe.organizationName,
        message: 'Could not fetch live Zoho invoices right now.',
        invoices: [],
        bills: [],
        overdueCount: 0,
        fetchedAt: new Date().toISOString(),
      });
    }
  });

  // Automated ops actions with single-use human approval gates & hash-chained audit
  const proposeActionSchema = z.object({
    kind: z.enum(OPS_ACTION_KINDS as [string, ...string[]]),
    title: z.string().trim().min(3).max(140),
    summary: z.string().trim().min(3).max(400),
    targetRef: z.string().trim().max(80).optional(),
    gate: z.enum(['G1', 'G2', 'G3', 'G4']).optional(),
    payload: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
    proposedBy: z.string().trim().max(64).optional(),
  });
  const rejectSchema = z.object({ actor: z.string().trim().max(64).optional(), reason: z.string().trim().max(200).optional() });
  const executeSchema = z.object({ approvalToken: z.string().trim().min(8).max(128), actor: z.string().trim().max(64).optional() });
  const pauseSchema = z.object({ paused: z.boolean(), actor: z.string().trim().max(64).optional() });

  router.get('/approvals', (_req: Request, res: Response) => {
    res.json({ ok: true, ...getOpsApprovalEngine().getSnapshot() });
  });

  router.get('/approvals/audit', (_req: Request, res: Response) => {
    res.json({ ok: true, ...getOpsApprovalEngine().getAuditReport() });
  });

  const verifiedActor = (req: Request): string => {
    const rbacReq = req as RbacRequest;
    return rbacReq.user?.email?.trim().toLowerCase() || 'unauthenticated';
  };

  router.post('/approvals', (req: Request, res: Response) => {
    const parsed = proposeActionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid ops action proposal.', details: parsed.error.flatten() });
      return;
    }
    const record = getOpsApprovalEngine().propose({
      kind: parsed.data.kind as (typeof OPS_ACTION_KINDS)[number],
      title: parsed.data.title,
      summary: parsed.data.summary,
      targetRef: parsed.data.targetRef,
      gate: parsed.data.gate,
      payload: parsed.data.payload,
      proposedBy: verifiedActor(req),
    });
    res.status(201).json({ ok: true, action: record, snapshot: getOpsApprovalEngine().getSnapshot() });
  });

  router.post('/approvals/pause', (req: Request, res: Response) => {
    const parsed = pauseSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Expected boolean paused field.' });
      return;
    }
    const snapshot = getOpsApprovalEngine().setPaused(parsed.data.paused, verifiedActor(req));
    res.json({ ok: true, ...snapshot });
  });

  router.post('/approvals/revoke-all', (req: Request, res: Response) => {
    const result = getOpsApprovalEngine().revokeAllPending(verifiedActor(req));
    res.json({ ok: true, revokedCount: result.revokedCount, ...result.snapshot });
  });

  router.post('/approvals/:id/approve', (req: Request, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] ?? '' : req.params.id ?? '';
    const result = getOpsApprovalEngine().approve(id, verifiedActor(req));
    if (!result.ok) {
      res.status(result.code === 'NOT_FOUND' ? 404 : 409).json({ ok: false, code: result.code, error: result.message });
      return;
    }
    res.json({ ok: true, action: result.record, approvalToken: result.approvalToken, snapshot: getOpsApprovalEngine().getSnapshot() });
  });

  router.post('/approvals/:id/reject', (req: Request, res: Response) => {
    const parsed = rejectSchema.safeParse(req.body ?? {});
    const id = Array.isArray(req.params.id) ? req.params.id[0] ?? '' : req.params.id ?? '';
    const result = getOpsApprovalEngine().reject(
      id,
      verifiedActor(req),
      parsed.success ? parsed.data.reason ?? '' : '',
    );
    if (!result.ok) {
      res.status(result.code === 'NOT_FOUND' ? 404 : 409).json({ ok: false, code: result.code, error: result.message });
      return;
    }
    res.json({ ok: true, action: result.record, snapshot: getOpsApprovalEngine().getSnapshot() });
  });

  router.post('/approvals/:id/execute', (req: Request, res: Response) => {
    const parsed = executeSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'A valid single-use approvalToken is required.' });
      return;
    }
    const id = Array.isArray(req.params.id) ? req.params.id[0] ?? '' : req.params.id ?? '';
    const result = getOpsApprovalEngine().execute(id, parsed.data.approvalToken, verifiedActor(req));
    if (!result.ok) {
      const status = result.code === 'NOT_FOUND' ? 404 : result.code === 'INVALID_TOKEN' ? 403 : 409;
      res.status(status).json({ ok: false, code: result.code, error: result.message });
      return;
    }
    res.json({ ok: true, action: result.record, snapshot: getOpsApprovalEngine().getSnapshot() });
  });

  return router;
}
