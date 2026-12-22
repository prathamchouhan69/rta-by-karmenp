import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCapitalAllocation,
  buildLiveActionInsights,
  buildReceivablesAgingBuckets,
  buildSequencedMoves,
  buildWorkflowMatrix,
  collectWorkflowStatuses,
  filterCashflowByRange,
  filterReceivablesInvoices,
  filterWorkflowMatrix,
} from './homeTelemetry';
import type { WorkspaceSnapshot } from '../../types';

const REF_MS = new Date('2026-12-20T00:00:00Z').getTime();

const SAMPLE: Pick<WorkspaceSnapshot, 'invoices' | 'bills' | 'receivables' | 'cashflow' | 'gates' | 'dispatches' | 'projects' | 'insights'> = {
  invoices: [
    {
      id: 'i1', number: 'INV-1', customer: 'Apex Infra', clientId: 'c1',
      date: '2026-11-01', dueDate: '2026-12-10', amount: '100000', balance: '100000',
      status: 'overdue', risk: 'critical', project: 'Metro', gstin: '', placeOfSupply: 'MP', lines: [], note: '',
    },
    {
      id: 'i2', number: 'INV-2', customer: 'Narmada', clientId: 'c2',
      date: '2026-09-01', dueDate: '2026-10-01', amount: '200000', balance: '150000',
      status: 'sent', risk: 'medium', project: 'Kolar', gstin: '', placeOfSupply: 'MP', lines: [], note: '',
    },
    {
      id: 'i3', number: 'INV-3', customer: 'Rewa', clientId: 'c3',
      date: '2026-11-01', dueDate: '2026-11-20', amount: '300000', balance: '0',
      status: 'paid', risk: 'low', project: 'Kolar', gstin: '', placeOfSupply: 'MP', lines: [], note: '',
    },
    {
      id: 'i4', number: 'INV-4', customer: 'DraftCo', clientId: 'c4',
      date: '2026-12-15', dueDate: '2026-12-25', amount: '90000', balance: '90000',
      status: 'draft', risk: 'low', project: 'Site X', gstin: '', placeOfSupply: 'MP', lines: [], note: '',
    },
  ],
  bills: [
    { id: 'b1', number: 'BILL-1', vendor: 'BPCL', category: 'Diesel', date: '2026-12-01', dueDate: '2026-12-20', amount: '50000', balance: '50000', status: 'open' },
    { id: 'b2', number: 'BILL-2', vendor: 'JCB', category: 'Spares', date: '2026-11-01', dueDate: '2026-11-15', amount: '20000', balance: '0', status: 'paid' },
  ],
  receivables: [],
  cashflow: [
    { month: 'Aug', inflow: 10, outflow: 5, net: 5 },
    { month: 'Sep', inflow: 12, outflow: 7, net: 5 },
    { month: 'Oct', inflow: 14, outflow: 8, net: 6 },
    { month: 'Nov', inflow: 16, outflow: 9, net: 7 },
  ],
  gates: [
    { id: 'g1', title: 'Extend EWB-4471', authority: 'GST', reference: 'EWB-4471', due: 'Today 18:00', owner: 'Ops', severity: 'critical', status: 'action_required', detail: '' },
    { id: 'g2', title: 'Cleared permit', authority: 'MP', reference: 'PRM-1', due: 'Done', owner: 'Ops', severity: 'clear', status: 'cleared', detail: '' },
  ],
  dispatches: [
    { id: 'd1', challan: 'CH-1', vehicle: 'MP04-1234', material: 'Aggregate', quantity: '20 MT', from: 'Kolar', to: 'Metro', status: 'in_transit', eta: '2h' },
    { id: 'd2', challan: 'CH-2', vehicle: 'MP04-9999', material: 'Sand', quantity: '15 MT', from: 'Kolar', to: 'Bhopal', status: 'delivered', eta: '—' },
  ],
  projects: [
    {
      id: 'p1', code: 'PRJ-1', name: 'Kolar Crusher Line 2', client: 'Internal', location: 'Bhopal',
      progress: 64, budget: '100', spent: '60', contracted: '100', earned: '64', status: 'delayed',
      start: '2026-01-01', end: '2026-12-31', lead: 'Raj', headcount: 20,
      milestones: [{ id: 'm1', title: 'Crusher drawing', due: 'Dec', done: false, weight: 1 }],
      sCurve: [], note: '',
    },
  ],
  insights: [],
};

describe('buildReceivablesAgingBuckets', () => {
  it('uses the same window and bucket membership for invoice rows and segment counts', () => {
    const summary = buildReceivablesAgingBuckets(SAMPLE, '30d', REF_MS);
    for (const { name, count } of summary.buckets) {
      assert.equal(filterReceivablesInvoices(SAMPLE.invoices, '30d', REF_MS, name).length, count);
    }
    assert.deepEqual(filterReceivablesInvoices(SAMPLE.invoices, '30d', REF_MS, '61–90 days'), []);
    assert.deepEqual(filterReceivablesInvoices(SAMPLE.invoices, '90d', REF_MS).map(({ id }) => id), ['i1', 'i2']);
  });

  it('always returns INR rupee amounts across all, 90d, and 30d windows', () => {
    const all = buildReceivablesAgingBuckets(SAMPLE, 'all', REF_MS);
    assert.equal(all.totalInr, 250000);
    assert.equal(all.invoiceCount, 2);

    const d90 = buildReceivablesAgingBuckets(SAMPLE, '90d', REF_MS);
    assert.equal(d90.totalInr, 250000);
    assert.equal(d90.buckets.find((b) => b.name === '0–30 days')?.value, 100000);
    assert.equal(d90.buckets.find((b) => b.name === '61–90 days')?.value, 150000);

    const d30 = buildReceivablesAgingBuckets(SAMPLE, '30d', REF_MS);
    assert.equal(d30.totalInr, 100000);
    assert.equal(d30.invoiceCount, 1);
  });
});

describe('filterCashflowByRange', () => {
  it('slices cashflow cleanly for 1M, 3M, and YTD', () => {
    assert.equal(filterCashflowByRange(SAMPLE.cashflow, '1M').length, 2);
    assert.equal(filterCashflowByRange(SAMPLE.cashflow, '3M').length, 3);
    assert.equal(filterCashflowByRange(SAMPLE.cashflow, 'YTD').length, 4);
    assert.deepEqual(filterCashflowByRange([], '1M'), []);
  });
});

describe('buildCapitalAllocation', () => {
  it('computes real collected, receivable, and payable shares summing to ~100%', () => {
    const segs = buildCapitalAllocation(SAMPLE);
    assert.equal(segs.length, 3);
    // collected = 300k + 50k partial = 350k, open AR = 250k, open AP = 50k => total 650k
    assert.equal(segs.find((s) => s.id === 'collected')?.amountInr, 350000);
    assert.equal(segs.find((s) => s.id === 'receivables')?.amountInr, 250000);
    assert.equal(segs.find((s) => s.id === 'payables')?.amountInr, 50000);
    assert.deepEqual(buildCapitalAllocation({ invoices: [], bills: [], projects: [] }), []);
  });
});

describe('buildWorkflowMatrix & action summaries', () => {
  it('excludes cleared gates, paid/draft invoices, and delivered dispatches and sorts critical first', () => {
    const rows = buildWorkflowMatrix(SAMPLE);
    assert.equal(rows.length, 5); // g1, i1, i2, d1, p1
    assert.equal(rows[0].tone, 'rose');
    assert.equal(rows.some((r) => r.code === 'PRM-1'), false);
    assert.equal(rows.some((r) => r.code === 'INV-3'), false);
    assert.equal(rows.some((r) => r.code === 'INV-4'), false);
    assert.equal(rows.some((r) => r.code === 'MP04-9999'), false);
  });

  it('produces honest empty arrays when live workspace has no open exceptions', () => {
    const empty = { invoices: [], gates: [], projects: [], insights: [] };
    assert.deepEqual(buildLiveActionInsights(empty), []);
    assert.deepEqual(buildSequencedMoves(empty), []);
  });

  it('filters workflow matrix rows by category, status, and search query', () => {
    const rows = buildWorkflowMatrix(SAMPLE);
    const statuses = collectWorkflowStatuses(rows);
    assert.equal(statuses.some((s) => s.value === 'CRITICAL' && s.count === 1), true);
    assert.equal(statuses.some((s) => s.value === 'OVERDUE' && s.count === 1), true);

    assert.equal(
      filterWorkflowMatrix(rows, { category: 'ledger', status: 'OVERDUE', query: '' }).length,
      1,
    );
    assert.equal(
      filterWorkflowMatrix(rows, { category: 'all', status: 'all', query: 'ewb-4471' })[0]?.code,
      'EWB-4471',
    );
    assert.equal(
      filterWorkflowMatrix(rows, { category: 'all', status: 'all', query: 'crusher' })[0]?.category,
      'sites',
    );
    assert.equal(
      filterWorkflowMatrix(rows, { category: 'dispatch', status: 'OVERDUE', query: '' }).length,
      0,
    );
  });
});
