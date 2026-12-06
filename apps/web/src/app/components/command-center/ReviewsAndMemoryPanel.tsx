import React, { useMemo, useState } from 'react';
import {
  Brain,
  Check,
  CheckCircle2,
  Download,
  FileText,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Button, Panel, SectionHead } from '../../ui';
import type {
  CollaborationRole,
  FluxCommandState,
  MemoryCategory,
} from '../../../lib/flux-command-types';
import {
  buildReviewBriefing,
  exportCommandPlanMarkdown,
  extractPostMeetingActions,
} from '../../../lib/flux-command-engine';

export interface ReviewsAndMemoryPanelProps {
  state: FluxCommandState;
  onAcceptRecommendation: (recId: string) => void;
  onRejectRecommendation: (recId: string) => void;
  onActionSignal: (signalId: string, mode: 'outreach' | 'boost' | 'task' | 'dismiss') => void;
  onApplyReviewAdjustment: (cadence: 'daily' | 'weekly' | 'monthly') => void;
  onAddMemory: (input: {
    category: MemoryCategory;
    title: string;
    content: string;
    tags: string[];
    addExtractedToToday: boolean;
  }) => void;
  onToggleMemoryVerified: (memId: string) => void;
  onDeleteMemory: (memId: string) => void;
  onChangeRole: (role: CollaborationRole) => void;
  onToggleOutboundGuard: () => void;
  onResetWorkspaceData: () => void;
}

const MEMORY_CATEGORIES: Array<{ id: MemoryCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All Memory' },
  { id: 'meeting_note', label: 'Meeting Notes' },
  { id: 'business_profile', label: 'Business Profile' },
  { id: 'offer_pricing', label: 'Offer & Pricing' },
  { id: 'icp', label: 'ICP' },
  { id: 'winning_message', label: 'Winning Copy' },
  { id: 'objection', label: 'Objections' },
  { id: 'playbook', label: 'Playbooks' },
  { id: 'lesson_learned', label: 'Lessons Learned' },
];

const ROLES: CollaborationRole[] = ['Owner', 'Sales Lead', 'Account Strategist', 'Operations Analyst'];

export const ReviewsAndMemoryPanel: React.FC<ReviewsAndMemoryPanelProps> = ({
  state,
  onAcceptRecommendation,
  onRejectRecommendation,
  onActionSignal,
  onApplyReviewAdjustment,
  onAddMemory,
  onToggleMemoryVerified,
  onDeleteMemory,
  onChangeRole,
  onToggleOutboundGuard,
  onResetWorkspaceData,
}) => {
  const [cadence, setCadence] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [memFilter, setMemFilter] = useState<MemoryCategory | 'all'>('all');
  const [showAddMem, setShowAddMem] = useState(false);
  const [memCategory, setMemCategory] = useState<MemoryCategory>('meeting_note');
  const [memTitle, setMemTitle] = useState('');
  const [memContent, setMemContent] = useState('');
  const [addExtractedToToday, setAddExtractedToToday] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);

  const briefing = useMemo(() => buildReviewBriefing(state, cadence), [state, cadence]);

  const extractedPreview = useMemo(
    () => (memCategory === 'meeting_note' && memContent.trim().length > 12 ? extractPostMeetingActions(memContent) : []),
    [memCategory, memContent],
  );

  const filteredMemory = useMemo(
    () => (memFilter === 'all' ? state.memory : state.memory.filter((m) => m.category === memFilter)),
    [state.memory, memFilter],
  );

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportMarkdown = () => {
    const md = exportCommandPlanMarkdown(state);
    downloadFile(`flux-command-brief-${new Date().toISOString().slice(0, 10)}.md`, md, 'text/markdown;charset=utf-8');
  };

  const handleExportJson = () => {
    downloadFile(
      `flux-command-state-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(state, null, 2),
      'application/json;charset=utf-8',
    );
  };

  const handleSaveMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memTitle.trim() || !memContent.trim()) return;
    onAddMemory({
      category: memCategory,
      title: memTitle.trim(),
      content: memContent.trim(),
      tags: [memCategory.replace('_', '-')],
      addExtractedToToday: memCategory === 'meeting_note' && addExtractedToToday,
    });
    setMemTitle('');
    setMemContent('');
    setShowAddMem(false);
  };

  return (
    <div className="space-y-4">
      {/* Automated Review Briefing Cadence */}
      <Panel className="p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--k-cyan)] font-medium">
              <FileText className="w-3.5 h-3.5" />
              <span>Automated Review Briefing</span>
            </div>
            <h3 className="text-[15px] font-semibold text-[var(--k-t1)] mt-0.5">{briefing.headline}</h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['daily', 'weekly', 'monthly'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCadence(c)}
                className={`px-3 py-1 rounded-lg text-[12px] font-medium capitalize whitespace-nowrap shrink-0 border transition-colors ${
                  cadence === c
                    ? 'bg-[var(--k-cyan)]/15 border-[var(--k-cyan)]/50 text-[var(--k-t1)]'
                    : 'bg-[var(--k-inset)] border-[var(--k-line)] text-[var(--k-t2)]'
                }`}
              >
                {c} Review
              </button>
            ))}
            <Button variant="default" size="sm" className="whitespace-nowrap shrink-0" onClick={handleExportMarkdown}>
              <Download className="w-3.5 h-3.5" />
              Export MD
            </Button>
            <Button variant="ghost" size="sm" className="whitespace-nowrap shrink-0" onClick={handleExportJson}>
              JSON
            </Button>
          </div>
        </div>

        <p className="text-[12.5px] text-[var(--k-t2)]">{briefing.summary}</p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[12px]">
          <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-1">
            <div className="text-[10.5px] uppercase tracking-wider text-[var(--k-cyan)]">Highlights</div>
            <ul className="space-y-1 text-[var(--k-t1)]">
              {briefing.highlights.map((h, i) => (
                <li key={i}>· {h}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-1">
            <div className="text-[10.5px] uppercase tracking-wider text-[var(--k-amber)]">Risks & Escalations</div>
            <ul className="space-y-1 text-[var(--k-t2)]">
              {briefing.risksAndEscalations.map((r, i) => (
                <li key={i}>· {r}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-1">
            <div className="text-[10.5px] uppercase tracking-wider text-[var(--k-violet)]">Recommended Adjustments</div>
            <ul className="space-y-1 text-[var(--k-t1)]">
              {briefing.adjustments.map((a, i) => (
                <li key={i}>· {a}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[var(--k-line)]">
          <span className="text-[12px] text-[var(--k-t2)]">
            <span className="text-[var(--k-t1)] font-medium">Next decision: </span>
            {briefing.nextStep}
          </span>
          <Button
            variant="primary"
            size="sm"
            className="whitespace-nowrap shrink-0"
            onClick={() => onApplyReviewAdjustment(cadence)}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Apply Adjusted Plan
          </Button>
        </div>
      </Panel>

      {/* Recommendations + Signals 2-Column Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Panel className="xl:col-span-7 p-4 space-y-3">
          <SectionHead
            title="Adaptive Decision Queue"
            subtitle="Transparent recommendation format — Accept applies live plan patch; Reject logs rationale"
          />
          <div className="space-y-2.5">
            {state.recommendations.map((rec) => (
              <div
                key={rec.id}
                className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-2 text-[12px]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-[var(--k-t1)] text-[13px]">{rec.title}</div>
                  <span className="text-[11px] text-[var(--k-t3)] k-num tabular-nums whitespace-nowrap shrink-0">
                    {rec.confidenceScore}% conf · {rec.status}
                  </span>
                </div>
                <div className="space-y-1 text-[var(--k-t2)]">
                  <div>
                    <span className="text-[var(--k-t1)] font-medium">Recommendation: </span>
                    {rec.recommendation}
                  </div>
                  <div>
                    <span className="text-[var(--k-t1)] font-medium">Reason: </span>
                    {rec.reason}
                  </div>
                  <div>
                    <span className="text-[var(--k-t1)] font-medium">Evidence: </span>
                    {rec.supportingEvidence.join(' · ')}
                  </div>
                  <div>
                    <span className="text-[var(--k-t1)] font-medium">Expected Impact: </span>
                    {rec.expectedImpact}
                  </div>
                </div>
                {rec.status === 'pending' && (
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--k-line)]">
                    <span className="text-[11.5px] text-[var(--k-t3)]">{rec.actionRequired}</span>
                    <div className="flex gap-1.5 shrink-0">
                      <Button variant="ghost" size="sm" onClick={() => onRejectRecommendation(rec.id)}>
                        <X className="w-3.5 h-3.5" />
                        Reject
                      </Button>
                      <Button variant="primary" size="sm" onClick={() => onAcceptRecommendation(rec.id)}>
                        <Check className="w-3.5 h-3.5" />
                        Accept
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="xl:col-span-5 p-4 space-y-3">
          <SectionHead
            title="Live Signals & Triggers"
            subtitle="Market and prospect signals converted directly into executable actions"
          />
          <div className="space-y-2.5">
            {state.signals.map((sig) => (
              <div
                key={sig.id}
                className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-1.5 text-[12px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--k-t1)]">{sig.companyName}</span>
                  <span className="text-[11px] text-[var(--k-t3)] whitespace-nowrap shrink-0">
                    {sig.epistemicStatus} · {sig.urgency} · {sig.status}
                  </span>
                </div>
                <div className="text-[var(--k-t1)]">{sig.title}</div>
                <p className="text-[var(--k-t2)]">{sig.whyItMatters}</p>
                {sig.status === 'new' && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <Button variant="default" size="sm" onClick={() => onActionSignal(sig.id, 'outreach')}>
                      Draft Response
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => onActionSignal(sig.id, 'boost')}>
                      Boost Priority
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => onActionSignal(sig.id, 'task')}>
                      Add to Today
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => onActionSignal(sig.id, 'dismiss')}>
                      Dismiss
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {/* Persistent Business Memory + Governance & Audit Trail */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Panel className="xl:col-span-7 p-4 space-y-3">
          <SectionHead
            title="Persistent Business Memory"
            subtitle="Verified playbooks, ICP definitions, objections, and meeting notes with auto action extraction"
            action={
              <Button
                variant="default"
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => setShowAddMem((p) => !p)}
              >
                <Plus className="w-3.5 h-3.5" />
                Add Memory / Note
              </Button>
            }
          />

          <div className="flex flex-wrap gap-1.5">
            {MEMORY_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setMemFilter(cat.id)}
                className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  memFilter === cat.id
                    ? 'bg-[var(--k-cyan)]/15 border-[var(--k-cyan)]/50 text-[var(--k-t1)]'
                    : 'bg-[var(--k-inset)] border-[var(--k-line)] text-[var(--k-t2)]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {showAddMem && (
            <form
              onSubmit={handleSaveMemory}
              className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-2.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={memCategory}
                  onChange={(e) => setMemCategory(e.target.value as MemoryCategory)}
                  className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
                >
                  {MEMORY_CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={memTitle}
                  onChange={(e) => setMemTitle(e.target.value)}
                  placeholder="Title (e.g., Dilip Buildcon Procurement Call)"
                  required
                  className="sm:col-span-2 rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
                />
              </div>
              <textarea
                rows={3}
                value={memContent}
                onChange={(e) => setMemContent(e.target.value)}
                placeholder="Paste meeting notes, objection handling insight, or strategic decision. Sentences with action verbs auto-extract into Today's Plan."
                required
                className="w-full rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
              />
              {extractedPreview.length > 0 && (
                <div className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-cyan)]/40 p-2.5 text-[11.5px] space-y-1">
                  <div className="text-[var(--k-cyan)] font-medium">
                    Detected Post-Meeting Actions ({extractedPreview.length}):
                  </div>
                  <ul className="space-y-0.5 text-[var(--k-t2)]">
                    {extractedPreview.map((act, idx) => (
                      <li key={idx}>· {act}</li>
                    ))}
                  </ul>
                  <label className="flex items-center gap-2 text-[var(--k-t1)] pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addExtractedToToday}
                      onChange={(e) => setAddExtractedToToday(e.target.checked)}
                      className="rounded accent-[var(--k-cyan)]"
                    />
                    <span>Automatically add extracted actions to Today’s Plan</span>
                  </label>
                </div>
              )}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setShowAddMem(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Save to Memory
                </Button>
              </div>
            </form>
          )}

          <div className="space-y-2">
            {filteredMemory.map((item) => (
              <div
                key={item.id}
                className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-1.5 text-[12px]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--k-t1)] flex items-center gap-1.5">
                      <Brain className="w-3.5 h-3.5 text-[var(--k-cyan)] shrink-0" />
                      <span>{item.title}</span>
                    </div>
                    <div className="text-[11px] text-[var(--k-t3)]">
                      {item.category.replace('_', ' ')} · {item.owner} · {item.updatedAt.slice(0, 10)} ·{' '}
                      {item.verified ? 'Verified' : 'Unverified'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleMemoryVerified(item.id)}
                      className="p-1 text-[var(--k-t3)] hover:text-[var(--k-cyan)]"
                      title={item.verified ? 'Mark unverified' : 'Mark verified'}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMemory(item.id)}
                      className="p-1 text-[var(--k-t3)] hover:text-[var(--k-rose)]"
                      title="Delete memory record"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-[var(--k-t2)] leading-relaxed">{item.content}</p>
              </div>
            ))}
          </div>
        </Panel>

        {/* Governance, Team Collaboration & Immutable Audit Trail */}
        <div className="xl:col-span-5 space-y-4">
          <Panel className="p-4 space-y-3">
            <SectionHead
              title="Team Governance & Privacy Controls"
              subtitle="Role-based permissions, outbound consent gate, and data retention"
            />
            <div className="space-y-2.5 text-[12px]">
              <label className="block space-y-1">
                <span className="text-[11px] uppercase tracking-wider text-[var(--k-t3)]">Active Workspace Role</span>
                <select
                  value={state.activeRole}
                  onChange={(e) => onChangeRole(e.target.value as CollaborationRole)}
                  className="w-full rounded-md bg-[var(--k-inset)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12.5px] text-[var(--k-t1)]"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center justify-between gap-2 rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] px-3 py-2 cursor-pointer">
                <span className="flex items-center gap-2 text-[var(--k-t1)]">
                  <Shield className="w-3.5 h-3.5 text-[var(--k-cyan)] shrink-0" />
                  Require human approval before logging outbound touches
                </span>
                <input
                  type="checkbox"
                  checked={state.requireOutboundApproval}
                  onChange={onToggleOutboundGuard}
                  className="rounded accent-[var(--k-cyan)]"
                />
              </label>

              <div className="pt-1 flex items-center justify-between gap-2">
                <span className="text-[11.5px] text-[var(--k-t3)]">Workspace Data Retention</span>
                {confirmReset ? (
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="default" className="!border-[var(--k-rose)]/50 !text-[var(--k-rose)]"
                      size="sm"
                      onClick={() => {
                        onResetWorkspaceData();
                        setConfirmReset(false);
                      }}
                    >
                      Confirm Reset
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirmReset(false)}>
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="whitespace-nowrap shrink-0"
                    onClick={() => setConfirmReset(true)}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Local Data
                  </Button>
                )}
              </div>
            </div>
          </Panel>

          <Panel className="p-4 space-y-3">
            <SectionHead
              title="Immutable Audit Trail"
              subtitle={`${state.auditTrail.length} recorded governance & execution events`}
            />
            <div className="max-h-[360px] overflow-y-auto divide-y divide-[var(--k-line)]">
              {state.auditTrail.slice(0, 20).map((entry) => (
                <div key={entry.id} className="py-2 text-[12px] space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[var(--k-t1)]">{entry.action}</span>
                    <span className="text-[11px] text-[var(--k-t3)] k-num tabular-nums whitespace-nowrap shrink-0">
                      {entry.timestamp.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  <div className="text-[var(--k-t2)]">{entry.detail}</div>
                  <div className="text-[11px] text-[var(--k-t3)]">
                    {entry.actor} · {entry.role} · {entry.category}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
};
