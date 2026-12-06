import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  CheckCircle2,
  Copy,
  FileCheck2,
  Lock,
  Mail,
  MessageSquare,
  Plus,
  Printer,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  KARM_COLOR_TOKENS,
  STATUS_TAG_MAP,
  calculateDocumentTotals,
  evaluateDocumentSignals,
  formatIndianCurrency,
  formatSeriesNumber,
  verifyHsnCode,
  type DocumentNumberSeries,
  type DocumentSemanticStatus,
  type KarmCompanySettings,
  type KarmDocument,
  type TermsPreset,
  type TermsSection,
} from '@karm/shared';
import { Button, Chip, Panel } from '../../ui';
import { cx } from '../../format';
import { KarmDocumentRenderer } from './KarmDocumentRenderer';
import {
  buildDocumentEmailShareUrl,
  buildDocumentWhatsAppShareUrl,
  exportDocumentAsSelectableA4Pdf,
} from '../../../lib/document-pdf-export';
import { nextRevisionLetter } from '../../../lib/document-system-store';

interface Props {
  doc: KarmDocument;
  allDocs: KarmDocument[];
  seriesList: DocumentNumberSeries[];
  presets: TermsPreset[];
  company: KarmCompanySettings;
  onClose: () => void;
  onSaveDraft: (doc: KarmDocument, reason: string) => Promise<void>;
  onIssueDocument: (doc: KarmDocument, status: DocumentSemanticStatus, reason: string) => Promise<void>;
  onCreateRevision: (doc: KarmDocument, reason: string) => Promise<void>;
  onCancelDocument: (doc: KarmDocument, reason: string) => Promise<void>;
  onSavePreset: (preset: {
    name: string;
    category: TermsPreset['category'];
    description: string;
    sections: TermsSection[];
    summaryRows?: Array<{ label: string; text: string }>;
  }) => Promise<void>;
}

type EditorTab = 'preview' | 'details' | 'items' | 'terms' | 'audit';

export const DocumentStudioModal: React.FC<Props> = ({
  doc: initialDoc,
  allDocs,
  seriesList,
  presets,
  company,
  onClose,
  onSaveDraft,
  onIssueDocument,
  onCreateRevision,
  onCancelDocument,
  onSavePreset,
}) => {
  const [draft, setDraft] = useState<KarmDocument>(() => structuredClone(initialDoc));
  const [activePane, setActivePane] = useState<EditorTab>(initialDoc.lockedAfterIssue ? 'preview' : 'details');
  const [previewScale, setPreviewScale] = useState(0.66);
  const [presetName, setPresetName] = useState('');
  const [presetCategory, setPresetCategory] = useState<TermsPreset['category']>('general');
  const [busy, setBusy] = useState(false);

  // Explicit confirmation dialog state before any write/issue/cancel/preset save
  const [confirmState, setConfirmState] = useState<{
    kind: 'save' | 'issue' | 'revision' | 'cancel' | 'preset';
    title: string;
    summary: string;
    reason: string;
  } | null>(null);

  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (confirmState) setConfirmState(null);
      else onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [confirmState, onClose]);

  const matchingSeries = useMemo(
    () => seriesList.filter((s) => s.documentType === draft.documentType),
    [seriesList, draft.documentType],
  );
  const activeSeries = useMemo(
    () => seriesList.find((s) => s.id === draft.seriesId) ?? matchingSeries[0] ?? seriesList[0],
    [seriesList, matchingSeries, draft.seriesId],
  );

  const totals = useMemo(() => calculateDocumentTotals(draft.lines, draft.taxMode), [draft.lines, draft.taxMode]);
  const evaluation = useMemo(() => evaluateDocumentSignals(draft, allDocs), [draft, allDocs]);
  const isLocked = draft.lockedAfterIssue;

  const updateSeries = (seriesId: string) => {
    const s = seriesList.find((item) => item.id === seriesId);
    if (!s) return;
    setDraft((prev) => ({
      ...prev,
      seriesId: s.id,
      documentNumber:
        prev.numberingMode === 'auto' ? formatSeriesNumber(s, undefined, prev.revisionSuffix) : prev.documentNumber,
    }));
  };

  const updateNumberingMode = (mode: 'auto' | 'manual') => {
    setDraft((prev) => ({
      ...prev,
      numberingMode: mode,
      documentNumber:
        mode === 'auto' && activeSeries
          ? formatSeriesNumber(activeSeries, undefined, prev.revisionSuffix)
          : prev.documentNumber,
    }));
  };

  const updateRevisionSuffix = (suffix: string) => {
    setDraft((prev) => {
      const nextNum =
        prev.numberingMode === 'auto' && activeSeries
          ? formatSeriesNumber(activeSeries, undefined, suffix)
          : prev.documentNumber;
      return { ...prev, revisionSuffix: suffix, documentNumber: nextNum };
    });
  };

  const applyPreset = (presetId: string) => {
    const preset = presets.find((p) => p.id === presetId);
    if (!preset) return;
    setDraft((prev) => ({
      ...prev,
      termsSections: structuredClone(preset.sections),
      ...(preset.summaryRows ? { termsSummaryRows: structuredClone(preset.summaryRows) } : {}),
      ...(preset.annexureIntro ? { termsIntro: preset.annexureIntro } : {}),
      ...(preset.closingNote ? { termsClosingNote: preset.closingNote } : {}),
      termsLayout: preset.category === 'paver' ? 'summary_then_annexure' : 'compact_inline_then_page2',
    }));
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= draft.termsSections.length) return;
    setDraft((prev) => {
      const copy = [...prev.termsSections];
      const [item] = copy.splice(index, 1);
      if (!item) return prev;
      copy.splice(target, 0, item);
      return {
        ...prev,
        termsSections: copy.map((sec, idx) => ({ ...sec, number: String(idx + 1) })),
      };
    });
  };

  const addSection = () => {
    setDraft((prev) => {
      const nextIdx = prev.termsSections.length + 1;
      return {
        ...prev,
        termsLayout: prev.termsLayout === 'notes_only' ? 'compact_inline_then_page2' : prev.termsLayout,
        termsSections: [
          ...prev.termsSections,
          {
            id: `sec-${Date.now()}`,
            number: String(nextIdx),
            title: 'Additional Terms',
            clauses: [{ id: `cl-${Date.now()}`, text: 'Enter clause text here.' }],
          },
        ],
      };
    });
  };

  const deleteSection = (index: number) => {
    setDraft((prev) => {
      const filtered = prev.termsSections.filter((_, i) => i !== index);
      return {
        ...prev,
        termsSections: filtered.map((sec, idx) => ({ ...sec, number: String(idx + 1) })),
      };
    });
  };

  const updateSectionTitle = (index: number, title: string) => {
    setDraft((prev) => ({
      ...prev,
      termsSections: prev.termsSections.map((sec, i) => (i === index ? { ...sec, title } : sec)),
    }));
  };

  const addClause = (secIndex: number) => {
    setDraft((prev) => ({
      ...prev,
      termsSections: prev.termsSections.map((sec, i) =>
        i === secIndex
          ? {
              ...sec,
              clauses: [...sec.clauses, { id: `cl-${Date.now()}-${Math.random()}`, text: 'New clause requirement.' }],
            }
          : sec,
      ),
    }));
  };

  const updateClause = (secIndex: number, clauseIndex: number, patch: { lead?: string; text?: string }) => {
    setDraft((prev) => ({
      ...prev,
      termsSections: prev.termsSections.map((sec, i) =>
        i === secIndex
          ? {
              ...sec,
              clauses: sec.clauses.map((cl, ci) => (ci === clauseIndex ? { ...cl, ...patch } : cl)),
            }
          : sec,
      ),
    }));
  };

  const deleteClause = (secIndex: number, clauseIndex: number) => {
    setDraft((prev) => ({
      ...prev,
      termsSections: prev.termsSections.map((sec, i) =>
        i === secIndex ? { ...sec, clauses: sec.clauses.filter((_, ci) => ci !== clauseIndex) } : sec,
      ),
    }));
  };

  const executeConfirmedAction = async () => {
    if (!confirmState) return;
    setBusy(true);
    try {
      if (confirmState.kind === 'save') {
        await onSaveDraft(draft, confirmState.reason);
      } else if (confirmState.kind === 'issue') {
        const targetStatus: DocumentSemanticStatus =
          draft.status === 'draft' ? 'issued' : draft.status;
        await onIssueDocument(draft, targetStatus, confirmState.reason);
        setDraft((prev) => ({ ...prev, status: targetStatus, lockedAfterIssue: true }));
      } else if (confirmState.kind === 'revision') {
        await onCreateRevision(draft, confirmState.reason);
      } else if (confirmState.kind === 'cancel') {
        await onCancelDocument(draft, confirmState.reason);
        setDraft((prev) => ({ ...prev, status: 'cancelled', statusBadgeLabel: 'CANCELLED', lockedAfterIssue: true }));
      } else if (confirmState.kind === 'preset') {
        await onSavePreset({
          name: presetName.trim() || `${draft.documentType} T&C Preset`,
          category: presetCategory,
          description: `Saved from ${draft.documentNumber} (${draft.termsSections.length} sections)`,
          sections: structuredClone(draft.termsSections),
          ...(draft.termsSummaryRows ? { summaryRows: draft.termsSummaryRows } : {}),
        });
        setPresetName('');
      }
      setConfirmState(null);
    } finally {
      setBusy(false);
    }
  };

  const modalNode = (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-2 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Document studio for ${draft.documentNumber}`}
    >
      <div className="flex h-[94vh] w-full max-w-[1440px] flex-col overflow-hidden rounded-2xl border border-[var(--k-line-strong)] bg-[var(--k-bg)] shadow-2xl">
        {/* Top Studio Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--k-line)] bg-[var(--k-panel-solid)] px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <img src="/karm-logo-transparent.png" alt="KARM" className="h-8 w-8 rounded bg-white p-1 object-contain" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="k-mono text-[13px] font-bold text-[var(--k-t1)]">{draft.documentNumber}</span>
                <Chip tone="cyan">{draft.documentType}</Chip>
                <Chip tone="neutral">Template {draft.templateVersion}</Chip>
                {isLocked ? (
                  <Chip tone="amber">
                    <Lock size={10} /> Issued &amp; Locked
                  </Chip>
                ) : (
                  <Chip tone="violet">Editable Draft</Chip>
                )}
              </div>
              <div className="truncate text-[11px] k-faint">{draft.billTo.name} · {draft.subtitle}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => exportDocumentAsSelectableA4Pdf(previewRef.current, draft.documentNumber)}
            >
              <Printer size={13} /> Export A4 PDF
            </Button>
            <a
              href={buildDocumentWhatsAppShareUrl(draft)}
              target="_blank"
              rel="noreferrer"
              className="k-btn !min-h-[32px] !px-2.5 !text-[11px]"
            >
              <MessageSquare size={13} /> WhatsApp
            </a>
            <a
              href={buildDocumentEmailShareUrl(draft)}
              className="k-btn !min-h-[32px] !px-2.5 !text-[11px]"
            >
              <Mail size={13} /> Email
            </a>

            {isLocked && draft.status !== 'cancelled' ? (
              <Button
                size="sm"
                variant="primary"
                onClick={() =>
                  setConfirmState({
                    kind: 'revision',
                    title: 'Create New Revision from Issued Document',
                    summary: `${draft.documentNumber} is issued and locked. Creating a new revision (${nextRevisionLetter(draft.revisionSuffix)}) keeps the issued record intact and logs the audit trail.`,
                    reason: 'Client requested specification or commercial revision',
                  })
                }
              >
                <Copy size={13} /> New Revision ({nextRevisionLetter(draft.revisionSuffix)})
              </Button>
            ) : !isLocked ? (
              <>
                <Button
                  size="sm"
                  onClick={() =>
                    setConfirmState({
                      kind: 'save',
                      title: 'Approve & Save Draft Changes',
                      summary: `Save edits to ${draft.documentNumber} (${draft.billTo.name}) and record audit trail.`,
                      reason: 'Draft content and clauses updated',
                    })
                  }
                >
                  Save Draft
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={evaluation.blockingErrors.length > 0}
                  onClick={() =>
                    setConfirmState({
                      kind: 'issue',
                      title: 'Approve & Issue Document',
                      summary: `Issue ${draft.documentNumber} to ${draft.billTo.name} (${formatIndianCurrency(totals.grandTotal, draft.currencyDisplaySymbol ?? '₹')}). Issued documents are locked and future edits create a revision.`,
                      reason: 'Verified values, HSNs, numbering & T&C — approved for issue',
                    })
                  }
                >
                  <FileCheck2 size={13} /> Approve &amp; Issue
                </Button>
              </>
            ) : null}

            {draft.status !== 'cancelled' ? (
              <Button
                size="sm"
                variant="ghost"
                className="border-[var(--k-rose)]/40 text-[var(--k-rose)] hover:bg-[var(--k-rose-soft)]"
                onClick={() =>
                  setConfirmState({
                    kind: 'cancel',
                    title: 'Cancel Document (Preserve Number in Grey)',
                    summary: `Mark ${draft.documentNumber} as CANCELLED. The number will stay visible in grey and will never be silently reused.`,
                    reason: 'Order cancelled / superseded',
                  })
                }
              >
                Cancel Doc
              </Button>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close document studio"
              className="rounded-lg border border-[var(--k-line)] p-2 text-[var(--k-t2)] hover:bg-[var(--k-inset)] hover:text-[var(--k-t1)]"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Signal / Validation Strip */}
        {(evaluation.blockingErrors.length > 0 || evaluation.warnings.length > 0) ? (
          <div className="flex flex-wrap items-center gap-3 border-b border-[var(--k-line)] bg-[var(--k-panel)] px-4 py-2 text-[11px]">
            {evaluation.blockingErrors.map((err, i) => (
              <span
                key={`err-${i}`}
                className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 font-semibold"
                style={{
                  backgroundColor: KARM_COLOR_TOKENS.red.fillHex,
                  color: KARM_COLOR_TOKENS.red.textOnFillHex,
                  border: `1px solid ${KARM_COLOR_TOKENS.red.borderHex}`,
                }}
              >
                <ShieldAlert size={12} /> ⚠ BLOCKED: {err}
              </span>
            ))}
            {evaluation.warnings.map((w, i) => (
              <span
                key={`warn-${i}`}
                className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 font-medium"
                style={{
                  backgroundColor: KARM_COLOR_TOKENS.amber.fillHex,
                  color: KARM_COLOR_TOKENS.amber.textOnFillHex,
                  border: `1px solid ${KARM_COLOR_TOKENS.amber.borderHex}`,
                }}
              >
                <AlertTriangle size={12} /> ! {w}
              </span>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-2 border-b border-[var(--k-line)] bg-[var(--k-panel)] px-4 py-1.5 text-[11px]">
            <span
              className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 font-semibold"
              style={{
                backgroundColor: KARM_COLOR_TOKENS.teal.fillHex,
                color: KARM_COLOR_TOKENS.teal.textOnFillHex,
                border: `1px solid ${KARM_COLOR_TOKENS.teal.borderHex}`,
              }}
            >
              <CheckCircle2 size={12} /> ✓ All checks clear — HSNs verified, numbering unique, clauses complete
            </span>
          </div>
        )}

        {/* Main Split Studio: Left Editor + Right Live A4 Preview */}
        <div className="grid min-h-0 flex-1 lg:grid-cols-[460px_1fr]">
          {/* Left Editor Column */}
          <div className="flex min-h-0 flex-col border-r border-[var(--k-line)] bg-[var(--k-panel-solid)]">
            <div className="flex gap-1 border-b border-[var(--k-line)] p-2">
              {(
                [
                  { id: 'details', label: 'Number & Details' },
                  { id: 'items', label: `Items (${draft.lines.length})` },
                  { id: 'terms', label: `T&C (${draft.termsSections.length})` },
                  { id: 'audit', label: 'Audit & Rules' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActivePane(t.id)}
                  className={cx(
                    'flex-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors',
                    activePane === t.id
                      ? 'bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                      : 'text-[var(--k-t2)] hover:bg-[var(--k-inset)]',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-[12px]">
              {isLocked ? (
                <div className="rounded-xl border border-[var(--k-amber)]/40 bg-[var(--k-amber-soft)] p-3 text-[11px] text-[var(--k-t1)]">
                  <strong>Issued Document Locked:</strong> Template structure, logo, colour tokens, and issued numbers are locked. Click <strong>New Revision</strong> in the toolbar to create an editable revision.
                </div>
              ) : null}

              {activePane === 'details' || activePane === 'preview' ? (
                <div className="space-y-4">
                  {/* Zoho Books Per-Document Numbering */}
                  <Panel className="p-3.5 space-y-2.5">
                    <div className="k-eyebrow !text-[8.5px]">Zoho Books Document Numbering</div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <label className="block text-[10px] k-faint">Series</label>
                        <select
                          disabled={isLocked}
                          value={draft.seriesId}
                          onChange={(e) => updateSeries(e.target.value)}
                          className="k-input mt-1 !py-1.5 text-[11px]"
                        >
                          {matchingSeries.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.seriesName} ({formatSeriesNumber(s)})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] k-faint">Numbering mode</label>
                        <select
                          disabled={isLocked}
                          value={draft.numberingMode}
                          onChange={(e) => updateNumberingMode(e.target.value === 'manual' ? 'manual' : 'auto')}
                          className="k-input mt-1 !py-1.5 text-[11px]"
                        >
                          <option value="auto">Auto-generate (Zoho series)</option>
                          <option value="manual">Enter manually</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-[1fr_95px]">
                      <div>
                        <label className="block text-[10px] k-faint">Document Number (single source for header, footer &amp; PDF)</label>
                        <input
                          disabled={isLocked}
                          value={draft.documentNumber}
                          onChange={(e) => setDraft({ ...draft, documentNumber: e.target.value })}
                          className="k-input mt-1 k-mono !py-1.5 text-[12px] font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] k-faint">Rev. suffix</label>
                        <input
                          disabled={isLocked}
                          value={draft.revisionSuffix ?? ''}
                          onChange={(e) => updateRevisionSuffix(e.target.value)}
                          placeholder="e.g. B"
                          className="k-input mt-1 k-mono !py-1.5 text-[12px]"
                        />
                      </div>
                    </div>
                  </Panel>

                  {/* Status & Tags (user chooses status, cannot alter colour tokens) */}
                  <Panel className="p-3.5 space-y-2.5">
                    <div className="k-eyebrow !text-[8.5px]">Status (Colour Token Applied Automatically)</div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <label className="block text-[10px] k-faint">Semantic Status</label>
                        <select
                          disabled={isLocked}
                          value={draft.status}
                          onChange={(e) => {
                            const st = e.target.value as DocumentSemanticStatus;
                            const mapped = STATUS_TAG_MAP[st];
                            setDraft({
                              ...draft,
                              status: st,
                              statusBadgeLabel: `STATUS: ${mapped.label}`,
                            });
                          }}
                          className="k-input mt-1 !py-1.5 text-[11px]"
                        >
                          {Object.values(STATUS_TAG_MAP).map((s) => (
                            <option key={s.status} value={s.status}>
                              {s.icon} {s.label} ({KARM_COLOR_TOKENS[s.tokenKey].name})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] k-faint">Document Date (IST DD/MM/YYYY)</label>
                        <input
                          disabled={isLocked}
                          value={draft.documentDate}
                          onChange={(e) => setDraft({ ...draft, documentDate: e.target.value })}
                          className="k-input mt-1 k-mono !py-1.5 text-[11px]"
                        />
                      </div>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <label className="block text-[10px] k-faint">Valid Till / Due Date</label>
                        <input
                          disabled={isLocked}
                          value={draft.validTill ?? draft.dueDate ?? ''}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              ...(draft.documentType === 'Tax Invoice'
                                ? { dueDate: e.target.value }
                                : { validTill: e.target.value }),
                            })
                          }
                          placeholder="DD/MM/YYYY"
                          className="k-input mt-1 k-mono !py-1.5 text-[11px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] k-faint">PO No. / Reference</label>
                        <input
                          disabled={isLocked}
                          value={draft.poNumber ?? ''}
                          onChange={(e) => setDraft({ ...draft, poNumber: e.target.value })}
                          placeholder="e.g. 4000093168"
                          className="k-input mt-1 !py-1.5 text-[11px]"
                        />
                      </div>
                    </div>
                  </Panel>

                  {/* Parties & Subject */}
                  <Panel className="p-3.5 space-y-2.5">
                    <div className="k-eyebrow !text-[8.5px]">Parties, Site &amp; Subject</div>
                    <div>
                      <label className="block text-[10px] k-faint">Bill To Party</label>
                      <input
                        disabled={isLocked}
                        value={draft.billTo.name}
                        onChange={(e) => setDraft({ ...draft, billTo: { ...draft.billTo, name: e.target.value } })}
                        className="k-input mt-1 !py-1.5 text-[11px]"
                      />
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <label className="block text-[10px] k-faint">Buyer GSTIN</label>
                        <input
                          disabled={isLocked}
                          value={draft.billTo.gstin ?? ''}
                          onChange={(e) => setDraft({ ...draft, billTo: { ...draft.billTo, gstin: e.target.value.toUpperCase() } })}
                          placeholder="15-char GSTIN"
                          className="k-input mt-1 k-mono !py-1.5 text-[11px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] k-faint">Ship To / Site</label>
                        <input
                          disabled={isLocked}
                          value={draft.shipTo.name}
                          onChange={(e) => setDraft({ ...draft, shipTo: { ...draft.shipTo, name: e.target.value } })}
                          className="k-input mt-1 !py-1.5 text-[11px]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] k-faint">Subject</label>
                      <input
                        disabled={isLocked}
                        value={draft.subject ?? ''}
                        onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                        className="k-input mt-1 !py-1.5 text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] k-faint">Scope of Supply</label>
                      <textarea
                        disabled={isLocked}
                        rows={2}
                        value={draft.scopeOfSupply ?? ''}
                        onChange={(e) => setDraft({ ...draft, scopeOfSupply: e.target.value })}
                        className="k-input mt-1 !py-1.5 text-[11px]"
                      />
                    </div>
                  </Panel>
                </div>
              ) : null}

              {activePane === 'items' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="k-eyebrow !text-[8.5px]">Line Items &amp; HSN Check</div>
                      <div className="text-[11px] k-faint">
                        Subtotal {formatIndianCurrency(totals.subtotal, draft.currencyDisplaySymbol ?? '₹')} · Grand Total{' '}
                        <strong className="text-[var(--k-cyan)]">
                          {formatIndianCurrency(totals.grandTotal, draft.currencyDisplaySymbol ?? '₹')}
                        </strong>
                      </div>
                    </div>
                    {!isLocked ? (
                      <Button
                        size="sm"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            lines: [
                              ...prev.lines,
                              {
                                id: `line-${Date.now()}`,
                                description: 'New Supply Item',
                                hsn: '',
                                quantity: 1,
                                unit: 'Nos',
                                rate: 1000,
                                gstPercent: 18,
                              },
                            ],
                          }))
                        }
                      >
                        <Plus size={12} /> Add Line
                      </Button>
                    ) : null}
                  </div>

                  {draft.lines.map((line, idx) => {
                    const hsnRes = verifyHsnCode(line.hsn);
                    return (
                      <Panel key={line.id} className="p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="k-mono text-[11px] font-bold">#{idx + 1}</span>
                          <span
                            className="rounded px-1.5 py-0.5 text-[9.5px] font-bold"
                            style={{
                              backgroundColor: hsnRes.verified ? KARM_COLOR_TOKENS.teal.fillHex : KARM_COLOR_TOKENS.amber.fillHex,
                              color: hsnRes.verified ? KARM_COLOR_TOKENS.teal.textOnFillHex : KARM_COLOR_TOKENS.amber.textOnFillHex,
                              border: `1px solid ${hsnRes.verified ? KARM_COLOR_TOKENS.teal.borderHex : KARM_COLOR_TOKENS.amber.borderHex}`,
                            }}
                          >
                            {hsnRes.verified ? '✓ HSN VERIFIED' : '! HSN UNCERTAIN'}
                          </span>
                          {!isLocked && draft.lines.length > 1 ? (
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((prev) => ({ ...prev, lines: prev.lines.filter((_, i) => i !== idx) }))
                              }
                              className="text-[var(--k-rose)] hover:opacity-80"
                            >
                              <Trash2 size={13} />
                            </button>
                          ) : null}
                        </div>

                        <input
                          disabled={isLocked}
                          value={line.description}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              lines: prev.lines.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l)),
                            }))
                          }
                          placeholder="Item description"
                          className="k-input !py-1.5 text-[11px] font-semibold"
                        />
                        <textarea
                          disabled={isLocked}
                          rows={2}
                          value={line.subDescription ?? ''}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              lines: prev.lines.map((l, i) => (i === idx ? { ...l, subDescription: e.target.value } : l)),
                            }))
                          }
                          placeholder="Technical specs / dimensions / inclusions"
                          className="k-input !py-1 text-[10.5px]"
                        />
                        <div className="grid grid-cols-4 gap-2">
                          <div>
                            <label className="block text-[9.5px] k-faint">HSN</label>
                            <input
                              disabled={isLocked}
                              value={line.hsn ?? ''}
                              onChange={(e) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  lines: prev.lines.map((l, i) => (i === idx ? { ...l, hsn: e.target.value } : l)),
                                }))
                              }
                              className="k-input mt-0.5 k-mono !py-1 text-[11px]"
                            />
                          </div>
                          <div>
                            <label className="block text-[9.5px] k-faint">Qty</label>
                            <input
                              disabled={isLocked}
                              type="number"
                              value={line.quantity}
                              onChange={(e) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  lines: prev.lines.map((l, i) =>
                                    i === idx ? { ...l, quantity: Number(e.target.value) || 0 } : l,
                                  ),
                                }))
                              }
                              className="k-input mt-0.5 k-mono !py-1 text-[11px]"
                            />
                          </div>
                          <div>
                            <label className="block text-[9.5px] k-faint">Rate (₹)</label>
                            <input
                              disabled={isLocked}
                              type="number"
                              step="0.01"
                              value={line.rate}
                              onChange={(e) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  lines: prev.lines.map((l, i) =>
                                    i === idx ? { ...l, rate: Number(e.target.value) || 0 } : l,
                                  ),
                                }))
                              }
                              className="k-input mt-0.5 k-mono !py-1 text-[11px]"
                            />
                          </div>
                          <div>
                            <label className="block text-[9.5px] k-faint">GST %</label>
                            <select
                              disabled={isLocked}
                              value={line.gstPercent}
                              onChange={(e) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  lines: prev.lines.map((l, i) =>
                                    i === idx ? { ...l, gstPercent: Number(e.target.value) } : l,
                                  ),
                                }))
                              }
                              className="k-input mt-0.5 k-mono !py-1 text-[11px]"
                            >
                              {[0, 5, 12, 18, 28].map((g) => (
                                <option key={g} value={g}>
                                  {g}%
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </Panel>
                    );
                  })}
                </div>
              ) : null}

              {activePane === 'terms' ? (
                <div className="space-y-3">
                  {/* T&C Library Loader + Save as Preset */}
                  <Panel className="p-3 space-y-2">
                    <div className="k-eyebrow !text-[8.5px]">T&amp;C Library &amp; Annexure Overflow</div>
                    <div className="flex flex-wrap gap-2">
                      <select
                        disabled={isLocked}
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) applyPreset(e.target.value);
                        }}
                        className="k-input flex-1 !py-1.5 text-[11px]"
                      >
                        <option value="">Apply reusable T&amp;C preset block...</option>
                        {presets.map((p) => (
                          <option key={p.id} value={p.id}>
                            [{p.category.toUpperCase()}] {p.name}
                          </option>
                        ))}
                      </select>
                      <select
                        disabled={isLocked}
                        value={draft.termsLayout}
                        onChange={(e) =>
                          setDraft({ ...draft, termsLayout: e.target.value as KarmDocument['termsLayout'] })
                        }
                        className="k-input !py-1.5 text-[11px]"
                      >
                        <option value="notes_only">Notes only (1 page)</option>
                        <option value="compact_inline_then_page2">2-Page T&amp;C Continuation</option>
                        <option value="summary_then_annexure">Summary + Multi-page Annexure</option>
                      </select>
                    </div>

                    {/* Save as Preset */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <input
                        value={presetName}
                        onChange={(e) => setPresetName(e.target.value)}
                        placeholder="New preset name..."
                        className="k-input flex-1 !py-1 text-[11px]"
                      />
                      <select
                        value={presetCategory}
                        onChange={(e) => setPresetCategory(e.target.value as TermsPreset['category'])}
                        className="k-input !py-1 text-[11px]"
                      >
                        <option value="paver">Paver</option>
                        <option value="doors">Doors</option>
                        <option value="grid_ceiling">Grid Ceiling</option>
                        <option value="general">General</option>
                      </select>
                      <Button
                        size="sm"
                        disabled={draft.termsSections.length === 0}
                        onClick={() =>
                          setConfirmState({
                            kind: 'preset',
                            title: 'Save T&C Block as Reusable Preset',
                            summary: `Save ${draft.termsSections.length} T&C section(s) as reusable preset "${presetName.trim() || `${draft.documentType} T&C Preset`}".`,
                            reason: 'Saved T&C preset for future documents',
                          })
                        }
                      >
                        <BookmarkPlus size={12} /> Save as Preset
                      </Button>
                    </div>
                  </Panel>

                  {/* Notes Editor */}
                  <Panel className="p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="k-eyebrow !text-[8.5px]">Notes ({draft.notes.length})</span>
                      {!isLocked ? (
                        <Button
                          size="sm"
                          onClick={() => setDraft((prev) => ({ ...prev, notes: [...prev.notes, 'New note line.'] }))}
                        >
                          <Plus size={11} /> Add Note
                        </Button>
                      ) : null}
                    </div>
                    {draft.notes.map((n, ni) => (
                      <div key={ni} className="flex items-start gap-1.5">
                        <input
                          disabled={isLocked}
                          value={n}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              notes: prev.notes.map((item, idx) => (idx === ni ? e.target.value : item)),
                            }))
                          }
                          className="k-input flex-1 !py-1 text-[11px]"
                        />
                        {!isLocked ? (
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({ ...prev, notes: prev.notes.filter((_, idx) => idx !== ni) }))
                            }
                            className="mt-1.5 text-[var(--k-rose)]"
                          >
                            <Trash2 size={12} />
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </Panel>

                  {/* Numbered T&C Sections & Clauses */}
                  <div className="flex items-center justify-between">
                    <span className="k-eyebrow !text-[8.5px]">Numbered T&amp;C Sections (Auto-Annexures on Overflow)</span>
                    {!isLocked ? (
                      <Button size="sm" onClick={addSection}>
                        <Plus size={12} /> Add Section
                      </Button>
                    ) : null}
                  </div>

                  {draft.termsSections.map((sec, si) => (
                    <Panel key={sec.id} className="p-3 space-y-2">
                      <div className="flex items-center gap-1.5">
                        <span className="k-mono text-[11px] font-bold">{sec.number}.</span>
                        <input
                          disabled={isLocked}
                          value={sec.title}
                          onChange={(e) => updateSectionTitle(si, e.target.value)}
                          className="k-input flex-1 !py-1 text-[11px] font-bold"
                        />
                        {!isLocked ? (
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={() => moveSection(si, -1)} className="rounded p-1 hover:bg-[var(--k-inset)]">
                              <ArrowUp size={12} />
                            </button>
                            <button type="button" onClick={() => moveSection(si, 1)} className="rounded p-1 hover:bg-[var(--k-inset)]">
                              <ArrowDown size={12} />
                            </button>
                            <button type="button" onClick={() => deleteSection(si)} className="rounded p-1 text-[var(--k-rose)]">
                              <Trash2 size={12} />
                            </button>
                          </div>
                        ) : null}
                      </div>

                      {sec.clauses.map((cl, ci) => (
                        <div key={cl.id} className="flex items-start gap-1.5 pl-3">
                          <textarea
                            disabled={isLocked}
                            rows={2}
                            value={cl.text}
                            onChange={(e) => updateClause(si, ci, { text: e.target.value })}
                            className="k-input flex-1 !py-1 text-[10.5px]"
                          />
                          {!isLocked ? (
                            <button
                              type="button"
                              onClick={() => deleteClause(si, ci)}
                              className="mt-1 text-[var(--k-rose)]"
                            >
                              <Trash2 size={12} />
                            </button>
                          ) : null}
                        </div>
                      ))}

                      {!isLocked ? (
                        <Button size="sm" onClick={() => addClause(si)}>
                          <Plus size={11} /> Add Clause
                        </Button>
                      ) : null}
                    </Panel>
                  ))}
                </div>
              ) : null}

              {activePane === 'audit' ? (
                <div className="space-y-3">
                  <Panel className="p-3.5 space-y-2 text-[11px]">
                    <div className="k-eyebrow !text-[8.5px]">Template Lock &amp; Source of Truth</div>
                    <div>
                      <strong>Template:</strong> {draft.templateId} ({draft.templateVersion})
                    </div>
                    <div>
                      <strong>Company &amp; Bank Record:</strong> {company.legalName} · {company.gstin} · {company.bankNameBranch} ({company.bankAccountNumber})
                    </div>
                    <div className="k-faint">
                      Logo, 7% dot-matrix watermark, fixed section order, and colour tokens are locked by the product owner.
                    </div>
                  </Panel>

                  <Panel className="p-3.5 space-y-2 text-[11px]">
                    <div className="k-eyebrow !text-[8.5px]">Automatic Signals &amp; Clause Checks</div>
                    <div>Missing clauses: {evaluation.missingClauses.length === 0 ? 'None' : evaluation.missingClauses.join(', ')}</div>
                    <div>Uncertain HSN lines: {evaluation.uncertainHsnLines.length === 0 ? 'None (all verified)' : evaluation.uncertainHsnLines.map((i) => `#${i + 1}`).join(', ')}</div>
                    <div>Expired / Overdue: {evaluation.isExpired || evaluation.isOverdue ? 'Yes (red active)' : 'No'}</div>
                  </Panel>
                </div>
              ) : null}
            </div>
          </div>

          {/* Right Live A4 Preview Pane */}
          <div className="flex min-h-0 flex-col bg-[#1e293b]">
            <div className="flex items-center justify-between border-b border-white/10 bg-[#0f172a] px-4 py-2 text-[11px] text-slate-200">
              <span>Live A4 Preview (Matches Export 1:1 · 7% Swirl Watermark · Selectable Text)</span>
              <div className="flex items-center gap-1.5">
                {[0.55, 0.66, 0.85, 1].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setPreviewScale(z)}
                    className={cx(
                      'rounded px-2 py-0.5 text-[10px] font-semibold',
                      previewScale === z ? 'bg-cyan-500 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20',
                    )}
                  >
                    {Math.round(z * 100)}%
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setDraft(structuredClone(initialDoc))}
                  className="ml-2 inline-flex items-center gap-1 rounded bg-white/10 px-2 py-0.5 text-[10px] hover:bg-white/20"
                >
                  <RotateCcw size={10} /> Revert unsaved
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto p-6">
              <div ref={previewRef} className="flex justify-center">
                <KarmDocumentRenderer doc={draft} allDocs={allDocs} company={company} scale={previewScale} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Explicit Approval Modal */}
      {confirmState ? (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 p-4">
          <Panel className="w-full max-w-md space-y-4 p-5">
            <div className="k-eyebrow">Explicit Approval Required</div>
            <h3 className="k-title text-[16px]">{confirmState.title}</h3>
            <p className="text-[12px] leading-relaxed k-muted">{confirmState.summary}</p>
            <div>
              <label className="block text-[10.5px] font-semibold k-faint">Audit Trail Reason</label>
              <input
                value={confirmState.reason}
                onChange={(e) => setConfirmState({ ...confirmState, reason: e.target.value })}
                className="k-input mt-1 text-[12px]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" onClick={() => setConfirmState(null)} disabled={busy}>
                Cancel
              </Button>
              <Button size="sm" variant="primary" onClick={() => void executeConfirmedAction()} disabled={busy}>
                {busy ? 'Applying...' : 'Approve & Execute'}
              </Button>
            </div>
          </Panel>
        </div>
      ) : null}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
