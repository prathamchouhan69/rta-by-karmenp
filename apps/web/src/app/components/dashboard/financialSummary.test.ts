import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFinancialSummary,
  formatCompactInr,
  formatLakhsInr,
} from './financialSummary';
import type { LedgerInvoice, WorkspaceSnapshot } from '../../types';

const SAMPLE_INVOICES: LedgerInvoice[] = [
  {
    id: 'inv-1',
    number: 'INV-001',
    customer: 'Narmada Projects',
    clientId: 'c1',
    date: '2026-10-24',
    dueDate: '2026-11-08',
    amount: '150000.00',
    balance: '0.00',
    status: 'paid',
    risk: 'low',
    project: 'Site A',
    gstin: '',
    placeOfSupply: 'MP',
    lines: [],
    note: '',
  },
  {
    id: 'inv-2',
    number: 'INV-002',
    customer: 'Apex Infra',
    clientId: 'c2',
    date: '2026-10-12',
    dueDate: '2026-11-11',
    amount: '50000.00',
    balance: '50000.00',
    status: 'overdue',
    risk: 'critical',
    project: 'Site B',
    gstin: '',
    placeOfSupply: 'MP',
    lines: [],
    note: '',
  },
  {
    id: 'inv-3',
    number: 'INV-003',
    customer: 'Bhopal Metro',
    clientId: 'c3',
    date: '2026-11-11',
    dueDate: '2026-12-11',
    amount: '200000.00',
    balance: '100000.00',
    status: 'sent',
    risk: 'low',
    project: 'Site B',
    gstin: '',
    placeOfSupply: 'MP',
    lines: [],
    note: '',
  },
  {
    id: 'inv-draft',
    number: 'INV-004',
    customer: 'Sagar Stone',
    clientId: 'c4',
    date: '2026-11-18',
    dueDate: '2026-12-18',
    amount: '75000.00',
    balance: '75000.00',
    status: 'draft',
    risk: 'low',
    project: 'Site A',
    gstin: '',
    placeOfSupply: 'MP',
    lines: [],
    note: '',
  },
];

const SAMPLE_SNAPSHOT: Pick<WorkspaceSnapshot, 'revenue' | 'cashflow' | 'invoices'> = {
  revenue: [
    { month: 'Jun', revenue: 96, target: 110 },
    { month: 'Jul', revenue: 124, target: 118 },
    { month: 'Aug', revenue: 138, target: 126 },
    { month: 'Sep', revenue: 126, target: 138 },
    { month: 'Oct', revenue: 151, target: 148 },
    { month: 'Nov', revenue: 186, target: 170 },
  ],
  cashflow: [
    { month: 'Sep', inflow: 126, outflow: 97, net: 29 },
    { month: 'Oct', inflow: 151, outflow: 104, net: 47 },
    { month: 'Nov', inflow: 186, outflow: 118, net: 68 },
  ],
  invoices: SAMPLE_INVOICES,
};

describe('financialSummary formatting helpers', () => {
  it('formats lakhs into Indian Cr, L, and whole rupee units', () => {
    assert.equal(formatLakhsInr(186), '₹1.86 Cr');
    assert.equal(formatLakhsInr(68), '₹68.0 L');
    assert.equal(formatLakhsInr(0.45), '₹45,000');
    assert.equal(formatLakhsInr(-124), '-₹1.24 Cr');
    assert.equal(formatLakhsInr(0), '₹0');
  });

  it('formats raw INR amounts cleanly without NaN', () => {
    assert.equal(formatCompactInr(18600000), '₹1.86 Cr');
    assert.equal(formatCompactInr(250000), '₹2.5 L');
    assert.equal(formatCompactInr(18400), '₹18.4 K');
    assert.equal(formatCompactInr(0), '₹0');
  });
});

describe('buildFinancialSummary', () => {
  it('computes 1M latest-month revenue vs target and month-over-month delta', () => {
    const model = buildFinancialSummary(SAMPLE_SNAPSHOT, '1M');
    assert.equal(model.periodLabel, 'Nov');
    assert.equal(model.revenue.amountLakhs, 186);
    assert.equal(model.revenue.formattedValue, '₹1.86 Cr');
    assert.equal(model.revenue.attainmentPct, 109.4);
    assert.equal(model.revenue.deltaLabel, '+23.2% vs Oct');
    assert.equal(model.revenue.deltaPositive, true);
    assert.equal(model.netCash.formattedNet, '₹68.0 L');
    assert.equal(model.netCash.deltaLabel, '+44.7% vs Oct');
  });

  it('aggregates 3M window and compares against the prior 3 months', () => {
    const model = buildFinancialSummary(SAMPLE_SNAPSHOT, '3M');
    assert.equal(model.periodLabel, 'Sep – Nov');
    assert.equal(model.revenue.amountLakhs, 463);
    assert.equal(model.revenue.formattedValue, '₹4.63 Cr');
    assert.equal(model.revenue.targetLakhs, 456);
    assert.equal(model.revenue.attainmentPct, 101.5);
    assert.equal(model.revenue.deltaLabel, '+29.3% vs Jun–Aug');
    assert.equal(model.netCash.formattedNet, '₹1.44 Cr');
  });

  it('aggregates YTD revenue and reports monthly run-rate average', () => {
    const model = buildFinancialSummary(SAMPLE_SNAPSHOT, 'YTD');
    assert.equal(model.periodLabel, 'Jun – Nov');
    assert.equal(model.revenue.amountLakhs, 821);
    assert.equal(model.revenue.formattedValue, '₹8.21 Cr');
    assert.equal(model.revenue.deltaLabel, '₹1.37 Cr/mo avg');
  });

  it('excludes draft invoices and accurately counts partial payments and overdue exposure', () => {
    const model = buildFinancialSummary(SAMPLE_SNAPSHOT, '1M');
    // Active invoices: 150k (paid), 50k (overdue, 50k bal), 200k (sent, 100k bal) => billed 400k, collected 250k
    assert.equal(model.collected.billedInr, 400000);
    assert.equal(model.collected.collectedInr, 250000);
    assert.equal(model.collected.collectionRatePct, 62.5);
    assert.equal(model.collected.paidCount, 1);
    assert.equal(model.collected.activeCount, 3);

    // Open: 50k + 100k = 150k; Overdue: 50k (33.3%)
    assert.equal(model.pipeline.openInr, 150000);
    assert.equal(model.pipeline.overdueInr, 50000);
    assert.equal(model.pipeline.overdueSharePct, 33.3);
    assert.equal(model.pipeline.overdueCount, 1);
    assert.equal(model.pipeline.openCount, 2);
  });

  it('handles empty snapshots safely with zero NaN values', () => {
    const model = buildFinancialSummary({ revenue: [], cashflow: [], invoices: [] }, '1M');
    assert.equal(model.hasRevenueData, false);
    assert.equal(model.revenue.formattedValue, '₹0');
    assert.equal(model.revenue.attainmentPct, 0);
    assert.equal(model.collected.collectionRatePct, 0);
    assert.equal(model.pipeline.overdueSharePct, 0);
    assert.equal(model.netCash.formattedNet, '₹0');
  });
});
