import test from 'node:test';
import assert from 'node:assert/strict';
import { OpsApprovalEngine, verifyAuditChain } from './ops-approvals.ts';

test('OpsApprovalEngine enforces single-use approval tokens and deny-by-default execution', () => {
  let clock = 1_700_000_000_000;
  const engine = new OpsApprovalEngine({ persistPath: null, now: () => clock, ttlMs: 10 * 60 * 1000 });

  const proposed = engine.propose({
    kind: 'collection_reminder_draft',
    title: 'Draft overdue reminder for INV-1042',
    summary: 'Invoice is 38 days past due; prepare G4 draft only.',
    targetRef: 'INV-1042',
    payload: { daysOverdue: 38, channel: 'whatsapp_draft' },
    proposedBy: 'flux',
  });
  assert.equal(proposed.status, 'pending');
  assert.equal(proposed.gate, 'G4');
  assert.equal(proposed.risk, 'high');
  assert.equal(proposed.hasActiveToken, false);

  // Executing without approval must fail closed
  const denied = engine.execute(proposed.id, 'bogus-token', 'owner');
  assert.equal(denied.ok, false);
  assert.equal(denied.code, 'APPROVAL_REQUIRED');

  // Approve issues a single-use token
  const approved = engine.approve(proposed.id, 'karmen');
  assert.equal(approved.ok, true);
  assert.ok(approved.approvalToken.length >= 16);
  assert.equal(approved.record.hasActiveToken, true);

  // Wrong token is rejected
  const badToken = engine.execute(proposed.id, 'wrong-token', 'karmen');
  assert.equal(badToken.ok, false);
  assert.equal(badToken.code, 'INVALID_TOKEN');

  // Right token executes once and consumes the token
  clock += 5_000;
  const executed = engine.execute(proposed.id, approved.approvalToken, 'karmen');
  assert.equal(executed.ok, true);
  assert.equal(executed.record.status, 'executed');
  assert.equal(executed.record.hasActiveToken, false);
  assert.ok(executed.record.executionResult?.includes('INV-1042'));

  // Replaying the same token must fail
  const replay = engine.execute(proposed.id, approved.approvalToken, 'karmen');
  assert.equal(replay.ok, false);

  // Audit chain must stay cryptographically intact
  const report = engine.getAuditReport();
  assert.equal(report.chainValid, true);
  assert.ok(verifyAuditChain(report.audit));
});

test('OpsApprovalEngine expires stale tokens, respects kill switch, and revokes all pending', () => {
  let clock = 1_700_000_000_000;
  const engine = new OpsApprovalEngine({ persistPath: null, now: () => clock, ttlMs: 120_000 });

  const a1 = engine.propose({
    kind: 'gate_followup_note',
    title: 'Follow up royalty clearance',
    summary: 'Log internal check note for Kolar pit B.',
    targetRef: 'GATE-9',
  });
  const approved = engine.approve(a1.id, 'owner');
  assert.equal(approved.ok, true);

  // Advance beyond TTL (120s)
  clock += 121_000;
  const expiredAttempt = engine.execute(a1.id, approved.approvalToken, 'owner');
  assert.equal(expiredAttempt.ok, false);
  assert.equal(expiredAttempt.code, 'APPROVAL_REQUIRED');
  assert.equal(engine.getSnapshot().summary.expired, 1);

  // Kill switch blocks approval
  const a2 = engine.propose({
    kind: 'material_reorder_alert',
    title: 'Check TMT steel stock threshold',
    summary: 'Flag reorder review before PO.',
    targetRef: 'MAT-TMT-12',
  });
  engine.setPaused(true, 'owner');
  const blocked = engine.approve(a2.id, 'owner');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, 'KILL_SWITCH_ACTIVE');

  // Resume & revoke all pending
  engine.setPaused(false, 'owner');
  const { revokedCount, snapshot } = engine.revokeAllPending('owner');
  assert.equal(revokedCount, 1);
  assert.equal(snapshot.summary.revoked, 1);
  assert.equal(snapshot.chainValid, true);
});
