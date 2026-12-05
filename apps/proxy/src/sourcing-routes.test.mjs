import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let dataDirectory;
let app;
let token = '';

before(async () => {
  dataDirectory = await mkdtemp(join(tmpdir(), 'karm-sourcing-routes-'));
  process.env.ZOHO_MODE = 'mock';
  process.env.HOST = '127.0.0.1';
  process.env.DATA_DIR = dataDirectory;
  process.env.SETUP_CODE = 'sourcing-test-owner-code-12345';
  process.env.SESSION_SECRET = 'sourcing-test-session-secret-32-bytes!!';
  delete process.env.GEMINI_API_KEY;
  delete process.env.DATABASE_URL;
  ({ app } = await import('./server.mjs'));

  const loginRes = await app.request('/api/v1/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ setup_code: process.env.SETUP_CODE }),
  });
  assert.equal(loginRes.status, 200);
  const loginBody = await loginRes.json();
  token = loginBody.data.access_token;
});

after(async () => {
  if (dataDirectory) await rm(dataDirectory, { recursive: true, force: true });
});

const call = (path, method = 'GET', body, extraHeaders = {}) =>
  app.request(path, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...extraHeaders,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

const auth = () => ({ Authorization: `Bearer ${token}` });

describe('Flux Product Sourcing & Enquiry API routes', () => {
  it('enforces authentication on sourcing endpoints', async () => {
    const res = await call('/api/v1/flux/sourcing/overview');
    assert.equal(res.status, 401);
  });

  it('returns seeded sourcing overview metrics, suppliers, memory, alerts, and docs', async () => {
    const res = await call('/api/v1/flux/sourcing/overview', 'GET', undefined, auth());
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.ok(json.data.enquiries.length >= 2);
    assert.ok(json.data.suppliers.length >= 3);
    assert.ok(typeof json.data.suppliers[0].score.overallScore === 'number');
    assert.ok(json.data.memory.length >= 2);
    assert.ok(json.data.metrics.pendingEnquiries >= 1);
  });

  it('answers sourcing triggers via /api/v1/flux/ask with the 8-section structured brief and marketplace links', async () => {
    const res = await call('/api/v1/flux/ask', 'POST', {
      message: 'new enquiry 30 MT TMT Steel 16mm Bhopal budget 15 lakh',
    }, auth());
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.match(json.data.answer, /1\. Requirement understood/);
    assert.match(json.data.answer, /6\. Draft enquiry message/);
    assert.match(json.data.answer, /8\. Next action/);
    assert.ok(Array.isArray(json.data.sourcing.marketplaceLinks));
    assert.ok(json.data.sourcing.marketplaceLinks.some((m) => m.marketplace === 'IndiaMART'));
    assert.equal(json.data.sourcing.requiresApproval, true);
  });

  it('supports product search and rejects invalid uploaded image mime types', async () => {
    const badImg = await call('/api/v1/flux/sourcing/identify-image', 'POST', {
      imageBase64: 'dGVzdA==',
      imageMimeType: 'application/pdf',
    }, auth());
    assert.equal(badImg.status, 422);

    const search = await call('/api/v1/flux/sourcing/search', 'POST', {
      productName: 'Submersible Dewatering Pump',
      brand: 'Kirloskar',
      quantity: 4,
      deliveryCity: 'Indore',
      scope: 'both',
    }, auth());
    assert.equal(search.status, 200);
    const json = await search.json();
    assert.equal(json.data.aiConfigured, false);
    assert.ok(json.data.marketplaceLinks.length >= 6);
    assert.equal(json.data.suppliers.length, 0);
  });

  it('handles full enquiry lifecycle: create, RFQ, 428 confirmation gate on dispatch, quotation landed cost, reply, approval & repeat memory', async () => {
    const createRes = await call('/api/v1/flux/sourcing/enquiries', 'POST', {
      itemName: 'Submersible Pump 5HP',
      brand: 'Kirloskar',
      quantity: 5,
      unit: 'Nos',
      budget: 180000,
      deliveryCity: 'Bhopal',
      shortlist: [
        { supplierName: 'Central India Pumps (Practice)', city: 'Bhopal', state: 'MP', country: 'India', contactEmail: 'sales@cip-practice.example' },
      ],
    }, auth());
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()).data;
    assert.match(created.enquiryNumber, /^ENQ-\d{4}-\d{4}$/);
    assert.equal(created.status, 'New');
    assert.equal(created.requiresApproval, true);

    const rfqRes = await call(`/api/v1/flux/sourcing/enquiries/${created.enquiry_id}/rfq`, 'POST', {}, auth());
    assert.equal(rfqRes.status, 201);
    const rfqJson = await rfqRes.json();
    assert.equal(rfqJson.data.bundle.supplierCount, 1);

    // Must block dispatch without confirmed: true
    const blockedDispatch = await call(`/api/v1/flux/sourcing/enquiries/${created.enquiry_id}/dispatch`, 'POST', {
      channel: 'WhatsApp',
      recipient: '+91-98260-00000',
    }, auth());
    assert.equal(blockedDispatch.status, 428);

    // Approved dispatch moves status to Sent and logs communication
    const approvedDispatch = await call(`/api/v1/flux/sourcing/enquiries/${created.enquiry_id}/dispatch`, 'POST', {
      confirmed: true,
      channel: 'Email',
      recipient: 'sales@cip-practice.example',
      approvedBy: 'Pratham',
    }, auth());
    assert.equal(approvedDispatch.status, 200);
    const afterDispatch = (await approvedDispatch.json()).data;
    assert.equal(afterDispatch.status, 'Sent');
    assert.equal(afterDispatch.communications.length, 1);

    // Log supplier reply
    const replyRes = await call(`/api/v1/flux/sourcing/enquiries/${created.enquiry_id}/reply`, 'POST', {
      channel: 'WhatsApp',
      sender: 'Central India Pumps',
      summary: 'Quoted ₹26,500 + 18% GST + ₹3,500 freight.',
      nextStatus: 'Awaiting Reply',
    }, auth());
    assert.equal(replyRes.status, 200);

    // Add quotation (landed cost calculation + threshold check)
    const quoteRes = await call(`/api/v1/flux/sourcing/enquiries/${created.enquiry_id}/quotations`, 'POST', {
      supplierName: 'Central India Pumps (Practice)',
      itemPrice: 26500,
      quantity: 5,
      gstPercent: 18,
      freight: 3500,
      packing: 1000,
      insurance: 500,
    }, auth());
    assert.equal(quoteRes.status, 201);
    const withQuote = (await quoteRes.json()).data;
    assert.equal(withQuote.status, 'Quotation Received');
    assert.equal(withQuote.bestQuotedPrice, 161350);
    assert.equal(withQuote.requiresApproval, true);

    // Approve purchase -> captures repeat order memory
    const approveRes = await call(`/api/v1/flux/sourcing/enquiries/${created.enquiry_id}/approve`, 'POST', {
      decision: 'approve',
      approvedBy: 'Owner',
      comment: 'Proceed with PO',
    }, auth());
    assert.equal(approveRes.status, 200);
    const approvedEnquiry = (await approveRes.json()).data;
    assert.equal(approvedEnquiry.status, 'Approved');
    assert.equal(approvedEnquiry.approvalStatus, 'approved');

    // Update status to Ordered
    const statusRes = await call(`/api/v1/flux/sourcing/enquiries/${created.enquiry_id}/status`, 'POST', {
      status: 'Ordered',
    }, auth());
    assert.equal(statusRes.status, 200);

    // Confirm repeat memory recorded
    const overviewAfter = await (await call('/api/v1/flux/sourcing/overview', 'GET', undefined, auth())).json();
    assert.ok(overviewAfter.data.memory.some((m) => m.itemName === 'Submersible Pump 5HP'));
  });

  it('creates price alerts, supplier scorecards, documents, and config updates', async () => {
    const alertRes = await call('/api/v1/flux/sourcing/alerts', 'POST', {
      itemName: 'Bitumen VG-30',
      targetPriceInr: 44000,
      deliveryCity: 'Bhopal',
    }, auth());
    assert.equal(alertRes.status, 201);
    const alertId = (await alertRes.json()).data.alert_id;
    const ackRes = await call(`/api/v1/flux/sourcing/alerts/${alertId}/status`, 'POST', { status: 'acknowledged' }, auth());
    assert.equal(ackRes.status, 200);

    const supRes = await call('/api/v1/flux/sourcing/suppliers', 'POST', {
      supplierName: 'Deccan Valves & Fittings',
      city: 'Pune',
      state: 'Maharashtra',
      country: 'India',
      verified: true,
      scorecard: { priceCompetitiveness: 90, productQuality: 85, responseTime: 80, deliveryReliability: 88, complaintHistory: 95, repeatOrderExperience: 82 },
    }, auth());
    assert.equal(supRes.status, 201);
    const supData = (await supRes.json()).data;
    assert.equal(supData.score.tier, 'Preferred');

    const docRes = await call('/api/v1/flux/sourcing/docs', 'POST', {
      category: 'Purchase Order',
      title: 'PO-2026-441 Kirloskar Pumps',
      supplierName: 'Central India Pumps',
      fileUrl: 'javascript:alert(1)',
    }, auth());
    assert.equal(docRes.status, 201);
    assert.equal((await docRes.json()).data.fileUrl, null);

    const cfgRes = await call('/api/v1/flux/sourcing/config', 'POST', { approvalThresholdInr: 150000 }, auth());
    assert.equal(cfgRes.status, 200);
    assert.equal((await cfgRes.json()).data.approvalThresholdInr, 150000);
  });
});
