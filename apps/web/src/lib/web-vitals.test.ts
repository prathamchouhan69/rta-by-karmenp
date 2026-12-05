import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendVitalEntry,
  computeBudgetMarkerPercent,
  computeHardeningReadiness,
  filterVitalLog,
  formatRatingLabel,
  formatWebVitalValue,
  parseStoredVitalLog,
  rateWebVital,
  summarizeVitalSamples,
  type WebVitalEntry,
} from './web-vitals.ts';

test('rateWebVital classifies LCP, FID, and CLS against production hardening targets', () => {
  assert.equal(rateWebVital('LCP', 1800), 'good');
  assert.equal(rateWebVital('LCP', 2500), 'good');
  assert.equal(rateWebVital('LCP', 3100), 'needs-improvement');
  assert.equal(rateWebVital('LCP', 4200), 'poor');

  assert.equal(rateWebVital('FID', 12), 'good');
  assert.equal(rateWebVital('FID', 100), 'good');
  assert.equal(rateWebVital('FID', 180), 'needs-improvement');
  assert.equal(rateWebVital('FID', 340), 'poor');

  assert.equal(rateWebVital('CLS', 0), 'good');
  assert.equal(rateWebVital('CLS', 0.1), 'good');
  assert.equal(rateWebVital('CLS', 0.18), 'needs-improvement');
  assert.equal(rateWebVital('CLS', 0.31), 'poor');
});

test('formatWebVitalValue and formatRatingLabel produce consistent display output', () => {
  assert.equal(formatWebVitalValue('LCP', null), 'Pending');
  assert.equal(formatWebVitalValue('LCP', 840), '840 ms');
  assert.equal(formatWebVitalValue('LCP', 2450), '2.45 s');
  assert.equal(formatWebVitalValue('FID', 4.6), '4.6 ms');
  assert.equal(formatWebVitalValue('FID', 62), '62 ms');
  assert.equal(formatWebVitalValue('CLS', 0.0421), '0.042');

  assert.equal(formatRatingLabel('good'), 'On target');
  assert.equal(formatRatingLabel('needs-improvement'), 'Needs work');
  assert.equal(formatRatingLabel('poor'), 'Over budget');
  assert.equal(formatRatingLabel('pending'), 'Awaiting input');
});

test('summarizeVitalSamples and computeHardeningReadiness compute p75, worst, and overall status', () => {
  const samples: WebVitalEntry[] = [
    { id: 's1:LCP', sessionId: 's1', metric: 'LCP', value: 1200, rating: 'good', route: '/today', detail: 'h1', recordedAtMs: 1000 },
    { id: 's2:LCP', sessionId: 's2', metric: 'LCP', value: 2800, rating: 'needs-improvement', route: '/money', detail: 'table', recordedAtMs: 2000 },
    { id: 's3:LCP', sessionId: 's3', metric: 'LCP', value: 1900, rating: 'good', route: '/today', detail: 'h1', recordedAtMs: 3000 },
    { id: 's4:LCP', sessionId: 's4', metric: 'LCP', value: 1500, rating: 'good', route: '/flux', detail: 'main', recordedAtMs: 4000 },
    { id: 's4:FID', sessionId: 's4', metric: 'FID', value: 18, rating: 'good', route: '/flux', detail: 'pointerdown', recordedAtMs: 4100 },
    { id: 's4:CLS', sessionId: 's4', metric: 'CLS', value: 0.012, rating: 'good', route: '/flux', detail: 'window', recordedAtMs: 4200 },
  ];

  const lcpSummary = summarizeVitalSamples('LCP', samples);
  assert.equal(lcpSummary.count, 4);
  assert.equal(lcpSummary.best, 1200);
  assert.equal(lcpSummary.worst, 2800);
  assert.equal(lcpSummary.p75, 1900);
  assert.equal(lcpSummary.latest?.value, 1500);
  assert.equal(lcpSummary.passing, true);

  const fidSummary = summarizeVitalSamples('FID', samples);
  const clsSummary = summarizeVitalSamples('CLS', samples);
  const readiness = computeHardeningReadiness({
    LCP: lcpSummary,
    FID: fidSummary,
    CLS: clsSummary,
  });
  assert.equal(readiness.measuredCount, 3);
  assert.equal(readiness.passedCount, 3);
  assert.equal(readiness.failingCount, 0);
  assert.equal(readiness.overallStatus, 'passing');
});

test('appendVitalEntry replaces matching session-metric IDs and enforces cap', () => {
  const first: WebVitalEntry = {
    id: 'ses-1:CLS',
    sessionId: 'ses-1',
    metric: 'CLS',
    value: 0.01,
    rating: 'good',
    route: '/today',
    detail: 'initial',
    recordedAtMs: 1000,
  };
  const updatedSameSession: WebVitalEntry = {
    ...first,
    value: 0.05,
    detail: 'shifted',
    recordedAtMs: 2000,
  };
  const secondSession: WebVitalEntry = {
    id: 'ses-2:LCP',
    sessionId: 'ses-2',
    metric: 'LCP',
    value: 1400,
    rating: 'good',
    route: '/money',
    detail: 'h1',
    recordedAtMs: 3000,
  };

  let log = appendVitalEntry([], first, 2);
  log = appendVitalEntry(log, updatedSameSession, 2);
  assert.equal(log.length, 1);
  assert.equal(log[0]?.value, 0.05);

  log = appendVitalEntry(log, secondSession, 2);
  assert.equal(log.length, 2);
  assert.equal(log[0]?.id, 'ses-2:LCP');
});

test('parseStoredVitalLog handles invalid JSON cleanly and filterVitalLog filters accurately', () => {
  assert.deepEqual(parseStoredVitalLog('{bad-json'), []);
  const validJson = JSON.stringify([
    { id: '1', sessionId: 's1', metric: 'LCP', value: 2100, route: '/today', detail: 'Hero title', recordedAtMs: 5000 },
    { id: '2', sessionId: 's1', metric: 'FID', value: 350, route: '/money', detail: 'button', recordedAtMs: 6000 },
    { id: 'bad', metric: 'INP', value: -5, recordedAtMs: 100 },
  ]);

  const parsed = parseStoredVitalLog(validJson);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0]?.rating, 'poor');

  assert.equal(filterVitalLog(parsed, 'LCP', 'all', '').length, 1);
  assert.equal(filterVitalLog(parsed, 'ALL', 'poor', '').length, 1);
  assert.equal(filterVitalLog(parsed, 'ALL', 'all', 'money').length, 1);
  assert.equal(filterVitalLog(parsed, 'ALL', 'all', 'missing').length, 0);
});

test('computeBudgetMarkerPercent bounds values cleanly between 0 and 100', () => {
  assert.equal(computeBudgetMarkerPercent('LCP', null), 0);
  assert.equal(computeBudgetMarkerPercent('LCP', 2500), 50);
  assert.equal(computeBudgetMarkerPercent('FID', 500), 100);
});
