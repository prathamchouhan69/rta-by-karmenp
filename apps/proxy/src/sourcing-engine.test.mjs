import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ENQUIRY_STATUSES,
  assessListingRisk,
  buildComparisonMatrix,
  calculateLandedCost,
  detectSourcingIntent,
  formatEightSectionSourcingBrief,
  generateEnquiryMessage,
  generateMarketplaceLinks,
  generateRfqBundle,
  optimizeBulkOrder,
  parseSourcingPrompt,
  requiresOwnerApproval,
  sanitizeExternalUrl,
  scoreSupplier,
} from './sourcing-engine.mjs';

describe('Flux sourcing engine', () => {
  it('computes exact landed cost including GST, freight, packing, insurance and customs duty', () => {
    const result = calculateLandedCost({
      itemPrice: 55000,
      quantity: 10,
      gstPercent: 18,
      freight: 18500,
      packing: 2500,
      insurance: 1200,
      customsDuty: 0,
      discount: 5000,
    });
    assert.equal(result.grossItemTotal, 550000);
    assert.equal(result.taxableBase, 545000);
    assert.equal(result.gstAmount, 98100);
    assert.equal(result.totalLandedCost, 665300);
    assert.equal(result.perUnitLandedCost, 66530);
  });

  it('flags fake/risky listings accurately', () => {
    const risky = assessListingRisk(
      {
        numericPrice: 18000,
        verified: false,
        rating: 2.9,
        priceStatus: 'Outdated',
      },
      55000,
    );
    assert.equal(risky.riskLevel, 'high');
    assert.ok(risky.flags.some((f) => f.includes('Unrealistically low price')));
    assert.ok(risky.flags.some((f) => f.includes('Missing direct phone/email')));
    assert.ok(risky.flags.some((f) => f.includes('Unverified supplier')));
  });

  it('computes weighted supplier scorecard without inventing missing metrics', () => {
    const score = scoreSupplier({
      priceCompetitiveness: 9,
      productQuality: 8,
      responseTime: 9,
      deliveryReliability: 8.5,
      complaintHistory: 9.5,
      repeatOrderExperience: 9,
    });
    assert.ok(score.overallScore >= 85);
    assert.equal(score.tier, 'Preferred');

    const empty = scoreSupplier({});
    assert.equal(empty.overallScore, null);
    assert.equal(empty.tier, 'Unrated');
  });

  it('optimizes bulk orders across suppliers and refuses when prices are unavailable', () => {
    const unavailable = optimizeBulkOrder([{ supplierName: 'No Price Co', numericPrice: null }], 100);
    assert.equal(unavailable.available, false);

    const opt = optimizeBulkOrder(
      [
        { supplierName: 'A', numericPrice: 500, moq: 10, maxCapacity: 60, gstPercent: 18, freightEstimate: 2000 },
        { supplierName: 'B', numericPrice: 540, moq: 10, maxCapacity: 100, gstPercent: 18, freightEstimate: 3500 },
      ],
      100,
    );
    assert.equal(opt.available, true);
    assert.equal(opt.allocations.length, 2);
    assert.equal(opt.allocations[0].allocatedQty, 60);
    assert.equal(opt.allocations[1].allocatedQty, 40);
    assert.ok(opt.estimatedSavings > 0);
  });

  it('separates confirmed vs estimated/outdated vs unavailable prices in comparison matrix', () => {
    const matrix = buildComparisonMatrix([
      { supplierName: 'India Verified', isIndia: true, verified: true, numericPrice: 1200, priceStatus: 'Confirmed', leadTimeDays: 3, rating: 4.8 },
      { supplierName: 'Global Est', isIndia: false, verified: false, numericPrice: 1100, priceStatus: 'Estimated', leadTimeDays: 21, rating: 4.1 },
      { supplierName: 'No Quote', isIndia: true, verified: true, numericPrice: null, priceStatus: 'Not available' },
    ]);
    assert.equal(matrix.counts.confirmed, 1);
    assert.equal(matrix.counts.estimatedOrOutdated, 1);
    assert.equal(matrix.counts.unavailable, 1);
    assert.equal(matrix.highlights.bestLocalSupplier.supplierName, 'India Verified');
    assert.equal(matrix.highlights.lowestPrice.supplierName, 'Global Est');
    assert.equal(matrix.highlights.fastestDelivery.supplierName, 'India Verified');
    assert.equal(matrix.highlights.mostTrustedSupplier.supplierName, 'India Verified');
  });

  it('detects English, Hindi and Hinglish sourcing prompts and formats all 8 sections', () => {
    assert.equal(detectSourcingIntent('new enquiry for 50 MT TMT steel in Bhopal'), true);
    assert.equal(detectSourcingIntent('cement chahiye Bhopal ke liye 200 bag'), true);
    assert.equal(detectSourcingIntent('What is my health score?'), false);

    const parsed = parseSourcingPrompt('new enquiry 20 MT TMT Steel deliver Indore budget 12 lakh');
    assert.equal(parsed.quantity, 20);
    assert.equal(parsed.unit, 'MT');
    assert.equal(parsed.deliveryCity, 'Indore');
    assert.equal(parsed.budget, 1_200_000);

    const draft = generateEnquiryMessage({
      itemName: 'TMT Steel 12mm',
      quantity: 20,
      unit: 'MT',
      deliveryCity: 'Indore',
      budget: 1_200_000,
    });
    assert.match(draft, /MOQ/i);
    assert.match(draft, /GST/i);

    const brief = formatEightSectionSourcingBrief({
      requirement: '20 MT TMT Steel',
      searchSummary: 'India-first B2B search prepared',
      listings: [],
      comparison: buildComparisonMatrix([]),
      recommended: 'Verify live quotes',
      draftMessage: draft,
      missingOrRisks: ['Verify lead time'],
      nextAction: 'Approve draft enquiry',
    });
    for (let i = 1; i <= 8; i += 1) {
      assert.ok(brief.formattedText.includes(`${i}. `));
    }
  });

  it('sanitizes external URLs, generates marketplace links, RFQ bundles, and enforces approval threshold', () => {
    assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeExternalUrl('https://dir.indiamart.com/search.mp?ss=cement'), 'https://dir.indiamart.com/search.mp?ss=cement');
    const links = generateMarketplaceLinks({ query: 'HDPE Pipe 110mm', deliveryCity: 'Bhopal' });
    assert.ok(links.some((l) => l.marketplace.includes('IndiaMART')));
    assert.ok(links.some((l) => l.marketplace.includes('Alibaba')));

    const rfq = generateRfqBundle({
      enquiry: { itemName: 'HDPE Pipe', quantity: 500, unit: 'Mtr', deliveryCity: 'Bhopal' },
      suppliers: [{ supplierName: 'Supplier One' }, { supplierName: 'Supplier Two' }],
    });
    assert.equal(rfq.supplierCount, 2);
    assert.equal(ENQUIRY_STATUSES.length, 9);
    assert.equal(requiresOwnerApproval(150_000, 100_000), true);
    assert.equal(requiresOwnerApproval(50_000, 100_000), false);
  });
});
