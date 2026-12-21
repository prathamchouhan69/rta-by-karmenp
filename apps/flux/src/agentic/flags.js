// Feature flags (ALL ON by default — full access) and global/per-agent kill switch for advanced Flux agentic features.
export const AGENTIC_FLAGS = Object.freeze([
  'missions',
  'watchers',
  'mission_control',
  'policy_engine',
  'playbook_memory',
  'eval_guard',
  'd1_collections',
  'd2_rfq_quote',
  'd3_tender_boq',
  'd4_procurement',
  'd5_price_watch',
  'd6_fleet_trips',
  'd7_projects_ra',
  'd8_intake_match',
  'd9_compliance',
  'd10_cashflow_schemes',
  'd11_customer360',
  'd12_voice_field',
]);

export const DEFAULT_AUTONOMY = Object.freeze({
  collections_agent: 'L1',
  rfq_quote_agent: 'L1',
  tender_boq_agent: 'L0',
  procurement_agent: 'L1',
  price_watch_agent: 'L0',
  fleet_trip_agent: 'L1',
  site_project_agent: 'L1',
  intake_match_agent: 'L1',
  compliance_agent: 'L0',
  cashflow_agent: 'L0',
  customer360_agent: 'L1',
  voice_field_agent: 'L1',
});

const httpErr = (status, code, message) => Object.assign(new Error(message), { status, code });

export class AgenticFlags {
  constructor({ store, audit, now = () => new Date() }) {
    this.col = store.collection('agentic_control');
    this.audit = audit;
    this.now = now;
  }

  #read() {
    const cur = this.col.get('state');
    if (cur) return cur;
    const flags = Object.fromEntries(AGENTIC_FLAGS.map((k) => [k, true]));
    return {
      flags,
      pauseAll: false,
      pauseReason: null,
      pausedAt: null,
      pausedBy: null,
      disabledAgents: {},
      autonomyLevels: { ...DEFAULT_AUTONOMY },
      revokedApprovalsAt: null,
      updatedAt: this.now().toISOString(),
    };
  }

  #write(state) {
    state.updatedAt = this.now().toISOString();
    this.col.put('state', state);
    return state;
  }

  getState() {
    return this.#read();
  }

  isEnabled(flag) {
    if (!AGENTIC_FLAGS.includes(flag)) return false;
    return this.#read().flags[flag] === true;
  }

  setFlag(flag, enabled, actor = 'owner') {
    if (!AGENTIC_FLAGS.includes(flag)) throw httpErr(422, 'UNKNOWN_FLAG', `Unknown feature flag: ${flag}`);
    const s = this.#read();
    s.flags[flag] = Boolean(enabled);
    this.#write(s);
    this.audit.append({ actor: actor.id || actor, action: 'agentic.flag_changed', data: { flag, enabled: s.flags[flag] } });
    return { flag, enabled: s.flags[flag], updatedAt: s.updatedAt };
  }

  requireFlag(flag) {
    if (!this.isEnabled(flag)) {
      throw httpErr(403, 'FEATURE_DISABLED', `Feature "${flag}" is disabled. Enable it in Mission Control first.`);
    }
  }

  assertNotPaused(agentId = null) {
    const s = this.#read();
    if (s.pauseAll) {
      throw httpErr(423, 'AGENTS_PAUSED', s.pauseReason || 'All agents are paused by the kill switch.');
    }
    if (agentId && s.disabledAgents[agentId]) {
      throw httpErr(423, 'AGENT_DISABLED', `Agent "${agentId}" is currently disabled.`);
    }
  }

  pauseAll(actor, reason = 'Manual kill switch activated') {
    const s = this.#read();
    s.pauseAll = true;
    s.pauseReason = String(reason || 'Paused by owner').slice(0, 200);
    s.pausedAt = this.now().toISOString();
    s.pausedBy = actor.id || actor;
    this.#write(s);
    this.audit.append({ actor: actor.id || actor, action: 'control.pause_all', data: { reason: s.pauseReason } });
    return s;
  }

  resumeAll(actor) {
    const s = this.#read();
    s.pauseAll = false;
    s.pauseReason = null;
    s.pausedAt = null;
    s.pausedBy = null;
    this.#write(s);
    this.audit.append({ actor: actor.id || actor, action: 'control.resume_all', data: {} });
    return s;
  }

  setAgentDisabled(agentId, disabled, actor, reason = '') {
    const s = this.#read();
    const id = String(agentId || '').trim();
    if (!id) throw httpErr(422, 'MISSING_AGENT', 'agentId is required');
    if (disabled) {
      s.disabledAgents[id] = { at: this.now().toISOString(), by: actor.id || actor, reason: String(reason || '').slice(0, 160) };
    } else {
      delete s.disabledAgents[id];
    }
    this.#write(s);
    this.audit.append({ actor: actor.id || actor, action: disabled ? 'control.agent_disabled' : 'control.agent_enabled', data: { agentId: id } });
    return s;
  }

  setAutonomyLevel(agentId, level, actor = 'system', reason = '') {
    if (!['L0', 'L1', 'L2'].includes(level)) throw httpErr(422, 'INVALID_AUTONOMY', 'Only L0, L1 and L2 are permitted. L3 is forbidden.');
    const s = this.#read();
    s.autonomyLevels[agentId] = level;
    this.#write(s);
    this.audit.append({ actor: actor.id || actor, action: 'control.autonomy_changed', data: { agentId, level, reason } });
    return { agentId, level, reason };
  }

  getAutonomyLevel(agentId) {
    const s = this.#read();
    return s.autonomyLevels[agentId] || 'L0';
  }

  markApprovalsRevoked(actor) {
    const s = this.#read();
    s.revokedApprovalsAt = this.now().toISOString();
    this.#write(s);
    this.audit.append({ actor: actor.id || actor, action: 'control.approvals_revoked', data: { at: s.revokedApprovalsAt } });
    return s.revokedApprovalsAt;
  }
}
