import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBiSummary,
  buildExecutionHeatmap,
  computeMultiScenarioForecast,
  computePipelineFunnel,
  detectBusinessAnomalies,
  extractMeetingIntelligenceDeterministic,
} from './bi-engine.ts';

test('computePipelineFunnel aggregates stage counts and weighted values while ignoring lost deals', () => {
  const funnel = computePipelineFunnel([
    { id: '1', companyName: 'A', title: 'T1', stage: 'proposal', valueInr: 1_000_000, probability: 50, momentum: 'steady' },
    { id: '2', companyName: 'B', title: 'T2', stage: 'proposal', valueInr: 2_000_000, probability: 60, momentum: 'accelerating' },
    { id: '3', companyName: 'C', title: 'T3', stage: 'won', valueInr: 1_500_000, probability: 100, momentum: 'accelerating' },
    { id: '4', companyName: 'D', title: 'T4', stage: 'lost', valueInr: 5_000_000, probability: 0, momentum: 'at_risk' },
  ]);

  const proposal = funnel.find((f) => f.stageKey === 'proposal');
  const won = funnel.find((f) => f.stageKey === 'won');
  assert.ok(proposal);
  assert.equal(proposal.count, 2);
  assert.equal(proposal.totalInr, 3_000_000);
  assert.equal(proposal.weightedInr, 1_700_000);
  assert.ok(won);
  assert.equal(won.count, 1);
  assert.equal(won.totalInr, 1_500_000);
});

test('computeMultiScenarioForecast enforces Conservative < Base < Upside ordering across 6 periods', () => {
  const result = computeMultiScenarioForecast({
    monthlyBaselineInr: 4_000_000,
    weightedPipelineInr: 6_000_000,
    monthlyTargetInr: 5_000_000,
  });

  assert.equal(result.series.length, 6);
  assert.equal(result.series.filter((p) => p.kind === 'actual').length, 3);
  assert.equal(result.series.filter((p) => p.kind === 'forecast').length, 3);
  assert.ok(result.totals90d.conservative < result.totals90d.base);
  assert.ok(result.totals90d.base < result.totals90d.upside);
});

test('detectBusinessAnomalies flags stalled deals, overdue invoices, target gap, and weak channels', () => {
  const anomalies = detectBusinessAnomalies({
    deals: [
      { id: 'd1', companyName: 'Apex', title: 'Steel', stage: 'proposal', valueInr: 3_000_000, probability: 40, momentum: 'stalling', riskFlag: 'No response' },
    ],
    invoices: [
      { id: 'i1', customer: 'Apex', balance: 1_800_000, status: 'overdue' },
    ],
    monthlyTargetInr: 10_000_000,
    monthlyActualInr: 4_000_000,
    channels: [{ channel: 'Cold Email', sent: 40, replies: 2, meetings: 0 }],
    completedTasks: 2,
    totalTasks: 8,
  });

  assert.equal(anomalies.length, 4);
  assert.equal(anomalies[0]?.category, 'pipeline');
  assert.equal(anomalies[0]?.severity, 'critical');
  assert.equal(anomalies[1]?.category, 'receivables');
  assert.equal(anomalies[2]?.category, 'execution');
  assert.equal(anomalies[3]?.category, 'channel');
});

test('buildExecutionHeatmap produces 84 bounded cells (12 weeks x 7 days)', () => {
  const cells = buildExecutionHeatmap(5, 30, 6);
  assert.equal(cells.length, 84);
  for (const cell of cells) {
    assert.ok(cell.intensity >= 0 && cell.intensity <= 4);
    assert.ok(cell.count >= 0);
  }
});

test('extractMeetingIntelligenceDeterministic parses decisions, risks, actions, and follow-up draft', () => {
  const notes = `
    Confirmed technical approval for TMT steel batch.
    Risk: Delay in crane mobilization if retention invoice stays pending.
    Send revised GST BOQ proposal today before 5 PM.
    Call accounts team tomorrow to confirm payment release.
  `;
  const result = extractMeetingIntelligenceDeterministic(notes, 'Dilip Buildcon', 'Karmen');
  assert.equal(result.sourceMode, 'deterministic_parser');
  assert.ok(result.decisions.length >= 1);
  assert.ok(result.risks.length >= 1);
  assert.ok(result.actions.length >= 2);
  assert.ok(result.followUpDraft.includes('Dilip Buildcon'));
});

test('buildBiSummary adapts revenueTrend periods for 30D, 90D, and YTD', () => {
  const base = {
    deals: [{ id: '1', companyName: 'Karm', title: 'Lot 1', stage: 'negotiation' as const, valueInr: 2_000_000, probability: 70, momentum: 'steady' as const }],
    goals: [{ id: 'g1', label: 'Monthly Rev', target: 10_000_000, actual: 7_500_000, unit: 'INR' as const }],
    channels: [{ channel: 'Phone', sent: 20, replies: 10, meetings: 5 }],
    invoices: [],
    monthlyTargetInr: 10_000_000,
    monthlyActualInr: 7_500_000,
    completedTasks: 4,
    totalTasks: 6,
  };
  assert.equal(buildBiSummary({ ...base, timeframe: '30D' }).revenueTrend.length, 4);
  assert.equal(buildBiSummary({ ...base, timeframe: '90D' }).revenueTrend.length, 3);
  assert.equal(buildBiSummary({ ...base, timeframe: 'YTD' }).revenueTrend.length, 4);
});
