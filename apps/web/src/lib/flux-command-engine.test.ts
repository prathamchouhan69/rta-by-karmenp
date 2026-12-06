import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialFluxCommandState } from './flux-command-seed';
import {
  buildOutreachPackage,
  buildReviewBriefing,
  cascadeBusinessPlans,
  checkSameDayAccountConflict,
  computeCommandScores,
  computePipelineGapAndRecovery,
  exportCommandPlanMarkdown,
  extractPostMeetingActions,
  formatInrCompact,
  generateAdaptiveRecommendations,
  runSalesScenario,
  sanitizeCommandUrl,
  scoreTargetAccount,
  summarizeResearchEpistemics,
} from './flux-command-engine';

test('cascadeBusinessPlans derives quarterly, monthly, weekly, and daily activity targets cleanly', () => {
  const result = cascadeBusinessPlans({
    annualRevenueInr: 12_00_00_000,
    pipelineCoverageMultiple: 3,
    avgDealSizeInr: 25_00_000,
    outreachToReplyRate: 0.2,
    replyToMeetingRate: 0.5,
    meetingToProposalRate: 0.5,
    proposalToWinRate: 0.4,
  });

  assert.equal(result.quarterlyRevenueInr, 3_00_00_000);
  assert.equal(result.monthlyRevenueInr, 1_00_00_000);
  assert.equal(result.monthlyRequiredPipelineInr, 3_00_00_000);
  assert.equal(result.monthlyDealsNeeded, 4);
  assert.equal(result.monthlyProposalsNeeded, 10);
  assert.equal(result.monthlyMeetingsNeeded, 20);
  assert.equal(result.monthlyRepliesNeeded, 40);
  assert.equal(result.monthlyOutreachNeeded, 200);
  assert.equal(result.weeklySalesTargetInr, 25_00_000);
  assert.equal(result.weeklyOutreachNeeded, 50);
  assert.equal(result.dailyOutreachQuota, 10);
});

test('computePipelineGapAndRecovery detects missed weekly target and recalculates remaining weeks', () => {
  const state = createInitialFluxCommandState();
  const gap = computePipelineGapAndRecovery(state.monthlyPlan, state.weeklyPlan, state.deals);

  assert.equal(gap.weeklyVarianceInr, -10_00_000);
  assert.equal(gap.monthlyRevenueGapInr, 67_50_000);
  assert.equal(gap.remainingWeeks, 3);
  assert.equal(gap.revisedWeeklyRevenueTargetInr, 22_50_000);
  assert.equal(gap.status, 'at_risk');
  assert.ok(gap.recoveryActions.length >= 2);
});

test('runSalesScenario reflects +20% outreach and high-intent focus boost', () => {
  const state = createInitialFluxCommandState();
  const baseline = runSalesScenario(state.monthlyPlan, state.weeklyPlan, state.deals, {
    outreachDeltaPct: 0,
    highIntentFocus: false,
    missedMonthShortfallPct: 0,
    avgDealSizeDeltaPct: 0,
  });
  const boosted = runSalesScenario(state.monthlyPlan, state.weeklyPlan, state.deals, {
    outreachDeltaPct: 20,
    highIntentFocus: true,
    missedMonthShortfallPct: 0,
    avgDealSizeDeltaPct: 0,
  });
  const missed = runSalesScenario(state.monthlyPlan, state.weeklyPlan, state.deals, {
    outreachDeltaPct: 0,
    highIntentFocus: false,
    missedMonthShortfallPct: 25,
    avgDealSizeDeltaPct: 0,
  });

  assert.ok(boosted.projectedOutreachPerMonth > baseline.projectedOutreachPerMonth);
  assert.ok(boosted.projectedMeetingsPerMonth > baseline.projectedMeetingsPerMonth);
  assert.ok(boosted.projectedRevenueInr >= baseline.projectedRevenueInr);
  assert.ok(missed.projectedRevenueInr < baseline.projectedRevenueInr);
});

test('checkSameDayAccountConflict flags multi-stakeholder outreach on same account and date', () => {
  const state = createInitialFluxCommandState();
  const conflict = checkSameDayAccountConflict(state.sequences, {
    accountId: 'acc-dilip',
    contactId: 'cnt-arvind',
    scheduledDate: '2026-12-06',
  });
  assert.equal(conflict.hasConflict, true);
  assert.equal(conflict.conflictingSteps.length, 1);
  assert.match(conflict.warningMessage || '', /Rajesh Kumar/);

  const clear = checkSameDayAccountConflict(state.sequences, {
    accountId: 'acc-dilip',
    contactId: 'cnt-arvind',
    scheduledDate: '2026-12-09',
  });
  assert.equal(clear.hasConflict, false);
});

test('scoreTargetAccount and summarizeResearchEpistemics compute bounded scores and epistemic counts', () => {
  const state = createInitialFluxCommandState();
  const dilip = state.accounts[0]!;
  const score = scoreTargetAccount(dilip, state.contacts, state.deals, 1);
  assert.ok(score >= 70 && score <= 99);

  const ep = summarizeResearchEpistemics(dilip.research);
  assert.equal(ep.verified, 2);
  assert.equal(ep.inferred, 1);
  assert.equal(ep.unknown, 1);
});

test('buildOutreachPackage tailors copy across tones without fabricating missing fields', () => {
  const state = createInitialFluxCommandState();
  const account = state.accounts[0]!;
  const contact = state.contacts[0]!;

  const direct = buildOutreachPackage({
    account,
    contact,
    tone: 'direct',
    channel: 'Email',
    objective: 'Close 120 MT addendum',
    operatorName: state.operatorName,
    businessName: state.businessName,
    offerSummary: state.annualPlan.coreOffers[0]!,
  });
  const formal = buildOutreachPackage({
    account,
    contact,
    tone: 'formal',
    channel: 'Email',
    objective: 'Close 120 MT addendum',
    operatorName: state.operatorName,
    businessName: state.businessName,
    offerSummary: state.annualPlan.coreOffers[0]!,
  });

  assert.notEqual(direct.primaryMessage, formal.primaryMessage);
  assert.ok(direct.variations.length >= 2);
  assert.ok(direct.objectionResponses.length >= 2);
  assert.ok(direct.proposalOutline.length >= 4);
});

test('adaptive recommendations, command scores, reviews, action extraction, and URL sanitizer work reliably', () => {
  const state = createInitialFluxCommandState();
  const recs = generateAdaptiveRecommendations(state);
  assert.ok(recs.length >= 2);
  assert.ok(recs.every((r) => r.reason.length > 0 && r.supportingEvidence.length > 0));

  const scores = computeCommandScores(state);
  assert.ok(scores.weeklyExecutionScore >= 0 && scores.weeklyExecutionScore <= 100);
  assert.ok(scores.monthlyHealthScore >= 0 && scores.monthlyHealthScore <= 100);

  const daily = buildReviewBriefing(state, 'daily');
  const weekly = buildReviewBriefing(state, 'weekly');
  const monthly = buildReviewBriefing(state, 'monthly');
  assert.equal(daily.cadence, 'daily');
  assert.equal(weekly.cadence, 'weekly');
  assert.equal(monthly.cadence, 'monthly');

  const extracted = extractPostMeetingActions(
    'Client agreed on spec. Action: Send revised 120 MT quote by Tuesday. Schedule QA walkthrough with site engineer.',
  );
  assert.ok(extracted.length >= 2);

  const md = exportCommandPlanMarkdown(state);
  assert.match(md, /Flux Business Command Center Brief/);
  assert.match(md, /Dilip Buildcon Ltd/);

  assert.equal(formatInrCompact(1_20_00_000), '₹1.20 Cr');
  assert.equal(formatInrCompact(38_00_000), '₹38.00 L');
  assert.equal(sanitizeCommandUrl('https://example.com/brief'), 'https://example.com/brief');
  assert.equal(sanitizeCommandUrl('javascript:alert(1)'), null);
});
