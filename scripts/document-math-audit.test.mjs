import test from 'node:test';
import assert from 'node:assert/strict';
import {
  amountInWordsINR,
  calculateDocumentTotals,
  daysBetweenIst,
  formatIndianCurrency,
  formatIstDate,
  parseIstDate,
  round2,
} from '../packages/shared/src/document-math.ts';
import {
  formatIndianCompact,
  formatZohoMoney,
  groupDigits,
} from '../packages/shared/src/groupDigits.ts';

// Deterministic Mulberry32 PRNG for reproducible property-based testing
function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('zero, exempt mode, and large crore values stay internally consistent', () => {
  const zero = calculateDocumentTotals(
    [{ id: 'z1', description: 'Zero line', quantity: 0, rate: 0, gstPercent: 18 }],
    'cgst_sgst',
  );
  assert.equal(zero.subtotal, 0);
  assert.equal(zero.taxTotal, 0);
  assert.equal(zero.grandTotal, 0);
  assert.equal(amountInWordsINR(0), 'Rupees Zero Only');

  const exempt = calculateDocumentTotals(
    [{ id: 'e1', description: 'Exempt supply', quantity: 100, rate: 250.5, gstPercent: 18 }],
    'exempt',
  );
  assert.equal(exempt.subtotal, 25050);
  assert.equal(exempt.cgstTotal, 0);
  assert.equal(exempt.sgstTotal, 0);
  assert.equal(exempt.igstTotal, 0);
  assert.equal(exempt.grandTotal, 25050);

  const large = calculateDocumentTotals(
    [{ id: 'l1', description: 'Highway Contract', quantity: 1000, rate: 123456.78, gstPercent: 18 }],
    'cgst_sgst',
  );
  assert.equal(large.subtotal, 123456780);
  assert.equal(large.cgstTotal, 11111110.2);
  assert.equal(large.sgstTotal, 11111110.2);
  assert.equal(large.grandTotal, 145679000.4);
  assert.equal(formatIndianCurrency(large.grandTotal), '₹14,56,79,000.40');
});

test('property-based: 250 random invoices satisfy sum-of-parts and CGST/SGST symmetry invariants', () => {
  const rng = createRng(20261222);
  const gstSlabs = [0, 5, 12, 18, 28];

  for (let i = 0; i < 250; i += 1) {
    const lineCount = 1 + Math.floor(rng() * 12);
    const taxMode = i % 3 === 0 ? 'igst' : i % 3 === 1 ? 'cgst_sgst' : 'exempt';
    const lines = Array.from({ length: lineCount }, (_, idx) => ({
      id: `p-${i}-${idx}`,
      description: `Item ${idx}`,
      quantity: Math.round(rng() * 50000) / 100,
      rate: Math.round(rng() * 5000000) / 100,
      gstPercent: gstSlabs[Math.floor(rng() * gstSlabs.length)],
    }));

    const out = calculateDocumentTotals(lines, taxMode);

    const sumTaxablePaise = out.lines.reduce((s, l) => s + Math.round(l.lineTaxable * 100), 0);
    const sumCgstPaise = out.lines.reduce((s, l) => s + Math.round(l.cgstAmount * 100), 0);
    const sumSgstPaise = out.lines.reduce((s, l) => s + Math.round(l.sgstAmount * 100), 0);
    const sumIgstPaise = out.lines.reduce((s, l) => s + Math.round(l.igstAmount * 100), 0);
    const sumGrandPaise = out.lines.reduce((s, l) => s + Math.round(l.lineTotal * 100), 0);

    assert.equal(Math.round(out.subtotal * 100), sumTaxablePaise, `subtotal mismatch on case ${i}`);
    assert.equal(Math.round(out.cgstTotal * 100), sumCgstPaise, `cgst mismatch on case ${i}`);
    assert.equal(Math.round(out.sgstTotal * 100), sumSgstPaise, `sgst mismatch on case ${i}`);
    assert.equal(Math.round(out.igstTotal * 100), sumIgstPaise, `igst mismatch on case ${i}`);
    if (taxMode === 'cgst_sgst') {
      for (const l of out.lines) {
        const diffPaise = Math.abs(Math.round(l.sgstAmount * 100) - Math.round(l.cgstAmount * 100));
        assert.ok(diffPaise <= 1, `CGST/SGST line diff > 1 paisa on case ${i}`);
      }
      const totalDiffPaise = Math.abs(Math.round(out.sgstTotal * 100) - Math.round(out.cgstTotal * 100));
      assert.ok(totalDiffPaise <= 1, `CGST/SGST invoice total diff > 1 paisa on case ${i}`);
      const igstEquiv = calculateDocumentTotals(lines, 'igst');
      assert.equal(Math.round(out.taxTotal * 100), Math.round(igstEquiv.taxTotal * 100), `CGST+SGST != IGST on case ${i}`);
      assert.equal(Math.round(out.grandTotal * 100), Math.round(igstEquiv.grandTotal * 100), `intra grandTotal != inter grandTotal on case ${i}`);
    }
    assert.equal(Math.round(out.grandTotal * 100), sumGrandPaise, `grandTotal != sum(lineTotal) on case ${i}`);
    assert.equal(
      Math.round(out.grandTotal * 100),
      Math.round(out.subtotal * 100) + Math.round(out.taxTotal * 100),
      `grandTotal != subtotal + taxTotal on case ${i}`,
    );
  }
});

test('IST fiscal year boundary and leap-year valid dates behave properly', () => {
  assert.equal(formatIstDate(new Date('2026-03-31T18:29:59Z')), '31/03/2026');
  assert.equal(formatIstDate(new Date('2026-03-31T18:30:00Z')), '01/04/2026');
  assert.equal(daysBetweenIst('28/02/2024', '01/03/2024'), 2);
  assert.equal(daysBetweenIst('28/02/2025', '01/03/2025'), 1);
});

test('string-slicing money formatters handle very large and negative strings without float error', () => {
  assert.equal(groupDigits('9999999999999999.99'), '9,99,99,99,99,99,99,999.99');
  assert.equal(formatZohoMoney('-1234567.50', '₹', 2), '-₹12,34,567.50');
  assert.equal(formatZohoMoney('0.00', '₹', 2), '₹0.00');
  assert.equal(formatIndianCompact('1926733.50'), '₹19.2 L');
});

// ---- REGRESSION TESTS (Verify fixes for FIN-001 through FIN-004) ----

test('FIXED [FIN-001]: parseIstDate rejects invalid calendar dates like 29/02/2025 and 31/02/2026', () => {
  assert.equal(parseIstDate('29/02/2025'), null);
  assert.equal(parseIstDate('31/02/2026'), null);
  assert.equal(parseIstDate('31/04/2026'), null);
  assert.equal(parseIstDate('29/02/2024')?.toISOString().slice(0, 10), '2024-02-29');
});

test('FIXED [FIN-002]: CGST+SGST matches IGST exactly on odd-paisa GST taxable amounts', () => {
  const line = [{ id: 'odd', description: 'Odd paisa test', quantity: 1, rate: 1, gstPercent: 5 }];
  const intra = calculateDocumentTotals(line, 'cgst_sgst');
  const inter = calculateDocumentTotals(line, 'igst');
  assert.equal(intra.cgstTotal, 0.02);
  assert.equal(intra.sgstTotal, 0.03);
  assert.equal(intra.taxTotal, 0.05);
  assert.equal(inter.taxTotal, 0.05);
  assert.equal(intra.grandTotal, inter.grandTotal);
});

test('FIXED [FIN-003]: round2 uses exact half-away-from-zero decimal rounding including negative midpoints', () => {
  assert.equal(round2(4.015), 4.02);
  assert.equal(round2(16.025), 16.03);
  assert.equal(round2(35.855), 35.86);
  assert.equal(round2(10005.005), 10005.01);
  assert.equal(round2(-1.005), -1.01);
  assert.equal(round2(-0.001), 0);
});

test('FIXED [FIN-004]: amountInWordsINR preserves negative sign for credit notes and refunds', () => {
  assert.equal(amountInWordsINR(-500.25), 'Minus Rupees Five Hundred and Twenty-Five Paise Only');
  assert.equal(amountInWordsINR(-100, 'Indian Rupee'), 'Minus Indian Rupee One Hundred Only');
});
