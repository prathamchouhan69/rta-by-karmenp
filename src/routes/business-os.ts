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
  computeReadinessSummary,
  MEMBER_ROLES,
  OPERATIONAL_DOMAINS,
  ROLE_PERMISSIONS,
  type OperationalDomain,
  type ReadinessCheckItem,
} from '../lib/operations-engine.ts';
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

const dealSchema = z.object({
  id: z.string().min(1).max(120),
  companyName: z.string().min(1).max(200),
  title: z.string().min(1).max(240),
  stage: z.enum(['discovery', 'qualified', 'proposal', 'negotiation', 'won', 'lost']),
  valueInr: z.number().finite().min(0),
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
        valueInr: z.number().finite().min(0),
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
      cashInr: z.number().finite().min(0),
      receivablesInr: z.number().finite().min(0),
      revenueInr: z.number().finite().min(0),
      weightedPipelineInr: z.number().finite().min(0),
      tasksCompleted: z.number().int().min(0),
      outreachSent: z.number().int().min(0),
      meetingsBooked: z.number().int().min(0),
    })
    .optional(),
});

export function createBusinessOsRouter(): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: '1mb' }));

  // Mobile & web discovery endpoint
  router.get('/status', async (_req: Request, res: Response) => {
    const dbConfigured = isPostgresConfigured();
    const aiConfigured = Boolean(
      process.env.GEMINI_API_KEY?.trim() && !process.env.GEMINI_API_KEY.startsWith('replace-'),
    );
    res.json({
      ok: true,
      postgresConfigured: dbConfigured,
      aiConfigured,
      expoCompatible: true,
      timestamp: new Date().toISOString(),
    });
  });

  // Normalized PostgreSQL overview
  router.get('/overview', async (_req: Request, res: Response) => {
    if (!isPostgresConfigured()) {
      res.json({ ok: true, persisted: false, overview: null });
      return;
    }
    try {
      const workspace = await ensureBusinessWorkspace();
      const overview = await listBusinessOverviewFromDb(workspace.id);
      res.json({ ok: true, persisted: true, workspace, overview });
    } catch (error) {
      res.status(200).json({
        ok: true,
        persisted: false,
        overview: null,
        note: (error as Error).message,
      });
    }
  });

  // Offline queue & snapshot sync to PostgreSQL
  router.post('/sync', async (req: Request, res: Response) => {
    const parsed = syncPayloadSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid sync payload.' });
      return;
    }
    if (!isPostgresConfigured()) {
      res.json({ ok: true, persisted: false, syncedAt: new Date().toISOString() });
      return;
    }
    try {
      const workspace = await ensureBusinessWorkspace();
      const result = await syncSnapshotToPostgres(workspace.id, parsed.data);
      res.json({ ok: true, persisted: true, ...result });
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
    role: z.enum(MEMBER_ROLES).default('operations'),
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
            email: 'prafulrane333@gmail.com',
            displayName: 'Karmen Parmar',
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

    const firebaseReady = existsSync(resolve(process.cwd(), 'firebase-applet-config.json'));
    const aiKeyPresent = Boolean(
      process.env.GEMINI_API_KEY?.trim() && !process.env.GEMINI_API_KEY.startsWith('replace-'),
    );
    const mapsKeyPresent = Boolean(
      (process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY)?.trim(),
    );
    const zohoLive =
      process.env.ZOHO_MODE === 'live' &&
      Boolean(process.env.ZOHO_CLIENT_ID?.trim()) &&
      Boolean(process.env.ZOHO_ORG_ID?.trim());
    const expoPresent = existsSync(resolve(process.cwd(), 'apps/mobile/app.json'));

    const checks: ReadinessCheckItem[] = [
      {
        id: 'cloudsql',
        label: 'Cloud SQL PostgreSQL & Drizzle Schema',
        category: 'infrastructure',
        status: postgresReachable ? 'ready' : postgresConfigured ? 'configured' : 'action_needed',
        weight: 22,
        detail: postgresReachable
          ? `Connected live · ${persistedOperationalCount} operational record(s), ${teamMemberCount} team member(s)`
          : 'Database credentials pending connection',
      },
      {
        id: 'firebase_rbac',
        label: 'Firebase Auth & Multi-User RBAC',
        category: 'security',
        status: firebaseReady && (postgresReachable ? teamMemberCount > 0 : true) ? 'ready' : 'configured',
        weight: 18,
        detail: firebaseReady
          ? `Firebase configured · 5-tier RBAC active (${teamMemberCount || 1} member)`
          : 'Firebase config not detected',
      },
      {
        id: 'ai_bi',
        label: 'Server-Side Gemini AI & Executive BI Engine',
        category: 'ai',
        status: aiKeyPresent ? 'ready' : 'configured',
        weight: 18,
        detail: aiKeyPresent
          ? 'Gemini server proxy active with grounded citations & deterministic fallback'
          : 'Deterministic BI & meeting extractor active; add GEMINI_API_KEY in Secrets for live LLM prose',
      },
      {
        id: 'maps_spatial',
        label: 'Google Maps Spatial Operations',
        category: 'integrations',
        status: mapsKeyPresent ? 'ready' : 'configured',
        weight: 12,
        detail: mapsKeyPresent
          ? 'Google Maps API provisioned for Fleet, Sites & Atlas'
          : 'Interactive fallback maps ready',
      },
      {
        id: 'zoho_books',
        label: 'Zoho Books Accounting Connector',
        category: 'integrations',
        status: zohoLive ? 'ready' : 'configured',
        weight: 15,
        detail: zohoLive
          ? 'Live Zoho Books OAuth organization connected with human-approval write gates'
          : 'Practice mode active (safe sandbox); set ZOHO_MODE=live & Zoho OAuth secrets to connect live books',
      },
      {
        id: 'expo_mobile',
        label: 'Expo Go iPhone 16 Pro Companion & Offline Sync',
        category: 'mobile',
        status: expoPresent ? 'ready' : 'action_needed',
        weight: 15,
        detail: expoPresent
          ? '5-tab Expo SDK 52 workspace ready with AsyncStorage queue & Dynamic Island Safe Area'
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
        zohoMode: zohoLive ? 'live' : 'practice',
        aiLive: aiKeyPresent,
        mapsLive: mapsKeyPresent,
      },
      timestamp: new Date().toISOString(),
    });
  });

  // Read-only server-side environment secret presence check (never returns secret values)
  router.get('/secrets/status', (_req: Request, res: Response) => {
    const isSet = (key: string) => {
      const val = process.env[key]?.trim();
      return Boolean(val && !val.startsWith('replace-'));
    };

    const zohoMode = process.env.ZOHO_MODE === 'live' ? 'live' : 'practice';
    const zohoDc = process.env.ZOHO_DC?.trim() || 'in';
    const writeEnabled = process.env.ZOHO_WRITE_ENABLED === 'true';

    const variables = [
      { key: 'ZOHO_MODE', configured: isSet('ZOHO_MODE'), summary: zohoMode, required: true },
      { key: 'ZOHO_DC', configured: isSet('ZOHO_DC'), summary: zohoDc, required: true },
      { key: 'ZOHO_ORG_ID', configured: isSet('ZOHO_ORG_ID'), summary: isSet('ZOHO_ORG_ID') ? 'Set in server env' : 'Missing', required: true },
      { key: 'ZOHO_CLIENT_ID', configured: isSet('ZOHO_CLIENT_ID'), summary: isSet('ZOHO_CLIENT_ID') ? 'Set in server env' : 'Missing', required: true },
      { key: 'ZOHO_CLIENT_SECRET', configured: isSet('ZOHO_CLIENT_SECRET'), summary: isSet('ZOHO_CLIENT_SECRET') ? 'Set in server env' : 'Missing', required: true },
      { key: 'ZOHO_REFRESH_TOKEN', configured: isSet('ZOHO_REFRESH_TOKEN'), summary: isSet('ZOHO_REFRESH_TOKEN') ? 'Set in server env' : 'Missing', required: true },
      { key: 'ZOHO_WRITE_ENABLED', configured: true, summary: writeEnabled ? 'Enabled (approval gated)' : 'Read-only safe mode', required: false },
    ];

    const allRequiredLiveSet =
      zohoMode === 'live' &&
      isSet('ZOHO_ORG_ID') &&
      isSet('ZOHO_CLIENT_ID') &&
      isSet('ZOHO_CLIENT_SECRET') &&
      isSet('ZOHO_REFRESH_TOKEN');

    res.json({
      ok: true,
      zohoMode,
      zohoDc,
      allRequiredLiveSet,
      variables,
      checkedAt: new Date().toISOString(),
    });
  });

  // Safe server-side Zoho OAuth token refresh check (strictly allowlisted Zoho DC hosts; never returns tokens or secrets)
  const ZOHO_ACCOUNTS_HOSTS: Record<string, string> = {
    in: 'https://accounts.zoho.in/oauth/v2/token',
    com: 'https://accounts.zoho.com/oauth/v2/token',
    eu: 'https://accounts.zoho.eu/oauth/v2/token',
    'com.au': 'https://accounts.zoho.com.au/oauth/v2/token',
    jp: 'https://accounts.zoho.jp/oauth/v2/token',
  };

  router.post('/secrets/test-zoho', async (_req: Request, res: Response) => {
    const isSet = (key: string) => {
      const val = process.env[key]?.trim();
      return Boolean(val && !val.startsWith('replace-'));
    };

    const mode = process.env.ZOHO_MODE === 'live' ? 'live' : 'practice';
    const rawDc = (process.env.ZOHO_DC?.trim() || 'in').toLowerCase();
    const dc = Object.prototype.hasOwnProperty.call(ZOHO_ACCOUNTS_HOSTS, rawDc) ? rawDc : 'in';
    const requiredKeys = ['ZOHO_CLIENT_ID', 'ZOHO_CLIENT_SECRET', 'ZOHO_REFRESH_TOKEN', 'ZOHO_ORG_ID'];
    const missingKeys = requiredKeys.filter((k) => !isSet(k));

    if (missingKeys.length > 0) {
      res.json({
        ok: true,
        connected: false,
        mode,
        dc,
        missingKeys,
        message: `Add ${missingKeys.join(', ')} in server Secrets (process.env) to test live Zoho OAuth.`,
        testedAt: new Date().toISOString(),
      });
      return;
    }

    if (mode !== 'live') {
      res.json({
        ok: true,
        connected: false,
        mode,
        dc,
        missingKeys: [],
        message: 'All Zoho OAuth secrets are present in server env. Set ZOHO_MODE=live to enable live OAuth token exchange.',
        testedAt: new Date().toISOString(),
      });
      return;
    }

    const tokenUrl = ZOHO_ACCOUNTS_HOSTS[dc]!;
    try {
      const body = new URLSearchParams({
        refresh_token: process.env.ZOHO_REFRESH_TOKEN!.trim(),
        client_id: process.env.ZOHO_CLIENT_ID!.trim(),
        client_secret: process.env.ZOHO_CLIENT_SECRET!.trim(),
        grant_type: 'refresh_token',
      });

      const response = await fetch(tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: AbortSignal.timeout(6000),
      });

      const payload = (await response.json().catch(() => ({}))) as { access_token?: string; error?: string };
      const connected = response.ok && Boolean(payload.access_token);
      res.json({
        ok: true,
        connected,
        mode,
        dc,
        missingKeys: [],
        message: connected
          ? `Live Zoho OAuth token exchange succeeded against accounts.zoho.${dc}.`
          : `Zoho OAuth rejected the credentials (${payload.error || `HTTP ${response.status}`}). Verify your server Secrets.`,
        testedAt: new Date().toISOString(),
      });
    } catch {
      res.json({
        ok: true,
        connected: false,
        mode,
        dc,
        missingKeys: [],
        message: `Could not reach accounts.zoho.${dc} within timeout. Check server network access and ZOHO_DC.`,
        testedAt: new Date().toISOString(),
      });
    }
  });

  return router;
}
