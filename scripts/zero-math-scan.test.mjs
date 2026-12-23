import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { scanSource, scanPaths } from './zero-math-scan.mjs';

const badMoneyExamples = [
  'const label = new Intl.NumberFormat("en-IN").format(amount);',
  'const label = amount.toLocaleString("en-IN");',
  'const parsed = parseFloat(amount);',
  'const numeric = +amount;',
  'const label = amount.toFixed(2);',
  'const rounded = Math.round(amount);',
  'const total = amount + tax;',
  'const total = items.reduce((sum, item) => sum + item.amount, 0);',
];

const goodMoneyExamples = [
  'const label = formatZohoMoney(amountPaise);',
  'const value = amountPaise.toString();',
  'const amountPaise = inrToPaiseBigIntStrict(amountText);',
  'const parsedCount = Number.parseInt(countText, 10);',
  'const totalLabel = formatZohoMoney(invoice.totalPaise);',
  'const balanceLabel = formatZohoMoney(balanceInr);',
  'const revenuePaise = invoice.revenuePaise;',
  'const cashflowLabel = formatZohoMoney(cashflowPaise);',
  'const activeRecords = records.filter((record) => record.active);',
  'const isPaid = invoice.paid;',
  'const formatted = groupDigits(integerText);',
  'const remainder = value % divisor;',
  'const amountText = currencyAmountText.trim();',
  'const totalLabel = formatZohoMoney(summary.total);',
  'const label = `${currencyCode} ${amountText}`;',
];

describe('zero-math-scan self-test', () => {
  it('catches each forbidden money math pattern', () => {
    for (const [index, source] of badMoneyExamples.entries()) {
      const violations = scanSource(source, `tests/fixtures/zero-math/bad-${index + 1}.ts`);
      assert.ok(violations.length > 0, `Expected bad example to be flagged:\n${source}`);
    }
  });

  it('allows integer-paise helpers and non-monetary operations', () => {
    for (const [index, source] of goodMoneyExamples.entries()) {
      const violations = scanSource(source, `tests/fixtures/zero-math/good-${index + 1}.ts`);
      assert.equal(
        violations.length,
        0,
        `Expected good example to pass, but got: ${JSON.stringify(violations)}\n${source}`,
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
