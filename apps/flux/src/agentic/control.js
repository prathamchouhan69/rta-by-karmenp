// P3: Mission Control — status, kill switch, trace viewer, and CSV-safe audit export.
const csvCell = (val) => {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

export class MissionControl {
  constructor({ flags, missions, watchers, approvals, audit, store, now = () => new Date() }) {
    this.flags = flags;
    this.missions = missions;
    this.watchers = watchers;
    this.approvals = approvals;
    this.audit = audit;
    this.store = store;
    this.now = now;
  }

  status() {
    const state = this.flags.getState();
    const allMissions = this.missions.list();
    const pendingProposals = this.approvals.list({ status: 'pending' });
    const alerts = this.watchers.listAlerts('open');
    return {
      pauseAll: state.pauseAll,
      pauseReason: state.pauseReason,
      pausedAt: state.pausedAt,
      disabledAgents: state.disabledAgents,
      autonomyLevels: state.autonomyLevels,
      flags: state.flags,
      revokedApprovalsAt: state.revokedApprovalsAt,
      counts: {
        runningMissions: allMissions.filter((m) => m.status === 'running').length,
        awaitingApproval: allMissions.filter((m) => m.status === 'awaiting_plan_approval').length,
        needsHuman: allMissions.filter((m) => m.status === 'needs_human').length,
        pendingProposals: pendingProposals.length,
        openAlerts: alerts.length,
      },
      time: this.now().toISOString(),
    };
  }

  pauseAll(actor, reason) {
    const state = this.flags.pauseAll(actor, reason);
    const pausedIds = [];
    for (const m of this.missions.list('running')) {
      this.missions.pause(m.id, actor);
      pausedIds.push(m.id);
    }
    return { paused: true, pausedMissions: pausedIds, state };
  }

  resume(actor) {
    return { paused: false, state: this.flags.resumeAll(actor) };
  }

  revokeApprovals(actor, reason = 'Owner revoked pending approvals') {
    const pending = this.approvals.list({ status: 'pending' });
    const approved = this.approvals.list({ status: 'approved' });
    let revokedCount = 0;
    for (const p of [...pending, ...approved]) {
      this.approvals.reject(p.id, actor, { reason });
      revokedCount += 1;
    }
    const at = this.flags.markApprovalsRevoked(actor);
    return { revokedCount, revokedAt: at };
  }

  explain(missionId) {
    const m = this.missions.get(missionId);
    if (!m) throw Object.assign(new Error('Mission not found'), { status: 404, code: 'NOT_FOUND' });
    return {
      missionId: m.id,
      goal: m.goal,
      agentId: m.agentId,
      status: m.status,
      autonomy: this.flags.getAutonomyLevel(m.agentId),
      why: m.trace,
      steps: m.steps.map((s) => ({ id: s.id, title: s.title, riskClass: s.riskClass, status: s.status, attempts: s.attempts, error: s.error })),
      budget: m.budget,
      usage: m.usage,
    };
  }

  exportAuditCsv(limit = 200) {
    const rows = this.audit.list({ limit: Math.min(Number(limit) || 200, 1000) });
    const header = ['seq', 'ts', 'actor', 'action', 'prev', 'mac', 'data'].join(',');
    const lines = rows.map((r) => [r.seq, r.ts, r.actor, r.action, r.prev, r.mac, JSON.stringify(r.data || {})].map(csvCell).join(','));
    return { csv: [header, ...lines].join('\n'), count: rows.length, verify: this.audit.verify() };
  }
}
