import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBubbleRadii,
  computeDonutArcs,
  computeTreemapRects,
  relativeRatios,
  scaleBarHeights,
  scaleLineCoordinates,
} from './displayGeometry';

function assertNoStringsDeep(value: unknown, path = 'root'): void {
  assert.notEqual(typeof value, 'string', `Unexpected string returned at ${path}: ${String(value)}`);
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) assertNoStringsDeep(value[i], `${path}[${i}]`);
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) assertNoStringsDeep(v, `${path}.${k}`);
  }
}

describe('displayGeometry (numbers-only visual coordinate mapper)', () => {
  it('is strictly monotonic for increasing magnitudes and never returns strings', () => {
    const inputs = ['100.00', '250.50', '64944.84', '120000.00'];
    const heights = scaleBarHeights(inputs, 200);
    assertNoStringsDeep(heights);
    for (let i = 1; i < heights.length; i += 1) {
      assert.ok(heights[i] > heights[i - 1], `Expected monotonic growth at index ${i}`);
    }
    assert.equal(heights[heights.length - 1], 200);

    const radii = computeBubbleRadii(inputs, 6, 30);
    assertNoStringsDeep(radii);
    for (let i = 1; i < radii.length; i += 1) {
      assert.ok(radii[i] > radii[i - 1]);
    }
  });

  it('handles empty and single-point datasets cleanly', () => {
    assert.deepEqual(relativeRatios([]), []);
    assert.deepEqual(scaleLineCoordinates([], 300, 120), []);
    assert.deepEqual(computeDonutArcs([]), []);
    assert.deepEqual(computeTreemapRects([], 300, 120), []);

    const oneLine = scaleLineCoordinates(['64944.84'], 300, 120);
    assertNoStringsDeep(oneLine);
    assert.equal(oneLine.length, 1);
    assert.ok(Number.isFinite(oneLine[0].x) && Number.isFinite(oneLine[0].y));

    const oneDonut = computeDonutArcs(['64944.84']);
    assertNoStringsDeep(oneDonut);
    assert.equal(oneDonut[0].fraction, 1);
  });

  it('handles 5,000-point datasets fast and accurately', () => {
    const big = Array.from({ length: 5000 }, (_, i) => String((i % 97) * 100 + 50));
    const start = performance.now();
    const coords = scaleLineCoordinates(big, 800, 240);
    const elapsed = performance.now() - start;
    assert.equal(coords.length, 5000);
    assert.ok(elapsed < 500, `Expected <500ms for 5000 points, took ${elapsed}ms`);
    assert.ok(coords.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
    assert.ok(coords[4999].x > coords[0].x);
  });
});
