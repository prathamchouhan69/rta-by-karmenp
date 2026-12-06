import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../api';
import { createInitialFluxCommandState } from '../../../lib/flux-command-seed';
import type {
  BuyingCommitteeContact,
  BuyingRole,
  CollaborationRole,
  CommandAuditEntry,
  DailyActionItem,
  DealStage,
  EpistemicStatus,
  FluxCommandState,
  GeneratedOutreachPackage,
  MemoryCategory,
  OutreachChannel,
  OutreachTone,
  TargetAccount,
} from '../../../lib/flux-command-types';
import {
  cascadeBusinessPlans,
  clearLocalFluxCommandState,
  computePipelineGapAndRecovery,
  extractPostMeetingActions,
  formatInrCompact,
  loadLocalFluxCommandState,
  sanitizeCommandUrl,
  saveLocalFluxCommandState,
  scoreTargetAccount,
} from '../../../lib/flux-command-engine';
import { CommandOverviewPanel } from './CommandOverviewPanel';
import { PlanningCascadePanel } from './PlanningCascadePanel';
import { SalesPlannerPanel } from './SalesPlannerPanel';
import { ResearchIntelligencePanel } from './ResearchIntelligencePanel';
import { OutreachStudioPanel } from './OutreachStudioPanel';
import { ReviewsAndMemoryPanel } from './ReviewsAndMemoryPanel';
import { MeetingsIntelligencePanel } from './MeetingsIntelligencePanel';
import { ExecutiveBiSuite } from '../bi/ExecutiveBiSuite';

export type CommandCenterSection = 'overview' | 'bi' | 'plans' | 'sales' | 'research' | 'outreach' | 'meetings' | 'reviews';

export interface FluxCommandCenterProps {
  activeSection: CommandCenterSection;
  onChangeSection: (section: CommandCenterSection) => void;
  isServerBacked: boolean;
  notify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}

export const FluxCommandCenter: React.FC<FluxCommandCenterProps> = ({
  activeSection,
  onChangeSection,
  isServerBacked,
  notify,
}) => {
  const [state, setState] = useState<FluxCommandState>(() => loadLocalFluxCommandState());
  const [selectedAccountId, setSelectedAccountId] = useState<string>(() => state.accounts[0]?.id ?? '');
  const [selectedContactId, setSelectedContactId] = useState<string | undefined>(undefined);
  const [researchingAccountId, setResearchingAccountId] = useState<string | null>(null);
  const [refiningAi, setRefiningAi] = useState(false);

  // Sync from server on mount when server-backed
  useEffect(() => {
    if (!isServerBacked) return;
    let cancelled = false;
    api
      .commandCenterState()
      .then((res) => {
        if (cancelled) return;
        if (res.state && typeof res.state === 'object' && 'annualPlan' in res.state) {
          const remote = res.state as unknown as FluxCommandState;
          setState(remote);
          saveLocalFluxCommandState(remote);
        }
      })
      .catch(() => {
        /* local storage remains authoritative fallback */
      });
    return () => {
      cancelled = true;
    };
  }, [isServerBacked]);

  const commitState = useCallback(
    (updater: (prev: FluxCommandState) => FluxCommandState) => {
      setState((prev) => {
        const next: FluxCommandState = {
          ...updater(prev),
          updatedAt: new Date().toISOString(),
        };
        saveLocalFluxCommandState(next);
        if (isServerBacked) {
          api.commandCenterSaveState(next).catch(() => {
            /* local persistence already completed */
          });
        }
        return next;
      });
    },
    [isServerBacked],
  );

  const makeAudit = (
    prev: FluxCommandState,
    category: CommandAuditEntry['category'],
    action: string,
    detail: string,
  ): CommandAuditEntry => ({
    id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    actor: prev.operatorName,
    role: prev.activeRole,
    category,
    action,
    detail,
  });

  const handleToggleDailyAction = (actionId: string) => {
    commitState((prev) => {
      const target = prev.dailyPlan.actions.find((a) => a.id === actionId);
      const nextCompleted = target ? !target.completed : true;
      return {
        ...prev,
        dailyPlan: {
          ...prev.dailyPlan,
          actions: prev.dailyPlan.actions.map((a) =>
            a.id === actionId ? { ...a, completed: nextCompleted } : a,
          ),
        },
        auditTrail: [
          makeAudit(
            prev,
            'plan',
            nextCompleted ? 'Daily action completed' : 'Daily action reopened',
            target?.title || actionId,
          ),
          ...prev.auditTrail,
        ],
      };
    });
  };

  const handleAddDailyAction = (input: {
    title: string;
    whyItMatters: string;
    expectedOutcome: string;
    timeBlock: string;
    category: DailyActionItem['category'];
  }) => {
    commitState((prev) => {
      const item: DailyActionItem = {
        id: `act-${Date.now().toString(36)}`,
        title: input.title,
        whyItMatters: input.whyItMatters,
        expectedOutcome: input.expectedOutcome,
        timeBlock: input.timeBlock,
        category: input.category,
        priority: 2,
        owner: prev.operatorName,
        dueDate: new Date().toISOString().slice(0, 10),
        completed: false,
      };
      return {
        ...prev,
        dailyPlan: {
          ...prev.dailyPlan,
          actions: [item, ...prev.dailyPlan.actions],
        },
        auditTrail: [makeAudit(prev, 'plan', 'Added daily action', input.title), ...prev.auditTrail],
      };
    });
    notify('Action added to Today’s Plan.', 'success');
  };

  const handleApplyCascadeTargets = (input: {
    annualRevenueInr: number;
    monthlyRevenueInr: number;
    pipelineCoverageMultiple: number;
    avgDealSizeInr: number;
  }) => {
    commitState((prev) => {
      const cascaded = cascadeBusinessPlans({
        ...input,
        outreachToReplyRate: prev.monthlyPlan.outreachToReplyRate,
        replyToMeetingRate: prev.monthlyPlan.replyToMeetingRate,
        meetingToProposalRate: prev.monthlyPlan.meetingToProposalRate,
        proposalToWinRate: prev.monthlyPlan.proposalToWinRate,
      });
      return {
        ...prev,
        annualPlan: {
          ...prev.annualPlan,
          revenueTargetInr: cascaded.annualRevenueInr,
        },
        quarterlyPlan: {
          ...prev.quarterlyPlan,
          revenueTargetInr: cascaded.quarterlyRevenueInr,
          pipelineTargetInr: cascaded.quarterlyPipelineInr,
        },
        monthlyPlan: {
          ...prev.monthlyPlan,
          revenueTargetInr: cascaded.monthlyRevenueInr,
          salesTargetInr: cascaded.monthlyRevenueInr,
          pipelineCoverageMultiple: input.pipelineCoverageMultiple,
          avgDealSizeInr: input.avgDealSizeInr,
          meetingsTarget: cascaded.monthlyMeetingsNeeded,
          proposalsTarget: cascaded.monthlyProposalsNeeded,
          dealsWonTarget: cascaded.monthlyDealsNeeded,
        },
        weeklyPlan: {
          ...prev.weeklyPlan,
          salesTargetInr: cascaded.weeklySalesTargetInr,
          meetingsTarget: cascaded.weeklyMeetingsNeeded,
          outreachTarget: cascaded.weeklyOutreachNeeded,
        },
        auditTrail: [
          makeAudit(
            prev,
            'plan',
            'Cascaded business targets',
            `Annual ${formatInrCompact(cascaded.annualRevenueInr)} → Monthly ${formatInrCompact(cascaded.monthlyRevenueInr)} → Weekly ${formatInrCompact(cascaded.weeklySalesTargetInr)} (${cascaded.weeklyOutreachNeeded} touches/wk)`,
          ),
          ...prev.auditTrail,
        ],
      };
    });
    notify('Annual, Quarterly, Monthly, and Weekly targets cascaded.', 'success');
  };

  const handleToggleWeeklyChecklist = (checkId: string) => {
    commitState((prev) => ({
      ...prev,
      weeklyPlan: {
        ...prev.weeklyPlan,
        reviewChecklist: prev.weeklyPlan.reviewChecklist.map((c) =>
          c.id === checkId ? { ...c, done: !c.done } : c,
        ),
      },
    }));
  };

  const handleToggleMonthlyMilestone = (week: number) => {
    commitState((prev) => ({
      ...prev,
      monthlyPlan: {
        ...prev.monthlyPlan,
        weeklyMilestones: prev.monthlyPlan.weeklyMilestones.map((m) =>
          m.week === week ? { ...m, completed: !m.completed } : m,
        ),
      },
    }));
  };

  const handleUpdateReflection = (promptId: string, answer: string) => {
    commitState((prev) => ({
      ...prev,
      dailyPlan: {
        ...prev.dailyPlan,
        reflectionPrompts: prev.dailyPlan.reflectionPrompts.map((r) =>
          r.id === promptId ? { ...r, answer } : r,
        ),
      },
    }));
  };

  const handleUpdateDealStage = (dealId: string, stage: DealStage, lossReason?: string) => {
    const probByStage: Record<DealStage, number> = {
      discovery: 20,
      qualified: 40,
      proposal: 65,
      negotiation: 85,
      won: 100,
      lost: 0,
    };
    commitState((prev) => {
      const target = prev.deals.find((d) => d.id === dealId);
      if (!target) return prev;
      const wonBoost = stage === 'won' && target.stage !== 'won' ? target.valueInr : 0;
      return {
        ...prev,
        deals: prev.deals.map((d) => {
          if (d.id !== dealId) return d;
          const updated = {
            ...d,
            stage,
            probability: probByStage[stage],
            lastActivityDate: new Date().toISOString().slice(0, 10),
            momentum: stage === 'won' ? ('accelerating' as const) : d.momentum,
          };
          if (lossReason) {
            return { ...updated, lossReason };
          }
          return updated;
        }),
        monthlyPlan: wonBoost
          ? {
              ...prev.monthlyPlan,
              revenueActualInr: prev.monthlyPlan.revenueActualInr + wonBoost,
              dealsWonActual: prev.monthlyPlan.dealsWonActual + 1,
            }
          : prev.monthlyPlan,
        weeklyPlan: wonBoost
          ? {
              ...prev.weeklyPlan,
              salesActualInr: prev.weeklyPlan.salesActualInr + wonBoost,
            }
          : prev.weeklyPlan,
        funnel: {
          ...prev.funnel,
          dealsAdvanced: prev.funnel.dealsAdvanced + 1,
          dealsWon: stage === 'won' ? prev.funnel.dealsWon + 1 : prev.funnel.dealsWon,
          dealsLost: stage === 'lost' ? prev.funnel.dealsLost + 1 : prev.funnel.dealsLost,
        },
        auditTrail: [
          makeAudit(
            prev,
            'deal',
            `Deal moved to ${stage}`,
            `${target.companyName} (${formatInrCompact(target.valueInr)})${lossReason ? ` · ${lossReason}` : ''}`,
          ),
          ...prev.auditTrail,
        ],
      };
    });
    notify(`Deal updated to ${stage}.`, 'success');
  };

  const handleAddDeal = (input: {
    accountId: string;
    companyName: string;
    title: string;
    segment: string;
    valueInr: number;
    stage: DealStage;
    nextStep: string;
  }) => {
    commitState((prev) => ({
      ...prev,
      deals: [
        {
          id: `deal-${Date.now().toString(36)}`,
          accountId: input.accountId,
          companyName: input.companyName,
          title: input.title,
          segment: input.segment,
          stage: input.stage,
          valueInr: input.valueInr,
          probability: 40,
          owner: prev.operatorName,
          expectedCloseDate: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
          lastActivityDate: new Date().toISOString().slice(0, 10),
          nextStep: input.nextStep,
          momentum: 'steady',
        },
        ...prev.deals,
      ],
      monthlyPlan: {
        ...prev.monthlyPlan,
        leadsActual: prev.monthlyPlan.leadsActual + 1,
      },
      auditTrail: [
        makeAudit(prev, 'deal', 'Created pipeline deal', `${input.companyName}: ${input.title} (${formatInrCompact(input.valueInr)})`),
        ...prev.auditTrail,
      ],
    }));
    notify(`Added deal for ${input.companyName}.`, 'success');
  };

  const handleApplyRecoveryPlan = () => {
    commitState((prev) => {
      const gap = computePipelineGapAndRecovery(prev.monthlyPlan, prev.weeklyPlan, prev.deals);
      const addedAction: DailyActionItem = {
        id: `act-rec-${Date.now().toString(36)}`,
        title: `Execute recovery sprint: target ${formatInrCompact(gap.revisedWeeklyRevenueTargetInr)}/wk`,
        whyItMatters: `Closes remaining monthly revenue gap (${formatInrCompact(gap.monthlyRevenueGapInr)}) over ${gap.remainingWeeks} week(s).`,
        expectedOutcome: `Adds +${Math.max(1, gap.extraMeetingsPerWeek)} qualified meeting(s) and unblocks late-stage deals.`,
        timeBlock: 'Priority Sprint',
        category: 'strategy',
        priority: 1,
        owner: prev.operatorName,
        dueDate: new Date().toISOString().slice(0, 10),
        completed: false,
      };
      return {
        ...prev,
        weeklyPlan: {
          ...prev.weeklyPlan,
          salesTargetInr: gap.revisedWeeklyRevenueTargetInr,
          meetingsTarget: prev.weeklyPlan.meetingsTarget + gap.extraMeetingsPerWeek,
          outreachTarget: prev.weeklyPlan.outreachTarget + Math.min(12, gap.extraOutreachPerWeek),
        },
        dailyPlan: {
          ...prev.dailyPlan,
          actions: [addedAction, ...prev.dailyPlan.actions],
        },
        auditTrail: [
          makeAudit(
            prev,
            'plan',
            'Applied missed-target recovery plan',
            `Re-baselined weekly sales target to ${formatInrCompact(gap.revisedWeeklyRevenueTargetInr)}`,
          ),
          ...prev.auditTrail,
        ],
      };
    });
    notify('Recovery plan applied to weekly targets and Today’s Plan.', 'success');
  };

  const handleRunLiveResearch = async (account: TargetAccount) => {
    setResearchingAccountId(account.id);
    try {
      const res = await api.commandCenterResearch({
        companyName: account.companyName,
        domain: account.website || '',
        location: account.location,
        industry: account.industry,
      });

      commitState((prev) => {
        const nextAccounts = prev.accounts.map((a) => {
          if (a.id !== account.id) return a;
          const incomingVerified = res.verifiedFacts.map((f) => ({
            id: f.id,
            label: f.sourceTitle || 'Web Grounded Fact',
            detail: f.claim,
            status: 'verified' as const,
            confidence: 88,
            sourceTitle: f.sourceTitle,
            sourceUrl: sanitizeCommandUrl(f.sourceUrl),
            updatedAt: f.verifiedAt,
          }));
          const incomingInferred = res.inferredInsights.map((i) => ({
            id: i.id,
            label: 'Strategic Hypothesis',
            detail: `${i.insight}${i.rationale ? ` (${i.rationale})` : ''}`,
            status: 'inferred' as const,
            confidence: 65,
            updatedAt: res.lastResearchedAt,
          }));
          const incomingUnknown = res.unknownInfo.map((u, idx) => ({
            id: `unk-${Date.now().toString(36)}-${idx}`,
            label: 'Requires Verification',
            detail: u,
            status: 'unknown' as const,
            confidence: 0,
            updatedAt: res.lastResearchedAt,
          }));

          const mergedItems = res.aiConfigured
            ? [...incomingVerified, ...a.research.items, ...incomingInferred, ...incomingUnknown].slice(0, 18)
            : a.research.items;

          return {
            ...a,
            research: {
              ...a.research,
              overview: res.summary || a.research.overview,
              recommendedAngle: res.recommendedEntryAngle || a.research.recommendedAngle,
              items: mergedItems,
              confidenceScore: res.confidenceScore ?? a.research.confidenceScore,
              lastResearchedAt: res.lastResearchedAt,
              researchMode: res.aiConfigured ? ('grounded_web' as const) : a.research.researchMode,
            },
          };
        });
        return {
          ...prev,
          accounts: nextAccounts,
          auditTrail: [
            makeAudit(
              prev,
              'research',
              res.aiConfigured ? 'Live grounded research completed' : 'Research verification checked',
              `${account.companyName}: ${res.aiConfigured ? `${res.verifiedFacts.length} verified facts, ${res.sources.length} web sources` : 'Server GEMINI_API_KEY not configured; preserved verified workspace facts'}`,
            ),
            ...prev.auditTrail,
          ],
        };
      });

      if (res.aiConfigured) {
        notify(`Live web research updated for ${account.companyName} (${res.verifiedFacts.length} verified facts).`, 'success');
      } else {
        notify(res.message || 'Live web research requires a server GEMINI_API_KEY; verified facts preserved.', 'info');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Research check unavailable in local mode.', 'warning');
    } finally {
      setResearchingAccountId(null);
    }
  };

  const handleAddAccount = (input: {
    companyName: string;
    industry: string;
    segment: string;
    location: string;
    website: string;
  }) => {
    const newId = `acct-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    commitState((prev) => {
      const acct: TargetAccount = {
        id: newId,
        companyName: input.companyName,
        industry: input.industry,
        segment: input.segment,
        location: input.location,
        website: sanitizeCommandUrl(input.website),
        priority: 'high',
        accountScore: 72,
        offerFitScore: 76,
        intentScore: 68,
        owner: prev.operatorName,
        status: 'pursuing',
        lastTouchDate: now.slice(0, 10),
        nextFollowUpDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
        tags: [input.segment],
        research: {
          overview: `${input.companyName} (${input.location}) added to target account radar. Run live research or add verified workspace facts before initiating outreach.`,
          industryAndPosition: `${input.industry} · ${input.segment}`,
          businessModel: 'Unverified — confirm during discovery or live research.',
          productsAndServices: [],
          customerSegments: [input.segment],
          painPoints: ['Delivery reliability and compliance traceability'],
          growthOpportunities: ['New vendor onboarding slot'],
          competitiveLandscape: 'Unknown — verify incumbent vendors.',
          recentTriggers: [],
          buyingSignals: [],
          offerFitSummary: `Strong preliminary alignment with ${prev.businessName} core offering.`,
          likelyObjections: ['Incumbent vendor inertia'],
          recommendedAngle: 'Lead with verifiable landed-cost transparency and QA compliance.',
          items: [
            {
              id: `unk-${Date.now().toString(36)}`,
              label: 'Decision-maker contacts & procurement cycle',
              detail: 'Not yet verified. Do not assume email addresses or private phone numbers.',
              status: 'unknown',
              confidence: 0,
              updatedAt: now,
            },
          ],
          confidenceScore: 45,
          lastResearchedAt: now,
          refreshCadenceDays: 14,
          researchMode: 'operator_verified',
        },
      };
      return {
        ...prev,
        accounts: [acct, ...prev.accounts],
        auditTrail: [makeAudit(prev, 'research', 'Added target account', input.companyName), ...prev.auditTrail],
      };
    });
    setSelectedAccountId(newId);
    notify(`Added ${input.companyName} to target research radar.`, 'success');
  };

  const handleAddResearchItem = (
    accountId: string,
    input: { label: string; detail: string; status: EpistemicStatus; sourceTitle: string; sourceUrl: string },
  ) => {
    const now = new Date().toISOString();
    commitState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => {
        if (a.id !== accountId) return a;
        const safeUrl = sanitizeCommandUrl(input.sourceUrl);
        return {
          ...a,
          research: {
            ...a.research,
            lastResearchedAt: now,
            items: [
              {
                id: `ri-${Date.now().toString(36)}`,
                label: input.label,
                detail: input.detail,
                status: input.status,
                confidence: input.status === 'verified' ? 95 : input.status === 'inferred' ? 65 : 0,
                sourceTitle: input.sourceTitle || (input.status === 'verified' ? prev.operatorName : 'Operator note'),
                sourceUrl: safeUrl,
                updatedAt: now,
              },
              ...a.research.items,
            ],
          },
        };
      }),
      auditTrail: [
        makeAudit(prev, 'research', `Logged ${input.status} research entry`, input.label),
        ...prev.auditTrail,
      ],
    }));
    notify('Research entry recorded.', 'success');
  };

  const handleVerifyResearchItem = (accountId: string, itemId: string) => {
    const now = new Date().toISOString();
    commitState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => {
        if (a.id !== accountId) return a;
        return {
          ...a,
          research: {
            ...a.research,
            confidenceScore: Math.min(96, a.research.confidenceScore + 3),
            items: a.research.items.map((item) =>
              item.id === itemId
                ? { ...item, status: 'verified' as const, confidence: 95, verifiedBy: prev.operatorName, updatedAt: now }
                : item,
            ),
          },
        };
      }),
      auditTrail: [makeAudit(prev, 'research', 'Verified research claim', itemId), ...prev.auditTrail],
    }));
    notify('Research item promoted to Verified Fact.', 'success');
  };

  const handleAddContact = (input: {
    accountId: string;
    fullName: string;
    roleTitle: string;
    seniority: BuyingCommitteeContact['seniority'];
    buyingRole: BuyingRole;
    influence: BuyingCommitteeContact['influence'];
    recommendedChannel: OutreachChannel;
    whereToFind: string;
    recommendedEntryPoint: string;
    firstMessageAngle: string;
  }) => {
    const now = new Date().toISOString();
    commitState((prev) => {
      const contact: BuyingCommitteeContact = {
        id: `cnt-${Date.now().toString(36)}`,
        accountId: input.accountId,
        fullName: input.fullName,
        roleTitle: input.roleTitle,
        seniority: input.seniority,
        buyingRole: input.buyingRole,
        influence: input.influence,
        relevanceToOffer: `Key ${input.buyingRole.replace('_', ' ')} for target deal evaluation.`,
        likelyResponsibilities: input.roleTitle,
        backgroundSummary: 'Added by operator; verify public profile before outreach.',
        publicPresence: input.whereToFind,
        recentActivity: 'No verified recent public activity logged.',
        likelyPriorities: ['Schedule certainty and compliance reliability'],
        likelyObjections: ['Switching friction'],
        whereToFind: input.whereToFind,
        recommendedEntryPoint: input.recommendedEntryPoint,
        recommendedChannel: input.recommendedChannel,
        recommendedTiming: 'Tue–Thu 10:00–12:00 IST',
        firstMessageAngle: input.firstMessageAngle,
        followUpCadence: 'Day 1 → Day 4 → Day 9',
        relationshipStatus: 'not_contacted',
        emailStatus: 'unknown',
        phoneStatus: 'unknown',
        confidenceScore: 70,
        lastResearchedAt: now,
        nextBestAction: input.recommendedEntryPoint,
        engagementHistory: [],
        researchItems: [],
      };
      const nextContacts = [contact, ...prev.contacts];
      const nextAccounts = prev.accounts.map((a) =>
        a.id === input.accountId
          ? {
              ...a,
              accountScore: scoreTargetAccount(
                a,
                nextContacts,
                prev.deals,
                prev.signals.filter((s) => s.accountId === a.id && s.status === 'new').length,
              ),
            }
          : a,
      );
      return {
        ...prev,
        contacts: nextContacts,
        accounts: nextAccounts,
        auditTrail: [
          makeAudit(prev, 'research', 'Added buying-committee contact', `${input.fullName} (${input.roleTitle})`),
          ...prev.auditTrail,
        ],
      };
    });
    notify(`Added ${input.fullName} to buying committee.`, 'success');
  };

  const handleRefineWithAi = async (
    pkg: GeneratedOutreachPackage,
  ): Promise<Partial<GeneratedOutreachPackage> | null> => {
    const acct = state.accounts.find((a) => a.id === pkg.accountId);
    const contact = state.contacts.find((c) => c.id === pkg.contactId);
    if (!acct || !contact) return null;
    setRefiningAi(true);
    try {
      const res = await api.commandCenterGenerateOutreach({
        companyName: acct.companyName,
        contactName: contact.fullName,
        contactRole: contact.roleTitle,
        tone: pkg.tone,
        channel: pkg.channel,
        verifiedFacts: acct.research.items.filter((i) => i.status === 'verified').map((i) => i.detail),
        offerSummary: pkg.valueProposition,
      });
      if (!res.aiConfigured) {
        notify(res.message || 'Server AI key not set; deterministic tailored package active.', 'info');
        return null;
      }
      notify('Outreach copy refined using verified account context.', 'success');
      return {
        openingAngle: res.openingAngle || pkg.openingAngle,
        primaryMessage: res.primaryMessage || pkg.primaryMessage,
        followUpMessage: res.followUpMessage || pkg.followUpMessage,
        callToAction: res.cta || pkg.callToAction,
        sourceMode: 'gemini',
      };
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI refinement unavailable.', 'warning');
      return null;
    } finally {
      setRefiningAi(false);
    }
  };

  const handleScheduleStep = (input: {
    accountId: string;
    contactId: string;
    scheduledDate: string;
    channel: OutreachChannel;
    objective: string;
    angle: string;
    messagePreview: string;
    overrideSameDayGuard: boolean;
  }) => {
    const acct = state.accounts.find((a) => a.id === input.accountId);
    const contact = state.contacts.find((c) => c.id === input.contactId);
    if (!acct || !contact) return;
    commitState((prev) => ({
      ...prev,
      sequences: [
        {
          id: `seq-${Date.now().toString(36)}`,
          accountId: acct.id,
          contactId: contact.id,
          contactName: contact.fullName,
          companyName: acct.companyName,
          dayOffset: 0,
          scheduledDate: input.scheduledDate,
          channel: input.channel,
          objective: input.objective,
          angle: input.angle,
          status: 'draft',
          overrideSameDayGuard: input.overrideSameDayGuard,
          messagePreview: input.messagePreview,
        },
        ...prev.sequences,
      ],
      auditTrail: [
        makeAudit(
          prev,
          'outreach',
          'Scheduled outreach step',
          `${contact.fullName} (${acct.companyName}) on ${input.scheduledDate} via ${input.channel}`,
        ),
        ...prev.auditTrail,
      ],
    }));
    notify(`Scheduled ${input.channel} touch for ${contact.fullName}.`, 'success');
  };

  const handleApproveAndLogOutreach = (input: {
    accountId: string;
    contactId: string;
    channel: OutreachChannel;
    tone: OutreachTone;
    summary: string;
    overrideConflict: boolean;
  }) => {
    const acct = state.accounts.find((a) => a.id === input.accountId);
    const contact = state.contacts.find((c) => c.id === input.contactId);
    if (!acct || !contact) return;

    if (isServerBacked) {
      api
        .commandCenterApproveOutreach({
          confirmed: true,
          accountId: acct.id,
          accountName: acct.companyName,
          contactName: contact.fullName,
          channel: input.channel,
          tone: input.tone,
          actor: state.operatorName,
          summary: input.summary,
          overrideConflict: input.overrideConflict,
        })
        .catch(() => {
          /* local audit still records confirmation */
        });
    }

    const today = new Date().toISOString().slice(0, 10);
    commitState((prev) => ({
      ...prev,
      weeklyPlan: {
        ...prev.weeklyPlan,
        outreachActual: prev.weeklyPlan.outreachActual + 1,
      },
      contacts: prev.contacts.map((c) =>
        c.id === contact.id
          ? {
              ...c,
              relationshipStatus: c.relationshipStatus === 'not_contacted' ? 'contacted' : c.relationshipStatus,
              engagementHistory: [
                {
                  id: `eng-${Date.now().toString(36)}`,
                  date: today,
                  channel: input.channel,
                  direction: 'outbound',
                  outcome: 'sent',
                  summary: input.summary,
                  approvedBy: prev.operatorName,
                },
                ...c.engagementHistory,
              ],
            }
          : c,
      ),
      funnel: {
        ...prev.funnel,
        outreachSent: prev.funnel.outreachSent + 1,
        channelPerformance: prev.funnel.channelPerformance.map((ch) =>
          ch.channel === input.channel ? { ...ch, sent: ch.sent + 1 } : ch,
        ),
      },
      auditTrail: [
        makeAudit(prev, 'outreach', 'Human-approved outbound touch', input.summary),
        ...prev.auditTrail,
      ],
    }));
    notify(`Approved & logged ${input.channel} touch to ${contact.fullName}.`, 'success');
  };

  const handleAcceptRecommendation = (recId: string) => {
    commitState((prev) => {
      const rec = prev.recommendations.find((r) => r.id === recId);
      if (!rec) return prev;
      const patch = rec.suggestedPatch;
      const nextWeekly = patch?.weeklyOutreachDelta
        ? { ...prev.weeklyPlan, outreachTarget: prev.weeklyPlan.outreachTarget + patch.weeklyOutreachDelta }
        : prev.weeklyPlan;
      const nextAccounts = patch?.boostAccountId
        ? prev.accounts.map((a) =>
            a.id === patch.boostAccountId ? { ...a, priority: 'critical' as const, status: 'escalate' as const } : a,
          )
        : prev.accounts;
      const nextDailyActions = patch?.addDailyActionTitle
        ? [
            {
              id: `act-rec-${Date.now().toString(36)}`,
              title: patch.addDailyActionTitle,
              whyItMatters: rec.reason,
              expectedOutcome: rec.expectedImpact,
              timeBlock: 'Adaptive Priority',
              category: 'strategy' as const,
              priority: 1 as const,
              owner: prev.operatorName,
              dueDate: new Date().toISOString().slice(0, 10),
              completed: false,
            },
            ...prev.dailyPlan.actions,
          ]
        : prev.dailyPlan.actions;

      return {
        ...prev,
        weeklyPlan: nextWeekly,
        accounts: nextAccounts,
        dailyPlan: { ...prev.dailyPlan, actions: nextDailyActions },
        recommendations: prev.recommendations.map((r) =>
          r.id === recId ? { ...r, status: 'accepted', decidedAt: new Date().toISOString() } : r,
        ),
        auditTrail: [
          makeAudit(prev, 'recommendation', 'Accepted adaptive recommendation', rec.title),
          ...prev.auditTrail,
        ],
      };
    });
    notify('Recommendation accepted and applied to live plan.', 'success');
  };

  const handleRejectRecommendation = (recId: string) => {
    commitState((prev) => {
      const rec = prev.recommendations.find((r) => r.id === recId);
      return {
        ...prev,
        recommendations: prev.recommendations.map((r) =>
          r.id === recId ? { ...r, status: 'rejected', decidedAt: new Date().toISOString() } : r,
        ),
        auditTrail: [
          makeAudit(prev, 'recommendation', 'Rejected recommendation', rec?.title || recId),
          ...prev.auditTrail,
        ],
      };
    });
    notify('Recommendation dismissed and recorded in audit trail.', 'info');
  };

  const handleActionSignal = (signalId: string, mode: 'outreach' | 'boost' | 'task' | 'dismiss') => {
    const sig = state.signals.find((s) => s.id === signalId);
    if (!sig) return;

    if (mode === 'outreach') {
      if (sig.accountId) setSelectedAccountId(sig.accountId);
      if (sig.contactId) setSelectedContactId(sig.contactId);
      commitState((prev) => ({
        ...prev,
        signals: prev.signals.map((s) => (s.id === signalId ? { ...s, status: 'actioned' } : s)),
        auditTrail: [makeAudit(prev, 'outreach', 'Drafted response to signal', `${sig.companyName}: ${sig.title}`), ...prev.auditTrail],
      }));
      onChangeSection('outreach');
      return;
    }

    commitState((prev) => {
      const nextSignals = prev.signals.map((s) =>
        s.id === signalId ? { ...s, status: mode === 'dismiss' ? ('dismissed' as const) : ('actioned' as const) } : s,
      );
      const nextAccounts =
        mode === 'boost' && sig.accountId
          ? prev.accounts.map((a) =>
              a.id === sig.accountId
                ? { ...a, priority: 'critical' as const, accountScore: Math.min(99, a.accountScore + 4) }
                : a,
            )
          : prev.accounts;
      const nextActions =
        mode === 'task'
          ? [
              {
                id: `act-sig-${Date.now().toString(36)}`,
                title: `Respond to signal (${sig.companyName}): ${sig.recommendedAction}`,
                whyItMatters: sig.whyItMatters,
                expectedOutcome: sig.offerRelevance,
                timeBlock: 'Signal Response',
                category: 'outreach' as const,
                priority: 1 as const,
                owner: prev.operatorName,
                dueDate: new Date().toISOString().slice(0, 10),
                completed: false,
              },
              ...prev.dailyPlan.actions,
            ]
          : prev.dailyPlan.actions;

      return {
        ...prev,
        signals: nextSignals,
        accounts: nextAccounts,
        dailyPlan: { ...prev.dailyPlan, actions: nextActions },
        auditTrail: [
          makeAudit(prev, 'plan', `Signal ${mode}`, `${sig.companyName}: ${sig.title}`),
          ...prev.auditTrail,
        ],
      };
    });
    notify(`Signal ${mode === 'dismiss' ? 'dismissed' : 'actioned'}.`, 'success');
  };

  const handleApplyReviewAdjustment = (cadence: 'daily' | 'weekly' | 'monthly') => {
    commitState((prev) => {
      const gap = computePipelineGapAndRecovery(prev.monthlyPlan, prev.weeklyPlan, prev.deals);
      return {
        ...prev,
        weeklyPlan: {
          ...prev.weeklyPlan,
          salesTargetInr: gap.revisedWeeklyRevenueTargetInr,
        },
        auditTrail: [
          makeAudit(
            prev,
            'review',
            `Applied ${cadence} review adjustment`,
            `Updated weekly pace to ${formatInrCompact(gap.revisedWeeklyRevenueTargetInr)}`,
          ),
          ...prev.auditTrail,
        ],
      };
    });
    notify(`Applied ${cadence} review adjustment to active plan.`, 'success');
  };

  const handleAddMemory = (input: {
    category: MemoryCategory;
    title: string;
    content: string;
    tags: string[];
    addExtractedToToday: boolean;
  }) => {
    const extracted = input.category === 'meeting_note' ? extractPostMeetingActions(input.content) : [];
    const now = new Date().toISOString();
    commitState((prev) => {
      const addedActions: DailyActionItem[] =
        input.addExtractedToToday && extracted.length > 0
          ? extracted.map((line, idx) => ({
              id: `act-mtg-${Date.now().toString(36)}-${idx}`,
              title: line,
              whyItMatters: `Extracted from meeting note: ${input.title}`,
              expectedOutcome: 'Maintains post-meeting execution momentum.',
              timeBlock: 'Post-Meeting',
              category: 'followup',
              priority: 2,
              owner: prev.operatorName,
              dueDate: now.slice(0, 10),
              completed: false,
            }))
          : [];

      return {
        ...prev,
        memory: [
          {
            id: `mem-${Date.now().toString(36)}`,
            category: input.category,
            title: input.title,
            content: input.content,
            tags: input.tags,
            verified: true,
            owner: prev.operatorName,
            updatedAt: now,
            extractedActions: extracted,
          },
          ...prev.memory,
        ],
        dailyPlan: {
          ...prev.dailyPlan,
          actions: [...addedActions, ...prev.dailyPlan.actions],
        },
        auditTrail: [
          makeAudit(
            prev,
            'memory',
            'Saved business memory',
            `${input.title}${addedActions.length ? ` (+${addedActions.length} extracted actions)` : ''}`,
          ),
          ...prev.auditTrail,
        ],
      };
    });
    notify(
      extracted.length && input.addExtractedToToday
        ? `Saved note & added ${extracted.length} extracted action(s) to Today’s Plan.`
        : 'Saved entry to persistent business memory.',
      'success',
    );
  };

  const handleToggleMemoryVerified = (memId: string) => {
    commitState((prev) => ({
      ...prev,
      memory: prev.memory.map((m) => (m.id === memId ? { ...m, verified: !m.verified } : m)),
    }));
  };

  const handleDeleteMemory = (memId: string) => {
    commitState((prev) => ({
      ...prev,
      memory: prev.memory.filter((m) => m.id !== memId),
      auditTrail: [makeAudit(prev, 'memory', 'Deleted memory entry', memId), ...prev.auditTrail],
    }));
    notify('Memory entry removed.', 'info');
  };

  const handleChangeRole = (role: CollaborationRole) => {
    commitState((prev) => ({
      ...prev,
      activeRole: role,
      auditTrail: [makeAudit(prev, 'plan', 'Switched workspace role', `Active role set to ${role}`), ...prev.auditTrail],
    }));
  };

  const handleToggleOutboundGuard = () => {
    commitState((prev) => ({
      ...prev,
      requireOutboundApproval: !prev.requireOutboundApproval,
      auditTrail: [
        makeAudit(
          prev,
          'outreach',
          'Updated outbound approval guardrail',
          `Require approval: ${!prev.requireOutboundApproval}`,
        ),
        ...prev.auditTrail,
      ],
    }));
  };

  const handleResetWorkspaceData = () => {
    clearLocalFluxCommandState();
    const fresh = createInitialFluxCommandState();
    setState(fresh);
    setSelectedAccountId(fresh.accounts[0]?.id ?? '');
    notify('Flux Business Command Center reset to clean baseline.', 'info');
  };

  const handleNavigateTab = (
    tab: 'plans' | 'sales' | 'research' | 'outreach' | 'reviews',
    contextAccountId?: string,
  ) => {
    if (contextAccountId) setSelectedAccountId(contextAccountId);
    onChangeSection(tab);
  };

  const handleOpenOutreach = (accountId: string, contactId?: string) => {
    setSelectedAccountId(accountId);
    setSelectedContactId(contactId);
    onChangeSection('outreach');
  };

  const handleCommitMeetingActions = (input: {
    meetingTitle: string;
    companyName: string;
    summary: string;
    actions: Array<{
      title: string;
      whyItMatters: string;
      expectedOutcome: string;
      timeBlock: string;
      category: DailyActionItem['category'];
    }>;
  }) => {
    commitState((prev) => {
      const today = new Date().toISOString().slice(0, 10);
      const newActions: DailyActionItem[] = input.actions.map((a, idx) => ({
        id: `mtg-act-${Date.now().toString(36)}-${idx}`,
        title: a.title,
        whyItMatters: a.whyItMatters,
        expectedOutcome: a.expectedOutcome,
        timeBlock: a.timeBlock,
        category: a.category,
        priority: 1,
        owner: prev.operatorName,
        dueDate: today,
        completed: false,
      }));
      return {
        ...prev,
        dailyPlan: {
          ...prev.dailyPlan,
          actions: [...newActions, ...prev.dailyPlan.actions],
        },
        memory: [
          {
            id: `mem-mtg-${Date.now().toString(36)}`,
            category: 'meeting_note',
            title: `${input.meetingTitle} (${input.companyName})`,
            content: input.summary,
            tags: ['meeting', 'ai-extracted', input.companyName.toLowerCase()],
            verified: true,
            owner: prev.operatorName,
            updatedAt: new Date().toISOString(),
            extractedActions: input.actions.map((a) => a.title),
          },
          ...prev.memory,
        ],
        auditTrail: [
          makeAudit(
            prev,
            'memory',
            'Approved AI meeting actions',
            `${input.meetingTitle}: committed ${newActions.length} action(s) to Today’s Plan`,
          ),
          ...prev.auditTrail,
        ],
      };
    });
  };

  if (activeSection === 'overview') {
    return (
      <CommandOverviewPanel
        state={state}
        onToggleDailyAction={handleToggleDailyAction}
        onAddDailyAction={handleAddDailyAction}
        onNavigateTab={handleNavigateTab}
        onAcceptRecommendation={handleAcceptRecommendation}
        onActionSignal={(id, mode) => handleActionSignal(id, mode)}
      />
    );
  }

  if (activeSection === 'bi') {
    return (
      <ExecutiveBiSuite
        commandState={state}
        compactHeader
        onNavigate={(target) => {
          if (target === 'sales' || target === 'plans' || target === 'outreach') {
            onChangeSection(target);
          } else {
            onChangeSection('sales');
          }
        }}
        notify={notify}
      />
    );
  }

  if (activeSection === 'meetings') {
    return (
      <MeetingsIntelligencePanel
        state={state}
        onCommitMeetingActions={handleCommitMeetingActions}
        notify={notify}
      />
    );
  }

  if (activeSection === 'plans') {
    return (
      <PlanningCascadePanel
        state={state}
        onApplyCascadeTargets={handleApplyCascadeTargets}
        onToggleWeeklyChecklist={handleToggleWeeklyChecklist}
        onToggleDailyAction={handleToggleDailyAction}
        onUpdateReflection={handleUpdateReflection}
        onToggleMonthlyMilestone={handleToggleMonthlyMilestone}
      />
    );
  }

  if (activeSection === 'sales') {
    return (
      <SalesPlannerPanel
        state={state}
        onUpdateDealStage={handleUpdateDealStage}
        onAddDeal={handleAddDeal}
        onApplyRecoveryPlan={handleApplyRecoveryPlan}
      />
    );
  }

  if (activeSection === 'research') {
    return (
      <ResearchIntelligencePanel
        state={state}
        selectedAccountId={selectedAccountId}
        onSelectAccount={setSelectedAccountId}
        researchingAccountId={researchingAccountId}
        onRunLiveResearch={handleRunLiveResearch}
        onAddAccount={handleAddAccount}
        onAddResearchItem={handleAddResearchItem}
        onVerifyResearchItem={handleVerifyResearchItem}
        onAddContact={handleAddContact}
        onOpenOutreach={handleOpenOutreach}
      />
    );
  }

  if (activeSection === 'outreach') {
    return (
      <OutreachStudioPanel
        state={state}
        initialAccountId={selectedAccountId}
        initialContactId={selectedContactId}
        refiningAi={refiningAi}
        onRefineWithAi={handleRefineWithAi}
        onScheduleStep={handleScheduleStep}
        onApproveAndLogOutreach={handleApproveAndLogOutreach}
      />
    );
  }

  return (
    <ReviewsAndMemoryPanel
      state={state}
      onAcceptRecommendation={handleAcceptRecommendation}
      onRejectRecommendation={handleRejectRecommendation}
      onActionSignal={handleActionSignal}
      onApplyReviewAdjustment={handleApplyReviewAdjustment}
      onAddMemory={handleAddMemory}
      onToggleMemoryVerified={handleToggleMemoryVerified}
      onDeleteMemory={handleDeleteMemory}
      onChangeRole={handleChangeRole}
      onToggleOutboundGuard={handleToggleOutboundGuard}
      onResetWorkspaceData={handleResetWorkspaceData}
    />
  );
};
