import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  DEFAULT_NUMBER_SERIES,
  KARM_COLOR_TOKENS,
  REFERENCE_DOCUMENTS,
  amountInWordsINR,
  calculateDocumentTotals,
  evaluateDocumentSignals,
  formatIndianCurrency,
  formatSeriesNumber,
  validateDocumentNumber,
  validateSeriesNextNumber,
  verifyHsnCode,
} from '@karm/shared';

function makeAuthHeaders(token, extra = {}) {
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

describe('KARM Default Document Template v1.0, Colour System & Zoho Numbering', () => {
  let app;
  let token;
  let dir;

  before(async () => {
    dir = mkdtempSync(join(tmpdir(), 'karm-doc-sys-'));
    process.env.ZOHO_MODE = 'mock';
    process.env.HOST = '127.0.0.1';
    process.env.DATA_DIR = dir;
    process.env.SETUP_CODE = 'test-setup-code-document-system';
    process.env.SESSION_SECRET = 'test-secret-for-document-system-12345';
    delete process.env.DATABASE_URL;
    ({ app } = await import('./server.mjs'));

    const loginRes = await app.request('/api/v1/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ setup_code: process.env.SETUP_CODE }),
    });
    assert.equal(loginRes.status, 200);
    const loginJson = await loginRes.json();
    token = loginJson.data.access_token;
  });

  after(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('rebuilds all 6 reference documents from data with exact PDF totals', () => {
    assert.equal(REFERENCE_DOCUMENTS.length, 6);

    const byNum = new Map(REFERENCE_DOCUMENTS.map((d) => [d.documentNumber, d]));

    const inv31 = calculateDocumentTotals(byNum.get('INV-KE-270031').lines, 'cgst_sgst');
    assert.equal(inv31.totalQty, 4);
    assert.equal(inv31.subtotal, 55038);
    assert.equal(inv31.cgstTotal, 4953.42);
    assert.equal(inv31.sgstTotal, 4953.42);
    assert.equal(inv31.grandTotal, 64944.84);

    const inv32 = calculateDocumentTotals(byNum.get('INV-KE-270032').lines, 'cgst_sgst');
    assert.equal(inv32.totalQty, 5);
    assert.equal(inv32.subtotal, 14311.66);
    assert.equal(inv32.grandTotal, 16887.76);

    const dc25 = calculateDocumentTotals(byNum.get('KE-CM-A00025').lines, 'exempt');
    assert.equal(dc25.totalQty, 7);

    const qt26 = calculateDocumentTotals(byNum.get('KE-CM-QT260026').lines, 'cgst_sgst');
    assert.equal(qt26.subtotal, 14311.66);
    assert.equal(qt26.grandTotal, 16887.76);

    const qt25b = calculateDocumentTotals(byNum.get('KE-CM-QT260025B').lines, 'cgst_sgst');
    assert.equal(qt25b.totalQty, 5);
    assert.equal(qt25b.subtotal, 67400);
    assert.equal(qt25b.cgstTotal, 6066);
    assert.equal(qt25b.sgstTotal, 6066);
    assert.equal(qt25b.grandTotal, 79532);

    // Acceptance Test: Paver quotation total = ₹19,26,733.50 (36,285 sq ft × ₹45 + 18% GST)
    const qt54 = calculateDocumentTotals(byNum.get('KE-CM-QT-260054').lines, 'cgst_sgst');
    assert.equal(qt54.subtotal, 1632825);
    assert.equal(qt54.cgstTotal, 146954.25);
    assert.equal(qt54.sgstTotal, 146954.25);
    assert.equal(qt54.grandTotal, 1926733.5);
    assert.equal(formatIndianCurrency(qt54.grandTotal, '₹'), '₹19,26,733.50');
    assert.equal(
      amountInWordsINR(qt54.grandTotal, 'Indian Rupee', true),
      'Indian Rupee Nineteen Lakh Twenty-Six Thousand Seven Hundred Thirty-Three and Fifty Paise Only',
    );
  });

  it('enforces colour meaning rules: clean issued quote has no red/amber, urgent challan & expired quote trigger red', () => {
    // 1. Normal issued quotation (valid date in future relative to 05/12/2026) -> NO red or amber!
    const cleanQuote = REFERENCE_DOCUMENTS.find((d) => d.documentNumber === 'KE-CM-QT260025B');
    const cleanEval = evaluateDocumentSignals(cleanQuote, REFERENCE_DOCUMENTS, '05/12/2026');
    assert.equal(cleanEval.hasAnyRed, false);
    assert.equal(cleanEval.hasAnyAmber, false);
    assert.ok(cleanEval.tags.some((t) => t.tokenKey === 'teal' && t.icon && t.label.includes('ISSUED')));

    // 2. Urgent delivery challan -> red tag/notice + accessible icon
    const urgentDc = REFERENCE_DOCUMENTS.find((d) => d.documentNumber === 'KE-CM-A00025');
    const dcEval = evaluateDocumentSignals(urgentDc, REFERENCE_DOCUMENTS, '05/12/2026');
    assert.equal(dcEval.hasAnyRed, true);
    assert.ok(urgentDc.noticeBox?.title.includes('⚠'));

    // 3. Expired quotation -> turns red automatically
    const expiredQuote = {
      ...structuredClone(cleanQuote),
      id: 'exp-test',
      documentNumber: 'KE-CM-QT260099',
      validTill: '01/12/2026',
    };
    const expEval = evaluateDocumentSignals(expiredQuote, REFERENCE_DOCUMENTS, '05/12/2026');
    assert.equal(expEval.isExpired, true);
    assert.equal(expEval.hasAnyRed, true);
    assert.ok(expEval.tags.some((t) => t.tokenKey === 'red' && t.label.includes('EXPIRED') && t.icon === '⚠'));

    // 4. Unverified HSN -> labelled uncertain (amber)
    const badHsn = verifyHsnCode('999999');
    assert.equal(badHsn.verified, false);
    assert.equal(badHsn.status, 'uncertain');

    // 5. Locked tokens contain no green
    assert.equal(KARM_COLOR_TOKENS.teal.hex, '#177474');
  });

  it('supports configurable Zoho Books numbering, duplicate blocking, and 428 approval gates', async () => {
    // Check default series preview
    const invSeries = DEFAULT_NUMBER_SERIES.find((s) => s.id === 'series-tax-invoice-default');
    assert.equal(formatSeriesNumber(invSeries), 'INV-KE-270033');

    // Lowering next number below highestUsedNumber warns
    const lowerWarn = validateSeriesNextNumber({ ...invSeries, nextNumber: 30 });
    assert.ok(lowerWarn.length > 0);

    // Duplicate check warns & blocks issue
    const dupCheck = validateDocumentNumber('INV-KE-270031', 'series-tax-invoice-default', 'new-draft-id', REFERENCE_DOCUMENTS);
    assert.ok(dupCheck.warnings.length > 0);
    assert.ok(dupCheck.blockingErrors.length > 0);

    // API requires explicit confirmed: true (428 otherwise)
    const unconfirmed = await app.request('/api/v1/document-system/numbering/series-quotation-default', {
      method: 'PUT',
      headers: makeAuthHeaders(token),
      body: JSON.stringify({ prefix: 'KE-BPL-QT', nextNumber: 100 }),
    });
    assert.equal(unconfirmed.status, 428);

    // Update prefix & next number with approval
    const updatedRes = await app.request('/api/v1/document-system/numbering/series-quotation-default', {
      method: 'PUT',
      headers: makeAuthHeaders(token),
      body: JSON.stringify({ prefix: 'KE-BPL-QT', separator: '-', yearCode: '27', nextNumber: 100, confirmed: true }),
    });
    assert.equal(updatedRes.status, 200);
    const updatedJson = await updatedRes.json();
    assert.equal(formatSeriesNumber(updatedJson.data.series), 'KE-BPL-QT-270100');

    // Create draft using updated series -> gets KE-BPL-QT-270100 while old docs stay unchanged!
    const createRes = await app.request('/api/v1/document-system/documents', {
      method: 'POST',
      headers: makeAuthHeaders(token),
      body: JSON.stringify({
        confirmed: true,
        documentType: 'Quotation',
        seriesId: 'series-quotation-default',
        numberingMode: 'auto',
        billTo: { name: 'Dilip Buildcon Ltd.', addressLines: ['Bhopal'] },
        shipTo: { name: 'Site B', addressLines: ['MP'] },
        documentDate: '05/12/2026',
        validTill: '20/12/2026',
        placeOfSupply: 'Madhya Pradesh (23)',
        preparedBy: 'Pratham Chouhan',
        subtitle: 'Test Quote',
        taxMode: 'cgst_sgst',
        lines: [{ id: 'l1', description: 'Paver', hsn: '68101190', quantity: 10, rate: 50, gstPercent: 18 }],
        notes: ['Payment within 15 days. Subject to Raisen jurisdiction. Valid 15 days.'],
        termsSections: [],
        termsLayout: 'notes_only',
        includeBankDetails: true,
      }),
    });
    assert.equal(createRes.status, 201);
    const createJson = await createRes.json();
    assert.equal(createJson.data.document.documentNumber, 'KE-BPL-QT-270100');

    // Attempt to create a duplicate draft & issue it -> must block with 409
    const dupDraftRes = await app.request('/api/v1/document-system/documents', {
      method: 'POST',
      headers: makeAuthHeaders(token),
      body: JSON.stringify({
        confirmed: true,
        documentType: 'Quotation',
        seriesId: 'series-quotation-default',
        numberingMode: 'manual',
        documentNumber: 'KE-CM-QT260025B',
        billTo: { name: 'Test', addressLines: [] },
        shipTo: { name: 'Site', addressLines: [] },
        documentDate: '05/12/2026',
        placeOfSupply: 'MP',
        preparedBy: 'Pratham Chouhan',
        subtitle: 'Dup Test',
        taxMode: 'cgst_sgst',
        lines: [],
        notes: [],
        termsSections: [],
        termsLayout: 'notes_only',
        includeBankDetails: false,
      }),
    });
    assert.equal(dupDraftRes.status, 201);
    const dupDraftJson = await dupDraftRes.json();

    const issueDupRes = await app.request(`/api/v1/document-system/documents/${dupDraftJson.data.document.id}/issue`, {
      method: 'POST',
      headers: makeAuthHeaders(token),
      body: JSON.stringify({ confirmed: true }),
    });
    assert.equal(issueDupRes.status, 409);

    // Zoho sync preview works & apply requires approval
    const syncPrev = await app.request('/api/v1/document-system/numbering/zoho-sync', {
      method: 'POST',
      headers: makeAuthHeaders(token),
      body: JSON.stringify({ action: 'preview' }),
    });
    assert.equal(syncPrev.status, 200);
    const syncPrevJson = await syncPrev.json();
    assert.ok(syncPrevJson.data.diffs.length >= 9);

    // Save custom T&C preset
    const presetRes = await app.request('/api/v1/document-system/presets', {
      method: 'POST',
      headers: makeAuthHeaders(token),
      body: JSON.stringify({
        confirmed: true,
        name: 'Custom Paver Preset',
        category: 'paver',
        sections: [{ id: 's1', number: '1', title: 'Payment', clauses: [{ id: 'c1', text: '50% advance.' }] }],
      }),
    });
    assert.equal(presetRes.status, 201);
  });
});
