export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type EpistemicStatus = 'verified' | 'inferred' | 'unknown';

export type PlanningHorizon = 'annual' | 'quarterly' | 'monthly' | 'weekly' | 'daily';

export type DealStage = 'discovery' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';

export type BuyingRole =
  | 'economic_buyer'
  | 'technical_evaluator'
  | 'operational_owner'
  | 'champion'
  | 'influencer'
  | 'gatekeeper'
  | 'end_user'
  | 'potential_blocker';

export type OutreachChannel =
  | 'Email'
  | 'LinkedIn'
  | 'Phone'
  | 'In-Person / Event'
  | 'Referral'
  | 'Community';

export type OutreachTone =
  | 'direct'
  | 'consultative'
  | 'premium'
  | 'friendly'
  | 'bold'
  | 'formal';

export type CollaborationRole = 'Owner' | 'Sales Lead' | 'Account Strategist' | 'Operations Analyst';

export type SignalCategory =
  | 'company_announcement'
  | 'leadership_change'
  | 'hiring_activity'
  | 'funding_expansion'
  | 'product_launch'
  | 'market_change'
  | 'competitor_movement'
  | 'prospect_engagement'
  | 'email_reply'
  | 'linkedin_engagement'
  | 'meeting_request'
  | 'deal_stage_change'
  | 'missed_followup'
  | 'buying_window';

export type MemoryCategory =
  | 'business_profile'
  | 'offer_pricing'
  | 'icp'
  | 'target_market'
  | 'meeting_note'
  | 'winning_message'
  | 'objection'
  | 'playbook'
  | 'competitive_insight'
  | 'strategic_decision'
  | 'lesson_learned';

export interface ResearchItem {
  id: string;
  label: string;
  detail: string;
  status: EpistemicStatus;
  confidence: number; // 0-100
  sourceTitle?: string;
  sourceUrl?: string | null;
  verifiedBy?: string;
  updatedAt: string;
}

export interface CompanyResearchBrief {
  overview: string;
  industryAndPosition: string;
  businessModel: string;
  productsAndServices: string[];
  customerSegments: string[];
  painPoints: string[];
  growthOpportunities: string[];
  competitiveLandscape: string;
  recentTriggers: string[];
  buyingSignals: string[];
  offerFitSummary: string;
  likelyObjections: string[];
  recommendedAngle: string;
  items: ResearchItem[];
  confidenceScore: number;
  lastResearchedAt: string;
  refreshCadenceDays: number;
  researchMode: 'grounded_web' | 'operator_verified' | 'workspace_seed';
}

export interface EngagementRecord {
  id: string;
  date: string;
  channel: OutreachChannel;
  direction: 'outbound' | 'inbound' | 'meeting';
  outcome: 'sent' | 'replied' | 'positive_reply' | 'meeting_booked' | 'meeting_completed' | 'no_reply' | 'objection';
  summary: string;
  approvedBy?: string;
}

export interface BuyingCommitteeContact {
  id: string;
  accountId: string;
  fullName: string;
  roleTitle: string;
  seniority: 'C-Suite' | 'VP / Director' | 'Head / Manager' | 'Specialist / Ops';
  buyingRole: BuyingRole;
  influence: 'high' | 'medium' | 'low';
  relevanceToOffer: string;
  likelyResponsibilities: string;
  backgroundSummary: string;
  publicPresence: string;
  recentActivity: string;
  likelyPriorities: string[];
  likelyObjections: string[];
  whereToFind: string;
  recommendedEntryPoint: string;
  recommendedChannel: OutreachChannel;
  recommendedTiming: string;
  firstMessageAngle: string;
  followUpCadence: string;
  relationshipStatus: 'not_contacted' | 'researching' | 'outreach_planned' | 'contacted' | 'engaged' | 'meeting_set' | 'champion' | 'paused';
  emailStatus: 'verified' | 'unknown';
  email?: string;
  phoneStatus: 'verified' | 'unknown';
  phone?: string;
  linkedinUrl?: string | null;
  confidenceScore: number;
  lastResearchedAt: string;
  nextBestAction: string;
  engagementHistory: EngagementRecord[];
  researchItems: ResearchItem[];
}

export interface TargetAccount {
  id: string;
  companyName: string;
  industry: string;
  segment: string;
  location: string;
  website?: string | null;
  priority: 'critical' | 'high' | 'medium' | 'watch';
  accountScore: number; // 0-100
  offerFitScore: number; // 0-100
  intentScore: number; // 0-100
  owner: string;
  status: 'active' | 'pursuing' | 'escalate' | 'paused' | 'won' | 'disqualified';
  lastTouchDate: string;
  nextFollowUpDate: string;
  tags: string[];
  research: CompanyResearchBrief;
}

export interface SalesDeal {
  id: string;
  accountId: string;
  companyName: string;
  title: string;
  segment: string;
  stage: DealStage;
  valueInr: number;
  probability: number; // 0-100
  owner: string;
  expectedCloseDate: string;
  lastActivityDate: string;
  nextStep: string;
  riskFlag?: string;
  lossReason?: string;
  momentum: 'accelerating' | 'steady' | 'stalling' | 'at_risk';
}

export interface AnnualPlan {
  year: string;
  vision: string;
  positioning: string;
  revenueTargetInr: number;
  keyMarkets: string[];
  coreOffers: string[];
  growthBets: string[];
  keyResults: Array<{ id: string; label: string; target: string; progress: number }>;
  risksAndDependencies: string[];
}

export interface QuarterlyPlan {
  quarterLabel: string;
  objective: string;
  revenueTargetInr: number;
  pipelineTargetInr: number;
  prioritySegments: string[];
  keyInitiatives: Array<{ id: string; title: string; owner: string; status: 'on_track' | 'at_risk' | 'completed'; progress: number }>;
  resourceNeeds: string[];
  risksAndAssumptions: string[];
  reviewCadence: string;
}

export interface MonthlyPlan {
  monthLabel: string;
  objective: string;
  revenueTargetInr: number;
  revenueActualInr: number;
  salesTargetInr: number;
  pipelineCoverageMultiple: number;
  leadsTarget: number;
  leadsActual: number;
  meetingsTarget: number;
  meetingsActual: number;
  proposalsTarget: number;
  proposalsActual: number;
  dealsWonTarget: number;
  dealsWonActual: number;
  avgDealSizeInr: number;
  outreachToReplyRate: number; // e.g. 0.18
  replyToMeetingRate: number; // e.g. 0.42
  meetingToProposalRate: number; // e.g. 0.55
  proposalToWinRate: number; // e.g. 0.35
  keyAccounts: string[];
  campaigns: string[];
  weeklyMilestones: Array<{ week: number; title: string; targetInr: number; actualInr: number; completed: boolean }>;
  leadingIndicators: string[];
  laggingIndicators: string[];
  risksAndContingencies: string[];
}

export interface WeeklyPlan {
  weekLabel: string;
  weekIndexInMonth: number; // 1..4
  objective: string;
  salesTargetInr: number;
  salesActualInr: number;
  outreachTarget: number;
  outreachActual: number;
  followUpsTarget: number;
  followUpsCompleted: number;
  meetingsTarget: number;
  meetingsCompleted: number;
  priorityAccounts: string[];
  collateralNeeded: string[];
  keyDecisions: string[];
  successCriteria: string[];
  reviewChecklist: Array<{ id: string; label: string; done: boolean }>;
}

export interface DailyActionItem {
  id: string;
  title: string;
  whyItMatters: string;
  expectedOutcome: string;
  timeBlock: string;
  category: 'outreach' | 'followup' | 'meeting' | 'proposal' | 'decision' | 'risk' | 'strategy';
  priority: 1 | 2 | 3;
  owner: string;
  dueDate: string;
  completed: boolean;
  accountId?: string;
  contactId?: string;
}

export interface MeetingPrepBrief {
  id: string;
  accountId: string;
  companyName: string;
  contactName: string;
  timeLabel: string;
  objective: string;
  agenda: string[];
  keyQuestions: string[];
  likelyObjections: string[];
  proofPoints: string[];
}

export interface DailyPlan {
  dateLabel: string;
  topThreePriorities: string[];
  actions: DailyActionItem[];
  meetingsToPrepare: MeetingPrepBrief[];
  decisionsToMake: string[];
  risksToResolve: string[];
  reflectionPrompts: Array<{ id: string; prompt: string; answer: string }>;
}

export interface OutreachSequenceStep {
  id: string;
  accountId: string;
  contactId: string;
  contactName: string;
  companyName: string;
  dayOffset: number;
  scheduledDate: string; // YYYY-MM-DD
  channel: OutreachChannel;
  objective: string;
  angle: string;
  status: 'draft' | 'approved' | 'sent' | 'replied' | 'paused';
  overrideSameDayGuard?: boolean;
  messagePreview: string;
}

export interface GeneratedOutreachPackage {
  accountId: string;
  contactId: string;
  tone: OutreachTone;
  channel: OutreachChannel;
  objective: string;
  contextSummary: string;
  openingAngle: string;
  painPoint: string;
  valueProposition: string;
  proofPoint: string;
  callToAction: string;
  primaryMessage: string;
  followUpMessage: string;
  variations: Array<{ label: string; body: string }>;
  objectionResponses: Array<{ objection: string; response: string }>;
  meetingRequestMessage: string;
  postMeetingFollowUp: string;
  proposalOutline: string[];
  generatedAt: string;
  sourceMode: 'gemini' | 'grounded_template';
}

export interface BusinessSignal {
  id: string;
  accountId?: string;
  contactId?: string;
  companyName: string;
  category: SignalCategory;
  title: string;
  detectedAt: string;
  urgency: 'high' | 'medium' | 'low';
  relevanceScore: number; // 0-100
  whyItMatters: string;
  offerRelevance: string;
  recommendedAction: string;
  draftResponse: string;
  status: 'new' | 'actioned' | 'dismissed';
  epistemicStatus: EpistemicStatus;
  sourceLabel: string;
}

export interface AdaptiveRecommendation {
  id: string;
  title: string;
  category: 'account_priority' | 'contact_next' | 'channel_shift' | 'target_adjustment' | 'bottleneck' | 'messaging' | 'recovery';
  recommendation: string;
  reason: string;
  supportingEvidence: string[];
  expectedImpact: string;
  confidence: ConfidenceLevel;
  confidenceScore: number;
  actionRequired: string;
  status: 'pending' | 'accepted' | 'rejected';
  accountId?: string;
  suggestedPatch?: {
    weeklyOutreachDelta?: number;
    boostAccountId?: string;
    pauseAccountId?: string;
    addDailyActionTitle?: string;
  };
  decidedAt?: string;
  decisionNote?: string;
}

export interface BusinessMemoryItem {
  id: string;
  category: MemoryCategory;
  title: string;
  content: string;
  tags: string[];
  verified: boolean;
  owner: string;
  updatedAt: string;
  extractedActions?: string[];
}

export interface TeamMember {
  id: string;
  name: string;
  role: CollaborationRole;
  canApproveOutbound: boolean;
  canEditPlans: boolean;
}

export interface CommandAuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: CollaborationRole;
  category: 'plan' | 'research' | 'outreach' | 'recommendation' | 'deal' | 'memory' | 'review';
  action: string;
  detail: string;
}

export interface FunnelMetrics {
  outreachSent: number;
  repliesReceived: number;
  positiveReplies: number;
  meetingsBooked: number;
  meetingsCompleted: number;
  proposalsSent: number;
  dealsAdvanced: number;
  dealsWon: number;
  dealsLost: number;
  channelPerformance: Array<{
    channel: OutreachChannel;
    sent: number;
    replies: number;
    meetings: number;
  }>;
  segmentPerformance: Array<{
    segment: string;
    accounts: number;
    pipelineInr: number;
    replyRatePct: number;
    winRatePct: number;
  }>;
}

export interface FluxCommandState {
  version: number;
  updatedAt: string;
  businessName: string;
  activeRole: CollaborationRole;
  operatorName: string;
  requireOutboundApproval: boolean;
  annualPlan: AnnualPlan;
  quarterlyPlan: QuarterlyPlan;
  monthlyPlan: MonthlyPlan;
  weeklyPlan: WeeklyPlan;
  dailyPlan: DailyPlan;
  accounts: TargetAccount[];
  contacts: BuyingCommitteeContact[];
  deals: SalesDeal[];
  sequences: OutreachSequenceStep[];
  signals: BusinessSignal[];
  recommendations: AdaptiveRecommendation[];
  memory: BusinessMemoryItem[];
  team: TeamMember[];
  funnel: FunnelMetrics;
  auditTrail: CommandAuditEntry[];
}
