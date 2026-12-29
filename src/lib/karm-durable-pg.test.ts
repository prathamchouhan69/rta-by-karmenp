import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  BUILTIN_SLASH_COMMANDS,
  FileKarmDurableStore,
  formatIstTimestamp,
  verifyActionApprovalToken,
} from './karm-durable-pg.ts';

test('formatIstTimestamp returns +05:30 IST offset', () => {
  const ts = formatIstTimestamp(new Date('2026-12-27T00:00:00Z'));
  assert.match(ts, /^2026-12-27T05:30:00\+05:30$/);
});

test('BUILTIN_SLASH_COMMANDS includes core EN/HI and CRUD commands', () => {
  const cmds = BUILTIN_SLASH_COMMANDS.map((c) => c.command);
  assert.ok(cmds.includes('/brief'));
  assert.ok(cmds.includes('/hindi'));
  assert.ok(cmds.includes('/task'));
  assert.ok(cmds.includes('/goal'));
  assert.ok(cmds.includes('/note'));
});

test('FileKarmDurableStore persists IST audit, revoked tokens, soft-delete/restore CRUD, and action approval tokens', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'karm-durable-'));
  const filePath = join(dir, 'state.json');
  try {
    const store = new FileKarmDurableStore(filePath);

    // IST audit with PII redaction
    const aud = await store.recordAudit({
      deviceId: 'iphone-pwa',
      route: '/api/flux-workspace/records/task',
      actor: 'owner@karm.in',
      action: 'create',
      resource: 'task:1',
      result: 'ok',
      summary: 'Created task with email secret@example.com',
    });
    assert.ok(aud.timeIst.endsWith('+05:30'));
    assert.equal(aud.summary.includes('secret@example.com'), false);

    // Token revocation & revoke-all epoch
    await store.revokeToken('jti-abc', Math.floor(Date.now() / 1000) + 3600);
    assert.equal(await store.isTokenRevoked('jti-abc', Math.floor(Date.now() / 1000)), true);
    assert.equal(await store.isTokenRevoked('jti-xyz', Math.floor(Date.now() / 1000)), false);
    const futureCutoff = Math.floor(Date.now() / 1000) + 100;
    await store.revokeAllBefore(futureCutoff);
    assert.equal(await store.isTokenRevoked('jti-xyz', futureCutoff - 10), true);
    assert.equal(await store.isTokenRevoked('jti-xyz', futureCutoff + 10), false);

    // CRUD + soft delete + restore
    const task = await store.createRecord({
      kind: 'task',
      ownerKey: 'owner@karm.in',
      title: 'Verify GST invoice',
    });
    assert.equal((await store.listRecords('task', 'owner@karm.in')).length, 1);
    await store.softDeleteRecord(task.id);
    assert.equal((await store.listRecords('task', 'owner@karm.in')).length, 0);
    assert.equal((await store.listRecords('task', 'owner@karm.in', true)).length, 1);
    await store.restoreRecord(task.id);
    assert.equal((await store.listRecords('task', 'owner@karm.in')).length, 1);

    // Action preview token verification + persistence across reload
    const { action, approvalToken } = await store.createActionPreview({
      actorKey: 'owner@karm.in',
      targetSystem: 'zoho',
      operation: 'create',
      resourceKind: 'zoho_draft',
      summary: 'Draft invoice preview',
      preview: { customer: 'Dilip Buildcon' },
    });
    assert.equal(verifyActionApprovalToken(action, approvalToken), true);
    assert.equal(verifyActionApprovalToken(action, 'wrong-token'), false);

    const reloaded = new FileKarmDurableStore(filePath);
    const persisted = await reloaded.getAction(action.id);
    assert.ok(persisted);
    assert.equal(persisted.status, 'preview');
    assert.equal((await reloaded.listAudit(10)).length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
