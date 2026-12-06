import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canModifyOrRevokeMember,
  canPerformRoleAction,
  computeReadinessSummary,
  mergeOperationalRecords,
} from './operations-engine.ts';

test('RBAC role permission matrix enforces least-privilege boundaries', () => {
  assert.equal(canPerformRoleAction('owner', 'approve_live_writes'), true);
  assert.equal(canPerformRoleAction('owner', 'manage_team'), true);
  assert.equal(canPerformRoleAction('admin', 'manage_team'), true);
  assert.equal(canPerformRoleAction('admin', 'approve_live_writes'), false);
  assert.equal(canPerformRoleAction('finance', 'edit_finance'), true);
  assert.equal(canPerformRoleAction('finance', 'edit_operations'), false);
  assert.equal(canPerformRoleAction('operations', 'edit_operations'), true);
  assert.equal(canPerformRoleAction('operations', 'edit_finance'), false);
  assert.equal(canPerformRoleAction('viewer', 'view_workspace'), true);
  assert.equal(canPerformRoleAction('viewer', 'approve_gates'), false);
});

test('RBAC guard blocks revoking or demoting the last active owner', () => {
  const singleOwner = [
    { id: 1, role: 'owner', status: 'active' },
    { id: 2, role: 'operations', status: 'active' },
  ];

  const revokeOwner = canModifyOrRevokeMember(singleOwner, 1);
  assert.equal(revokeOwner.ok, false);

  const demoteOwner = canModifyOrRevokeMember(singleOwner, 1, 'admin', 'active');
  assert.equal(demoteOwner.ok, false);

  const revokeOps = canModifyOrRevokeMember(singleOwner, 2);
  assert.equal(revokeOps.ok, true);

  const twoOwners = [...singleOwner, { id: 3, role: 'owner', status: 'active' }];
  const demoteWithBackup = canModifyOrRevokeMember(twoOwners, 1, 'admin', 'active');
  assert.equal(demoteWithBackup.ok, true);
});

test('mergeOperationalRecords overlays updates and prepends new persisted records without duplication', () => {
  const baseline = [
    { id: 'inv-1', status: 'overdue', balance: '65000.00' },
    { id: 'inv-2', status: 'sent', balance: '28000.00' },
  ];
  const persisted = [
    { externalId: 'inv-1', payload: { id: 'inv-1', status: 'paid', balance: '0.00' } },
    { externalId: 'inv-3', payload: { id: 'inv-3', status: 'sent', balance: '42000.00' } },
  ];

  const merged = mergeOperationalRecords(baseline, persisted);
  assert.equal(merged.length, 3);
  assert.equal(merged[0]?.id, 'inv-3');
  assert.equal(merged[1]?.id, 'inv-1');
  assert.equal(merged[1]?.status, 'paid');
  assert.equal(merged[1]?.balance, '0.00');
  assert.equal(merged[2]?.id, 'inv-2');
});

test('computeReadinessSummary computes weighted readiness percentage accurately', () => {
  const summary = computeReadinessSummary([
    { id: 'db', label: 'DB', category: 'infrastructure', status: 'ready', weight: 50, detail: 'ok' },
    { id: 'ai', label: 'AI', category: 'ai', status: 'configured', weight: 50, detail: 'fallback' },
  ]);
  assert.equal(summary.scorePct, 85);
  assert.equal(summary.readyCount, 1);
  assert.equal(summary.totalCount, 2);
  assert.equal(summary.tier, 'live_with_optional_connectors');

  const full = computeReadinessSummary([
    { id: 'db', label: 'DB', category: 'infrastructure', status: 'ready', weight: 100, detail: 'ok' },
  ]);
  assert.equal(full.scorePct, 100);
  assert.equal(full.tier, 'production_ready');
});
