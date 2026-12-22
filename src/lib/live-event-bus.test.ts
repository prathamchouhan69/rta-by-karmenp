import assert from 'node:assert/strict';
import test from 'node:test';
import {
  estimateClockOffsetMs,
  formatFreshnessAge,
  LiveEventBus,
  normalizeRole,
  roleCanReadTopic,
} from './live-event-bus.ts';

test('assigns strictly monotonic event IDs and replays missed events without loss or duplicates', () => {
  let clock = 1_700_000_000_000;
  const bus = new LiveEventBus({ bufferSize: 50, now: () => (clock += 100) });
  const e1 = bus.publish({ topic: 'alerts', kind: 'created', source: 'system', payload: { n: 1 } });
  const e2 = bus.publish({ topic: 'invoices', kind: 'updated', source: 'zoho', payload: { n: 2 } });
  const e3 = bus.publish({ topic: 'ladder', kind: 'status', source: 'system', payload: { level: 0 } });

  assert.deepEqual([e1.id, e2.id, e3.id], [1, 2, 3]);
  const missed = bus.getSince(1, 'owner');
  assert.deepEqual(missed.map((e) => e.id), [2, 3]);
  assert.equal(bus.hasGap(1), false);
});

test('detects ring buffer gap after overflow beyond bufferSize', () => {
  const bus = new LiveEventBus({ bufferSize: 50 });
  for (let i = 0; i < 65; i += 1) {
    bus.publish({ topic: 'health', kind: 'status', source: 'system', payload: { i } });
  }
  assert.equal(bus.getLastEventId(), 65);
  assert.equal(bus.hasGap(5), true);
  assert.equal(bus.hasGap(50), false);
});

test('enforces role-based topic filtering on subscribe and replay', () => {
  const bus = new LiveEventBus();
  const seenViewer: number[] = [];
  const seenOwner: number[] = [];
  bus.subscribe('viewer', null, (ev) => seenViewer.push(ev.id));
  bus.subscribe('owner', null, (ev) => seenOwner.push(ev.id));

  bus.publish({ topic: 'invoices', kind: 'created', source: 'zoho', payload: { total: '12,000' } });
  bus.publish({ topic: 'ladder', kind: 'status', source: 'system', payload: { level: 0 } });

  assert.deepEqual(seenViewer, [2]);
  assert.deepEqual(seenOwner, [1, 2]);
  assert.equal(bus.getSince(0, 'viewer').length, 1);
  assert.equal(roleCanReadTopic('staff', 'invoices'), false);
  assert.equal(normalizeRole('Accountant'), 'accountant');
});

test('computes clock offset estimate and formats EN/HI freshness ages accurately', () => {
  assert.equal(estimateClockOffsetMs(10_500, 10_200, 40), 320);
  assert.equal(formatFreshnessAge(2_000, 'en'), 'just now');
  assert.equal(formatFreshnessAge(2_000, 'hi'), 'अभी-अभी');
  assert.equal(formatFreshnessAge(24_000, 'en'), '24 s ago');
  assert.equal(formatFreshnessAge(125_000, 'hi'), '2 मिनट पहले');
});
