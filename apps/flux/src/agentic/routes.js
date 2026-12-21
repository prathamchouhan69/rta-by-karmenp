// Versioned routes for Flux Agentic Core (P1-P6) and Work-Specific Domain Agents (D1-D12).
// Every new feature is behind its feature flag (OFF by default) and respects the global kill switch.
import { buildCollectionsPlan, buildRfqQuoteDraft } from '../domains/collections-rfq.js';
import { analyseTenderBoq, compareVendorQuotes } from '../domains/tender-procure.js';
import { analyseFleetTrip, analysePriceWatch } from '../domains/price-fleet.js';
import { buildSiteProjectBrief, intakeAndThreeWayMatch } from '../domains/site-intake.js';
import { buildCashflowScenario, runComplianceSentinel } from '../domains/compliance-cash.js';
import { buildCustomer360, parseVoiceFieldTranscript } from '../domains/customer-voice.js';
import { istDate } from '../util/time.js';
import { HttpError } from '../http/server.js';

export function buildAgenticRoutes(f) {
  const { flags, policies, missions, watchers, control, playbook, evals, approvals } = f.agentic;
  const R = (method, path, handler, opts) => [method, path, handler, opts];
  const gate = (flag, agentId = null) => {
    flags.requireFlag(flag);
    flags.assertNotPaused(agentId);
  };

  return [
    // Feature flags & Mission Control (P3) — control endpoints remain accessible even when paused.
    R('GET', '/v1/agentic/control/status', async () => control.status(), { permission: 'briefing:read' }),
    R('POST', '/v1/agentic/flags/:flag', async ({ params, body, user }) => {
      if (typeof body.enabled !== 'boolean') throw new HttpError(422, 'INVALID_ENABLED', 'enabled must be a boolean');
      return flags.setFlag(params.flag, body.enabled, user);
    }, { permission: 'settings:write' }),
    R('POST', '/v1/agentic/control/pause-all', async ({ body, user }) => control.pauseAll(user, body.reason), { permission: 'settings:write' }),
    R('POST', '/v1/agentic/control/resume', async ({ user }) => control.resume(user), { permission: 'settings:write' }),
    R('POST', '/v1/agentic/control/agents/:id', async ({ params, body, user }) => {
      if (typeof body.disabled !== 'boolean') throw new HttpError(422, 'INVALID_STATE', 'disabled must be a boolean');
      return flags.setAgentDisabled(params.id, body.disabled, user, body.reason);
    }, { permission: 'settings:write' }),
    R('POST', '/v1/agentic/control/revoke-approvals', async ({ body, user }) => control.revokeApprovals(user, body.reason), { permission: 'approvals:admin' }),
    R('GET', '/v1/agentic/control/explain/:id', async ({ params }) => control.explain(params.id), { permission: 'audit:read' }),
    R('GET', '/v1/agentic/control/audit.csv', async ({ query }) => control.exportAuditCsv(query.limit), { permission: 'audit:read' }),

    // P4: Policy Engine & Dry-Run
    R('GET', '/v1/agentic/policies', async () => policies.getBundle(), { permission: 'settings:read' }),
    R('PUT', '/v1/agentic/policies', async ({ body, user }) => {
      flags.requireFlag('policy_engine');
      return policies.updateBundle(body, user);
    }, { permission: 'settings:write' }),
    R('POST', '/v1/agentic/policies/evaluate', async ({ body }) => {
      flags.requireFlag('policy_engine');
      return policies.evaluate(body, { simulateCorrupt: Boolean(body.simulateCorrupt) });
    }, { permission: 'proposals:read' }),
    R('POST', '/v1/proposals/:id/dry-run', async ({ params, body }) => {
      flags.requireFlag('policy_engine');
      return policies.dryRunProposal(approvals.get(params.id), body || {});
    }, { permission: 'proposals:read' }),

    // P1: Missions
    R('GET', '/v1/agentic/missions', async ({ query }) => ({ missions: missions.list(query.status || null) }), { permission: 'proposals:read' }),
    R('POST', '/v1/agentic/missions', async ({ body, user }) => missions.create({ ...body, actor: user }), { permission: 'proposals:write' }),
    R('POST', '/v1/agentic/missions/:id/approve-plan', async ({ params, user }) => missions.approvePlan(params.id, user), { permission: 'approve:G1' }),
    R('POST', '/v1/agentic/missions/:id/step', async ({ params, body, user }) => missions.step(params.id, { actor: user, modelCalls: body.modelCalls || 0, paidInr: body.paidInr || 0 }), { permission: 'proposals:write' }),
    R('POST', '/v1/agentic/missions/:id/pause', async ({ params, user }) => missions.pause(params.id, user), { permission: 'proposals:write' }),
    R('POST', '/v1/agentic/missions/:id/resume', async ({ params, user }) => missions.resume(params.id, user), { permission: 'proposals:write' }),
    R('POST', '/v1/agentic/missions/:id/cancel', async ({ params, user }) => missions.cancel(params.id, user), { permission: 'proposals:write' }),

    // P2: Watchers & Alerts
    R('GET', '/v1/agentic/watchers', async () => ({ rules: watchers.listRules(), alerts: watchers.listAlerts() }), { permission: 'briefing:read' }),
    R('POST', '/v1/agentic/watchers/tick', async ({ body, user }) => watchers.tick(body.events || [], { dryRun: Boolean(body.dryRun), actor: user }), { permission: 'automations:write' }),
    R('POST', '/v1/agentic/alerts/:id/dismiss', async ({ params, user }) => watchers.dismissAlert(params.id, user), { permission: 'briefing:read' }),

    // P5: Playbook Memory
    R('GET', '/v1/agentic/playbook', async () => playbook.list(), { permission: 'memory' }),
    R('POST', '/v1/agentic/playbook/correction', async ({ body, user }) => playbook.recordCorrection({ ...body, actor: user }), { permission: 'memory' }),
    R('POST', '/v1/agentic/playbook/:id/approve', async ({ params, user }) => playbook.approveProposal(params.id, user), { permission: 'approve:G1' }),
    R('GET', '/v1/agentic/playbook/export', async () => playbook.exportAll(), { permission: 'memory' }),
    R('POST', '/v1/agentic/playbook/forget-all', async ({ user }) => playbook.forgetAll(user), { permission: 'memory' }),

    // P6: Evaluation & Drift Guard
    R('GET', '/v1/agentic/evals', async () => ({ reports: evals.history() }), { permission: 'audit:read' }),
    R('POST', '/v1/agentic/evals/run', async ({ body, user }) => evals.run({ agentId: body.agentId || 'collections_agent', simulateBreach: Boolean(body.simulateBreach), actor: user }), { permission: 'audit:read' }),

    // D1–D12 Domain Agents
    R('POST', '/v1/domains/collections', async ({ body }) => { gate('d1_collections', 'collections_agent'); return buildCollectionsPlan({ ...body, asOf: body.asOf || istDate(f.now()) }); }, { permission: 'tools' }),
    R('POST', '/v1/domains/rfq-quote', async ({ body }) => { gate('d2_rfq_quote', 'rfq_quote_agent'); return buildRfqQuoteDraft({ ...body, floorMarginPct: body.floorMarginPct ?? policies.getBundle().floorMarginPct }); }, { permission: 'documents:draft' }),
    R('POST', '/v1/domains/tender-boq', async ({ body }) => { gate('d3_tender_boq', 'tender_boq_agent'); return analyseTenderBoq({ ...body, asOf: body.asOf || istDate(f.now()) }); }, { permission: 'tools' }),
    R('POST', '/v1/domains/procurement', async ({ body }) => { gate('d4_procurement', 'procurement_agent'); return compareVendorQuotes(body); }, { permission: 'sourcing:read' }),
    R('POST', '/v1/domains/price-watch', async ({ body }) => { gate('d5_price_watch', 'price_watch_agent'); return analysePriceWatch(body); }, { permission: 'materials:read' }),
    R('POST', '/v1/domains/fleet-trips', async ({ body }) => { gate('d6_fleet_trips', 'fleet_trip_agent'); return analyseFleetTrip({ ...body, asOf: body.asOf || istDate(f.now()) }); }, { permission: 'tools' }),
    R('POST', '/v1/domains/site-project', async ({ body }) => { gate('d7_projects_ra', 'site_project_agent'); return buildSiteProjectBrief(body); }, { permission: 'construction:read' }),
    R('POST', '/v1/domains/intake-match', async ({ body }) => { gate('d8_intake_match', 'intake_match_agent'); return intakeAndThreeWayMatch(body); }, { permission: 'documents:draft' }),
    R('POST', '/v1/domains/compliance', async ({ body }) => { gate('d9_compliance', 'compliance_agent'); return runComplianceSentinel({ ...body, asOf: body.asOf || istDate(f.now()) }); }, { permission: 'briefing:read' }),
    R('POST', '/v1/domains/cashflow', async ({ body }) => { gate('d10_cashflow_schemes', 'cashflow_agent'); return buildCashflowScenario(body); }, { permission: 'finance:read' }),
    R('POST', '/v1/domains/customer360', async ({ body }) => { gate('d11_customer360', 'customer360_agent'); return buildCustomer360(body); }, { permission: 'tools' }),
    R('POST', '/v1/domains/voice-field', async ({ body }) => { gate('d12_voice_field', 'voice_field_agent'); return parseVoiceFieldTranscript(body); }, { permission: 'tools' }),
  ];
}
