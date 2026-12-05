import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Hash,
  History,
  Lock,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import {
  EDITABLE_DOCUMENT_FIELDS,
  KARM_COLOR_TOKENS,
  LOCKED_TEMPLATE_FIELDS,
  formatSeriesNumber,
  validateSeriesNextNumber,
  type DocumentAuditEntry,
  type DocumentNumberSeries,
  type DocumentTemplateJson,
  type KarmCompanySettings,
  type TemplateDocumentType,
} from '@karm/shared';
import { Button, Chip, Panel, SectionHead } from '../../ui';

interface ZohoSyncDiff {
  seriesId: string;
  seriesName: string;
  documentType: string;
  appNextPreview: string;
  zohoObservedLast: string | null;
  zohoApiWritable: boolean;
  zohoSettingsScreen: string;
  status: string;
  note: string;
}

interface Props {
  template: DocumentTemplateJson;
  company: KarmCompanySettings;
  seriesList: DocumentNumberSeries[];
  audit: DocumentAuditEntry[];
  onUpdateSeries: (id: string, patch: Partial<DocumentNumberSeries>, reason: string) => Promise<void>;
  onCreateSeries: (series: Partial<DocumentNumberSeries>, reason: string) => Promise<void>;
  onUpdateCompany: (patch: Partial<KarmCompanySettings>, reason: string) => Promise<void>;
  onResetTemplate: (reason: string) => Promise<void>;
  onZohoSyncPreview: () => Promise<{ mode: string; diffs: ZohoSyncDiff[] }>;
  onZohoSyncApply: (reason: string) => Promise<void>;
}

const DOC_TYPES: TemplateDocumentType[] = [
  'Tax Invoice',
  'Delivery Challan',
  'Quotation',
  'Purchase Order',
  'Credit Note',
  'Proforma',
  'Payment Reminder',
  'Report',
];

export const NumberingAndTemplateSettingsPanel: React.FC<Props> = ({
  template,
  company,
  seriesList,
  audit,
  onUpdateSeries,
  onCreateSeries,
  onUpdateCompany,
  onResetTemplate,
  onZohoSyncPreview,
  onZohoSyncApply,
}) => {
  const [editingSeries, setEditingSeries] = useState<DocumentNumberSeries | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);
  const [newSeries, setNewSeries] = useState<Partial<DocumentNumberSeries>>({
    seriesName: '',
    documentType: 'Quotation',
    prefix: 'KE-CM-QT',
    separator: '-',
    yearCode: '26',
    padding: 4,
    nextNumber: 1,
    highestUsedNumber: 0,
    isDefault: false,
    branchOrProject: '',
  });
  const [companyDraft, setCompanyDraft] = useState<KarmCompanySettings>(() => structuredClone(company));
  const [zohoDiffs, setZohoDiffs] = useState<{ mode: string; diffs: ZohoSyncDiff[] } | null>(null);
  const [busy, setBusy] = useState(false);

  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    detail: string;
    reason: string;
    run: (reason: string) => Promise<void>;
  } | null>(null);

  const handleZohoPreview = async () => {
    setBusy(true);
    try {
      const res = await onZohoSyncPreview();
      setZohoDiffs(res);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Zoho Books Configurable Numbering Series */}
      <Panel className="p-5 space-y-4">
        <SectionHead
          eyebrow="Settings → Numbering (Zoho Books Style)"
          title="Configurable Document Number Series"
          subtitle="Every prefix, separator, year code, padding, and next number can be changed at any time. Issued documents keep their historical numbers."
          action={
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => void handleZohoPreview()} disabled={busy}>
                <RefreshCw size={12} className={busy ? 'k-spin' : ''} /> Sync Preview with Zoho Books
              </Button>
              <Button size="sm" variant="primary" onClick={() => setCreatingNew((v) => !v)}>
                <Plus size={12} /> Add Custom Series
              </Button>
            </div>
          }
        />

        {creatingNew ? (
          <div className="rounded-xl border border-[var(--k-cyan)]/40 bg-[var(--k-inset)] p-4 space-y-3">
            <div className="k-eyebrow !text-[8.5px]">New Custom Number Series</div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[10px] k-faint">Series Name</label>
                <input
                  value={newSeries.seriesName ?? ''}
                  onChange={(e) => setNewSeries({ ...newSeries, seriesName: e.target.value })}
                  placeholder="e.g. Bhopal Branch Invoice"
                  className="k-input mt-1 text-[11.5px]"
                />
              </div>
              <div>
                <label className="block text-[10px] k-faint">Document Type</label>
                <select
                  value={newSeries.documentType}
                  onChange={(e) => setNewSeries({ ...newSeries, documentType: e.target.value as TemplateDocumentType })}
                  className="k-input mt-1 text-[11.5px]"
                >
                  {DOC_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] k-faint">Branch / Client / Project (optional)</label>
                <input
                  value={newSeries.branchOrProject ?? ''}
                  onChange={(e) => setNewSeries({ ...newSeries, branchOrProject: e.target.value })}
                  placeholder="e.g. DBL Paver / CWS Mandideep"
                  className="k-input mt-1 text-[11.5px]"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-5">
              <div>
                <label className="block text-[10px] k-faint">Prefix</label>
                <input
                  value={newSeries.prefix ?? ''}
                  onChange={(e) => setNewSeries({ ...newSeries, prefix: e.target.value })}
                  className="k-input mt-1 k-mono text-[11.5px]"
                />
              </div>
              <div>
                <label className="block text-[10px] k-faint">Separator</label>
                <select
                  value={newSeries.separator ?? ''}
                  onChange={(e) => setNewSeries({ ...newSeries, separator: e.target.value === '-' ? '-' : '' })}
                  className="k-input mt-1 text-[11.5px]"
                >
                  <option value="">None</option>
                  <option value="-">Hyphen (-)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] k-faint">Year / FY Code</label>
                <input
                  value={newSeries.yearCode ?? ''}
                  onChange={(e) => setNewSeries({ ...newSeries, yearCode: e.target.value })}
                  placeholder="26 / 27"
                  className="k-input mt-1 k-mono text-[11.5px]"
                />
              </div>
              <div>
                <label className="block text-[10px] k-faint">Digit Padding</label>
                <input
                  type="number"
                  min={2}
                  max={8}
                  value={newSeries.padding ?? 4}
                  onChange={(e) => setNewSeries({ ...newSeries, padding: Number(e.target.value) || 4 })}
                  className="k-input mt-1 k-mono text-[11.5px]"
                />
              </div>
              <div>
                <label className="block text-[10px] k-faint">Next Number</label>
                <input
                  type="number"
                  min={1}
                  value={newSeries.nextNumber ?? 1}
                  onChange={(e) => setNewSeries({ ...newSeries, nextNumber: Number(e.target.value) || 1 })}
                  className="k-input mt-1 k-mono text-[11.5px]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="text-[11.5px]">
                Live Preview:{' '}
                <strong className="k-mono text-[var(--k-cyan)]">
                  {formatSeriesNumber({
                    prefix: newSeries.prefix ?? '',
                    separator: newSeries.separator === '-' ? '-' : '',
                    yearCode: newSeries.yearCode ?? '',
                    padding: newSeries.padding ?? 4,
                    nextNumber: newSeries.nextNumber ?? 1,
                  })}
                </strong>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-[11px]">
                  <input
                    type="checkbox"
                    checked={Boolean(newSeries.isDefault)}
                    onChange={(e) => setNewSeries({ ...newSeries, isDefault: e.target.checked })}
                  />
                  Set as default for {newSeries.documentType}
                </label>
                <Button size="sm" onClick={() => setCreatingNew(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!newSeries.seriesName?.trim()}
                  onClick={() =>
                    setPendingConfirm({
                      title: 'Approve New Number Series',
                      detail: `Create "${newSeries.seriesName}" (${newSeries.documentType}) starting at ${formatSeriesNumber({
                        prefix: newSeries.prefix ?? '',
                        separator: newSeries.separator === '-' ? '-' : '',
                        yearCode: newSeries.yearCode ?? '',
                        padding: newSeries.padding ?? 4,
                        nextNumber: newSeries.nextNumber ?? 1,
                      })}.`,
                      reason: 'Added new configurable document series',
                      run: async (reason) => {
                        await onCreateSeries(newSeries, reason);
                        setCreatingNew(false);
                      },
                    })
                  }
                >
                  Save Series
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Series Cards / Table */}
        <div className="space-y-2.5">
          {seriesList.map((s) => {
            const isEditing = editingSeries?.id === s.id;
            const target = isEditing ? editingSeries : s;
            const preview = formatSeriesNumber(target);
            const warnings = validateSeriesNextNumber(target);

            return (
              <div key={s.id} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5 text-[11.5px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Hash size={13} className="text-[var(--k-cyan)]" />
                    <span className="font-bold text-[var(--k-t1)]">{s.seriesName}</span>
                    <Chip tone="neutral">{s.documentType}</Chip>
                    {s.isDefault ? <Chip tone="cyan">Default</Chip> : null}
                    {s.branchOrProject ? <Chip tone="violet">{s.branchOrProject}</Chip> : null}
                    <Chip tone={s.zohoSyncStatus === 'synced' ? 'cyan' : 'amber'}>
                      {s.zohoSyncStatus === 'synced'
                        ? 'Zoho Synced'
                        : s.zohoSyncStatus === 'manual_zoho_required'
                          ? 'Manual Zoho Screen'
                          : 'Pending Approval'}
                    </Chip>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[10.5px] k-faint">Next:</span>
                    <span className="k-mono rounded bg-[var(--k-panel-solid)] px-2 py-0.5 font-bold text-[var(--k-cyan)]">
                      {preview}
                    </span>
                    {!isEditing ? (
                      <Button size="sm" onClick={() => setEditingSeries(structuredClone(s))}>
                        Edit Series
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => setEditingSeries(null)}>
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>

                {isEditing && editingSeries ? (
                  <div className="mt-3 space-y-3 border-t border-[var(--k-line)] pt-3">
                    <div className="grid gap-2.5 sm:grid-cols-6">
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] k-faint">Series Name</label>
                        <input
                          value={editingSeries.seriesName}
                          onChange={(e) => setEditingSeries({ ...editingSeries, seriesName: e.target.value })}
                          className="k-input mt-1 text-[11px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] k-faint">Prefix</label>
                        <input
                          value={editingSeries.prefix}
                          onChange={(e) => setEditingSeries({ ...editingSeries, prefix: e.target.value })}
                          className="k-input mt-1 k-mono text-[11px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] k-faint">Separator</label>
                        <select
                          value={editingSeries.separator}
                          onChange={(e) =>
                            setEditingSeries({ ...editingSeries, separator: e.target.value === '-' ? '-' : '' })
                          }
                          className="k-input mt-1 text-[11px]"
                        >
                          <option value="">None</option>
                          <option value="-">Hyphen (-)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] k-faint">Year Code</label>
                        <input
                          value={editingSeries.yearCode}
                          onChange={(e) => setEditingSeries({ ...editingSeries, yearCode: e.target.value })}
                          className="k-input mt-1 k-mono text-[11px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] k-faint">Padding / Next #</label>
                        <div className="mt-1 flex gap-1.5">
                          <input
                            type="number"
                            min={2}
                            max={8}
                            value={editingSeries.padding}
                            onChange={(e) =>
                              setEditingSeries({ ...editingSeries, padding: Number(e.target.value) || 4 })
                            }
                            className="k-input w-14 k-mono text-[11px]"
                          />
                          <input
                            type="number"
                            min={1}
                            value={editingSeries.nextNumber}
                            onChange={(e) =>
                              setEditingSeries({ ...editingSeries, nextNumber: Number(e.target.value) || 1 })
                            }
                            className="k-input flex-1 k-mono text-[11px]"
                          />
                        </div>
                      </div>
                    </div>

                    {warnings.map((w, wi) => (
                      <div
                        key={wi}
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-[11px] font-medium"
                        style={{
                          backgroundColor: KARM_COLOR_TOKENS.amber.fillHex,
                          color: KARM_COLOR_TOKENS.amber.textOnFillHex,
                          border: `1px solid ${KARM_COLOR_TOKENS.amber.borderHex}`,
                        }}
                      >
                        <AlertTriangle size={13} /> ! {w}
                      </div>
                    ))}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px]">
                        <input
                          type="checkbox"
                          checked={editingSeries.isDefault}
                          onChange={(e) => setEditingSeries({ ...editingSeries, isDefault: e.target.checked })}
                        />
                        Set as default series for {editingSeries.documentType}
                      </label>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          const targetEdit = editingSeries;
                          setPendingConfirm({
                            title: 'Approve Numbering Series Change & Zoho Impact',
                            detail: `Change "${s.seriesName}" next number preview from ${formatSeriesNumber(s)} to ${formatSeriesNumber(targetEdit)}. Issued documents keep their historical numbers. ${
                              targetEdit.zohoApiWritable
                                ? 'Will sync preference with Zoho Books.'
                                : `Manual Zoho step: ${targetEdit.zohoSettingsScreen}`
                            }`,
                            reason: 'Updated document number series configuration',
                            run: async (reason) => {
                              await onUpdateSeries(targetEdit.id, targetEdit, reason);
                              setEditingSeries(null);
                            },
                          });
                        }}
                      >
                        Approve &amp; Save Series
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Zoho Books Sync Preview Box */}
        {zohoDiffs ? (
          <div className="rounded-xl border border-[var(--k-cyan)]/40 bg-[var(--k-panel-solid)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="k-eyebrow !text-[8.5px]">Zoho Books Numbering Alignment ({zohoDiffs.mode} mode)</div>
                <div className="text-[11.5px] k-muted">
                  Review differences before approving Zoho Books sync. Screens where Zoho API is read-only are flagged clearly.
                </div>
              </div>
              <Button
                size="sm"
                variant="primary"
                onClick={() =>
                  setPendingConfirm({
                    title: 'Approve Zoho Books Numbering Write-Back',
                    detail: `Align ${zohoDiffs.diffs.length} numbering series with Zoho Books. Read-only Zoho series will stay aligned locally with manual Zoho screen guidance.`,
                    reason: 'Approved Zoho Books numbering sync',
                    run: async (reason) => {
                      await onZohoSyncApply(reason);
                      const refreshed = await onZohoSyncPreview();
                      setZohoDiffs(refreshed);
                    },
                  })
                }
              >
                Approve &amp; Write to Zoho Books
              </Button>
            </div>

            <div className="space-y-2 text-[11px]">
              {zohoDiffs.diffs.map((d) => (
                <div key={d.seriesId} className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[var(--k-t1)]">
                      {d.seriesName} ({d.documentType})
                    </span>
                    <span className="k-mono text-[var(--k-cyan)]">
                      App Next: {d.appNextPreview} · Zoho Last: {d.zohoObservedLast || 'Not synced yet'}
                    </span>
                  </div>
                  <div className="mt-1 text-[10.5px] k-faint">{d.note}</div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </Panel>

      {/* 2. Single Company & Bank Record */}
      <Panel className="p-5 space-y-3">
        <SectionHead
          eyebrow="Single Settings Record"
          title="KARM Enterprises Statutory & Bank Details"
          subtitle="Pulled automatically into every invoice, challan, and quotation. Never retyped per document."
          action={
            <Button
              size="sm"
              variant="primary"
              onClick={() =>
                setPendingConfirm({
                  title: 'Approve Company & Bank Settings Update',
                  detail: `Update single-source GSTIN (${companyDraft.gstin}), PAN (${companyDraft.pan}), and UCO Bank details (${companyDraft.bankAccountNumber}) for all future documents.`,
                  reason: 'Updated company and bank settings record',
                  run: async (reason) => {
                    await onUpdateCompany(companyDraft, reason);
                  },
                })
              }
            >
              <Building2 size={12} /> Save Company Record
            </Button>
          }
        />
        <div className="grid gap-3 sm:grid-cols-4 text-[11.5px]">
          <div>
            <label className="block text-[10px] k-faint">GSTIN</label>
            <input
              value={companyDraft.gstin}
              onChange={(e) => setCompanyDraft({ ...companyDraft, gstin: e.target.value.toUpperCase() })}
              className="k-input mt-1 k-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] k-faint">PAN</label>
            <input
              value={companyDraft.pan}
              onChange={(e) => setCompanyDraft({ ...companyDraft, pan: e.target.value.toUpperCase() })}
              className="k-input mt-1 k-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] k-faint">Bank Account No.</label>
            <input
              value={companyDraft.bankAccountNumber}
              onChange={(e) => setCompanyDraft({ ...companyDraft, bankAccountNumber: e.target.value })}
              className="k-input mt-1 k-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] k-faint">IFSC Code</label>
            <input
              value={companyDraft.bankIfsc}
              onChange={(e) => setCompanyDraft({ ...companyDraft, bankIfsc: e.target.value.toUpperCase() })}
              className="k-input mt-1 k-mono"
            />
          </div>
        </div>
      </Panel>

      {/* 3. Colour Meaning Legend (Locked by Product Owner) */}
      <Panel className="p-5 space-y-4">
        <SectionHead
          eyebrow={`Default Template ${template.version} · Locked Colour System`}
          title="Colour-Meaning Token Legend"
          subtitle="One colour = one purpose. Users choose document status; only the product owner can alter tokens or meanings."
          action={
            <Button
              size="sm"
              onClick={() =>
                setPendingConfirm({
                  title: 'Reset Template to Default (v1.0)',
                  detail: 'Restore KARM-Consolidated-Set.pdf v1.0 template defaults. Previously issued documents keep their recorded template version.',
                  reason: 'Reset default template to v1.0',
                  run: async (reason) => {
                    await onResetTemplate(reason);
                  },
                })
              }
            >
              <RotateCcw size={12} /> Reset to default
            </Button>
          }
        />

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {Object.values(KARM_COLOR_TOKENS).map((token) => (
            <div
              key={token.key}
              className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[11px]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-flex h-6 w-6 items-center justify-center rounded border font-bold"
                    style={{
                      backgroundColor: token.hex,
                      color: token.textOnBadgeHex,
                      borderColor: token.borderHex,
                    }}
                  >
                    {token.iconLabel}
                  </span>
                  <div>
                    <div className="font-bold text-[var(--k-t1)]">{token.name}</div>
                    <div className="k-mono text-[10px] k-faint">
                      {token.hex} · {token.contrastLabel}
                    </div>
                  </div>
                </div>
                <Chip tone={token.role === 'structure' ? 'neutral' : 'violet'}>
                  <Lock size={9} /> {token.role}
                </Chip>
              </div>
              <div className="mt-2 font-semibold text-[var(--k-t1)]">{token.purpose}</div>
              <div className="mt-0.5 text-[10.5px] leading-relaxed k-faint">{token.allowedUsage}</div>
            </div>
          ))}
        </div>

        {/* Locked vs Editable Matrix */}
        <div className="grid gap-3 pt-2 md:grid-cols-2 text-[11px]">
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
            <div className="flex items-center gap-1.5 font-bold text-[var(--k-t1)]">
              <Lock size={12} className="text-[var(--k-amber)]" /> Locked Brand &amp; Template Elements
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-4 k-muted">
              {LOCKED_TEMPLATE_FIELDS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
            <div className="flex items-center gap-1.5 font-bold text-[var(--k-t1)]">
              <Palette size={12} className="text-[var(--k-cyan)]" /> Editable Per-Document Elements
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-4 k-muted">
              {EDITABLE_DOCUMENT_FIELDS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </Panel>

      {/* 4. Audit Trail */}
      <Panel className="p-5 space-y-3">
        <SectionHead
          eyebrow="Compliance & Traceability"
          title="Document, Clause & Numbering Audit Trail"
          subtitle="Immutable log of template resets, clause edits, number overrides, issues, cancellations, and Zoho syncs."
        />
        <div className="max-h-[260px] space-y-2 overflow-y-auto text-[11px]">
          {audit.slice(0, 30).map((entry) => (
            <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2">
              <div>
                <div className="flex items-center gap-2">
                  <History size={11} className="text-[var(--k-cyan)]" />
                  <strong className="text-[var(--k-t1)]">{entry.action}</strong>
                  <span className="k-mono text-[var(--k-cyan)]">{entry.targetNumber}</span>
                  <span className="k-faint">· {entry.field}</span>
                </div>
                <div className="mt-0.5 text-[10.5px] k-muted">
                  {entry.before ? `From "${entry.before}" → ` : ''}
                  {entry.after} {entry.reason ? `(${entry.reason})` : ''}
                </div>
              </div>
              <div className="text-right text-[10px] k-faint">
                <div>{entry.actor}</div>
                <div className="k-mono">{entry.timestampIst}</div>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {/* Explicit Approval Modal */}
      {pendingConfirm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <Panel className="w-full max-w-md space-y-4 p-5">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--k-cyan)]">
              <ShieldCheck size={14} /> Explicit Approval Required
            </div>
            <h3 className="k-title text-[16px]">{pendingConfirm.title}</h3>
            <p className="text-[12px] leading-relaxed k-muted">{pendingConfirm.detail}</p>
            <div>
              <label className="block text-[10.5px] font-semibold k-faint">Audit Trail Reason</label>
              <input
                value={pendingConfirm.reason}
                onChange={(e) => setPendingConfirm({ ...pendingConfirm, reason: e.target.value })}
                className="k-input mt-1 text-[12px]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" onClick={() => setPendingConfirm(null)} disabled={busy}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  void pendingConfirm
                    .run(pendingConfirm.reason)
                    .finally(() => {
                      setBusy(false);
                      setPendingConfirm(null);
                    });
                }}
              >
                <CheckCircle2 size={12} /> {busy ? 'Applying...' : 'Approve & Apply'}
              </Button>
            </div>
          </Panel>
        </div>
      ) : null}
    </div>
  );
};
