import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  cacheZohoDocuments,
  computeBackoffMs,
  createMemoryOfflineStorage,
  enqueueZohoWrite,
  flushOfflineQueue,
  listOfflineQueue,
  readCachedZohoDocuments,
} from './offline-queue';

describe('offline Zoho queue & cache', () => {
  it('sends queued drafts in strict FIFO order and removes successful items', async () => {
    const store = createMemoryOfflineStorage();
    await enqueueZohoWrite({ entity: 'invoices', label: 'Draft 1', method: 'POST', path: '/api/v1/invoices', payload: { customer_id: 'c1' } }, store, 1000);
    await enqueueZohoWrite({ entity: 'estimates', label: 'Draft 2', method: 'POST', path: '/api/v1/estimates', payload: { customer_id: 'c2' } }, store, 2000);

    const order: string[] = [];
    const res = await flushOfflineQueue(async (item) => {
      order.push(item.label);
      assert.ok(item.idempotencyKey.startsWith('rta-'));
      return { ok: true, status: 201 };
    }, store, 3000);

    assert.deepEqual(order, ['Draft 1', 'Draft 2']);
    assert.equal(res.sent, 2);
    assert.equal(res.remaining, 0);
  });

  it('keeps 4xx failures with Zoho error message and does not blindly retry them', async () => {
    const store = createMemoryOfflineStorage();
    await enqueueZohoWrite({ entity: 'invoices', label: 'Bad GSTIN Draft', method: 'POST', path: '/api/v1/invoices', payload: { customer_id: 'c1' } }, store, 1000);

    const res = await flushOfflineQueue(async () => ({
      ok: false,
      status: 422,
      errorMessage: 'Zoho Books: Customer GSTIN is invalid',
    }), store, 1500);

    assert.equal(res.failed4xx, 1);
    assert.equal(res.remaining, 1);
    const items = await listOfflineQueue(store);
    assert.equal(items[0].status, 'error_4xx');
    assert.match(items[0].lastError ?? '', /Customer GSTIN is invalid/);

    // Subsequent flush skips error_4xx item
    let calls = 0;
    await flushOfflineQueue(async () => {
      calls += 1;
      return { ok: true, status: 200 };
    }, store, 999999);
    assert.equal(calls, 0);
  });

  it('retries 5xx failures with growing backoff up to 8 attempts', async () => {
    const store = createMemoryOfflineStorage();
    await enqueueZohoWrite({ entity: 'invoices', label: 'Retry Draft', method: 'POST', path: '/api/v1/invoices', payload: { customer_id: 'c1' } }, store, 1000);

    let clock = 1000;
    let calls = 0;
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      await flushOfflineQueue(async () => {
        calls += 1;
        return { ok: false, status: 503, errorMessage: 'Zoho temporarily unavailable' };
      }, store, clock);
      clock += computeBackoffMs(attempt) + 10;
    }

    assert.equal(calls, 8);
    const items = await listOfflineQueue(store);
    assert.equal(items[0].attempts, 8);
    assert.equal(items[0].status, 'retrying_5xx');
  });

  it('caches Zoho documents with asOf timestamp for offline reading', async () => {
    const store = createMemoryOfflineStorage();
    await cacheZohoDocuments(
      'invoices',
      [{ invoice_id: 'inv-golden', invoice_number: 'INV-KE-270031', total_formatted: '₹64,944.84' }],
      '2026-12-08T10:30:00.000Z',
      store,
    );
    const cached = await readCachedZohoDocuments('invoices', store);
    assert.equal(cached?.asOf, '2026-12-08T10:30:00.000Z');
    assert.equal(cached?.records[0].total_formatted, '₹64,944.84');
  });
});
