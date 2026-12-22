import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Scale,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { Button, Chip, Panel, SectionHead, toneVar } from '../../ui';
import { cx } from '../../format';
import { ApiError, api, type FluxRawBoardMeeting } from '../../api';
import {
  BOARD_PRESETS,
  FLUX_ADVISORS,
  buildBoardMinutesMarkdown,
  estimateBoardCalls,
  runLocalBoardSession,
  type BoardActionItem,
  type BoardAdvisorResponse,
  type BoardSessionResult,
} from '../../../lib/flux-ops-tools';
import { triggerBrowserDownload } from '../../../lib/export-helpers';

const STORAGE_KEY = 'karm.flux.board.latest.v1';

function loadLatestSession(): BoardSessionResult | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BoardSessionResult;
    return parsed && Array.isArray(parsed.advisors) ? parsed : null;
  } catch {
    return null;
  }
}

function mapLiveMeetingToSession(meeting: FluxRawBoardMeeting, evidence: string): BoardSessionResult {
  const advisors: BoardAdvisorResponse[] = meeting.advisors.map((row) => {
    const meta = FLUX_ADVISORS.find((a) => a.id === row.id);
    if (!row.ok || !row.advice) {
      return {
        id: row.id,
        title: row.title || meta?.title || row.id,
        tone: meta?.tone ?? 'cyan',
        priority: 'Low',
        confidence: 'Low',
        keyObservation: row.error || 'Advisor response unavailable for this run.',
        opportunityOrRisk: 'Unable to complete this advisor check from the live model provider.',
        recommendedAction: 'Retry once model routing is healthy or inspect provider status.',
        expectedImpact: 'Unverified for this run.',
        missingDataOrAssumptions: 'Model response did not complete.',
        ...(meta?.disclaimer ? { disclaimer: meta.disclaimer } : {}),
      };
    }
    const disclaimer = row.advice.disclaimer ?? meta?.disclaimer;
    return {
      id: row.id,
      title: row.title || meta?.title || row.id,
      tone: meta?.tone ?? 'cyan',
      priority: row.advice.priority ?? 'Medium',
      confidence: row.advice.confidence ?? 'Medium',
      keyObservation: row.advice.keyObservation ?? '',
      opportunityOrRisk: row.advice.opportunityOrRisk ?? '',
      recommendedAction: row.advice.recommendedAction ?? '',
      expectedImpact: row.advice.expectedImpact ?? '',
      missingDataOrAssumptions: row.advice.missingDataOrAssumptions ?? '',
      ...(disclaimer ? { disclaimer } : {}),
    };
  });

  const rankedActions: BoardActionItem[] = (meeting.synthesis?.rankedActions ?? []).map((a, idx) => ({
    id: `live-bact-${idx + 1}`,
    action: a.action,
    priority: a.priority,
    advisors: a.advisors,
    status: 'proposed',
  }));

  return {
    id: `live-${Date.now().toString(36)}`,
    question: meeting.question,
    evidenceSummary: evidence.trim().slice(0, 320),
    origin: 'live_server',
    createdAt: meeting.timestamp,
    estimatedCalls: meeting.callsUsed,
    advisors,
    conflicts: meeting.synthesis?.conflicts ?? (meeting.synthesis?.error ? [`Chair synthesis unavailable: ${meeting.synthesis.error}`] : ['No cross-advisor conflicts flagged.']),
    tradeoffs: meeting.synthesis?.tradeoffs ?? [],
    dissent: meeting.synthesis?.dissent ?? [],
    rankedActions,
  };
}

export interface AdvisoryBoardPanelProps {
  isServerBacked?: boolean;
  notify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
  onQueueAudit?: (action: string, summary: string) => void;
}

const PRIORITY_TONE: Record<BoardActionItem['priority'], 'rose' | 'amber' | 'neutral'> = {
  High: 'rose',
  Medium: 'amber',
  Low: 'neutral',
};

export const AdvisoryBoardPanel: React.FC<AdvisoryBoardPanelProps> = ({
  isServerBacked = false,
  notify,
  onQueueAudit,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(['financial', 'risk', 'sales', 'legal']);
  const [question, setQuestion] = useState(
    'Should we offer 45-day credit terms on the NH-46 120 MT TMT addendum, or hold for partial advance?',
  );
  const [evidence, setEvidence] = useState(
    'Current receivables have 3 overdue invoices. Site programme deadline is 18 Dec. Client has strong history but slower retention release.',
  );
  const [confirmCost, setConfirmCost] = useState(false);
  const [session, setSession] = useState<BoardSessionResult | null>(() => loadLatestSession());
  const [rawMeeting, setRawMeeting] = useState<FluxRawBoardMeeting | null>(null);
  const [serverEstimate, setServerEstimate] = useState<number | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const localEstimate = useMemo(() => estimateBoardCalls(selectedIds), [selectedIds]);
  const estimatedCalls = serverEstimate ?? localEstimate;
  const requiresConfirm = estimatedCalls > 6;

  useEffect(() => {
    if (!isServerBacked) {
      setServerEstimate(null);
      return;
    }
    let cancelled = false;
    api
      .fluxBoardEstimate(selectedIds)
      .then((res) => {
        if (!cancelled && typeof res.estimatedCalls === 'number') setServerEstimate(res.estimatedCalls);
      })
      .catch(() => {
        if (!cancelled) setServerEstimate(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isServerBacked, selectedIds]);

  const toggleAdvisor = (id: string) => {
    setConfirmCost(false);
    setSelectedIds((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id],
    );
  };

  const applyPreset = (ids: string[]) => {
    setConfirmCost(false);
    setSelectedIds(ids);
  };

  const persistSession = (next: BoardSessionResult) => {
    setSession(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* ignore storage quota errors */
    }
  };

  const handleRun = async () => {
    if (!question.trim()) {
      notify('Enter a decision question for the Advisory Board.', 'warning');
      return;
    }
    if (requiresConfirm && !confirmCost) {
      notify(`This council uses ${estimatedCalls} model calls. Tick the confirmation box first.`, 'warning');
      return;
    }

    setRunning(true);
    setFallbackReason(null);

    if (isServerBacked) {
      try {
        const meeting = await api.fluxBoardRun({
          question: question.trim(),
          advisors: selectedIds,
          evidence: evidence.trim(),
          confirmedCalls: requiresConfirm && confirmCost ? estimatedCalls : null,
        });
        const anySucceeded = meeting.advisors.some((r) => r.ok);
        if (anySucceeded) {
          setRawMeeting(meeting);
          const next = mapLiveMeetingToSession(meeting, evidence);
          persistSession(next);
          onQueueAudit?.('board.meeting', `Live ${next.advisors.length}-advisor council ran on "${question.slice(0, 64)}"`);
          setRunning(false);
          notify(`Live Advisory Board synthesis ready (${next.advisors.length} advisors).`, 'success');
          return;
        }
        const firstErr = meeting.advisors.find((r) => !r.ok && r.error)?.error || 'No live model provider responded';
        setFallbackReason(firstErr);
      } catch (err) {
        if (err instanceof ApiError && err.code === 'CONFIRM_COST') {
          setConfirmCost(false);
          setRunning(false);
          notify(err.message, 'warning');
          return;
        }
        setFallbackReason(err instanceof Error ? err.message : 'Live Flux council unavailable');
      }
    }

    window.setTimeout(() => {
      setRawMeeting(null);
      const next = runLocalBoardSession({
        question,
        advisorIds: selectedIds,
        evidence,
      });
      persistSession(next);
      onQueueAudit?.('board.meeting', `${next.advisors.length}-advisor council ran on "${question.slice(0, 64)}"`);
      setRunning(false);
      notify(
        isServerBacked
          ? 'Local fallback ready — configure a live model key on Flux for server council.'
          : `Advisory Board synthesis ready (${next.advisors.length} advisors).`,
        isServerBacked ? 'info' : 'success',
      );
    }, 150);
  };

  const handleApproveAction = async (actionId: string) => {
    if (isServerBacked && rawMeeting && session?.origin === 'live_server') {
      try {
        const res = await api.fluxBoardTasks(rawMeeting);
        notify(`Queued ${res.proposals.length} task proposal(s) on Flux Approvals.`, 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not queue task proposal on Flux.', 'warning');
      }
    }
    setSession((prev) => {
      if (!prev) return prev;
      const next: BoardSessionResult = {
        ...prev,
        rankedActions: prev.rankedActions.map((a) =>
          a.id === actionId ? { ...a, status: a.status === 'approved_task' ? 'proposed' : 'approved_task' } : a,
        ),
      };
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
    onQueueAudit?.('proposal.task_queued', `Board action ${actionId} queued for approval`);
    if (!(isServerBacked && rawMeeting && session?.origin === 'live_server')) {
      notify('Action status updated in board minutes.', 'success');
    }
  };

  const handleExportMinutes = async () => {
    if (!session) return;
    let md = buildBoardMinutesMarkdown(session);
    if (isServerBacked && rawMeeting && session.origin === 'live_server') {
      try {
        const { minutes } = await api.fluxBoardMinutes(rawMeeting);
        md = [
          `# Flux Advisory Board Minutes (${minutes.date})`,
          '',
          `## Agenda`,
          ...minutes.agenda.map((a) => `- ${a.topic}`),
          '',
          `## Attendees (${minutes.attendees.length})`,
          ...minutes.attendees.map((a) => `- ${a.title}`),
          '',
          `## Action Items`,
          ...minutes.actionItems.map((i) => `- [${i.priority}] ${i.id}: ${i.action} (owner: ${i.owner}, status: ${i.status})`),
          '',
          `## Conflicts`,
          ...minutes.conflicts.map((c) => `- ${c}`),
          '',
          `## Trade-offs`,
          ...minutes.tradeoffs.map((t) => `- ${t}`),
          '',
          `## Dissent`,
          ...minutes.dissent.map((d) => `- ${d}`),
        ].join('\n');
      } catch {
        /* keep local markdown rendering if minutes endpoint fails */
      }
    }
    triggerBrowserDownload(`flux-board-minutes-${session.id}.md`, md, 'text/markdown;charset=utf-8');
    onQueueAudit?.('board.minutes_exported', `Exported board minutes ${session.id}`);
    notify('Board minutes downloaded as Markdown.', 'success');
  };

  return (
    <div className="space-y-4">
      <Panel className="p-5">
        <SectionHead
          eyebrow="12-Advisor Executive Council"
          title="Stress-test big decisions before committing."
          subtitle={
            isServerBacked
              ? 'Connected to Flux backend council. Falls back to structured local rules if no live model key is configured.'
              : 'Select advisors by domain, preview the call budget, surface conflicts and dissent, and export approval-ready minutes. Demo synthesis uses structured local rules until the live Flux server is connected.'
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={isServerBacked ? 'cyan' : 'neutral'} dot>
                {isServerBacked ? 'Live Flux API' : 'Demo rules'}
              </Chip>
              <Chip tone={requiresConfirm ? 'amber' : 'cyan'} dot>
                {estimatedCalls} call{estimatedCalls === 1 ? '' : 's'} est.
              </Chip>
              {session ? (
                <Button size="sm" onClick={() => void handleExportMinutes()}>
                  <Download size={13} /> Export Minutes
                </Button>
              ) : null}
            </div>
          }
        />

        {fallbackReason ? (
          <div className="mt-3 rounded-xl border border-[var(--k-amber)]/35 bg-[var(--k-inset)] px-3.5 py-2.5 text-[12px] text-[var(--k-amber)]">
            Local fallback — configure a model key on Flux for live council ({fallbackReason}).
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          {BOARD_PRESETS.map((preset) => {
            const active =
              preset.advisorIds.length === selectedIds.length &&
              preset.advisorIds.every((id) => selectedIds.includes(id));
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => applyPreset(preset.advisorIds)}
                className={cx(
                  'rounded-xl border px-3 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]',
                  active
                    ? 'border-[var(--k-cyan)] text-[var(--k-t1)]'
                    : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:text-[var(--k-t1)]',
                )}
                style={active ? { background: 'color-mix(in srgb, var(--k-cyan) 14%, transparent)' } : undefined}
              >
                <div className="text-[12px] font-semibold">{preset.label}</div>
                <div className="text-[10.5px] k-faint">{preset.description}</div>
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {FLUX_ADVISORS.map((advisor) => {
            const picked = selectedIds.includes(advisor.id);
            const color = toneVar(advisor.tone);
            return (
              <button
                key={advisor.id}
                type="button"
                aria-pressed={picked}
                onClick={() => toggleAdvisor(advisor.id)}
                className={cx(
                  'flex flex-col items-start rounded-xl border p-3 text-left transition-[transform,opacity,background-color,border-color,color,box-shadow] focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]',
                  picked
                    ? 'text-[var(--k-t1)]'
                    : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] opacity-75 hover:opacity-100',
                )}
                style={
                  picked
                    ? {
                        borderColor: `color-mix(in srgb, ${color} 55%, transparent)`,
                        background: `color-mix(in srgb, ${color} 10%, var(--k-panel-solid))`,
                      }
                    : undefined
                }
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-[12px] font-bold tracking-[-0.01em]">{advisor.shortTitle}</span>
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: picked ? color : 'var(--k-line-strong)' }}
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1 text-[11px] leading-[1.45] k-faint">{advisor.scope}</p>
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          <div>
            <label htmlFor="flux-board-question" className="k-eyebrow mb-1.5 block">
              Decision question
            </label>
            <textarea
              id="flux-board-question"
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="k-input k-textarea w-full text-[13px]"
              placeholder="What decision should the Advisory Board stress-test?"
            />
          </div>
          <div>
            <label htmlFor="flux-board-evidence" className="k-eyebrow mb-1.5 block">
              Supporting facts / Zoho excerpts (optional)
            </label>
            <textarea
              id="flux-board-evidence"
              rows={3}
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              className="k-input k-textarea w-full text-[13px]"
              placeholder="Paste relevant dates, site status, PO clauses, or invoice notes (no PAN/Aadhaar)."
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--k-line)] pt-4">
          <div className="flex flex-wrap items-center gap-3 text-[12px] k-muted">
            <span className="flex items-center gap-1.5">
              <Users size={13} className="text-[var(--k-cyan)]" /> {selectedIds.length} of 12 advisors selected
            </span>
            {requiresConfirm ? (
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--k-amber)]/35 px-2.5 py-1 text-[11.5px] text-[var(--k-amber)]">
                <input
                  type="checkbox"
                  checked={confirmCost}
                  onChange={(e) => setConfirmCost(e.target.checked)}
                />
                Confirm {estimatedCalls} calls (budget gate &gt; 6)
              </label>
            ) : null}
          </div>
          <Button
            variant="primary"
            onClick={handleRun}
            disabled={running || (requiresConfirm && !confirmCost)}
          >
            <Sparkles size={14} /> {running ? 'Synthesizing…' : 'Run Advisory Council'}
          </Button>
        </div>
      </Panel>

      {session ? (
        <div className="space-y-4">
          <div className="grid gap-3 lg:grid-cols-3">
            <Panel className="p-4">
              <div className="flex items-center gap-2 text-[12px] font-bold text-[var(--k-amber)]">
                <AlertTriangle size={14} /> Conflicts ({session.conflicts.length})
              </div>
              <ul className="mt-2.5 space-y-2 text-[12.5px] leading-[1.55] text-[var(--k-t2)]">
                {session.conflicts.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </Panel>
            <Panel className="p-4">
              <div className="flex items-center gap-2 text-[12px] font-bold text-[var(--k-cyan)]">
                <Scale size={14} /> Trade-offs ({session.tradeoffs.length})
              </div>
              <ul className="mt-2.5 space-y-2 text-[12.5px] leading-[1.55] text-[var(--k-t2)]">
                {session.tradeoffs.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </Panel>
            <Panel className="p-4">
              <div className="flex items-center gap-2 text-[12px] font-bold text-[var(--k-rose)]">
                <ShieldCheck size={14} /> Dissent &amp; Caution
              </div>
              <ul className="mt-2.5 space-y-2 text-[12.5px] leading-[1.55] text-[var(--k-t2)]">
                {session.dissent.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </Panel>
          </div>

          <Panel className="p-5">
            <SectionHead
              eyebrow="Chair synthesis · Approval gated"
              title="Ranked action proposals"
              subtitle="Nothing becomes a live task or Zoho write until explicitly approved."
              action={<Chip tone="violet">{session.origin === 'live_server' ? 'Live council' : 'Structured demo'}</Chip>}
            />
            <div className="mt-3 space-y-2">
              {session.rankedActions.map((act) => (
                <div
                  key={act.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip tone={PRIORITY_TONE[act.priority]}>{act.priority}</Chip>
                      <span className="k-mono text-[10.5px] uppercase tracking-[0.08em] k-faint">
                        {act.advisors.join(', ')}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[13px] font-medium text-[var(--k-t1)]">{act.action}</p>
                  </div>
                  <Button
                    size="sm"
                    variant={act.status === 'approved_task' ? 'default' : 'primary'}
                    onClick={() => handleApproveAction(act.id)}
                  >
                    <CheckCircle2 size={13} />
                    {act.status === 'approved_task' ? 'Queued (undo)' : 'Queue Task Proposal'}
                  </Button>
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="p-5">
            <SectionHead eyebrow="Individual briefs" title="Advisor opinions" />
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {session.advisors.map((a) => (
                <div key={a.id} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-[var(--k-t1)]">{a.title}</span>
                    <div className="flex items-center gap-1.5">
                      <Chip tone={PRIORITY_TONE[a.priority]}>{a.priority}</Chip>
                      <Chip tone="neutral">{a.confidence} conf.</Chip>
                    </div>
                  </div>
                  <p className="mt-2 text-[12.5px] leading-[1.5] text-[var(--k-t2)]">{a.keyObservation}</p>
                  <p className="mt-1.5 text-[12px] leading-[1.5] text-[var(--k-t3)]">
                    <strong className="text-[var(--k-t1)]">Next step:</strong> {a.recommendedAction}
                  </p>
                  <p className="mt-1 text-[11.5px] k-faint">
                    <strong>Missing data:</strong> {a.missingDataOrAssumptions}
                  </p>
                  {a.disclaimer ? (
                    <p className="mt-2 rounded-lg border border-[var(--k-amber)]/30 px-2.5 py-1.5 text-[11px] text-[var(--k-amber)]">
                      {a.disclaimer}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </Panel>
        </div>
      ) : null}
    </div>
  );
};
