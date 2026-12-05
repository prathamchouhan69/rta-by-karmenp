import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMailtoUrl,
  buildWhatsAppUrl,
  calculateLandedCost,
  detectSourcingIntent,
  filterSourcingEnquiries,
  generateMarketplaceLinks,
  isSupportedImageMime,
  sanitizeExternalUrl,
  scoreSupplierClient,
  type SourcingEnquiry,
} from './sourcing-helpers.ts';

describe('Web sourcing helpers', () => {
  it('computes landed cost accurately with GST, discount, freight, packing, insurance and customs', () => {
    const res = calculateLandedCost({
      itemPrice: 1000,
      quantity: 10,
      discount: 500,
      gstPercent: 18,
      freight: 800,
      packing: 200,
      insurance: 100,
      customsDuty: 400,
    });
    assert.equal(res.taxableBase, 9500);
    assert.equal(res.gstAmount, 1710);
    assert.equal(res.totalLandedCost, 12710);
    assert.equal(res.perUnitLandedCost, 1271);
  });

  it('filters enquiries by item, supplier, city, price range, date, status and Enquiry ID', () => {
    const sample: SourcingEnquiry[] = [
      {
        enquiry_id: 'e1',
        enquiryNumber: 'ENQ-2026-0001',
        date: '2026-10-12',
        requestedBy: 'Site Team',
        itemName: 'TMT Steel 16mm',
        quantity: 20,
        unit: 'MT',
        budget: 1100000,
        deliveryCity: 'Bhopal',
        status: 'Quotation Received',
        selectedSupplier: 'Vindhya Steel',
        bestQuotedPrice: 1200000,
        bestQuotedPriceFormatted: '₹12,00,000.00',
        requiresApproval: true,
        approvalStatus: 'pending_approval',
        shortlist: [],
        quotations: [],
        communications: [],
        draftMessage: 'Draft',
        rfqs: [],
      },
      {
        enquiry_id: 'e2',
        enquiryNumber: 'ENQ-2026-0002',
        date: '2026-10-15',
        requestedBy: 'Site Team',
        itemName: 'OPC 53 Cement',
        quantity: 200,
        unit: 'Bag',
        budget: 80000,
        deliveryCity: 'Indore',
        status: 'New',
        selectedSupplier: null,
        bestQuotedPrice: null,
        bestQuotedPriceFormatted: 'Not available',
        requiresApproval: false,
        approvalStatus: 'not_required',
        shortlist: [],
        quotations: [],
        communications: [],
        draftMessage: 'Draft',
        rfqs: [],
      },
    ];

    assert.equal(filterSourcingEnquiries(sample, { search: 'ENQ-2026-0002' }).length, 1);
    assert.equal(filterSourcingEnquiries(sample, { city: 'bhopal' }).length, 1);
    assert.equal(filterSourcingEnquiries(sample, { status: 'New' }).length, 1);
    assert.equal(filterSourcingEnquiries(sample, { minPrice: '1000000' }).length, 1);
    assert.equal(filterSourcingEnquiries(sample, { dateStart: '2026-10-14' }).length, 1);
  });

  it('builds safe WhatsApp/Mailto URLs and blocks unsafe schemes', () => {
    assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeExternalUrl('https://dir.indiamart.com/search.mp?ss=cement'), 'https://dir.indiamart.com/search.mp?ss=cement');
    const wa = buildWhatsAppUrl('98260-11223', 'Hello RFQ');
    assert.match(wa ?? '', /^https:\/\/wa\.me\/919826011223\?text=Hello%20RFQ$/);
    const mail = buildMailtoUrl('sales@example.com', 'RFQ', 'Line 1');
    assert.match(mail, /^mailto:sales%40example\.com\?subject=RFQ&body=Line%201$/);
  });

  it('scores suppliers, validates image MIME types, detects sourcing intent, and generates India/Global links', () => {
    assert.equal(scoreSupplierClient({ priceCompetitiveness: 90, productQuality: 90 }).tier, 'Preferred');
    assert.equal(isSupportedImageMime('image/png'), true);
    assert.equal(isSupportedImageMime('image/svg+xml'), false);
    assert.equal(detectSourcingIntent('mujhe TMT steel supplier dhundo'), true);
    const links = generateMarketplaceLinks({ query: 'Bitumen VG30', deliveryCity: 'Bhopal' });
    assert.ok(links.some((l) => l.marketplace === 'IndiaMART'));
    assert.ok(links.some((l) => l.marketplace === 'Alibaba'));
  });
});
