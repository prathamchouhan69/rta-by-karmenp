import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  Lightbulb,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { Button, Panel, SectionHead } from '../../ui';
import type {
  BuyingCommitteeContact,
  BuyingRole,
  EpistemicStatus,
  FluxCommandState,
  OutreachChannel,
  TargetAccount,
} from '../../../lib/flux-command-types';
import {
  BUYING_ROLE_LABELS,
  sanitizeCommandUrl,
  summarizeResearchEpistemics,
} from '../../../lib/flux-command-engine';

export interface ResearchIntelligencePanelProps {
  state: FluxCommandState;
  selectedAccountId: string;
  onSelectAccount: (accountId: string) => void;
  researchingAccountId: string | null;
  onRunLiveResearch: (account: TargetAccount) => void;
  onAddAccount: (input: {
    companyName: string;
    industry: string;
    segment: string;
    location: string;
    website: string;
  }) => void;
  onAddResearchItem: (
    accountId: string,
    input: { label: string; detail: string; status: EpistemicStatus; sourceTitle: string; sourceUrl: string },
  ) => void;
  onVerifyResearchItem: (accountId: string, itemId: string) => void;
  onAddContact: (input: {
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
  }) => void;
  onOpenOutreach: (accountId: string, contactId?: string) => void;
}

const ALL_ROLES: BuyingRole[] = [
  'economic_buyer',
  'technical_evaluator',
  'operational_owner',
  'champion',
  'influencer',
  'gatekeeper',
  'end_user',
  'potential_blocker',
];

export const ResearchIntelligencePanel: React.FC<ResearchIntelligencePanelProps> = ({
  state,
  selectedAccountId,
  onSelectAccount,
  researchingAccountId,
  onRunLiveResearch,
  onAddAccount,
  onAddResearchItem,
  onVerifyResearchItem,
  onAddContact,
  onOpenOutreach,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [acctName, setAcctName] = useState('');
  const acctIndustry = 'Infrastructure / EPC';
  const [acctSegment, setAcctSegment] = useState('Highway & Civil EPC');
  const [acctLocation, setAcctLocation] = useState('Bhopal, MP');
  const [acctWebsite, setAcctWebsite] = useState('');

  const [showAddFact, setShowAddFact] = useState(false);
  const [factLabel, setFactLabel] = useState('');
  const [factDetail, setFactDetail] = useState('');
  const [factStatus, setFactStatus] = useState<EpistemicStatus>('verified');
  const [factSourceTitle, setFactSourceTitle] = useState('');
  const [factSourceUrl, setFactSourceUrl] = useState('');

  const [showAddContact, setShowAddContact] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactTitle, setContactTitle] = useState('');
  const [contactRole, setContactRole] = useState<BuyingRole>('economic_buyer');
  const [contactSeniority, setContactSeniority] = useState<BuyingCommitteeContact['seniority']>('VP / Director');
  const [contactInfluence, setContactInfluence] = useState<BuyingCommitteeContact['influence']>('high');
  const [contactChannel, setContactChannel] = useState<OutreachChannel>('Email');
  const [contactWhere, setContactWhere] = useState('LinkedIn / Corporate Procurement Directory');
  const [contactEntry, setContactEntry] = useState('Share corridor landed-cost & BIS QA benchmark');

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...state.accounts]
      .filter((a) =>
        !q
          ? true
          : `${a.companyName} ${a.industry} ${a.segment} ${a.location}`.toLowerCase().includes(q),
      )
      .sort((a, b) => b.accountScore - a.accountScore);
  }, [state.accounts, searchQuery]);

  const activeAccount = useMemo(
    () => state.accounts.find((a) => a.id === selectedAccountId) ?? filteredAccounts[0] ?? state.accounts[0],
    [state.accounts, selectedAccountId, filteredAccounts],
  );

  const accountContacts = useMemo(
    () => (activeAccount ? state.contacts.filter((c) => c.accountId === activeAccount.id) : []),
    [state.contacts, activeAccount],
  );

  const epistemics = useMemo(
    () => (activeAccount ? summarizeResearchEpistemics(activeAccount.research) : null),
    [activeAccount],
  );

  const verifiedItems = useMemo(
    () => activeAccount?.research.items.filter((i) => i.status === 'verified') ?? [],
    [activeAccount],
  );
  const inferredItems = useMemo(
    () => activeAccount?.research.items.filter((i) => i.status === 'inferred') ?? [],
    [activeAccount],
  );
  const unknownItems = useMemo(
    () => activeAccount?.research.items.filter((i) => i.status === 'unknown') ?? [],
    [activeAccount],
  );

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!acctName.trim()) return;
    onAddAccount({
      companyName: acctName.trim(),
      industry: acctIndustry.trim() || 'Industrial B2B',
      segment: acctSegment.trim() || 'Enterprise',
      location: acctLocation.trim() || 'India',
      website: acctWebsite.trim(),
    });
    setAcctName('');
    setAcctWebsite('');
    setShowAddAccount(false);
  };

  const handleCreateFact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccount || !factLabel.trim() || !factDetail.trim()) return;
    onAddResearchItem(activeAccount.id, {
      label: factLabel.trim(),
      detail: factDetail.trim(),
      status: factStatus,
      sourceTitle: factSourceTitle.trim(),
      sourceUrl: factSourceUrl.trim(),
    });
    setFactLabel('');
    setFactDetail('');
    setFactSourceTitle('');
    setFactSourceUrl('');
    setShowAddFact(false);
  };

  const handleCreateContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccount || !contactName.trim() || !contactTitle.trim()) return;
    onAddContact({
      accountId: activeAccount.id,
      fullName: contactName.trim(),
      roleTitle: contactTitle.trim(),
      seniority: contactSeniority,
      buyingRole: contactRole,
      influence: contactInfluence,
      recommendedChannel: contactChannel,
      whereToFind: contactWhere.trim() || 'Public company leadership / LinkedIn',
      recommendedEntryPoint: contactEntry.trim() || 'Value-first compliance & delivery benchmark',
      firstMessageAngle: contactEntry.trim() || 'Lead with verifiable delivery reliability and QA traceability.',
    });
    setContactName('');
    setContactTitle('');
    setShowAddContact(false);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* Left Rail: Target Accounts Directory */}
      <Panel className="xl:col-span-4 p-4 space-y-3 h-fit">
        <SectionHead
          title="Target Accounts"
          subtitle={`${state.accounts.length} tracked · Ranked by score`}
          action={
            <Button
              variant="default"
              size="sm"
              className="whitespace-nowrap shrink-0"
              onClick={() => setShowAddAccount((p) => !p)}
            >
              <Plus className="w-3.5 h-3.5" />
              Add Firm
            </Button>
          }
        />

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--k-t3)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter accounts by name, city, segment..."
            className="w-full rounded-md bg-[var(--k-inset)] border border-[var(--k-line)] pl-8 pr-3 py-1.5 text-[12.5px] text-[var(--k-t1)] focus:outline-none focus:border-[var(--k-cyan)]"
          />
        </div>

        {showAddAccount && (
          <form
            onSubmit={handleCreateAccount}
            className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-2"
          >
            <input
              type="text"
              value={acctName}
              onChange={(e) => setAcctName(e.target.value)}
              placeholder="Target company name *"
              required
              className="w-full rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={acctSegment}
                onChange={(e) => setAcctSegment(e.target.value)}
                placeholder="Segment"
                className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
              />
              <input
                type="text"
                value={acctLocation}
                onChange={(e) => setAcctLocation(e.target.value)}
                placeholder="City / State"
                className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
              />
            </div>
            <input
              type="url"
              value={acctWebsite}
              onChange={(e) => setAcctWebsite(e.target.value)}
              placeholder="Official website (https://...)"
              className="w-full rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
            />
            <div className="flex justify-end gap-1.5">
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowAddAccount(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Save Firm
              </Button>
            </div>
          </form>
        )}

        <div className="space-y-1.5">
          {filteredAccounts.map((acct) => {
            const selected = activeAccount?.id === acct.id;
            const ep = summarizeResearchEpistemics(acct.research);
            return (
              <button
                key={acct.id}
                type="button"
                onClick={() => onSelectAccount(acct.id)}
                className={`w-full text-left rounded-lg border px-3 py-2.5 transition-colors ${
                  selected
                    ? 'bg-[var(--k-cyan)]/10 border-[var(--k-cyan)]/45'
                    : 'bg-[var(--k-inset)] border-[var(--k-line)] hover:border-[var(--k-t3)]/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[var(--k-t1)] truncate">
                    {acct.companyName}
                  </span>
                  <span className="text-[12px] font-semibold text-[var(--k-cyan)] k-num tabular-nums shrink-0">
                    {acct.accountScore}
                  </span>
                </div>
                <div className="text-[11.5px] text-[var(--k-t3)] truncate mt-0.5">
                  {acct.location} · {acct.segment} · {acct.priority}
                </div>
                <div className="text-[11px] text-[var(--k-t2)] k-num tabular-nums mt-1">
                  {ep.verified} verified · {ep.inferred} inferred · {ep.unknown} unknown · {acct.research.confidenceScore}% conf
                </div>
              </button>
            );
          })}
        </div>
      </Panel>

      {/* Right Main Area: Epistemic Research Brief + Buying Committee */}
      {activeAccount && (
        <div className="xl:col-span-8 space-y-4">
          {/* Company Brief Header & Epistemic Separation */}
          <Panel className="p-4 space-y-4">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h2 className="text-[17px] font-semibold text-[var(--k-t1)]">{activeAccount.companyName}</h2>
                  {sanitizeCommandUrl(activeAccount.website) && (
                    <a
                      href={sanitizeCommandUrl(activeAccount.website)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11.5px] text-[var(--k-cyan)] hover:underline inline-flex items-center gap-1"
                    >
                      Website
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <div className="text-[12px] text-[var(--k-t3)] k-num tabular-nums mt-0.5">
                  {activeAccount.industry} · {activeAccount.location} · Score {activeAccount.accountScore}/100 · Confidence{' '}
                  {activeAccount.research.confidenceScore}% · Researched {activeAccount.research.lastResearchedAt.slice(0, 10)}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <Button
                  variant="default"
                  size="sm"
                  className="whitespace-nowrap shrink-0"
                  onClick={() => setShowAddFact((p) => !p)}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Fact
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  className="whitespace-nowrap shrink-0"
                  disabled={researchingAccountId === activeAccount.id}
                  onClick={() => onRunLiveResearch(activeAccount)}
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${researchingAccountId === activeAccount.id ? 'animate-spin' : ''}`}
                  />
                  {researchingAccountId === activeAccount.id ? 'Researching...' : 'Refresh Live Research'}
                </Button>
              </div>
            </div>

            <p className="text-[13px] text-[var(--k-t1)] leading-relaxed rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3">
              {activeAccount.research.overview}
            </p>

            {/* Quick Strategic Summary Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-1">
                <div className="text-[10.5px] uppercase tracking-wider text-[var(--k-t3)]">Offer Fit & Entry Angle</div>
                <p className="text-[var(--k-t1)]">{activeAccount.research.offerFitSummary}</p>
                <p className="text-[var(--k-cyan)] pt-0.5">Angle: {activeAccount.research.recommendedAngle}</p>
              </div>
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-1">
                <div className="text-[10.5px] uppercase tracking-wider text-[var(--k-t3)]">
                  Triggers & Likely Objections
                </div>
                <p className="text-[var(--k-t1)]">
                  Triggers: {activeAccount.research.recentTriggers.join(' · ') || 'None recorded'}
                </p>
                <p className="text-[var(--k-t2)] pt-0.5">
                  Objections: {activeAccount.research.likelyObjections.join(' · ') || 'Standard commercial review'}
                </p>
              </div>
            </div>

            {showAddFact && (
              <form
                onSubmit={handleCreateFact}
                className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-2.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={factLabel}
                    onChange={(e) => setFactLabel(e.target.value)}
                    placeholder="Topic label (e.g., New Package Tender)"
                    required
                    className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
                  />
                  <select
                    value={factStatus}
                    onChange={(e) => setFactStatus(e.target.value as EpistemicStatus)}
                    className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
                  >
                    <option value="verified">Verified Fact</option>
                    <option value="inferred">Inferred Insight</option>
                    <option value="unknown">Unknown / Needs Verification</option>
                  </select>
                  <input
                    type="text"
                    value={factSourceTitle}
                    onChange={(e) => setFactSourceTitle(e.target.value)}
                    placeholder="Source title (filing, call, website)"
                    className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={factDetail}
                    onChange={(e) => setFactDetail(e.target.value)}
                    placeholder="Factual claim or insight detail *"
                    required
                    className="sm:col-span-2 rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
                  />
                  <input
                    type="url"
                    value={factSourceUrl}
                    onChange={(e) => setFactSourceUrl(e.target.value)}
                    placeholder="Source URL (https://...)"
                    className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setShowAddFact(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    Save Research Entry
                  </Button>
                </div>
              </form>
            )}

            {/* Strict 3-Bucket Epistemic Partition */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Verified Facts */}
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-wider font-semibold text-[var(--k-cyan)]">
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verified Facts
                  </span>
                  <span className="k-num tabular-nums">{epistemics?.verified ?? 0}</span>
                </div>
                {verifiedItems.length === 0 ? (
                  <p className="text-[12px] text-[var(--k-t3)]">No verified facts logged yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {verifiedItems.map((item) => {
                      const safe = sanitizeCommandUrl(item.sourceUrl);
                      return (
                        <div key={item.id} className="text-[12px] space-y-0.5 pb-2 border-b border-[var(--k-line)] last:border-b-0 last:pb-0">
                          <div className="font-medium text-[var(--k-t1)]">{item.label}</div>
                          <p className="text-[var(--k-t2)] leading-snug">{item.detail}</p>
                          <div className="text-[11px] text-[var(--k-t3)] flex flex-wrap items-center gap-1.5">
                            <span>{item.sourceTitle || 'Workspace verified'}</span>
                            {safe && (
                              <a
                                href={safe}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[var(--k-cyan)] hover:underline inline-flex items-center gap-0.5"
                              >
                                Source <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Inferred Insights */}
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-wider font-semibold text-[var(--k-violet)]">
                  <span className="flex items-center gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5" />
                    Inferred Insights
                  </span>
                  <span className="k-num tabular-nums">{epistemics?.inferred ?? 0}</span>
                </div>
                {inferredItems.length === 0 ? (
                  <p className="text-[12px] text-[var(--k-t3)]">No inferred hypotheses recorded.</p>
                ) : (
                  <div className="space-y-2.5">
                    {inferredItems.map((item) => (
                      <div key={item.id} className="text-[12px] space-y-1 pb-2 border-b border-[var(--k-line)] last:border-b-0 last:pb-0">
                        <div className="font-medium text-[var(--k-t1)]">{item.label}</div>
                        <p className="text-[var(--k-t2)] leading-snug">{item.detail}</p>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-[var(--k-t3)] k-num tabular-nums">{item.confidence}% confidence</span>
                          <button
                            type="button"
                            onClick={() => onVerifyResearchItem(activeAccount.id, item.id)}
                            className="text-[var(--k-cyan)] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Mark Verified
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Unknown / Unverified Info */}
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-wider font-semibold text-[var(--k-amber)]">
                  <span className="flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5" />
                    Unknown / Unverified
                  </span>
                  <span className="k-num tabular-nums">{epistemics?.unknown ?? 0}</span>
                </div>
                {unknownItems.length === 0 ? (
                  <p className="text-[12px] text-[var(--k-t3)]">All tracked research gaps resolved.</p>
                ) : (
                  <div className="space-y-2.5">
                    {unknownItems.map((item) => (
                      <div key={item.id} className="text-[12px] space-y-1 pb-2 border-b border-[var(--k-line)] last:border-b-0 last:pb-0">
                        <div className="font-medium text-[var(--k-t1)]">{item.label}</div>
                        <p className="text-[var(--k-t2)] leading-snug">{item.detail}</p>
                        <button
                          type="button"
                          onClick={() => onVerifyResearchItem(activeAccount.id, item.id)}
                          className="text-[11px] text-[var(--k-cyan)] hover:underline inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          Confirm Verified
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </Panel>

          {/* Buying Committee Contact Mapper */}
          <Panel className="p-4 space-y-3">
            <SectionHead
              title="Buying-Committee & Stakeholder Intelligence"
              subtitle={`${accountContacts.length} mapped contact(s) · Unverified emails/phones are never fabricated`}
              action={
                <Button
                  variant="default"
                  size="sm"
                  className="whitespace-nowrap shrink-0"
                  onClick={() => setShowAddContact((p) => !p)}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Add Stakeholder
                </Button>
              }
            />

            {showAddContact && (
              <form
                onSubmit={handleCreateContact}
                className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-2.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Full name *"
                    required
                    className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
                  />
                  <input
                    type="text"
                    value={contactTitle}
                    onChange={(e) => setContactTitle(e.target.value)}
                    placeholder="Title / Function *"
                    required
                    className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
                  />
                  <select
                    value={contactRole}
                    onChange={(e) => setContactRole(e.target.value as BuyingRole)}
                    className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
                  >
                    {ALL_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {BUYING_ROLE_LABELS[role]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={contactSeniority}
                    onChange={(e) => setContactSeniority(e.target.value as BuyingCommitteeContact['seniority'])}
                    className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
                  >
                    <option value="C-Suite">C-Suite</option>
                    <option value="VP / Director">VP / Director</option>
                    <option value="Head / Manager">Head / Manager</option>
                    <option value="Specialist / Ops">Specialist / Ops</option>
                  </select>
                  <select
                    value={contactInfluence}
                    onChange={(e) => setContactInfluence(e.target.value as BuyingCommitteeContact['influence'])}
                    className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
                  >
                    <option value="high">High Influence</option>
                    <option value="medium">Medium Influence</option>
                    <option value="low">Low Influence</option>
                  </select>
                  <select
                    value={contactChannel}
                    onChange={(e) => setContactChannel(e.target.value as OutreachChannel)}
                    className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
                  >
                    <option value="Email">Email</option>
                    <option value="LinkedIn">LinkedIn</option>
                    <option value="Phone">Phone</option>
                    <option value="In-Person / Event">In-Person / Event</option>
                    <option value="Referral">Referral</option>
                    <option value="Community">Community</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={contactWhere}
                    onChange={(e) => setContactWhere(e.target.value)}
                    placeholder="Where to find (LinkedIn, event, office desk...)"
                    className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
                  />
                  <input
                    type="text"
                    value={contactEntry}
                    onChange={(e) => setContactEntry(e.target.value)}
                    placeholder="Recommended entry angle"
                    className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setShowAddContact(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    Save Stakeholder
                  </Button>
                </div>
              </form>
            )}

            {accountContacts.length === 0 ? (
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-4 text-[12.5px] text-[var(--k-t2)] flex items-center gap-2">
                <Users className="w-4 h-4 text-[var(--k-t3)]" />
                <span>No buying-committee contacts mapped for {activeAccount.companyName} yet.</span>
              </div>
            ) : (
              <div className="space-y-3">
                {accountContacts.map((contact) => (
                  <div
                    key={contact.id}
                    className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div>
                        <div className="text-[13.5px] font-semibold text-[var(--k-t1)]">
                          {contact.fullName}{' '}
                          <span className="font-normal text-[var(--k-t2)]">· {contact.roleTitle}</span>
                        </div>
                        <div className="text-[11.5px] text-[var(--k-t3)] mt-0.5">
                          {BUYING_ROLE_LABELS[contact.buyingRole]} · {contact.seniority} · {contact.influence} influence ·{' '}
                          Status: {contact.relationshipStatus.replace('_', ' ')} · {contact.confidenceScore}% conf
                        </div>
                      </div>
                      <Button
                        variant="default"
                        size="sm"
                        className="whitespace-nowrap shrink-0"
                        onClick={() => onOpenOutreach(activeAccount.id, contact.id)}
                      >
                        <Send className="w-3.5 h-3.5" />
                        Craft Outreach
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[12px]">
                      <div>
                        <span className="text-[var(--k-t3)]">Where to find: </span>
                        <span className="text-[var(--k-t1)]">{contact.whereToFind}</span>
                      </div>
                      <div>
                        <span className="text-[var(--k-t3)]">Best entry & channel: </span>
                        <span className="text-[var(--k-t1)]">
                          {contact.recommendedChannel} · {contact.recommendedEntryPoint}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--k-t3)]">Email status: </span>
                        <span className={contact.emailStatus === 'verified' ? 'text-[var(--k-cyan)]' : 'text-[var(--k-amber)]'}>
                          {contact.emailStatus === 'verified' && contact.email
                            ? `${contact.email} (verified)`
                            : 'Unknown — verify before sending'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--k-t3)]">Phone status: </span>
                        <span className={contact.phoneStatus === 'verified' ? 'text-[var(--k-cyan)]' : 'text-[var(--k-amber)]'}>
                          {contact.phoneStatus === 'verified' && contact.phone
                            ? `${contact.phone} (verified)`
                            : 'Unknown — verify before calling'}
                        </span>
                      </div>
                    </div>

                    <div className="text-[12px] text-[var(--k-t2)] pt-1.5 border-t border-[var(--k-line)]">
                      <span className="text-[var(--k-t3)]">First angle: </span>
                      {contact.firstMessageAngle}
                      <span className="text-[var(--k-t3)]"> · Cadence: </span>
                      {contact.followUpCadence}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
};
