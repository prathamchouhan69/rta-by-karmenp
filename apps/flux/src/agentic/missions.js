// P1: Durable missions engine (planner, executor, critic) with risk classes, checkpoints, and hard budgets.
import { newId } from '../util/ids.js';

export const MISSION_BUDGETS = Object.freeze({
  maxSteps: 20,
  maxModelCalls: 30,
  maxRuntimeMs: 15 * 60 * 1000,
  maxPaidInr: 0,
});

const httpErr = (status, code, message) => Object.assign(new Error(message), { status, code });

export function classifyRisk(kind = '') {
  const k = String(kind).toLowerCase();
  if (/send|email|whatsapp|publish|external/.test(k)) return 'external';
  if (/write|create_zoho|update_zoho|post_bill|issue|void/.test(k)) return 'write';
  if (/draft|propose|prepare|summarise|summarize|check/.test(k)) return 'draft';
  return 'read';
}

export class MissionsEngine {
  constructor({ store, audit, flags, policies, approvals, now = () => new Date() }) {
    this.col = store.collection('agentic_missions');
    this.audit = audit;
    this.flags = flags;
    this.policies = policies;
    this.approvals = approvals;
    this.now = now;
  }

  list(status = null) {
    const all = this.col.all().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return status ? all.filter((m) => m.status === status) : all;
  }

  get(id) {
    return this.col.get(id);
  }

  create({ goal, agentId = 'flux_mission', steps = [], actor, paidApproved = false, budget = {} }) {
    this.flags.requireFlag('missions');
    this.flags.assertNotPaused(agentId);
    const cleanGoal = String(goal || '').trim();
    if (!cleanGoal) throw httpErr(422, 'MISSING_GOAL', 'goal is required');

    const plannedSteps = (Array.isArray(steps) && steps.length ? steps : this.#defaultPlan(cleanGoal)).map((s, idx) => ({
      id: s.id || `step_${idx + 1}`,
      title: String(s.title || `Step ${idx + 1}`).slice(0, 140),
      kind: s.kind || 'read',
      riskClass: ['read', 'draft', 'write', 'external'].includes(s.riskClass) ? s.riskClass : classifyRisk(s.kind),
      status: 'pending',
      attempts: 0,
      output: null,
      error: null,
      checkpointAt: null,
      completedAt: null,
    }));

    const limits = {
      maxSteps: Math.min(Number(budget.maxSteps) || MISSION_BUDGETS.maxSteps, MISSION_BUDGETS.maxSteps),
      maxModelCalls: Math.min(Number(budget.maxModelCalls) || MISSION_BUDGETS.maxModelCalls, MISSION_BUDGETS.maxModelCalls),
      maxRuntimeMs: Math.min(Number(budget.maxRuntimeMs) || MISSION_BUDGETS.maxRuntimeMs, MISSION_BUDGETS.maxRuntimeMs),
      maxPaidInr: paidApproved ? Number(budget.maxPaidInr || 0) : 0,
    };

    if (plannedSteps.length > limits.maxSteps) {
      throw httpErr(422, 'BUDGET_STEPS_EXCEEDED', `Mission plan has ${plannedSteps.length} steps; max allowed is ${limits.maxSteps}.`);
    }

    const readOnly = plannedSteps.every((s) => s.riskClass === 'read');
    let proposal = null;
    if (!readOnly && this.approvals) {
      proposal = this.approvals.create({
        kind: 'mission.plan',
        gate: 'G1',
        summary: `Approve mission plan: ${cleanGoal.slice(0, 120)}`,
        payload: { goal: cleanGoal, agentId, stepCount: plannedSteps.length, riskClasses: [...new Set(plannedSteps.map((s) => s.riskClass))] },
        actor,
      });
    }

    const mission = {
      id: newId('msn'),
      goal: cleanGoal.slice(0, 300),
      agentId,
      readOnly,
      status: readOnly ? 'running' : 'awaiting_plan_approval',
      planProposalId: proposal?.id || null,
      steps: plannedSteps,
      budget: limits,
      usage: { stepsRun: 0, modelCalls: 0, paidInr: 0, startedAt: this.now().toISOString() },
      checkpointStepIndex: 0,
      createdBy: actor.id || actor,
      createdAt: this.now().toISOString(),
      updatedAt: this.now().toISOString(),
      trace: [{ at: this.now().toISOString(), role: 'planner', note: readOnly ? 'Read-only mission auto-started.' : 'Plan awaits owner G1 approval before execution.' }],
    };

    this.col.put(mission.id, mission);
    this.audit.append({ actor: actor.id || actor, action: 'mission.created', data: { id: mission.id, readOnly, steps: plannedSteps.length, planProposalId: mission.planProposalId } });
    return mission;
  }

  approvePlan(id, actor) {
    this.flags.requireFlag('missions');
    const m = this.col.get(id);
    if (!m) throw httpErr(404, 'NOT_FOUND', 'Mission not found');
    if (m.status !== 'awaiting_plan_approval') throw httpErr(409, 'BAD_STATE', `Mission is ${m.status}`);
    if (this.approvals && m.planProposalId) {
      const p = this.approvals.get(m.planProposalId);
      if (p && p.status === 'pending') this.approvals.approve(m.planProposalId, actor, { note: 'Mission plan approved' });
    }
    m.status = 'running';
    m.trace.push({ at: this.now().toISOString(), role: 'owner', note: `Plan approved by ${actor.id || actor}.` });
    m.updatedAt = this.now().toISOString();
    this.col.put(id, m);
    this.audit.append({ actor: actor.id || actor, action: 'mission.plan_approved', data: { id } });
    return m;
  }

  step(id, { stepRunner = null, actor = 'system', modelCalls = 0, paidInr = 0 } = {}) {
    this.flags.requireFlag('missions');
    const m = this.col.get(id);
    if (!m) throw httpErr(404, 'NOT_FOUND', 'Mission not found');
    this.flags.assertNotPaused(m.agentId);
    if (!['running', 'paused'].includes(m.status)) throw httpErr(409, 'BAD_STATE', `Mission cannot step from ${m.status}`);

    const idx = m.steps.findIndex((s) => s.status === 'pending' || s.status === 'retrying');
    if (idx === -1) {
      m.status = 'completed';
      m.updatedAt = this.now().toISOString();
      this.col.put(id, m);
      return m;
    }

    const elapsed = this.now().getTime() - Date.parse(m.usage.startedAt);
    if (m.usage.stepsRun >= m.budget.maxSteps || m.usage.modelCalls + modelCalls > m.budget.maxModelCalls || elapsed > m.budget.maxRuntimeMs || m.usage.paidInr + paidInr > m.budget.maxPaidInr) {
      m.status = 'needs_human';
      m.trace.push({ at: this.now().toISOString(), role: 'critic', note: 'Budget exceeded. Escalated to needs_human.' });
      this.col.put(id, m);
      this.audit.append({ actor: actor.id || actor, action: 'mission.budget_stop', data: { id } });
      return m;
    }

    const st = m.steps[idx];
    if (this.policies) {
      const pol = this.policies.evaluate({ kind: st.kind, riskClass: st.riskClass, approved: m.readOnly || st.approved === true, paidModel: paidInr > 0, paidCallApproved: paidInr <= m.budget.maxPaidInr && paidInr > 0 });
      if (!pol.allow) {
        st.status = 'blocked';
        st.error = pol.reasons.join(' ');
        m.status = 'needs_human';
        m.trace.push({ at: this.now().toISOString(), role: 'policy', note: `Step ${st.id} blocked: ${st.error}` });
        this.col.put(id, m);
        this.audit.append({ actor: actor.id || actor, action: 'mission.policy_blocked', data: { id, stepId: st.id } });
        return m;
      }
    }

    st.attempts += 1;
    m.usage.stepsRun += 1;
    m.usage.modelCalls += Number(modelCalls || 0);
    m.usage.paidInr += Number(paidInr || 0);

    const outcome = stepRunner ? stepRunner(st, m) : { ok: true, output: { summary: `Completed ${st.title}` } };
    if (outcome?.ok) {
      st.status = 'completed';
      st.output = outcome.output || { summary: 'Done' };
      st.error = null;
      st.completedAt = this.now().toISOString();
      st.checkpointAt = st.completedAt;
      m.checkpointStepIndex = idx + 1;
      m.trace.push({ at: st.completedAt, role: 'executor', note: `Step ${st.id} completed and checkpointed.` });
      const remaining = m.steps.some((s) => s.status !== 'completed');
      m.status = remaining ? 'running' : 'completed';
    } else {
      st.error = String(outcome?.error || 'Critic flagged missing evidence').slice(0, 220);
      if (st.attempts < 2) {
        st.status = 'retrying';
        m.trace.push({ at: this.now().toISOString(), role: 'critic', note: `Step ${st.id} failed attempt 1; retrying once.` });
      } else {
        st.status = 'needs_human';
        m.status = 'needs_human';
        m.trace.push({ at: this.now().toISOString(), role: 'critic', note: `Step ${st.id} failed after retry; escalated to Needs human.` });
      }
    }

    m.updatedAt = this.now().toISOString();
    this.col.put(id, m);
    this.audit.append({ actor: actor.id || actor, action: 'mission.step', data: { id, stepId: st.id, status: st.status, attempts: st.attempts } });
    return m;
  }

  pause(id, actor) {
    const m = this.col.get(id);
    if (!m) throw httpErr(404, 'NOT_FOUND', 'Mission not found');
    m.status = 'paused';
    m.trace.push({ at: this.now().toISOString(), role: 'owner', note: `Paused by ${actor.id || actor}.` });
    m.updatedAt = this.now().toISOString();
    this.col.put(id, m);
    this.audit.append({ actor: actor.id || actor, action: 'mission.paused', data: { id } });
    return m;
  }

  resume(id, actor) {
    this.flags.assertNotPaused();
    const m = this.col.get(id);
    if (!m) throw httpErr(404, 'NOT_FOUND', 'Mission not found');
    if (!['paused', 'needs_human'].includes(m.status)) throw httpErr(409, 'BAD_STATE', `Cannot resume mission in ${m.status}`);
    m.status = 'running';
    for (const s of m.steps) {
      if (s.status === 'needs_human') s.status = 'pending';
    }
    m.trace.push({ at: this.now().toISOString(), role: 'owner', note: `Resumed from checkpoint step ${m.checkpointStepIndex} without replaying completed steps.` });
    m.updatedAt = this.now().toISOString();
    this.col.put(id, m);
    this.audit.append({ actor: actor.id || actor, action: 'mission.resumed', data: { id, checkpoint: m.checkpointStepIndex } });
    return m;
  }

  cancel(id, actor) {
    const m = this.col.get(id);
    if (!m) throw httpErr(404, 'NOT_FOUND', 'Mission not found');
    m.status = 'cancelled';
    m.trace.push({ at: this.now().toISOString(), role: 'owner', note: `Cancelled cleanly by ${actor.id || actor}.` });
    m.updatedAt = this.now().toISOString();
    this.col.put(id, m);
    this.audit.append({ actor: actor.id || actor, action: 'mission.cancelled', data: { id } });
    return m;
  }

  #defaultPlan(goal) {
    return [
      { id: 'gather', title: `Gather verified records for: ${goal.slice(0, 60)}`, kind: 'read', riskClass: 'read' },
      { id: 'check', title: 'Check policy and missing evidence', kind: 'check', riskClass: 'read' },
      { id: 'prepare', title: 'Prepare draft recommendation', kind: 'draft', riskClass: 'draft' },
    ];
  }
}
