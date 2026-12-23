import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  cacheZohoDocuments,
  computeBackoffMs,
  createMemoryOfflineStorage,
  enqueueInternalDraft,
  enqueueZohoWrite,
  flushOfflineQueue,
  listOfflineQueue,
  readCachedZohoDocuments,
} from './offline-queue';

describe('offline internal draft queue & security policy', () => {
  it('blocks offline Zoho write queueing', async () => {
    const store = createMemoryOfflineStorage();
    await assert.rejects(
      () =>
        enqueueZohoWrite(
          { entity: 'invoices', label: 'Draft 1', method: 'POST', path: '/api/v1/invoices', payload: { customer_id: 'c1' } },
          store,
          1000,
        ),
      /Offline Zoho writes are disabled/,
    );
  });

  it('rejects internal drafts targeting Zoho API paths', async () => {
    const store = createMemoryOfflineStorage();
    await assert.rejects(
      () =>
        enqueueInternalDraft(
          { entity: 'internal_note', label: 'Bad Path', path: '/api/v1/zoho/invoices', payload: { text: 'test' } },
          store,
          1000,
        ),
      /Zoho writes cannot be queued offline/,
    );
  });

  it('sends internal task and note drafts in strict FIFO order and removes successful items', async () => {
    const store = createMemoryOfflineStorage();
    await enqueueInternalDraft({ entity: 'internal_task', label: 'Task 1', path: '/api/business-os/tasks', payload: { title: 'Follow up' } }, store, 1000);
    await enqueueInternalDraft({ entity: 'internal_note', label: 'Note 2', path: '/api/business-os/notes', payload: { text: 'Site check' } }, store, 2000);

    const order: string[] = [];
    const res = await flushOfflineQueue(async (item) => {
      order.push(item.label);
      assert.ok(item.idempotencyKey.startsWith('rta-'));
      return { ok: true, status: 201 };
    }, store, 3000);

    assert.deepEqual(order, ['Task 1', 'Note 2']);
    assert.equal(res.sent, 2);
    assert.equal(res.remaining, 0);
  });

  it('keeps 4xx failures and does not blindly retry them', async () => {
    const store = createMemoryOfflineStorage();
    await enqueueInternalDraft({ entity: 'internal_task', label: 'Invalid Task', path: '/api/business-os/tasks', payload: { title: '' } }, store, 1000);

    const res = await flushOfflineQueue(async () => ({
      ok: false,
      status: 422,
      errorMessage: 'Title is required',
    }), store, 1500);

    assert.equal(res.failed4xx, 1);
    assert.equal(res.remaining, 1);
    const items = await listOfflineQueue(store);
    assert.equal(items[0].status, 'error_4xx');
    assert.match(items[0].lastError ?? '', /Title is required/);
  });

  it('retries 5xx failures with growing backoff up to 8 attempts', async () => {
    const store = createMemoryOfflineStorage();
    await enqueueInternalDraft({ entity: 'internal_note', label: 'Retry Note', path: '/api/business-os/notes', payload: { text: 'offline' } }, store, 1000);

    let clock = 1000;
    let calls = 0;
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      await flushOfflineQueue(async () => {
        calls += 1;
        return { ok: false, status: 503, errorMessage: 'Temporarily unavailable' };
      }, store, clock);
      clock += computeBackoffMs(attempt) + 10;
    }

    assert.equal(calls, 8);
    const items = await listOfflineQueue(store);
    assert.equal(items[0].attempts, 8);
    assert.equal(items[0].status, 'retrying_5xx');
  });

  it('blocks caching sensitive financial collections in offline storage', async () => {
    const store = createMemoryOfflineStorage();
    await assert.rejects(
      () => cacheZohoDocuments('invoices', [{ invoice_id: 'inv-1' }], '2026-12-08T10:30:00.000Z', store),
      /disabled for security/,
    );
    assert.equal(await readCachedZohoDocuments('invoices', store), null);
  });

  it('allows caching non-sensitive internal task snapshots', async () => {
    const store = createMemoryOfflineStorage();
    await cacheZohoDocuments('internal_tasks', [{ id: 't1', title: 'Call site lead' }], '2026-12-08T10:30:00.000Z', store);
    const cached = await readCachedZohoDocuments('internal_tasks', store);
    assert.equal(cached?.records[0].title, 'Call site lead');
  });
});
