import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  Copy,
  ShieldCheck,
  Sparkles,
  Send,
} from 'lucide-react';
import { Button, Panel, SectionHead } from '../../ui';
import type {
  FluxCommandState,
  GeneratedOutreachPackage,
  OutreachChannel,
  OutreachTone,
} from '../../../lib/flux-command-types';
import {
  BUYING_ROLE_LABELS,
  TONE_LABELS,
  buildOutreachPackage,
  checkSameDayAccountConflict,
} from '../../../lib/flux-command-engine';

export interface OutreachStudioPanelProps {
  state: FluxCommandState;
  initialAccountId: string;
  initialContactId: string | undefined;
  refiningAi: boolean;
  onRefineWithAi: (pkg: GeneratedOutreachPackage) => Promise<Partial<GeneratedOutreachPackage> | null>;
  onScheduleStep: (input: {
    accountId: string;
    contactId: string;
    scheduledDate: string;
    channel: OutreachChannel;
    objective: string;
    angle: string;
    messagePreview: string;
    overrideSameDayGuard: boolean;
  }) => void;
  onApproveAndLogOutreach: (input: {
    accountId: string;
    contactId: string;
    channel: OutreachChannel;
    tone: OutreachTone;
    summary: string;
    overrideConflict: boolean;
  }) => void;
}

const CHANNELS: OutreachChannel[] = [
  'Email',
  'LinkedIn',
  'Phone',
  'In-Person / Event',
  'Referral',
  'Community',
];

const TONES: OutreachTone[] = ['direct', 'consultative', 'premium', 'friendly', 'bold', 'formal'];

type MessageSubView = 'primary' | 'variations' | 'objections' | 'meetings' | 'proposal';

export const OutreachStudioPanel: React.FC<OutreachStudioPanelProps> = ({
  state,
  initialAccountId,
  initialContactId,
  refiningAi,
  onRefineWithAi,
  onScheduleStep,
  onApproveAndLogOutreach,
}) => {
  const [accountId, setAccountId] = useState(initialAccountId || state.accounts[0]?.id || '');
  const accountContacts = useMemo(
    () => state.contacts.filter((c) => c.accountId === accountId),
    [state.contacts, accountId],
  );
  const [contactId, setContactId] = useState(initialContactId || accountContacts[0]?.id || '');
  const [tone, setTone] = useState<OutreachTone>('consultative');
  const [channel, setChannel] = useState<OutreachChannel>('Email');
  const [objective, setObjective] = useState('');
  const [subView, setSubView] = useState<MessageSubView>('primary');
  const [scheduledDate, setScheduledDate] = useState(() => {
    const existing = state.sequences.find((s) => s.accountId === (initialAccountId || state.accounts[0]?.id));
    return existing?.scheduledDate ?? new Date().toISOString().slice(0, 10);
  });
  const [overrideSameDay, setOverrideSameDay] = useState(false);
  const [aiOverrides, setAiOverrides] = useState<Partial<GeneratedOutreachPackage> | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Human Approval Gate state
  const [showApprovalGate, setShowApprovalGate] = useState(false);
  const [humanConfirmed, setHumanConfirmed] = useState(false);

  useEffect(() => {
    if (initialAccountId) {
      setAccountId((prev) => (prev === initialAccountId ? prev : initialAccountId));
    }
  }, [initialAccountId]);

  useEffect(() => {
    if (initialContactId && accountContacts.some((c) => c.id === initialContactId)) {
      setContactId(initialContactId);
    } else if (!accountContacts.some((c) => c.id === contactId)) {
      setContactId(accountContacts[0]?.id ?? '');
    }
  }, [accountId, initialContactId, accountContacts, contactId]);

  const activeAccount = useMemo(
    () => state.accounts.find((a) => a.id === accountId) ?? state.accounts[0],
    [state.accounts, accountId],
  );
  const activeContact = useMemo(
    () => accountContacts.find((c) => c.id === contactId) ?? accountContacts[0],
    [accountContacts, contactId],
  );

  const offerSummary = useMemo(() => {
    const mem = state.memory.find((m) => m.category === 'offer_pricing');
    return (
      mem?.content ??
      state.annualPlan.coreOffers[0] ??
      'guaranteed corridor dispatch with verified BIS quality and transparent landed-cost pricing'
    );
  }, [state.memory, state.annualPlan.coreOffers]);

  const basePackage = useMemo(() => {
    if (!activeAccount || !activeContact) return null;
    return buildOutreachPackage({
      account: activeAccount,
      contact: activeContact,
      tone,
      channel,
      objective: objective || activeContact.nextBestAction,
      operatorName: state.operatorName,
      businessName: state.businessName,
      offerSummary,
    });
  }, [activeAccount, activeContact, tone, channel, objective, state.operatorName, state.businessName, offerSummary]);

  const activePackage = useMemo(() => {
    if (!basePackage) return null;
    return aiOverrides ? { ...basePackage, ...aiOverrides } : basePackage;
  }, [basePackage, aiOverrides]);

  const conflictCheck = useMemo(() => {
    if (!activeAccount || !activeContact) {
      return { hasConflict: false, conflictingSteps: [], warningMessage: null };
    }
    return checkSameDayAccountConflict(state.sequences, {
      accountId: activeAccount.id,
      contactId: activeContact.id,
      scheduledDate,
    });
  }, [state.sequences, activeAccount, activeContact, scheduledDate]);

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleRefine = async () => {
    if (!activePackage) return;
    const patch = await onRefineWithAi(activePackage);
    if (patch) setAiOverrides(patch);
  };

  const handleSchedule = () => {
    if (!activeAccount || !activeContact || !activePackage) return;
    if (conflictCheck.hasConflict && !overrideSameDay) return;
    onScheduleStep({
      accountId: activeAccount.id,
      contactId: activeContact.id,
      scheduledDate,
      channel,
      objective: activePackage.objective,
      angle: activePackage.openingAngle,
      messagePreview: activePackage.primaryMessage.slice(0, 180),
      overrideSameDayGuard: overrideSameDay,
    });
    setOverrideSameDay(false);
  };

  const handleConfirmApproval = () => {
    if (!activeAccount || !activeContact || !activePackage || !humanConfirmed) return;
    onApproveAndLogOutreach({
      accountId: activeAccount.id,
      contactId: activeContact.id,
      channel,
      tone,
      summary: `Approved ${tone} ${channel} touch to ${activeContact.fullName} (${activeAccount.companyName})`,
      overrideConflict: conflictCheck.hasConflict && overrideSameDay,
    });
    setHumanConfirmed(false);
    setShowApprovalGate(false);
  };

  return (
    <div className="space-y-4">
      {/* Selector & Tone Bar */}
      <Panel className="p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <label className="block space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-[var(--k-t3)]">Target Account</span>
            <select
              value={accountId}
              onChange={(e) => {
                setAccountId(e.target.value);
                setAiOverrides(null);
              }}
              className="w-full rounded-md bg-[var(--k-inset)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12.5px] text-[var(--k-t1)]"
            >
              {state.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.companyName}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-[var(--k-t3)]">Buying-Committee Contact</span>
            <select
              value={contactId}
              onChange={(e) => {
                setContactId(e.target.value);
                setAiOverrides(null);
              }}
              className="w-full rounded-md bg-[var(--k-inset)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12.5px] text-[var(--k-t1)]"
            >
              {accountContacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} ({BUYING_ROLE_LABELS[c.buyingRole]})
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-[var(--k-t3)]">Outreach Channel</span>
            <select
              value={channel}
              onChange={(e) => {
                setChannel(e.target.value as OutreachChannel);
                setAiOverrides(null);
              }}
              className="w-full rounded-md bg-[var(--k-inset)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12.5px] text-[var(--k-t1)]"
            >
              {CHANNELS.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-[var(--k-t3)]">Target Touch Date</span>
            <input
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              className="w-full rounded-md bg-[var(--k-inset)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12.5px] text-[var(--k-t1)] k-num tabular-nums"
            />
          </label>
        </div>

        {/* 6-Tone Selector */}
        <div className="space-y-1.5 pt-1 border-t border-[var(--k-line)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] uppercase tracking-wider text-[var(--k-t3)]">Outreach Tone</span>
            <span className="text-[11.5px] text-[var(--k-t2)]">{TONE_LABELS[tone].hint}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TONES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTone(t);
                  setAiOverrides(null);
                }}
                className={`px-3 py-1 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  tone === t
                    ? 'bg-[var(--k-cyan)]/15 border-[var(--k-cyan)]/50 text-[var(--k-t1)]'
                    : 'bg-[var(--k-inset)] border-[var(--k-line)] text-[var(--k-t2)] hover:text-[var(--k-t1)]'
                }`}
              >
                {TONE_LABELS[t].label}
              </button>
            ))}
          </div>
        </div>

        {/* Same-Day Multi-Stakeholder Conflict Guard */}
        {conflictCheck.hasConflict && (
          <div className="rounded-lg bg-[var(--k-amber)]/10 border border-[var(--k-amber)]/40 p-3 space-y-2">
            <div className="flex items-start gap-2 text-[12.5px] text-[var(--k-t1)]">
              <AlertTriangle className="w-4 h-4 text-[var(--k-amber)] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-[var(--k-amber)]">Same-Day Multi-Stakeholder Conflict Guard</div>
                <p className="text-[var(--k-t2)] mt-0.5">{conflictCheck.warningMessage}</p>
              </div>
            </div>
            <label className="flex items-center gap-2 text-[12px] text-[var(--k-t1)] cursor-pointer pl-6">
              <input
                type="checkbox"
                checked={overrideSameDay}
                onChange={(e) => setOverrideSameDay(e.target.checked)}
                className="rounded accent-[var(--k-amber)]"
              />
              <span>Confirm coordinated multi-stakeholder override for {scheduledDate}</span>
            </label>
          </div>
        )}
      </Panel>

      {/* Main Studio Grid: Generated Copy + Coordinated Sequence */}
      {activeAccount && activeContact && activePackage ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <Panel className="xl:col-span-8 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-semibold text-[var(--k-t1)]">
                  Personalized Outreach Package · {activeContact.fullName}
                </h3>
                <p className="text-[12px] text-[var(--k-t3)]">{activePackage.contextSummary}</p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <Button
                  variant="default"
                  size="sm"
                  className="whitespace-nowrap shrink-0"
                  disabled={refiningAi}
                  onClick={handleRefine}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {refiningAi ? 'Refining...' : 'Refine with AI'}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  className="whitespace-nowrap shrink-0"
                  onClick={() => {
                    setHumanConfirmed(false);
                    setShowApprovalGate(true);
                  }}
                >
                  <Send className="w-3.5 h-3.5" />
                  Approve & Log Touch
                </Button>
              </div>
            </div>

            {/* Mandatory Human Approval Confirmation Gate */}
            {showApprovalGate && (
              <div className="rounded-lg bg-[var(--k-panel-solid)] border border-[var(--k-cyan)]/50 p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-[var(--k-cyan)] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-[13.5px] font-semibold text-[var(--k-t1)]">
                      Human-in-the-Loop Outbound Approval Required
                    </div>
                    <p className="text-[12px] text-[var(--k-t2)]">
                      Flux never auto-sends external messages. Confirm you have verified the recipient’s contact channel
                      and reviewed the copy for {activeContact.fullName} ({activeAccount.companyName}) before logging this{' '}
                      {channel} touch.
                    </p>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-[12.5px] text-[var(--k-t1)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={humanConfirmed}
                    onChange={(e) => setHumanConfirmed(e.target.checked)}
                    className="rounded accent-[var(--k-cyan)]"
                  />
                  <span>
                    I approve this {tone} {channel} touch as {state.operatorName} ({state.activeRole}) and authorize
                    audit logging.
                  </span>
                </label>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setShowApprovalGate(false)}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!humanConfirmed}
                    onClick={handleConfirmApproval}
                  >
                    Confirm & Log Outbound Touch
                  </Button>
                </div>
              </div>
            )}

            {/* Strategic Message Pillars */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[12px]">
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-2.5">
                <div className="text-[10.5px] uppercase tracking-wider text-[var(--k-t3)]">Target Pain Point</div>
                <p className="text-[var(--k-t1)] mt-0.5">{activePackage.painPoint}</p>
              </div>
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-2.5">
                <div className="text-[10.5px] uppercase tracking-wider text-[var(--k-t3)]">Verified Proof Point</div>
                <p className="text-[var(--k-t1)] mt-0.5">{activePackage.proofPoint}</p>
              </div>
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-2.5">
                <div className="text-[10.5px] uppercase tracking-wider text-[var(--k-t3)]">Call to Action</div>
                <p className="text-[var(--k-t1)] mt-0.5">{activePackage.callToAction}</p>
              </div>
            </div>

            {/* Sub-view Switcher */}
            <div className="flex flex-wrap gap-1.5 border-b border-[var(--k-line)] pb-2">
              {(
                [
                  { id: 'primary', label: 'Primary & Follow-Up' },
                  { id: 'variations', label: '2 Variations' },
                  { id: 'objections', label: 'Objection Handling' },
                  { id: 'meetings', label: 'Meeting & Post-Call' },
                  { id: 'proposal', label: 'Proposal Outline' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubView(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                    subView === tab.id
                      ? 'bg-[var(--k-cyan)]/15 text-[var(--k-t1)]'
                      : 'text-[var(--k-t2)] hover:text-[var(--k-t1)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {subView === 'primary' && (
              <div className="space-y-3">
                <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider text-[var(--k-cyan)] font-medium">
                      Primary {channel} Message ({TONE_LABELS[tone].label})
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleCopy('primary', activePackage.primaryMessage)}
                    >
                      {copiedKey === 'primary' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === 'primary' ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-[12.5px] text-[var(--k-t1)] leading-relaxed">
                    {activePackage.primaryMessage}
                  </pre>
                </div>

                <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider text-[var(--k-t3)] font-medium">
                      Follow-Up Message (+3 Business Days)
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleCopy('followup', activePackage.followUpMessage)}
                    >
                      {copiedKey === 'followup' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === 'followup' ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-[12.5px] text-[var(--k-t2)] leading-relaxed">
                    {activePackage.followUpMessage}
                  </pre>
                </div>
              </div>
            )}

            {subView === 'variations' && (
              <div className="space-y-3">
                {activePackage.variations.map((v, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-[var(--k-t1)]">{v.label}</span>
                      <Button variant="ghost" size="sm" onClick={() => handleCopy(`var-${idx}`, v.body)}>
                        {copiedKey === `var-${idx}` ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedKey === `var-${idx}` ? 'Copied' : 'Copy'}
                      </Button>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-[12.5px] text-[var(--k-t2)] leading-relaxed">
                      {v.body}
                    </pre>
                  </div>
                ))}
              </div>
            )}

            {subView === 'objections' && (
              <div className="space-y-2.5">
                {activePackage.objectionResponses.map((obj, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-1 text-[12.5px]"
                  >
                    <div className="font-medium text-[var(--k-amber)]">Objection: “{obj.objection}”</div>
                    <p className="text-[var(--k-t1)] leading-relaxed">{obj.response}</p>
                  </div>
                ))}
              </div>
            )}

            {subView === 'meetings' && (
              <div className="space-y-3 text-[12.5px]">
                <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-1.5">
                  <div className="text-[11px] uppercase tracking-wider text-[var(--k-cyan)]">Meeting Request</div>
                  <p className="text-[var(--k-t1)] leading-relaxed">{activePackage.meetingRequestMessage}</p>
                </div>
                <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-1.5">
                  <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)]">Post-Meeting Follow-Up</div>
                  <p className="text-[var(--k-t2)] leading-relaxed">{activePackage.postMeetingFollowUp}</p>
                </div>
              </div>
            )}

            {subView === 'proposal' && (
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3.5 space-y-2">
                <div className="text-[11px] uppercase tracking-wider text-[var(--k-cyan)]">
                  Tailored Proposal Structure
                </div>
                <ol className="space-y-1.5 text-[12.5px] text-[var(--k-t1)]">
                  {activePackage.proposalOutline.map((line, idx) => (
                    <li key={idx}>{line}</li>
                  ))}
                </ol>
              </div>
            )}

          </Panel>

          {/* Right Rail: Coordinated Sequence Queue */}
          <Panel className="xl:col-span-4 p-4 space-y-3 h-fit">
            <SectionHead
              title="Coordinated Sequence Plan"
              subtitle="Prevents colliding touches across stakeholders"
              action={
                <Button
                  variant="default"
                  size="sm"
                  className="whitespace-nowrap shrink-0"
                  disabled={conflictCheck.hasConflict && !overrideSameDay}
                  onClick={handleSchedule}
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  Add Step
                </Button>
              }
            />

            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--k-t3)]">Custom Step Objective (optional)</span>
              <input
                type="text"
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder={activeContact.nextBestAction}
                className="w-full rounded-md bg-[var(--k-inset)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
              />
            </label>

            <div className="divide-y divide-[var(--k-line)]">
              {state.sequences.map((step) => (
                <div key={step.id} className="py-2.5 space-y-0.5 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[var(--k-t1)] truncate">{step.contactName}</span>
                    <span className="text-[11px] text-[var(--k-t3)] k-num tabular-nums whitespace-nowrap shrink-0">
                      {step.scheduledDate}
                    </span>
                  </div>
                  <div className="text-[11.5px] text-[var(--k-t3)]">
                    {step.companyName} · {step.channel} · {step.status}
                  </div>
                  <p className="text-[var(--k-t2)] leading-snug">{step.objective}</p>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      ) : (
        <Panel className="p-6 text-center text-[13px] text-[var(--k-t2)]">
          Add at least one buying-committee contact under the Research tab to build a personalized outreach package.
        </Panel>
      )}
    </div>
  );
};
