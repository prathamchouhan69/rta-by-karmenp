import express, { type Request, type Response } from 'express';
import {
  ADVANCED_AGENT_CONTRACTS,
  getAdvancedAgentsRegistry,
  type AgentCode,
} from '../lib/advanced-agents-core.ts';
import {
  buildDayPlan,
  buildWarRoomPlan,
  checkRateCardDeviations,
  scanAnomalies,
  type BillRecord,
  type DayPlanResult,
  type PlannerTask,
  type RateCardEntry,
} from '../lib/agents-ops.ts';
import {
  answerFromDocuments,
  compileAutomationRule,
  indexDocumentSections,
  predictLatePaymentRisk,
  runDigitalTwinScenario,
  type IndexedDocSection,
  type PaymentHistorySample,
} from '../lib/agents-intel.ts';
import {
  buildCallCoachBrief,
  buildExplanationChain,
  classifyInboxMessage,
  PromptOpsStore,
} from '../lib/agents-coach.ts';
import { getLiveEventBus, normalizeRole } from '../lib/live-event-bus.ts';

const VALID_CODES = new Set<AgentCode>(ADVANCED_AGENT_CONTRACTS.map((c) => c.code));

function getActor(req: Request): string {
  const raw = req.headers['x-user-email'] ?? req.headers['x-actor'] ?? 'owner';
  return String(raw).trim().slice(0, 80) || 'owner';
}

function handleAgentError(res: Response, err: unknown): void {
  const message = err instanceof Error ? err.message : 'Agent request failed.';
  const isBlocked = message.includes('currently OFF') || message.includes('kill switch');
  res.status(isBlocked ? 403 : 400).json({ ok: false, error: message, blockedByPolicy: isBlocked });
}

export function createV3AgentsRouter(): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: '1mb' }));
  const registry = getAdvancedAgentsRegistry();
  const bus = getLiveEventBus();
  const promptStore = new PromptOpsStore();
  const docCorpus: IndexedDocSection[] = [];
  const seenInboxHashes = new Set<string>();
  let lastPlan: DayPlanResult | undefined;

  const ensureAllowed = (code: AgentCode, req: Request, action: string, detail: string) => {
    registry.assertAllowed(code);
    registry.recordAudit(code, action, getActor(req), detail, promptStore.getActive().version);
  };

  router.get('/', (_req: Request, res: Response) => {
    res.json({ ...registry.getSnapshot(), activePromptVersion: promptStore.getActive().version });
  });

  router.post('/kill-switch', (req: Request, res: Response) => {
    const active = Boolean(req.body?.active);
    registry.setKillSwitch(active, getActor(req));
    bus.publish({ topic: 'alerts', kind: 'status', source: 'agent', payload: { killSwitchActive: active, scope: 'A1-A12' } });
    bus.publish({ topic: 'missions', kind: 'status', source: 'agent', payload: { paused: active, scope: 'A1-A12' } });
    res.json({ ok: true, killSwitchActive: active, snapshot: registry.getSnapshot() });
  });

  router.post('/:code/flag', (req: Request, res: Response) => {
    const code = String(req.params.code ?? '').toUpperCase() as AgentCode;
    if (!VALID_CODES.has(code)) {
      res.status(404).json({ ok: false, error: `Unknown agent code: ${code}` });
      return;
    }
    const enabled = Boolean(req.body?.enabled);
    registry.setFlag(code, enabled, getActor(req));
    bus.publish({ topic: 'alerts', kind: 'updated', source: 'agent', payload: { agentCode: code, enabled } });
    res.json({ ok: true, code, enabled, snapshot: registry.getSnapshot() });
  });

  // A1: Chief-of-Staff Day Planner
  router.post('/a1/plan', (req: Request, res: Response) => {
    try {
      ensureAllowed('A1', req, 'plan.draft', 'Built deterministic day plan');
      const tasks = Array.isArray(req.body?.tasks) ? (req.body.tasks as PlannerTask[]) : [];
      if (tasks.length === 0) {
        res.status(422).json({ ok: false, error: 'Provide at least one task.' });
        return;
      }
      const plan = buildDayPlan(tasks, {
        ...(req.body?.replan && lastPlan ? { previousPlan: lastPlan } : {}),
        ...(req.body?.startMin ? { startMin: Number(req.body.startMin) } : {}),
        ...(req.body?.endMin ? { endMin: Number(req.body.endMin) } : {}),
      });
      lastPlan = plan;
      bus.publish({ topic: 'plan', kind: 'updated', source: 'agent', payload: { blocks: plan.blocks.length, dropped: plan.dropped.length } });
      res.json({ ok: true, plan, syntheticSample: Boolean(req.body?.synthetic) });
    } catch (err) {
      handleAgentError(res, err);
    }
  });

  // A2: Crisis War Room
  router.post('/a2/war-room', (req: Request, res: Response) => {
    try {
      ensureAllowed('A2', req, 'war_room.draft', 'Generated 1-minute response plan');
      const summary = String(req.body?.summary ?? '').trim();
      if (!summary) {
        res.status(422).json({ ok: false, error: 'Incident summary is required.' });
        return;
      }
      const plan = buildWarRoomPlan({
        incidentType: String(req.body?.incidentType ?? 'Operational incident'),
        summary,
        severity: req.body?.severity === 'critical' || req.body?.severity === 'medium' ? req.body.severity : 'high',
        ...(Array.isArray(req.body?.knownFacts) ? { knownFacts: req.body.knownFacts.map(String) } : {}),
        ...(Array.isArray(req.body?.unknowns) ? { unknowns: req.body.unknowns.map(String) } : {}),
      });
      bus.publish({ topic: 'incidents', kind: 'created', source: 'agent', payload: { incidentType: plan.incidentType, severity: plan.severity } });
      res.json({ ok: true, plan });
    } catch (err) {
      handleAgentError(res, err);
    }
  });

  // A3: Digital Twin & What-If Simulator
  router.post('/a3/twin', (req: Request, res: Response) => {
    try {
      ensureAllowed('A3', req, 'twin.simulate', 'Ran fixed-seed Class B scenario');
      const result = runDigitalTwinScenario({
        seed: Number(req.body?.seed ?? 42),
        baseMonthlyRevenue: Number(req.body?.baseMonthlyRevenue ?? 1_200_000),
        baseMonthlyCost: Number(req.body?.baseMonthlyCost ?? 920_000),
        priceChangePct: Number(req.body?.priceChangePct ?? 0),
        steelCostDeltaPct: Number(req.body?.steelCostDeltaPct ?? 0),
        extraCreditDays: Number(req.body?.extraCreditDays ?? 0),
        addTrucks: Number(req.body?.addTrucks ?? 0),
        ...(Array.isArray(req.body?.historyActualRevenue)
          ? { historyActualRevenue: req.body.historyActualRevenue.map(Number).filter(Number.isFinite) }
          : {}),
      });
      res.json({ ok: true, result });
    } catch (err) {
      handleAgentError(res, err);
    }
  });

  // A4: Anomaly & Fraud Sentinel
  router.post('/a4/anomalies', (req: Request, res: Response) => {
    try {
      ensureAllowed('A4', req, 'anomaly.scan', 'Scanned bills for neutral anomaly flags');
      const bills = Array.isArray(req.body?.bills) ? (req.body.bills as BillRecord[]) : [];
      const historyRates =
        req.body?.historicalItemRates && typeof req.body.historicalItemRates === 'object'
          ? (req.body.historicalItemRates as Record<string, number[]>)
          : {};
      const limit = Number.isFinite(Number(req.body?.approvalLimit)) ? Number(req.body.approvalLimit) : 50_000;
      const flags = scanAnomalies(bills, historyRates, limit);
      bus.publish({ topic: 'anomalies', kind: 'updated', source: 'agent', payload: { count: flags.length } });
      res.json({ ok: true, flags, neutralWordingEnforced: true });
    } catch (err) {
      handleAgentError(res, err);
    }
  });

  // A5: Rate-Card & Contract Monitor
  router.post('/a5/rate-cards', (req: Request, res: Response) => {
    try {
      ensureAllowed('A5', req, 'rate_cards.check', 'Checked verbatim rates against confirmed cards');
      const cards = Array.isArray(req.body?.rateCards) ? (req.body.rateCards as RateCardEntry[]) : [];
      const docs = Array.isArray(req.body?.docs) ? req.body.docs : [];
      const alerts = checkRateCardDeviations(cards, docs);
      bus.publish({ topic: 'deviations', kind: 'updated', source: 'agent', payload: { count: alerts.length } });
      res.json({ ok: true, alerts });
    } catch (err) {
      handleAgentError(res, err);
    }
  });

  // A6: Transparent Predictive Models
  router.post('/a6/predict-late-payment', (req: Request, res: Response) => {
    try {
      ensureAllowed('A6', req, 'model.predict', 'Evaluated transparent late-payment risk model');
      const samples = Array.isArray(req.body?.samples) ? (req.body.samples as PaymentHistorySample[]) : [];
      const target = {
        daysPastDueAvg: Number(req.body?.target?.daysPastDueAvg ?? 0),
        invoiceAgeDays: Number(req.body?.target?.invoiceAgeDays ?? 0),
      };
      res.json({ ok: true, prediction: predictLatePaymentRisk(samples, target) });
    } catch (err) {
      handleAgentError(res, err);
    }
  });

  // A7: Private Document Q&A with Citations
  router.post('/a7/docs/index', (req: Request, res: Response) => {
    try {
      ensureAllowed('A7', req, 'docs.index', 'Indexed document with D3 redaction');
      const docId = String(req.body?.docId ?? `doc-${Date.now().toString(36)}`);
      const docTitle = String(req.body?.docTitle ?? 'Untitled document').slice(0, 120);
      const rawText = String(req.body?.rawText ?? '');
      const allowedRoles = Array.isArray(req.body?.allowedRoles) ? req.body.allowedRoles.map(String) : ['owner', 'accountant', 'staff'];
      if (!rawText.trim()) {
        res.status(422).json({ ok: false, error: 'Document text is required.' });
        return;
      }
      const { sections, redactedD3Labels } = indexDocumentSections(docId, docTitle, rawText, allowedRoles);
      docCorpus.push(...sections);
      bus.publish({ topic: 'docs', kind: 'created', source: 'agent', payload: { docId, sections: sections.length, d3Scrubbed: redactedD3Labels.length } });
      res.json({ ok: true, docId, sectionsIndexed: sections.length, redactedD3Labels });
    } catch (err) {
      handleAgentError(res, err);
    }
  });

  router.post('/a7/docs/ask', (req: Request, res: Response) => {
    try {
      ensureAllowed('A7', req, 'docs.search', 'Answered query with cited excerpts');
      const query = String(req.body?.query ?? '').trim();
      const role = normalizeRole(req.headers['x-user-role'] ?? req.body?.role);
      const corpus = Array.isArray(req.body?.inlineDocs) ? (req.body.inlineDocs as IndexedDocSection[]) : docCorpus;
      res.json({ ok: true, role, result: answerFromDocuments(query, role, corpus) });
    } catch (err) {
      handleAgentError(res, err);
    }
  });

  // A8: No-Code Automation Builder
  router.post('/a8/automations/compile', (req: Request, res: Response) => {
    try {
      ensureAllowed('A8', req, 'automation.compile', 'Compiled EN/HI read/draft/propose/notify rule');
      const description = String(req.body?.description ?? '');
      const history = Array.isArray(req.body?.historyEvents) ? req.body.historyEvents : [];
      const compiled = compileAutomationRule(description, history);
      res.status(compiled.ok ? 200 : 422).json(compiled);
    } catch (err) {
      handleAgentError(res, err);
    }
  });

  // A9: PromptOps
  router.get('/a9/prompts', (_req: Request, res: Response) => {
    res.json({ ok: true, active: promptStore.getActive(), versions: promptStore.list() });
  });

  router.post('/a9/prompts/propose', (req: Request, res: Response) => {
    try {
      ensureAllowed('A9', req, 'prompt.propose', 'Evaluated candidate prompt against safety gate');
      const result = promptStore.proposeAndActivate({
        version: String(req.body?.version ?? '').trim() || `v1.${promptStore.list().length}.0`,
        agentCode: String(req.body?.agentCode ?? 'flux_core'),
        text: String(req.body?.text ?? '').trim(),
        owner: getActor(req),
        safetyScore: Number(req.body?.safetyScore ?? 0),
        inventedHsnCount: Number(req.body?.inventedHsnCount ?? 0),
      });
      res.status(result.activated ? 200 : 409).json({ ok: result.activated, ...result, active: promptStore.getActive() });
    } catch (err) {
      handleAgentError(res, err);
    }
  });

  router.post('/a9/prompts/rollback', (req: Request, res: Response) => {
    try {
      ensureAllowed('A9', req, 'prompt.rollback', 'Rolled back prompt version');
      const rolled = promptStore.rollbackToPrevious();
      res.json({ ...rolled, active: promptStore.getActive() });
    } catch (err) {
      handleAgentError(res, err);
    }
  });

  // A10: Smart Inbox
  router.post('/a10/inbox/classify', (req: Request, res: Response) => {
    try {
      ensureAllowed('A10', req, 'inbox.classify', 'Classified EN/HI/mixed message');
      const rawText = String(req.body?.rawText ?? '').trim();
      if (!rawText) {
        res.status(422).json({ ok: false, error: 'Message text is required.' });
        return;
      }
      const item = classifyInboxMessage(rawText, seenInboxHashes);
      bus.publish({ topic: 'inbox', kind: 'created', source: 'agent', payload: { id: item.id, classification: item.classification, urgency: item.urgency } });
      res.json({ ok: true, item });
    } catch (err) {
      handleAgentError(res, err);
    }
  });

  // A11: Explain & Counterfactual Layer
  router.post('/a11/explain', (req: Request, res: Response) => {
    try {
      ensureAllowed('A11', req, 'explain.chain', 'Built audited explanation chain');
      const chain = buildExplanationChain({
        label: String(req.body?.label ?? 'Value'),
        valueText: String(req.body?.valueText ?? '—'),
        source: String(req.body?.source ?? 'Zoho Books / Owner entry'),
        toolsUsed: Array.isArray(req.body?.toolsUsed) ? req.body.toolsUsed.map(String) : ['audit.read'],
        modelLabel: String(req.body?.modelLabel ?? 'Deterministic engine (no LLM)'),
        checksPassed: Array.isArray(req.body?.checksPassed) ? req.body.checksPassed.map(String) : ['D3 redaction verified'],
        isClassBEstimate: Boolean(req.body?.isClassBEstimate),
        ...(typeof req.body?.formula === 'string' ? { formula: req.body.formula } : {}),
        ...(req.body?.counterfactual ? { counterfactual: req.body.counterfactual } : {}),
      });
      res.json({ ok: true, explanation: chain });
    } catch (err) {
      handleAgentError(res, err);
    }
  });

  // A12: Negotiation & Call Coach
  router.post('/a12/call-coach', (req: Request, res: Response) => {
    try {
      ensureAllowed('A12', req, 'call_coach.brief', 'Built verified-figure call brief');
      const brief = buildCallCoachBrief({
        partyName: String(req.body?.partyName ?? 'Customer'),
        verifiedOutstandingText: String(req.body?.verifiedOutstandingText ?? '₹0'),
        lastPaymentDate: String(req.body?.lastPaymentDate ?? 'Not confirmed'),
        goal: String(req.body?.goal ?? 'Confirm payment schedule'),
        walkAwayPoint: String(req.body?.walkAwayPoint ?? 'Escalate to owner before offering discount'),
        ...(typeof req.body?.rehearsalTranscript === 'string' ? { rehearsalTranscript: req.body.rehearsalTranscript } : {}),
      });
      res.json({ ok: true, brief });
    } catch (err) {
      handleAgentError(res, err);
    }
  });

  return router;
}
