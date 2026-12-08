import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  FileText,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { Button, Chip, Panel, SectionHead } from '../../ui';
import type { DailyActionItem, FluxCommandState } from '../../../lib/flux-command-types';
import {
  extractMeetingWithAi,
  loadCachedMeetings,
  saveCachedMeetings,
  type ExtractedMeetingAction,
  type ExtractedMeetingResult,
  type StoredMeetingRecord,
} from '../../../lib/business-os-client';

export interface MeetingsIntelligencePanelProps {
  state: FluxCommandState;
  onCommitMeetingActions: (input: {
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
  }) => void;
  notify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}

const SAMPLE_MEETING_NOTES = `Meeting with Dilip Buildcon Procurement Team (Bhopal Ring Road Package 4):
- Confirmed technical approval for 16mm Fe500D TMT batch and precast kerbstone specs.
- Decided to finalize Phase-2 supply rate contract by Friday once updated GST-inclusive BOQ is reviewed.
- Risk: Site engineer flagged 6-day delay in crane mobilization if retention release invoice is not cleared by Wednesday.
- Send revised BOQ proposal with landed freight breakdown today before 5 PM.
- Call accounts manager tomorrow morning to confirm ₹18.4L retention release schedule.
- Prepare quality test certificates for steel lot #402 before dispatch.`;

function extractLocallyFallback(rawNotes: string, companyName: string, operatorName: string): ExtractedMeetingResult {
  const lines = rawNotes
    .split(/\r?\n|(?<=[.!?])\s+/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((l) => l.length >= 8);

  const decisions = lines.filter((l) => /(confirm|decid|approv|agreed|finaliz)/i.test(l)).slice(0, 5);
  const risks = lines.filter((l) => /(risk|delay|blocker|pending|overdue|issue|hold)/i.test(l)).slice(0, 4);
  const actionLines = lines.filter(
    (l) =>
      /(send|share|call|prepare|follow|schedule|revise|check|deliver|submit)/i.test(l) &&
      !/^(confirmed|decided|agreed|approved|risk:)/i.test(l),
  );
  const actions: ExtractedMeetingAction[] = (actionLines.length > 0 ? actionLines : lines.slice(0, 2))
    .slice(0, 6)
    .map((line, idx) => ({
      id: `loc-act-${idx + 1}`,
      title: line.length > 120 ? `${line.slice(0, 117)}…` : line,
      owner: operatorName,
      category: /proposal|boq|quote/i.test(line)
        ? 'proposal'
        : /risk|delay/i.test(line)
          ? 'risk'
          : /call|email/i.test(line)
            ? 'outreach'
            : 'followup',
      dueHint: /today|5 pm/i.test(line) ? 'Today' : /tomorrow/i.test(line) ? 'Tomorrow' : 'Within 48h',
      priority: /today|risk|delay|proposal|boq/i.test(line) ? 1 : 2,
    }));

  return {
    summary: `Extracted ${decisions.length} decision(s), ${actions.length} action item(s), and ${risks.length} risk flag(s) from ${companyName || 'client'} meeting notes.`,
    decisions,
    actions,
    risks,
    followUpDraft: `Subject: Meeting Recap & Next Steps — ${companyName || 'Follow-Up'}\n\nThank you for meeting today. Agreed next steps:\n${actions
      .map((a, i) => `${i + 1}. ${a.title} (${a.dueHint})`)
      .join('\n')}`,
    sourceMode: 'deterministic_parser',
    confidenceScore: 80,
  };
}

export const MeetingsIntelligencePanel: React.FC<MeetingsIntelligencePanelProps> = ({
  state,
  onCommitMeetingActions,
  notify,
}) => {
  const [title, setTitle] = useState('');
  const [companyName, setCompanyName] = useState(state.accounts[0]?.companyName ?? '');
  const [rawNotes, setRawNotes] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [pendingRecord, setPendingRecord] = useState<StoredMeetingRecord | null>(null);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [history, setHistory] = useState<StoredMeetingRecord[]>(() => loadCachedMeetings());

  const handleLoadSample = () => {
    setTitle('Dilip Buildcon — Package 4 Procurement & Retention Review');
    setCompanyName('Dilip Buildcon Ltd');
    setRawNotes(SAMPLE_MEETING_NOTES);
    setError(null);
  };

  const handleExtract = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = rawNotes.trim();
    if (cleaned.length < 12) {
      setError('Please enter at least 12 characters of meeting notes before extracting.');
      return;
    }
    setError(null);
    setExtracting(true);
    const resolvedTitle = title.trim() || `${companyName.trim() || 'Client'} Strategy Meeting`;
    const resolvedCompany = companyName.trim() || 'Workspace Account';

    try {
      let extracted: ExtractedMeetingResult;
      let persistedId: number | null = null;
      try {
        const res = await extractMeetingWithAi({
          title: resolvedTitle,
          companyName: resolvedCompany,
          operatorName: state.operatorName,
          rawNotes: cleaned,
        });
        extracted = res.extracted;
        persistedId = res.persistedId;
      } catch {
        extracted = extractLocallyFallback(cleaned, resolvedCompany, state.operatorName);
      }

      const record: StoredMeetingRecord = {
        id: `mtg-${Date.now().toString(36)}`,
        persistedId,
        title: resolvedTitle,
        companyName: resolvedCompany,
        date: new Date().toISOString().slice(0, 10),
        rawNotes: cleaned,
        extracted,
        approvedActionIds: [],
        approvalStatus: 'pending_review',
      };

      const initialSelection: Record<string, boolean> = {};
      for (const act of extracted.actions) {
        initialSelection[act.id] = true;
      }
      setSelectedIds(initialSelection);
      setPendingRecord(record);
      notify('Meeting intelligence extracted — review & approve actions below.', 'info');
    } finally {
      setExtracting(false);
    }
  };

  const handleApproveSelected = () => {
    if (!pendingRecord) return;
    const chosen = pendingRecord.extracted.actions.filter((a) => selectedIds[a.id]);
    if (chosen.length === 0) {
      notify('Select at least one action to approve into Today’s Plan.', 'warning');
      return;
    }

    onCommitMeetingActions({
      meetingTitle: pendingRecord.title,
      companyName: pendingRecord.companyName,
      summary: pendingRecord.extracted.summary,
      actions: chosen.map((a) => ({
        title: a.title,
        whyItMatters: `Extracted from ${pendingRecord.title} (${pendingRecord.companyName})`,
        expectedOutcome: `Completed ${a.dueHint.toLowerCase()}`,
        timeBlock: a.dueHint,
        category: a.category,
      })),
    });

    if (pendingRecord.persistedId) {
      fetch(`/api/business-os/meetings/${pendingRecord.persistedId}/approve`, { method: 'POST' }).catch(() => {});
    }

    const approvedRecord: StoredMeetingRecord = {
      ...pendingRecord,
      approvedActionIds: chosen.map((c) => c.id),
      approvalStatus: 'approved',
    };
    const nextHistory = [approvedRecord, ...history];
    setHistory(nextHistory);
    saveCachedMeetings(nextHistory);
    setPendingRecord(null);
    setRawNotes('');
    setTitle('');
    notify(`Approved ${chosen.length} action(s) into Today’s Plan & logged to audit trail.`, 'success');
  };

  const handleCopyFollowUp = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('Follow-up recap copied to clipboard.', 'success');
    } catch {
      notify('Copy failed — please select and copy manually.', 'warning');
    }
  };

  return (
    <div className="space-y-4" data-testid="meetings-intelligence-panel">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Meeting Note Input */}
        <Panel className="lg:col-span-5">
          <SectionHead
            title="Meetings & AI Action Extractor"
            subtitle="Paste call or site meeting notes to extract decisions, risks, and staged actions"
            action={
              <Button size="sm" variant="ghost" onClick={handleLoadSample}>
                <Wand2 size={12} /> Load sample
              </Button>
            }
          />

          <form onSubmit={(e) => void handleExtract(e)} className="mt-3 space-y-3">
            <div>
              <label htmlFor="meeting-title-input" className="mb-1 block k-mono text-[11px] uppercase tracking-[0.12em] text-[var(--k-t3)]">
                Meeting Title
              </label>
              <input
                id="meeting-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Package 4 Commercial Review"
                className="k-input w-full"
              />
            </div>

            <div>
              <label htmlFor="meeting-company-input" className="mb-1 block k-mono text-[11px] uppercase tracking-[0.12em] text-[var(--k-t3)]">
                Account / Company
              </label>
              <input
                id="meeting-company-input"
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Dilip Buildcon Ltd"
                className="k-input w-full"
              />
            </div>

            <div>
              <label htmlFor="meeting-notes-input" className="mb-1 block k-mono text-[11px] uppercase tracking-[0.12em] text-[var(--k-t3)]">
                Raw Meeting Notes / Transcript
              </label>
              <textarea
                id="meeting-notes-input"
                rows={7}
                value={rawNotes}
                onChange={(e) => {
                  setRawNotes(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Paste decisions, blockers, deliverables, and next steps from your client call or site review…"
                className="k-input w-full !h-auto py-2.5 leading-relaxed"
              />
            </div>

            {error ? (
              <div role="alert" className="rounded-xl border border-[var(--k-rose)]/30 bg-[var(--k-rose-soft)] px-3 py-2 text-[11.5px] text-[var(--k-rose)]">
                {error}
              </div>
            ) : null}

            <Button type="submit" variant="primary" disabled={extracting} className="w-full !h-[44px]">
              <Sparkles size={14} />
              <span>{extracting ? 'Extracting intelligence…' : 'Extract Decisions & Actions'}</span>
            </Button>
          </form>
        </Panel>

        {/* Right: Human Approval Gate */}
        <Panel className="lg:col-span-7">
          <SectionHead
            title="Human Approval Gate — Extracted Intelligence"
            subtitle="Nothing is saved to your active plan until you explicitly review and approve"
            action={
              <Chip tone={pendingRecord ? 'amber' : 'cyan'} dot>
                {pendingRecord ? 'Awaiting approval' : 'Ready'}
              </Chip>
            }
          />

          {!pendingRecord ? (
            <div className="mt-4 rounded-2xl border border-dashed border-[var(--k-line-strong)] bg-[var(--k-inset)] p-6 text-center">
              <FileText size={24} className="mx-auto text-[var(--k-t3)]" />
              <div className="mt-2 text-[13px] font-semibold text-[var(--k-t1)]">No meeting awaiting review</div>
              <p className="mt-1 text-[11.5px] text-[var(--k-t3)]">
                Paste meeting notes on the left (or click “Load sample”) to extract decisions, risk flags, a follow-up draft, and tasks for Today’s Plan.
              </p>
            </div>
          ) : (
            <div className="mt-3 space-y-4" data-testid="meeting-approval-gate">
              <div className="rounded-xl border border-[var(--k-cyan)]/25 bg-[var(--k-inset)] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12.5px] font-bold text-[var(--k-t1)]">{pendingRecord.title}</span>
                  <div className="flex items-center gap-1.5">
                    <Chip tone="violet">{pendingRecord.extracted.sourceMode === 'gemini' ? 'Gemini AI' : 'Local Parser'}</Chip>
                    <Chip tone="cyan">{pendingRecord.extracted.confidenceScore}% conf</Chip>
                  </div>
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--k-t2)]">{pendingRecord.extracted.summary}</p>
              </div>

              {pendingRecord.extracted.decisions.length > 0 ? (
                <div>
                  <div className="k-mono mb-1.5 text-[11px] uppercase tracking-[0.12em] text-[var(--k-t3)]">
                    Confirmed Decisions ({pendingRecord.extracted.decisions.length})
                  </div>
                  <ul className="space-y-1 text-[11.5px] text-[var(--k-t2)]">
                    {pendingRecord.extracted.decisions.map((d) => (
                      <li key={d} className="flex items-start gap-2 rounded-lg bg-[var(--k-inset)] px-3 py-1.5">
                        <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-[var(--k-cyan)]" />
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {pendingRecord.extracted.risks.length > 0 ? (
                <div>
                  <div className="k-mono mb-1.5 text-[11px] uppercase tracking-[0.12em] text-[var(--k-amber)]">
                    Detected Risks ({pendingRecord.extracted.risks.length})
                  </div>
                  <ul className="space-y-1 text-[11.5px] text-[var(--k-t2)]">
                    {pendingRecord.extracted.risks.map((r) => (
                      <li key={r} className="flex items-start gap-2 rounded-lg border border-[var(--k-amber)]/25 bg-[var(--k-inset)] px-3 py-1.5">
                        <AlertTriangle size={13} className="mt-0.5 shrink-0 text-[var(--k-amber)]" />
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div>
                <div className="k-mono mb-1.5 text-[11px] uppercase tracking-[0.12em] text-[var(--k-t3)]">
                  Staged Action Items — Select to Commit
                </div>
                <div className="space-y-1.5">
                  {pendingRecord.extracted.actions.map((act) => {
                    const checked = Boolean(selectedIds[act.id]);
                    return (
                      <label
                        key={act.id}
                        className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5 hover:border-[var(--k-cyan)]/40"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedIds((prev) => ({ ...prev, [act.id]: !prev[act.id] }))
                          }
                          className="mt-0.5 h-4 w-4 accent-[var(--k-cyan)]"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12px] font-semibold text-[var(--k-t1)]">{act.title}</span>
                          <span className="mt-0.5 block k-mono text-[10px] text-[var(--k-t3)]">
                            {act.category} · Due: {act.dueHint} · Priority P{act.priority}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {pendingRecord.extracted.followUpDraft ? (
                <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="k-mono text-[11px] uppercase tracking-[0.12em] text-[var(--k-t3)]">
                      Draft Follow-Up Recap
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleCopyFollowUp(pendingRecord.extracted.followUpDraft)}
                    >
                      <ClipboardCopy size={12} /> Copy draft
                    </Button>
                  </div>
                  <pre className="mt-2 whitespace-pre-wrap font-sans text-[11.5px] leading-relaxed text-[var(--k-t2)]">
                    {pendingRecord.extracted.followUpDraft}
                  </pre>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--k-line)] pt-3">
                <Button variant="ghost" onClick={() => setPendingRecord(null)}>
                  Discard
                </Button>
                <Button variant="primary" onClick={handleApproveSelected}>
                  <ShieldCheck size={14} /> Approve &amp; Add Selected to Today’s Plan
                </Button>
              </div>
            </div>
          )}
        </Panel>
      </div>

      {/* Approved Meeting History */}
      {history.length > 0 ? (
        <Panel>
          <SectionHead
            title="Processed Meeting Memory"
            subtitle="Previously reviewed client discussions committed into Flux"
            action={<Chip tone="neutral">{history.length} logged</Chip>}
          />
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {history.slice(0, 6).map((item) => (
              <div key={item.id} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[12px] font-bold text-[var(--k-t1)]">{item.title}</span>
                  <Chip tone="cyan">Approved</Chip>
                </div>
                <div className="mt-0.5 k-mono text-[10px] text-[var(--k-t3)]">
                  {item.companyName} · {item.date} · {item.approvedActionIds.length} action(s) added
                </div>
                <p className="mt-1.5 text-[11.5px] text-[var(--k-t2)]">{item.extracted.summary}</p>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}
    </div>
  );
};
