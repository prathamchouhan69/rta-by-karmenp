import assert from 'node:assert/strict';
import test from 'node:test';
import { isInReleaseFreezeIst, ReliabilityEngine } from './reliability-engine.ts';

test('degradation ladder escalates immediately and applies hysteresis on recovery', () => {
  const re = new ReliabilityEngine({ filePath: null });
  assert.equal(re.getSnapshot().level, 0);

  const esc = re.setLevel(2, 'ZohoBooks 429', 'zoho');
  assert.ok(esc);
  assert.equal(re.getSnapshot().level, 2);

  // Single healthy tick must NOT drop level yet (hysteresis prevents flapping)
  assert.equal(re.setLevel(0, 'Recovered 1', 'zoho'), null);
  assert.equal(re.getSnapshot().level, 2);

  // Second sustained healthy tick recovers cleanly
  assert.ok(re.setLevel(0, 'Recovered 2', 'zoho'));
  assert.equal(re.getSnapshot().level, 0);
});

test('bulkhead concurrency limiter sheds excess calls cleanly', () => {
  const re = new ReliabilityEngine({ filePath: null });
  const r1 = re.tryAcquireBulkhead('openrouter', 2);
  const r2 = re.tryAcquireBulkhead('openrouter', 2);
  assert.throws(() => re.tryAcquireBulkhead('openrouter', 2), /Bulkhead full/);
  r1();
  const r3 = re.tryAcquireBulkhead('openrouter', 2);
  r2();
  r3();
});

test('IST release freeze correctly identifies 07:45-08:15 IST', () => {
  // 02:30 UTC == 08:00 IST (inside freeze)
  assert.equal(isInReleaseFreezeIst(new Date('2026-11-10T02:30:00Z')), true);
  // 04:00 UTC == 09:30 IST (outside freeze)
  assert.equal(isInReleaseFreezeIst(new Date('2026-11-10T04:00:00Z')), false);
});

test('chaos suite runs deterministic probes and computes SLO budget', () => {
  const re = new ReliabilityEngine({ filePath: null });
  const results = re.runChaosSuite({
    verifyVaultTamperFails: () => true,
    verifyFailoverRotation: () => true,
    verifyBillingQuarantine: () => true,
    verifyRestoreDrill: () => true,
    verifyZohoWriteIsolation: () => true,
  });
  assert.equal(results.length, 7);
  assert.equal(results.every((r) => r.passed), true);

  re.recordSloSample(true, 45);
  re.recordSloSample(true, 55);
  const slo = re.getSloSummary();
  assert.equal(slo.measuredAvailabilityPct, 100);
  assert.equal(slo.errorBudgetRemainingPct, 100);
});
