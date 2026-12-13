import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CHARTS,
  ALL_REFERENCES,
  MERGED_WORKFLOW_VISUALS,
  buildUsageMatrix,
  findVisualByChart,
  findVisualByReference,
  formatInspirationLabel,
} from './mergedVisuals';

test('all 169 references exist with unique IDs 1..169 and non-boilerplate content', () => {
  assert.equal(ALL_REFERENCES.length, 169);
  const ids = new Set(ALL_REFERENCES.map((r) => r.id));
  assert.equal(ids.size, 169);
  for (let id = 1; id <= 169; id += 1) {
    assert.ok(ids.has(id), `Missing reference #${id}`);
  }
  const uniqueMetaphors = new Set(ALL_REFERENCES.map((r) => r.metaphor));
  assert.ok(uniqueMetaphors.size >= 165, 'References must carry distinct non-templated metaphors');
  for (const ref of ALL_REFERENCES) {
    assert.ok(ref.textFallback.length >= 20, `Reference #${ref.id} text fallback too short`);
    assert.ok(!ref.businessRole.includes('placeholder'), `Reference #${ref.id} has placeholder copy`);
  }
});

test('all 95 business charts exist with unique IDs 1..95 across all 7 domains', () => {
  assert.equal(ALL_CHARTS.length, 95);
  const ids = new Set(ALL_CHARTS.map((c) => c.id));
  assert.equal(ids.size, 95);
  for (let id = 1; id <= 95; id += 1) {
    assert.ok(ids.has(id), `Missing chart #${id}`);
  }
  const domains = new Set(ALL_CHARTS.map((c) => c.domain));
  assert.equal(domains.size, 7);
});

test('usage matrix covers 100% of 169 references and 95 charts with zero same-screen collisions', () => {
  const matrix = buildUsageMatrix();
  assert.equal(matrix.totalReferences, 169);
  assert.equal(matrix.totalCharts, 95);
  assert.deepEqual(matrix.missingReferences, []);
  assert.deepEqual(matrix.missingCharts, []);
  assert.deepEqual(matrix.duplicateRefsOnSameScreen, []);

  // Verify every reference appears in exactly one merged visual
  const counts = new Map<number, number>();
  for (const visual of MERGED_WORKFLOW_VISUALS) {
    for (const refId of visual.referenceIds) {
      counts.set(refId, (counts.get(refId) ?? 0) + 1);
    }
  }
  for (let id = 1; id <= 169; id += 1) {
    assert.equal(counts.get(id), 1, `Reference #${id} expected count 1, got ${counts.get(id)}`);
  }
});

test('every merged visual generates a valid subtle Inspiration footer label and lookup works', () => {
  for (const visual of MERGED_WORKFLOW_VISUALS) {
    const label = formatInspirationLabel(visual);
    assert.ok(label.startsWith('Inspired by '), `Invalid footer prefix on ${visual.id}`);
    assert.ok(label.endsWith('.'), `Invalid footer period on ${visual.id}`);
    for (const refId of visual.referenceIds) {
      assert.equal(findVisualByReference(refId)?.id, visual.id);
    }
    for (const chartId of visual.chartIds) {
      assert.ok(findVisualByChart(chartId), `Chart #${chartId} lookup failed`);
    }
  }

  const accounting = MERGED_WORKFLOW_VISUALS.find((v) => v.id === 'live-accounting-current');
  assert.ok(accounting);
  const footer = formatInspirationLabel(accounting);
  assert.ok(footer.includes('Tesla Coil'));
  assert.ok(footer.includes('Electric Eel'));
  assert.ok(footer.includes('Cash-Flow'));
  assert.ok(footer.includes('Accounts-Receivable Ageing'));
});
