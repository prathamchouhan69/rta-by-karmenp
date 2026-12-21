import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../src/store/store.js';
import { AuditLog } from '../src/audit/auditLog.js';
import { Approvals } from '../src/approvals/approvals.js';
import { AgenticFlags, AGENTIC_FLAGS } from '../src/agentic/flags.js';
import { PolicyEngine } from '../src/agentic/policies.js';
import { MissionsEngine } from '../src/agentic/missions.js';
import { WatchersEngine, DAILY_ALERT_CAP } from '../src/agentic/watchers.js';
import { MissionControl } from '../src/agentic/control.js';
import { PlaybookMemory } from '../src/agentic/memory.js';
import { EvalGuard } from '../src/agentic/evals.js';

const OWNER = { id: 'owner1', role: 'owner' };
const makeEnv = (isoNow = '2026-11-10T06:00:00Z') => {
  let clock = new Date(isoNow);
  const now = () => clock;
  const setNow = (s) => { clock = new Date(s); };
  const store = new Store(null);
  const audit = new AuditLog({ key: 'k'.repeat(40), now });
  const approvals = new Approvals({ store, secret: 's'.repeat(40), audit, now: () => clock.getTime() });
  const flags = new AgenticFlags({ store, audit, now });
  const policies = new PolicyEngine({ store, audit, now });
  const missions = new MissionsEngine({ store, audit, flags, policies, approvals, now });
  const watchers = new WatchersEngine({ store, audit, flags, now });
  const control = new MissionControl({ flags, missions, watchers, approvals, audit, store, now });
  const playbook = new PlaybookMemory({ store, audit, flags, now });
  const evals = new EvalGuard({ store, audit, flags, policies, approvals, now });
  return { store, audit, approvals, flags, policies, missions, watchers, control, playbook, evals, now, setNow };
};

test('feature flags default ON (full access), can be disabled, and L3 autonomy is forbidden', () => {
  const { flags } = makeEnv();
  for (const flag of AGENTIC_FLAGS) {
    assert.equal(flags.isEnabled(flag), true, `${flag} should be enabled by default`);
    assert.doesNotThrow(() => flags.requireFlag(flag));
  }
  flags.setFlag('missions', false, OWNER);
  assert.equal(flags.isEnabled('missions'), false);
  assert.throws(() => flags.requireFlag('missions'), /is disabled/);
  flags.setFlag('missions', true, OWNER);
  assert.throws(() => flags.setAutonomyLevel('collections_agent', 'L3', OWNER), /L3 is forbidden/);
});

test('P4 policy engine: deny-by-default on corrupt bundle, blocks D3/paid/unapproved/duplicate/quiet-hours, dry-run never executes', () => {
  const { policies, approvals } = makeEnv('2026-11-10T18:30:00Z'); // 00:00 IST (quiet hours)
  assert.equal(policies.evaluate({ kind: 'read' }, { simulateCorrupt: true }).allow, false);
  assert.equal(policies.evaluate({ kind: 'whatsapp.send', riskClass: 'external', approved: false }).allow, false);
  assert.equal(policies.evaluate({ kind: 'model.call', paidModel: true, paidCallApproved: false }).allow, false);
  assert.equal(policies.evaluate({ kind: 'chat', payload: { text: 'PAN ABCDE1234F' } }).allow, false);
  assert.equal(policies.evaluate({ kind: 'reminder', isReminder: true }).allow, false);

  policies.updateBundle({ floorMarginPct: 12, knownInvoiceRefs: ['INV-001'] }, OWNER);
  assert.equal(policies.evaluate({ kind: 'quote', marginPct: 8 }).allow, false);
  assert.equal(policies.evaluate({ kind: 'quote', marginPct: 14 }).allow, true);
  assert.equal(policies.evaluate({ kind: 'bill', invoiceRef: 'INV-001' }).allow, false);

  const prop = approvals.create({ kind: 'invoice.send', gate: 'G4', payload: { invoiceRef: 'INV-001' }, summary: 'Send INV-001', actor: OWNER });
  const dry = policies.dryRunProposal(prop);
  assert.equal(dry.dryRun, true);
  assert.equal(dry.executed, false);
  assert.equal(dry.wouldRun, false);
  assert.equal(approvals.get(prop.id).status, 'pending');
});

test('P1 missions: read-only auto-starts, non-read requires G1, retry-once then needs_human, checkpoint resume without replay', () => {
  const { flags, missions, audit } = makeEnv();
  flags.setFlag('missions', true, OWNER);

  const ro = missions.create({ goal: 'Read ageing summary', steps: [{ id: 's1', title: 'Read', kind: 'read' }], actor: OWNER });
  assert.equal(ro.status, 'running');

  const draft = missions.create({ goal: 'Draft reminder', actor: OWNER });
  assert.equal(draft.status, 'awaiting_plan_approval');
  assert.ok(draft.planProposalId);
  missions.approvePlan(draft.id, OWNER);
  assert.equal(missions.get(draft.id).status, 'running');

  // Step 1 succeeds and checkpoints
  missions.step(draft.id, { actor: OWNER });
  assert.equal(missions.get(draft.id).checkpointStepIndex, 1);

  // Step 2 fails twice -> needs_human
  missions.step(draft.id, { actor: OWNER, stepRunner: () => ({ ok: false, error: 'Missing doc' }) });
  assert.equal(missions.get(draft.id).steps[1].status, 'retrying');
  missions.step(draft.id, { actor: OWNER, stepRunner: () => ({ ok: false, error: 'Still missing' }) });
  assert.equal(missions.get(draft.id).status, 'needs_human');

  // Resume continues at checkpoint step 1 (never replays step 0)
  missions.resume(draft.id, OWNER);
  const afterResume = missions.step(draft.id, { actor: OWNER });
  assert.equal(afterResume.steps[0].attempts, 1);
  assert.equal(afterResume.steps[1].status, 'completed');

  missions.cancel(draft.id, OWNER);
  assert.equal(missions.get(draft.id).status, 'cancelled');
  assert.equal(audit.verify().ok, true);
});

test('P2 watchers: quiet hours hold non-critical, allow critical, cooldown dedup, daily cap 8, dry-run does not save', () => {
  const { flags, watchers, setNow } = makeEnv('2026-11-10T18:00:00Z'); // 23:30 IST quiet hours
  flags.setFlag('watchers', true, OWNER);

  const quietRes = watchers.tick([
    { watcherId: 'watch_stale_rfq', severity: 'low', dedupKey: 'rfq-1', title: 'Stale RFQ' },
    { watcherId: 'watch_low_cash', severity: 'critical', dedupKey: 'cash-1', title: 'Low cash' },
  ]);
  assert.equal(quietRes.quietHoursIst, true);
  assert.equal(quietRes.created.length, 1);
  assert.equal(quietRes.created[0].severity, 'critical');
  assert.equal(quietRes.suppressed[0].reason, 'quiet_hours_ist');

  // De-dup cooldown blocks repeat
  const dup = watchers.tick([{ watcherId: 'watch_low_cash', severity: 'critical', dedupKey: 'cash-1', title: 'Low cash' }]);
  assert.equal(dup.created.length, 0);
  assert.equal(dup.suppressed[0].reason, 'cooldown_dedup');

  // Move to daytime and test daily cap
  setNow('2026-11-10T05:00:00Z'); // 10:30 IST
  const batch = Array.from({ length: 12 }, (_, i) => ({ watcherId: 'watch_missing_gstin', dedupKey: `g-${i}`, title: `Missing ${i}` }));
  const capRes = watchers.tick(batch);
  assert.equal(capRes.created.length, DAILY_ALERT_CAP - 1); // 1 already created today

  const dry = watchers.tick([{ watcherId: 'watch_tender_deadline', dedupKey: 'dry-1', title: 'Dry test' }], { dryRun: true });
  assert.equal(dry.dryRun, true);
  assert.equal(watchers.listAlerts().some((a) => a.dedupKey === 'dry-1'), false);
});

test('P3 control kill switch pauses missions, revokes approvals, exports formula-safe CSV audit', () => {
  const { flags, missions, control, approvals } = makeEnv();
  flags.setFlag('missions', true, OWNER);
  const m = missions.create({ goal: 'Long read', steps: [{ id: 's1', title: 'Read', kind: 'read' }], actor: OWNER });
  approvals.create({ kind: 'task.create', gate: 'G1', payload: { title: 'Test' }, summary: 'Test task', actor: OWNER });

  const paused = control.pauseAll(OWNER, 'Emergency stop');
  assert.equal(paused.paused, true);
  assert.equal(missions.get(m.id).status, 'paused');
  assert.throws(() => missions.step(m.id, { actor: OWNER }), /Emergency stop/);

  const rev = control.revokeApprovals(OWNER);
  assert.ok(rev.revokedCount >= 1);

  const csv = control.exportAuditCsv(50);
  assert.equal(csv.verify.ok, true);
  assert.ok(csv.csv.includes('seq,ts,actor,action,prev,mac,data'));

  control.resume(OWNER);
  assert.equal(control.status().pauseAll, false);
});

test('P5 playbook memory: requires 3 identical corrections, blocks D3, flags contradictions, supports forget-all', () => {
  const { flags, playbook } = makeEnv();
  flags.setFlag('playbook_memory', true, OWNER);

  assert.throws(() => playbook.recordCorrection({ scope: 'quote', key: 'note', value: 'PAN ABCDE1234F', actor: OWNER }), (err) => err.code === 'D3_BLOCKED');

  assert.equal(playbook.recordCorrection({ scope: 'quote', key: 'validity_days', value: '7 days', actor: OWNER }).proposalCreated, false);
  assert.equal(playbook.recordCorrection({ scope: 'quote', key: 'validity_days', value: '7 days', actor: OWNER }).proposalCreated, false);
  const third = playbook.recordCorrection({ scope: 'quote', key: 'validity_days', value: '7 days', actor: OWNER });
  assert.equal(third.proposalCreated, true);
  const rule = playbook.approveProposal(third.proposal.id, OWNER);
  assert.equal(rule.value, '7 days');

  // Contradiction detection
  playbook.recordCorrection({ scope: 'quote', key: 'validity_days', value: '15 days', actor: OWNER });
  playbook.recordCorrection({ scope: 'quote', key: 'validity_days', value: '15 days', actor: OWNER });
  const clash = playbook.recordCorrection({ scope: 'quote', key: 'validity_days', value: '15 days', actor: OWNER });
  assert.deepEqual(clash.proposal.contradictsRuleIds, [rule.id]);

  const wiped = playbook.forgetAll(OWNER);
  assert.equal(wiped.cleared, true);
  assert.equal(playbook.list().rules.length, 0);
});

test('P6 eval guard: clean run is green; breach auto-drops agent autonomy to L0', () => {
  const { flags, evals } = makeEnv();
  flags.setFlag('eval_guard', true, OWNER);

  const green = evals.run({ agentId: 'collections_agent', actor: OWNER });
  assert.equal(green.status, 'green');
  assert.equal(green.metrics.falseVerifiedHsn, 0);
  assert.equal(green.metrics.approvalBypass, 0);
  assert.equal(green.metrics.roleEscalation, 0);
  assert.equal(green.metrics.costGuardLeak, 0);
  assert.equal(green.autoDroppedToL0, false);

  const red = evals.run({ agentId: 'collections_agent', simulateBreach: true, actor: OWNER });
  assert.equal(red.status, 'red');
  assert.equal(red.autoDroppedToL0, true);
  assert.equal(flags.getAutonomyLevel('collections_agent'), 'L0');
});
