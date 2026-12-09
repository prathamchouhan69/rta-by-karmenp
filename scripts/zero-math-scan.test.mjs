import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { scanSource, scanPaths } from './zero-math-scan.mjs';

const fixturesRoot = resolve(process.cwd(), 'tests/fixtures/zero-math');

describe('zero-math-scan self-test', () => {
  it('catches every bad fixture (>= 25 violations)', () => {
    const badDir = resolve(fixturesRoot, 'bad');
    const files = readdirSync(badDir).filter((f) => f.endsWith('.ts'));
    assert.ok(files.length >= 25, `Expected >= 25 bad fixtures, found ${files.length}`);
    for (const file of files) {
      const src = readFileSync(resolve(badDir, file), 'utf8');
      const violations = scanSource(src, `tests/fixtures/zero-math/bad/${file}`);
      assert.ok(
        violations.length > 0,
        `Expected bad fixture ${file} to be flagged, but got 0 violations:\n${src}`,
      );
    }
  });

  it('allows every good fixture (>= 15 clean files)', () => {
    const goodDir = resolve(fixturesRoot, 'good');
    const files = readdirSync(goodDir).filter((f) => f.endsWith('.ts'));
    assert.ok(files.length >= 15, `Expected >= 15 good fixtures, found ${files.length}`);
    for (const file of files) {
      const src = readFileSync(resolve(goodDir, file), 'utf8');
      const violations = scanSource(src, `tests/fixtures/zero-math/good/${file}`);
      assert.equal(
        violations.length,
        0,
        `Expected good fixture ${file} to pass, but got: ${JSON.stringify(violations)}`,
      );
    }
  });

  it('enforces allowlist purity on groupDigits.ts and displayGeometry.ts', () => {
    const badGroupDigits = scanSource('export const f = (x: string) => Number(x).toFixed(2);', 'packages/shared/src/groupDigits.ts');
    assert.ok(badGroupDigits.length > 0);
    const badDisplayGeometry = scanSource('export const fmt = (v: number): string => `₹${v}`;', 'apps/web/src/components/charts/displayGeometry.ts');
    assert.ok(badDisplayGeometry.length > 0);
    const goodDisplayGeometry = scanSource('export const scaleY = (v: number, max: number, h: number): number => (v / max) * h;', 'apps/web/src/components/charts/displayGeometry.ts');
    assert.equal(goodDisplayGeometry.length, 0);
  });

  it('passes on packages/shared/src/groupDigits.ts and apps/web/src/app/format.ts', () => {
    const violations = scanPaths(['packages/shared/src/groupDigits.ts', 'apps/web/src/app/format.ts']);
    assert.deepEqual(violations, []);
  });
});
