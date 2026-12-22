import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Button, Chip, PageHeader, Panel, SectionHead } from '../ui';
import { cx } from '../format';
import { useRouter } from '../router';
import { useWorkspace } from '../workspace';
import { formatIstDateTime, UI_COPY, useI18n } from '../i18n';
import {
  PARITY_MODULES,
  WAVE_DEFS,
  type ParityModuleKey,
  type ParityModuleMeta,
  type WaveKey,
} from '../parity-content';
import {
  AcceptanceChecklistPanel,
  Briefing0800Panel,
  ExplainCard,
  GenericParityCrudSection,
  PARITY_STATUS_LABEL,
  PARITY_STATUS_TONE,
  parityFetch,
  ParityApprovalModal,
  RoleGuidesPanel,
  SemanticColourLegend,
} from '../components/parity/ParityWidgets';

type HubMode = 'modules' | 'briefing' | 'checklist' | 'guides';

interface ParitySettingsData {
  zohoPlan: string;
  turnoverBand: 'not_sure' | 'below_5cr' | '5_to_10cr' | 'above_10cr';
  tdsRecognitionDefault: 'invoice_date' | 'payment_date';
  allowPerTransactionTdsOverride: boolean;
  whatsappMode: string;
  whatsappProvidersConfigured?: {
    metaCloud: boolean;
    gupshup: boolean;
    interakt: boolean;
    twilio: boolean;
  };
  previewRole: string;
  accountingLockDate: string | null;
}

interface RbacRoleRule {
  label: string;
  canViewBankBalances: boolean;
  canApproveWrites: boolean;
  modules: string;
}

export const ZohoParityScreen: React.FC = () => {
  const { navigate } = useRouter();
  const { snapshot, notify, source } = useWorkspace();
  const { t } = useI18n();
  const actor = snapshot.operator === 'Karmen' ? 'Karmen Parmar' : snapshot.operator;

  const [hubMode, setHubMode] = useState<HubMode>('modules');
  const [wave, setWave] = useState<WaveKey>('foundation');
  const [activeMod, setActiveMod] = useState<ParityModuleKey>('m16_numbering');
  const [settings, setSettings] = useState<ParitySettingsData | null>(null);
  const [rbac, setRbac] = useState<Record<string, RbacRoleRule>>({});
  const [auditRows, setAuditRows] = useState<Array<Record<string, unknown>>>([]);
  const [liveProbe, setLiveProbe] = useState<
    Record<string, { planGated?: boolean | undefined; hint?: string | undefined; uncertainLive?: boolean | undefined; message?: string | undefined }>
  >({});
  const [pendingSetting, setPendingSetting] = useState<{ label: string; patch: Partial<ParitySettingsData> } | null>(null);
  const [pendingRbac, setPendingRbac] = useState<{ role: string; canViewBankBalances: boolean; canApproveWrites: boolean } | null>(null);

  // Module 11 GST tools
  const [gstinInput, setGstinInput] = useState('23AAGCK9921D1Z4');
  const [gstinResult, setGstinResult] = useState<{ valid: boolean; stateName: string | null; placeOfSupplyRule: string } | null>(null);
  const [hsnQuery, setHsnQuery] = useState('');
  const [hsnRows, setHsnRows] = useState<Array<{ code: string; kind: string; description: string; defaultGst: string; unit: string }>>([]);

  // Module 9 Explain report text
  const [reportExplain, setReportExplain] = useState<string | null>(null);

  const loadCore = useCallback(async () => {
    const [sRes, rRes, aRes, hRes] = await Promise.all([
      parityFetch<ParitySettingsData>('/api/v1/parity/settings'),
      parityFetch<Record<string, RbacRoleRule>>('/api/v1/parity/rbac'),
      parityFetch<Array<Record<string, unknown>>>('/api/v1/parity/audit'),
      parityFetch<Array<{ code: string; kind: string; description: string; defaultGst: string; unit: string }>>('/api/v1/parity/gst/hsn'),
    ]);
    if (sRes.ok && sRes.data) setSettings(sRes.data);
    if (rRes.ok && rRes.data) setRbac(rRes.data);
    if (aRes.ok && Array.isArray(aRes.data)) setAuditRows(aRes.data);
    if (hRes.ok && Array.isArray(hRes.data)) setHsnRows(hRes.data);
  }, []);

  useEffect(() => {
    void loadCore();
  }, [loadCore]);

  const currentRoleRule = rbac[settings?.previewRole ?? 'owner'];
  const bankHiddenForRole = currentRoleRule ? !currentRoleRule.canViewBankBalances : false;

  const waveModules = PARITY_MODULES.filter((m) => m.wave === wave);
  const meta: ParityModuleMeta = PARITY_MODULES.find((m) => m.key === activeMod) ?? PARITY_MODULES[0]!;

  const selectWave = (w: WaveKey) => {
    setWave(w);
    const first = PARITY_MODULES.find((m) => m.wave === w);
    if (first) setActiveMod(first.key);
  };

  const probeZohoResource = async (resource: string) => {
    const json = await parityFetch(`/api/v1/parity/zoho-live/${resource}`);
    setLiveProbe((prev) => ({
      ...prev,
      [resource]: {
        planGated: json.planGated,
        hint: json.hint,
        uncertainLive: json.uncertainLive,
        message: (json as { message?: string }).message,
      },
    }));
    notify(json.hint || (json as { message?: string }).message || `Checked /${resource}`, json.planGated ? 'warning' : 'info');
  };

  const runGstinCheck = async () => {
    const json = await parityFetch<{ valid: boolean; stateName: string | null; placeOfSupplyRule: string }>(
      `/api/v1/parity/gst/validate-gstin?gstin=${encodeURIComponent(gstinInput)}`,
    );
    if (json.ok && json.data) setGstinResult(json.data);
  };

  const runHsnLookup = async (q: string) => {
    setHsnQuery(q);
    const json = await parityFetch<Array<{ code: string; kind: string; description: string; defaultGst: string; unit: string }>>(
      `/api/v1/parity/gst/hsn?q=${encodeURIComponent(q)}`,
    );
    if (json.ok && Array.isArray(json.data)) setHsnRows(json.data);
  };

  const applySettingPatch = async (reason: string) => {
    if (!pendingSetting) return;
    const res = await parityFetch<ParitySettingsData>('/api/v1/parity/settings', {
      method: 'PUT',
      body: JSON.stringify({
        ...pendingSetting.patch,
        confirmed: true,
        actor,
        screen: `Books Hub · ${meta.shortTitle['en-GB']}`,
        reason,
      }),
    });
    if (res.ok && res.data) {
      setSettings(res.data);
      notify(`Updated: ${pendingSetting.label}`, 'success');
      await loadCore();
    } else {
      notify(res.error?.message || 'Could not save setting.', 'warning');
    }
    setPendingSetting(null);
  };

  const applyRbacPatch = async (reason: string) => {
    if (!pendingRbac) return;
    const res = await parityFetch<Record<string, RbacRoleRule>>('/api/v1/parity/rbac', {
      method: 'PUT',
      body: JSON.stringify({
        ...pendingRbac,
        confirmed: true,
        actor,
        reason,
      }),
    });
    if (res.ok && res.data) {
      setRbac(res.data);
      notify(`Updated permissions for ${pendingRbac.role}.`, 'success');
      await loadCore();
    } else {
      notify(res.error?.message || 'Could not update role policy.', 'warning');
    }
    setPendingRbac(null);
  };

  const exportCsvSample = (rows: Array<{ code: string; description: string; defaultGst: string }>) => {
    const csv = ['Code,Description,GST', ...rows.map((r) => `${r.code},"${r.description}",${r.defaultGst}`)].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'karm-books-hub-export.csv';
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported CSV snapshot.', 'success');
  };

  const renderModuleBody = () => {
    switch (activeMod) {
      case 'm16_numbering':
        return (
          <div className="space-y-4">
            <Panel className="p-5">
              <SectionHead
                eyebrow="Default Template · Editable Series"
                title="KARM-Consolidated-Set.pdf & live prefixes"
                subtitle="Every series prefix (INV-KE-27xxxx, KE-CM-Axxxxx, KE-CM-QT26xxxx) is editable with approval — never hard-coded."
                action={
                  <Button size="sm" variant="primary" onClick={() => navigate('settings')}>
                    Open Numbering Studio <ArrowUpRight size={12} />
                  </Button>
                }
              />
              <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
                {[
                  { label: 'Tax Invoice', ex: 'INV-KE-27xxxx' },
                  { label: 'Delivery Challan', ex: 'KE-CM-Axxxxx' },
                  { label: 'Quotation', ex: 'KE-CM-QT26xxxx' },
                ].map((s) => (
                  <div key={s.label} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                    <div className="k-eyebrow">{s.label}</div>
                    <div className="mt-1 k-mono text-[13px] font-bold text-[var(--k-cyan)]">{s.ex}</div>
                  </div>
                ))}
              </div>
            </Panel>

            <Panel className="p-5">
              <SectionHead
                eyebrow="Semantic Colour System"
                title="One colour, one meaning across the entire app."
              />
              <div className="mt-4">
                <SemanticColourLegend />
              </div>
            </Panel>
          </div>
        );

      case 'm17_roles':
        return (
          <div className="space-y-4">
            <Panel className="p-5">
              <SectionHead
                eyebrow="Role Preview & Access Control"
                title="Test bank-balance masking by role."
                subtitle="Includes Owner, Admin, Accountant, Finance, Operations, Staff, and Viewer. Staff cannot see bank balances unless explicitly permitted."
              />
              <div className="mt-3 flex flex-wrap gap-1.5">
                {Object.entries(rbac).filter(([k]) => k !== 'id' && k !== 'updatedAtIst').map(([key, rule]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPendingSetting({ label: `Preview role → ${rule.label}`, patch: { previewRole: key } })}
                    className={cx(
                      'rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors',
                      (settings?.previewRole ?? 'owner') === key
                        ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
                        : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)]',
                    )}
                  >
                    {rule.label}
                  </button>
                ))}
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[540px] text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-[var(--k-line)] text-[10.5px] uppercase tracking-[0.08em] text-[var(--k-t3)]">
                      <th className="pb-2 pr-3">Role</th>
                      <th className="pb-2 pr-3">Modules</th>
                      <th className="pb-2 pr-3">Bank Balances</th>
                      <th className="pb-2">Approve Writes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--k-line)]">
                    {Object.entries(rbac).filter(([k]) => k !== 'id' && k !== 'updatedAtIst').map(([key, rule]) => (
                      <tr key={key}>
                        <td className="py-2.5 pr-3 font-semibold text-[var(--k-t1)]">{rule.label}</td>
                        <td className="py-2.5 pr-3 k-caption">{rule.modules}</td>
                        <td className="py-2.5 pr-3">
                          <Button
                            size="sm"
                            variant={rule.canViewBankBalances ? 'default' : 'ghost'}
                            onClick={() =>
                              setPendingRbac({
                                role: key,
                                canViewBankBalances: !rule.canViewBankBalances,
                                canApproveWrites: rule.canApproveWrites,
                              })
                            }
                          >
                            {rule.canViewBankBalances ? <ShieldCheck size={12} className="text-[var(--k-cyan)]" /> : <EyeOff size={12} className="text-[var(--k-amber)]" />}
                            {rule.canViewBankBalances ? 'Visible' : 'Hidden'}
                          </Button>
                        </td>
                        <td className="py-2.5">
                          <Button
                            size="sm"
                            variant={rule.canApproveWrites ? 'default' : 'ghost'}
                            onClick={() =>
                              setPendingRbac({
                                role: key,
                                canViewBankBalances: rule.canViewBankBalances,
                                canApproveWrites: !rule.canApproveWrites,
                              })
                            }
                          >
                            {rule.canApproveWrites ? 'Allowed' : 'Blocked'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            <Panel className="p-5">
              <SectionHead
                eyebrow="Immutable Audit Trail"
                title="Who changed what, when, and from which screen."
                action={<Button size="sm" onClick={() => void loadCore()}><RefreshCw size={12} /> Refresh</Button>}
              />
              <div className="mt-3 space-y-2 max-h-[300px] overflow-y-auto">
                {auditRows.length === 0 ? (
                  <p className="k-caption">No parity changes logged yet. Approve any edit to see before/after entries here.</p>
                ) : (
                  auditRows.map((row) => (
                    <div key={String(row.id)} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[11.5px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--k-t1)]">
                          {String(row.actor)} · {String(row.action).toUpperCase()} ({String(row.collection)})
                        </span>
                        <span className="k-mono text-[10.5px] text-[var(--k-t3)]">{String(row.timestampIst)}</span>
                      </div>
                      <div className="mt-0.5 k-caption">{String(row.screen)} {row.note ? `· ${String(row.note)}` : ''}</div>
                    </div>
                  ))
                )}
              </div>
            </Panel>
          </div>
        );

      case 'm1_sales':
        return (
          <div className="space-y-4">
            <Panel className="p-4 flex flex-wrap items-center justify-between gap-2">
              <div className="text-[12px] text-[var(--k-t2)]">
                Existing live sales screens (Customers, Invoices, Quotations, SOs, Challans, Credit Notes, PDFs) stay intact in <strong className="text-[var(--k-t1)]">Documents</strong>.
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void probeZohoResource('recurringinvoices')}>Probe Zoho Recurring API</Button>
                <Button size="sm" variant="primary" onClick={() => navigate('documents')}>Open Documents <ArrowUpRight size={12} /></Button>
              </div>
            </Panel>
            {liveProbe.recurringinvoices ? (
              <div className="rounded-xl border border-[var(--k-amber)]/35 bg-[var(--k-amber-soft)] px-3.5 py-2.5 text-[12px] text-[var(--k-t1)]">
                {liveProbe.recurringinvoices.hint || liveProbe.recurringinvoices.message}
              </div>
            ) : null}
            <GenericParityCrudSection
              title="Recurring Invoices"
              subtitle="Schedule, start/end dates, auto-send vs draft-for-approval."
              collection="recurring_invoices"
              screenLabel="M1 · Recurring Invoices"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'profileName', label: 'Profile Name', placeholder: 'e.g. Monthly Dilip Buildcon Retainer', required: true },
                { key: 'frequency', label: 'Schedule', type: 'select', defaultValue: 'monthly', options: [{ value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }, { value: 'quarterly', label: 'Quarterly' }] },
                { key: 'startDate', label: 'Start Date', type: 'date' },
                { key: 'mode', label: 'Send Mode', type: 'select', defaultValue: 'draft_for_approval', options: [{ value: 'draft_for_approval', label: 'Draft for approval (safe)' }, { value: 'auto_send', label: 'Auto-send (after approval)' }] },
              ]}
            />
            <GenericParityCrudSection
              title="Progress / Milestone Invoicing"
              subtitle="Stage contract billing by percentage or milestone against total contract value."
              collection="progress_invoices"
              screenLabel="M1 · Progress Invoicing"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'project', label: 'Project / Client', placeholder: 'Dilip Buildcon — Mandideep Road', required: true },
                { key: 'milestone', label: 'Milestone Stage', placeholder: 'Stage 1 — Sub-base 30%', required: true },
                { key: 'percentage', label: 'Stage %', placeholder: '30%' },
                { key: 'status', label: 'Status', type: 'select', defaultValue: 'draft', options: [{ value: 'draft', label: 'Draft' }, { value: 'ready_to_bill', label: 'Ready to bill' }, { value: 'invoiced_in_zoho', label: 'Invoiced in Zoho' }] },
              ]}
            />
            <GenericParityCrudSection
              title="Automatic Payment Reminders"
              subtitle="Pre-seeded rules (before due, on due, 7, 15, 30 days overdue) with editable wording."
              collection="payment_reminders"
              screenLabel="M1 · Payment Reminders"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'label', label: 'Rule Name', required: true },
                { key: 'channel', label: 'Channel', type: 'select', defaultValue: 'whatsapp_email', options: [{ value: 'whatsapp_email', label: 'WhatsApp + Email' }, { value: 'whatsapp', label: 'WhatsApp Draft' }, { value: 'email', label: 'Email' }] },
                { key: 'enabled', label: 'Enabled', type: 'checkbox', defaultValue: true },
                { key: 'template', label: 'Editable Wording', type: 'textarea', required: true },
              ]}
            />
            <GenericParityCrudSection
              title="Payment Links & Bulk Write-Off Requests"
              subtitle="Approval-gated queue — bulk write-offs never execute silently."
              collection="write_off_requests"
              screenLabel="M1 · Bulk Write-Off"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'invoiceNumbers', label: 'Invoice Number(s)', placeholder: 'INV-KE-270012, INV-KE-270015', required: true },
                { key: 'viewBucket', label: 'View Bucket', type: 'select', defaultValue: 'overdue', options: [{ value: 'unpaid', label: 'Unpaid' }, { value: 'open', label: 'Open' }, { value: 'partially_paid', label: 'Partially paid' }, { value: 'late_fee', label: 'Late-fee view' }, { value: 'overdue', label: 'Overdue' }] },
                { key: 'reason', label: 'Write-off Reason', required: true },
                { key: 'approvalStatus', label: 'Approval Status', type: 'select', defaultValue: 'awaiting_owner', options: [{ value: 'awaiting_owner', label: 'Awaiting Owner Approval' }, { value: 'approved_for_zoho', label: 'Approved for Zoho' }] },
              ]}
            />
          </div>
        );

      case 'm2_purchases':
        return (
          <div className="space-y-4">
            <GenericParityCrudSection
              title="Recurring Supplier Bills"
              subtitle="Repeating rent, royalty, crusher lease, or fuel supplier bills."
              collection="recurring_bills"
              screenLabel="M2 · Recurring Bills"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'vendor', label: 'Vendor Name', required: true },
                { key: 'frequency', label: 'Frequency', type: 'select', defaultValue: 'monthly', options: [{ value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }] },
                { key: 'dueDate', label: 'Next Due Date', type: 'date' },
                { key: 'status', label: 'Status', type: 'select', defaultValue: 'draft', options: [{ value: 'draft', label: 'Draft' }, { value: 'due_this_week', label: 'Due this week' }] },
              ]}
            />
            <GenericParityCrudSection
              title="Bill-to-PO Matching & Open PO Alerts"
              collection="bill_po_matches"
              screenLabel="M2 · Bill-to-PO Match"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'poNumber', label: 'PO Number', required: true, placeholder: 'PO-KE-001' },
                { key: 'billNumber', label: 'Vendor Bill Number', placeholder: 'Leave blank if Open PO' },
                { key: 'vendor', label: 'Vendor', required: true },
                { key: 'matchStatus', label: 'Match State', type: 'select', defaultValue: 'open_po', options: [{ value: 'open_po', label: 'Open PO Alert' }, { value: 'matched', label: 'Matched' }, { value: 'variance', label: 'Variance — Review' }] },
              ]}
            />
            <GenericParityCrudSection
              title="Expense Receipts (Billable / Non-Billable)"
              collection="expense_receipts"
              screenLabel="M2 · Expense Receipts"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'title', label: 'Expense Description', required: true, placeholder: 'Diesel — MP04HE1234' },
                { key: 'receiptRef', label: 'Receipt File / Ref', placeholder: 'Uploaded ref or photo ID' },
                { key: 'billable', label: 'Billable to Customer', type: 'checkbox', defaultValue: false },
                { key: 'amountText', label: 'Amount (verbatim ₹)', placeholder: 'From Zoho/bill' },
              ]}
            />
          </div>
        );

      case 'm3_banking':
        return (
          <div className="space-y-4">
            {bankHiddenForRole ? (
              <Panel className="p-5 border-[var(--k-amber)]/35 bg-[var(--k-amber-soft)]">
                <div className="flex items-start gap-2.5">
                  <Lock size={16} className="mt-0.5 text-[var(--k-amber)]" />
                  <div>
                    <div className="text-[13px] font-bold text-[var(--k-t1)]">{t(UI_COPY.bankRestrictedTitle)}</div>
                    <p className="mt-1 text-[12px] text-[var(--k-t2)]">{t(UI_COPY.bankRestrictedBody)}</p>
                  </div>
                </div>
              </Panel>
            ) : null}
            <GenericParityCrudSection
              title="Bank & Multiple Cash Accounts"
              collection="cash_accounts"
              screenLabel="M3 · Cash & Bank Accounts"
              actor={actor}
              hideSensitive={bankHiddenForRole}
              notify={notify}
              fields={[
                { key: 'name', label: 'Account Name', required: true, placeholder: 'Site Petty Cash — Mandideep' },
                { key: 'type', label: 'Type', type: 'select', defaultValue: 'cash', options: [{ value: 'cash', label: 'Cash' }, { value: 'upi', label: 'UPI' }, { value: 'bank', label: 'Bank Account' }] },
                { key: 'balanceText', label: 'Balance (verbatim ₹)', sensitiveMaskForStaff: true },
                { key: 'status', label: 'Status', type: 'select', defaultValue: 'active', options: [{ value: 'active', label: 'Active' }, { value: 'locked', label: 'Period Locked' }] },
              ]}
            />
            <GenericParityCrudSection
              title="Banking Auto-Categorisation Rules"
              collection="banking_rules"
              screenLabel="M3 · Banking Rules"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'ruleName', label: 'Rule Name', required: true, placeholder: 'HPCL Diesel Auto-Tag' },
                { key: 'matchText', label: 'Contains Text / Payee', required: true, placeholder: 'HPCL / IndianOil' },
                { key: 'suggestedAccount', label: 'Target Category', required: true, placeholder: 'Fuel & Fleet Expense' },
                { key: 'mode', label: 'Mode', type: 'select', defaultValue: 'suggest_only', options: [{ value: 'suggest_only', label: 'AI Suggest (Human Confirm)' }, { value: 'rule_draft', label: 'Draft for approval' }] },
              ]}
            />
            <GenericParityCrudSection
              title="Reconciliation & Statement Rows (Match / Split / Exclude / Undo)"
              subtitle="CSV import workaround active for Zoho Free plan (where live bank feeds are unavailable)."
              collection="bank_recon_rows"
              screenLabel="M3 · Reconciliation"
              actor={actor}
              hideSensitive={bankHiddenForRole}
              notify={notify}
              fields={[
                { key: 'description', label: 'Statement Line', required: true, placeholder: 'NEFT Dilip Buildcon Ltd' },
                { key: 'amountText', label: 'Amount (verbatim ₹)', sensitiveMaskForStaff: true },
                { key: 'status', label: 'Action', type: 'select', defaultValue: 'unmatched', options: [{ value: 'unmatched', label: 'Unmatched' }, { value: 'matched', label: 'Matched' }, { value: 'split', label: 'Split' }, { value: 'excluded', label: 'Excluded' }, { value: 'undo', label: 'Undo' }] },
                { key: 'aiReason', label: 'AI Suggestion Reason & Confidence', placeholder: 'e.g. Matches payee name (92%)' },
              ]}
            />
            <GenericParityCrudSection
              title="Undeposited Funds & Period Locks"
              collection="undeposited_funds"
              screenLabel="M3 · Undeposited Funds"
              actor={actor}
              hideSensitive={bankHiddenForRole}
              notify={notify}
              fields={[
                { key: 'reference', label: 'Cheque / Cash Ref', required: true },
                { key: 'amountText', label: 'Amount (verbatim ₹)', sensitiveMaskForStaff: true },
                { key: 'depositTarget', label: 'Deposit Into', placeholder: 'Primary Current Account' },
                { key: 'status', label: 'Status', type: 'select', defaultValue: 'undeposited', options: [{ value: 'undeposited', label: 'Undeposited' }, { value: 'deposited', label: 'Deposited' }] },
              ]}
            />
          </div>
        );

      case 'm4_accounts':
        return (
          <div className="space-y-4">
            <Panel className="p-5">
              <SectionHead
                eyebrow="Accounting Lock Date"
                title="Protect closed periods from accidental edits."
                subtitle="Changing the lock date requires explicit Owner approval and records before/after values."
                action={
                  <Button size="sm" onClick={() => void probeZohoResource('chartofaccounts')}>
                    Probe Zoho COA API
                  </Button>
                }
              />
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <input
                  type="date"
                  className="k-input"
                  defaultValue={settings?.accountingLockDate ?? ''}
                  onChange={(e) => setPendingSetting({ label: `Accounting lock date → ${e.target.value || 'Cleared'}`, patch: { accountingLockDate: e.target.value || null } })}
                />
                <Chip tone={settings?.accountingLockDate ? 'amber' : 'neutral'} dot>
                  {settings?.accountingLockDate ? `Locked through ${settings.accountingLockDate}` : 'No lock date set'}
                </Chip>
              </div>
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-[var(--k-amber)]/35 bg-[var(--k-amber-soft)] px-3 py-2 text-[11.5px] text-[var(--k-t1)]">
                <AlertTriangle size={14} className="mt-0.5 shrink-0 text-[var(--k-amber)]" />
                <span>Manual journals touching GST (2100) or TDS (2200) accounts always trigger a warning because they affect statutory tax reports.</span>
              </div>
            </Panel>
            <GenericParityCrudSection
              title="Chart of Accounts & Sub-Accounts"
              collection="chart_of_accounts"
              screenLabel="M4 · Chart of Accounts"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'code', label: 'Account Code', required: true, placeholder: '5100' },
                { key: 'name', label: 'Account Name', required: true, placeholder: 'Crusher Electricity' },
                { key: 'accountType', label: 'Type', type: 'select', defaultValue: 'expense', options: [{ value: 'asset', label: 'Asset' }, { value: 'liability', label: 'Liability' }, { value: 'equity', label: 'Equity' }, { value: 'income', label: 'Income' }, { value: 'expense', label: 'Expense' }] },
                { key: 'parentCode', label: 'Parent Code (sub-account)', placeholder: '5000' },
                { key: 'touchesTax', label: 'Touches GST / TDS tax reports', type: 'checkbox', defaultValue: false },
              ]}
            />
          </div>
        );

      case 'm11_gst':
        return (
          <div className="space-y-4">
            <Panel className="p-5">
              <SectionHead eyebrow="GSTIN & Place of Supply Validator" title="Check CGST + SGST vs IGST instantly." />
              <div className="mt-3 flex flex-wrap gap-2">
                <input
                  type="text"
                  className="k-input flex-1 min-w-[200px] k-mono uppercase"
                  value={gstinInput}
                  onChange={(e) => setGstinInput(e.target.value.toUpperCase())}
                  placeholder="23AAGCK9921D1Z4"
                />
                <Button variant="primary" onClick={() => void runGstinCheck()}>Validate GSTIN</Button>
              </div>
              {gstinResult ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[12px]">
                  <Chip tone={gstinResult.valid ? 'sage' : 'rose'} dot>
                    {gstinResult.valid ? 'Valid format' : 'Invalid format'}
                  </Chip>
                  <span className="font-semibold text-[var(--k-t1)]">{gstinResult.stateName ?? 'Unknown state'}</span>
                  <span className="k-caption">→ {gstinResult.placeOfSupplyRule}</span>
                </div>
              ) : null}
            </Panel>

            <Panel className="p-5">
              <SectionHead
                eyebrow="Live HSN / SAC Checker"
                title="Construction & aggregates GST code lookup."
                action={<Button size="sm" onClick={() => exportCsvSample(hsnRows)}><FileSpreadsheet size={12} /> Export CSV</Button>}
              />
              <div className="relative mt-3 max-w-md">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--k-t3)]" />
                <input
                  type="search"
                  className="k-input w-full !pl-9"
                  value={hsnQuery}
                  onChange={(e) => void runHsnLookup(e.target.value)}
                  placeholder="Search 2517, sand, cement, paver, 9954…"
                />
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-[var(--k-line)] text-[10.5px] uppercase text-[var(--k-t3)]">
                      <th className="pb-2 pr-3">Code</th>
                      <th className="pb-2 pr-3">Kind</th>
                      <th className="pb-2 pr-3">Description</th>
                      <th className="pb-2 pr-3">Default GST</th>
                      <th className="pb-2">Unit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--k-line)]">
                    {hsnRows.map((row) => (
                      <tr key={row.code}>
                        <td className="py-2 pr-3 k-mono font-bold text-[var(--k-cyan)]">{row.code}</td>
                        <td className="py-2 pr-3"><Chip tone="neutral">{row.kind}</Chip></td>
                        <td className="py-2 pr-3 text-[var(--k-t1)]">{row.description}</td>
                        <td className="py-2 pr-3 k-mono">{row.defaultGst}</td>
                        <td className="py-2 k-caption">{row.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            <GenericParityCrudSection
              title="GSTR-1 / GSTR-3B Return Readiness"
              subtitle="Direct GSP filing requires Zoho authorisation + explicit approval."
              collection="gst_returns"
              screenLabel="M11 · GST Returns"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'returnType', label: 'Return', type: 'select', defaultValue: 'GSTR-1', options: [{ value: 'GSTR-1', label: 'GSTR-1' }, { value: 'GSTR-3B', label: 'GSTR-3B' }, { value: 'GSTR-2B', label: 'GSTR-2B Recon' }] },
                { key: 'period', label: 'Period', required: true, placeholder: 'Dec 2026' },
                { key: 'status', label: 'Status', type: 'select', defaultValue: 'draft_ready', options: [{ value: 'draft_ready', label: 'Draft Ready' }, { value: 'review_pending', label: 'CA Review Pending' }, { value: 'filed_in_zoho', label: 'Filed in Zoho' }] },
                { key: 'note', label: 'Notes', placeholder: 'Never alter posted docs' },
              ]}
            />
            <GenericParityCrudSection
              title="GST Rate-Change Handler"
              subtitle="Flags affected items & open drafts only — never modifies posted invoices."
              collection="gst_rate_changes"
              screenLabel="M11 · GST Rate Change"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'hsnCode', label: 'HSN/SAC Code', required: true, placeholder: '2517' },
                { key: 'changeSummary', label: 'Rate Change', required: true, placeholder: '5% → 12% notification' },
                { key: 'effectiveDate', label: 'Effective Date', type: 'date' },
                { key: 'actionStatus', label: 'Draft Impact', type: 'select', defaultValue: 'flagged_drafts', options: [{ value: 'flagged_drafts', label: 'Drafts flagged' }, { value: 'reviewed', label: 'Reviewed by CA' }] },
              ]}
            />
          </div>
        );

      case 'm12_einvoice':
        return (
          <div className="space-y-4">
            <Panel className="p-5">
              <SectionHead
                eyebrow="India Turnover Eligibility · Plan-Dependent"
                title="Mandatory e-invoicing threshold: ₹5 Cr AATO"
                subtitle="Businesses above ₹10 Cr AATO also face a 30-day IRP reporting limit. Select your band once confirmed by your CA."
              />
              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  { id: 'not_sure', label: 'Not sure yet (safe default)' },
                  { id: 'below_5cr', label: 'Below ₹5 Cr (optional)' },
                  { id: '5_to_10cr', label: '₹5–10 Cr (IRP mandatory)' },
                  { id: 'above_10cr', label: 'Above ₹10 Cr (30-day IRP rule)' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setPendingSetting({
                        label: `Turnover band → ${opt.label}`,
                        patch: { turnoverBand: opt.id as ParitySettingsData['turnoverBand'] },
                      })
                    }
                    className={cx(
                      'rounded-xl border px-3 py-2 text-[12px] font-semibold',
                      (settings?.turnoverBand ?? 'not_sure') === opt.id
                        ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
                        : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)]',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="mt-3 rounded-xl border border-[var(--k-amber)]/35 bg-[var(--k-amber-soft)] px-3.5 py-2.5 text-[12px] text-[var(--k-t1)]">
                Zoho Books Free India plan note: Live IRP push & IRN/QR generation require Zoho e-invoicing GSP activation (marked <strong>Uncertain live</strong>).
              </div>
            </Panel>
            <GenericParityCrudSection
              title="IRP Push Queue & Cancellation Log"
              collection="einvoice_queue"
              screenLabel="M12 · e-Invoicing"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'invoiceNumber', label: 'Invoice Number', required: true, placeholder: 'INV-KE-270031' },
                { key: 'status', label: 'IRP Status', type: 'select', defaultValue: 'yet_to_push', options: [{ value: 'yet_to_push', label: 'Yet to be pushed' }, { value: 'pushed', label: 'Pushed (IRN received)' }, { value: 'rejected', label: 'Rejected — see error' }, { value: 'cancelled', label: 'Cancelled (24h window)' }] },
                { key: 'irn', label: 'IRN / Error Code', placeholder: '64-char IRN or IRP rejection reason' },
                { key: 'cancelReason', label: 'Cancellation Reason', placeholder: 'Required if cancelled' },
              ]}
            />
          </div>
        );

      case 'm13_eway':
        return (
          <GenericParityCrudSection
            title="e-Way Bill Dispatch Register (Multi-Vehicle & Validity)"
            subtitle="NIC validity extension allowed within 8 hours before/after expiry. Direct NIC push depends on Zoho plan/GSP."
            collection="eway_bills"
            screenLabel="M13 · e-Way Bills"
            actor={actor}
            notify={notify}
            fields={[
              { key: 'ewayNumber', label: 'e-Way Bill No. / Draft', required: true, placeholder: 'EWB-2026-001' },
              { key: 'vehicleNo', label: 'Primary / Multi-Vehicle No.', required: true, placeholder: 'MP04HE1234' },
              { key: 'expiryDate', label: 'Valid Until', type: 'date' },
              { key: 'status', label: 'Status', type: 'select', defaultValue: 'active', options: [{ value: 'active', label: 'Active' }, { value: 'extended', label: 'Validity Extended' }, { value: 'multi_vehicle', label: 'Multi-Vehicle Leg' }, { value: 'cancelled', label: 'Cancelled' }, { value: 'closed', label: 'Delivered / Closed' }] },
              { key: 'transporter', label: 'Transporter / Distance Note', placeholder: 'e.g. Mandideep → Bhopal 38 km' },
            ]}
          />
        );

      case 'm14_tds':
        return (
          <div className="space-y-4">
            <Panel className="p-5">
              <SectionHead
                eyebrow="TDS Recognition Timing"
                title="Choose default timing (with per-transaction override)."
                subtitle="Invoice/Bill Date books TDS immediately when billed; Payment Date records TDS when cash actually settles — both are supported so reported numbers stay transparent."
              />
              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  { id: 'invoice_date', label: 'Default: Invoice / Bill Date' },
                  { id: 'payment_date', label: 'Default: Payment Date' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setPendingSetting({
                        label: `TDS recognition default → ${opt.label}`,
                        patch: { tdsRecognitionDefault: opt.id as 'invoice_date' | 'payment_date' },
                      })
                    }
                    className={cx(
                      'rounded-xl border px-3 py-2 text-[12px] font-semibold',
                      (settings?.tdsRecognitionDefault ?? 'invoice_date') === opt.id
                        ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
                        : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)]',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
                <Chip tone="cyan" dot>Per-entry override ON</Chip>
              </div>
            </Panel>
            <GenericParityCrudSection
              title="TDS Section & Rate Master"
              collection="tds_sections"
              screenLabel="M14 · TDS Sections"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'section', label: 'Section', required: true, placeholder: '194C' },
                { key: 'label', label: 'Nature of Payment', required: true },
                { key: 'ratePct', label: 'Rate %', required: true, placeholder: '1% or 2%' },
                { key: 'thresholdText', label: 'Threshold Note', placeholder: '₹30,000 single / ₹1,00,000 FY' },
              ]}
            />
            <GenericParityCrudSection
              title="TDS Entries, Challans & Form 26AS Check"
              collection="tds_challans"
              screenLabel="M14 · TDS Challans"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'challanNo', label: 'Challan / Entry Ref', required: true, placeholder: 'BSR / CIN ref' },
                { key: 'section', label: 'Section', placeholder: '194C' },
                { key: 'recognitionMode', label: 'Recognised On', type: 'select', defaultValue: settings?.tdsRecognitionDefault ?? 'invoice_date', options: [{ value: 'invoice_date', label: 'Invoice / Bill Date' }, { value: 'payment_date', label: 'Payment Date' }] },
                { key: 'status26as', label: 'Form 26AS Match', type: 'select', defaultValue: 'pending_check', options: [{ value: 'pending_check', label: 'Pending 26AS Check' }, { value: 'matched', label: 'Matched with 26AS' }, { value: 'mismatch', label: 'Mismatch — Review' }] },
              ]}
            />
          </div>
        );

      case 'm15_msme':
        return (
          <div className="space-y-4">
            <Panel className="p-4 flex flex-wrap items-center justify-between gap-2 bg-[var(--k-inset)]">
              <div className="text-[12px] text-[var(--k-t2)]">
                Printable MSME footer snippet for invoices: <span className="k-mono text-[var(--k-cyan)]">Udyam MSME Supplier · Section 43B(h) 45-day payment terms apply.</span>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  void navigator.clipboard?.writeText('Registered MSME Enterprise — Payment due within 45 days as per MSMED Act & Section 43B(h).');
                  notify('Copied printable MSME footer snippet.', 'success');
                }}
              >
                Copy footer
              </Button>
            </Panel>
            <GenericParityCrudSection
              title="MSME Vendor Registry (Udyam)"
              collection="msme_vendors"
              screenLabel="M15 · MSME Vendors"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'vendorName', label: 'Vendor Name', required: true },
                { key: 'udyamNo', label: 'Udyam Registration No.', required: true, placeholder: 'UDYAM-MP-00-0000000' },
                { key: 'category', label: 'MSME Category', type: 'select', defaultValue: 'micro', options: [{ value: 'micro', label: 'Micro' }, { value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium (43B(h) exempt)' }] },
                { key: 'paymentTerms', label: 'Agreed Days', placeholder: '45 days max' },
              ]}
            />
            <GenericParityCrudSection
              title="Unpaid MSME Bills (45-Day Countdown)"
              collection="msme_bills"
              screenLabel="M15 · MSME Bills"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'billNumber', label: 'Bill No.', required: true },
                { key: 'vendorName', label: 'MSME Vendor', required: true },
                { key: 'daysRemaining', label: 'Days Remaining (to 45d)', placeholder: '12' },
                { key: 'status', label: 'Status', type: 'select', defaultValue: 'watch', options: [{ value: 'watch', label: 'Amber Watch (≤15d)' }, { value: 'urgent', label: 'Red Alert (≤5d / Overdue)' }, { value: 'paid', label: 'Paid / Clear' }] },
              ]}
            />
          </div>
        );

      case 'm6_inventory':
        return (
          <div className="space-y-4">
            <GenericParityCrudSection
              title="Multi-Location Yards & Warehouses"
              collection="locations"
              screenLabel="M6 · Locations"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'name', label: 'Yard / Plant Name', required: true },
                { key: 'state', label: 'State', defaultValue: 'Madhya Pradesh (23)' },
                { key: 'kind', label: 'Type', type: 'select', defaultValue: 'yard', options: [{ value: 'yard', label: 'Storage Yard' }, { value: 'quarry', label: 'Quarry Plant' }, { value: 'site', label: 'Client Site' }] },
              ]}
            />
            <GenericParityCrudSection
              title="Items, HSN/SAC, MPN & Reorder Levels"
              collection="inventory_items_parity"
              screenLabel="M6 · Inventory Items"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'name', label: 'Item Name', required: true, placeholder: '20mm Crushed Aggregate' },
                { key: 'hsn', label: 'HSN/SAC', placeholder: '2517' },
                { key: 'stockQty', label: 'Stock On Hand', placeholder: '100' },
                { key: 'reorderLevel', label: 'Reorder Alert At', placeholder: '25' },
                { key: 'mpn', label: 'MPN / Batch / Serial', placeholder: 'Optional' },
              ]}
            />
            <GenericParityCrudSection
              title="Stock Adjustments, Transfers & Assemblies"
              collection="stock_adjustments"
              screenLabel="M6 · Stock Adjustments"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'item', label: 'Item Name', required: true },
                { key: 'kind', label: 'Movement Type', type: 'select', defaultValue: 'adjustment', options: [{ value: 'adjustment', label: 'Adjustment' }, { value: 'transfer', label: 'Location Transfer' }, { value: 'assembly', label: 'Composite Assembly' }] },
                { key: 'deltaQty', label: 'Quantity Change', required: true, placeholder: '-2 or +50' },
                { key: 'reason', label: 'Reason', required: true, placeholder: 'Weighbridge variance' },
              ]}
            />
          </div>
        );

      case 'm7_projects':
        return (
          <div className="space-y-4">
            <GenericParityCrudSection
              title="Projects & Retainers"
              collection="projects_parity"
              screenLabel="M7 · Projects"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'name', label: 'Project Name', required: true },
                { key: 'customer', label: 'Customer', required: true, placeholder: 'Dilip Buildcon Ltd' },
                { key: 'billingModel', label: 'Billing Model', type: 'select', defaultValue: 'milestone', options: [{ value: 'milestone', label: 'Milestone / Progress' }, { value: 'timesheet', label: 'Timesheet Hours' }, { value: 'retainer', label: 'Retainer' }] },
                { key: 'status', label: 'Status', type: 'select', defaultValue: 'active', options: [{ value: 'active', label: 'Active' }, { value: 'closing', label: 'Closing' }, { value: 'completed', label: 'Completed' }] },
              ]}
            />
            <GenericParityCrudSection
              title="Tasks & Billable Timesheets"
              collection="timesheets"
              screenLabel="M7 · Timesheets"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'project', label: 'Project', required: true },
                { key: 'task', label: 'Task / Work Item', required: true },
                { key: 'hours', label: 'Hours', required: true, placeholder: '4.5' },
                { key: 'billable', label: 'Billable to Client', type: 'checkbox', defaultValue: true },
              ]}
            />
          </div>
        );

      case 'm9_reports':
        return (
          <div className="space-y-4">
            <Panel className="p-5">
              <SectionHead
                eyebrow="Standard Zoho Reports + Explain Mode"
                title="Direct access & zero-math explanations."
                action={
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() =>
                      setReportExplain(
                        `Plain-language summary (${source} mode): Your console pulls 6 Zoho standard reports (P&L, Balance Sheet, Cash Flow, Aged Receivables, Aged Payables, Tax Summary). Open Documents or Charts Gallery to inspect verbatim ₹ figures — no new totals are calculated here.`,
                      )
                    }
                  >
                    <Sparkles size={12} /> Explain this report
                  </Button>
                }
              />
              {reportExplain ? (
                <div className="mt-3 rounded-xl border border-[var(--k-violet)]/35 bg-[var(--k-violet-soft)] p-3 text-[12px] text-[var(--k-t1)]">
                  {reportExplain}
                </div>
              ) : null}
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                {['Profit & Loss', 'Balance Sheet', 'Cash Flow', 'Aged Receivables', 'Aged Payables', 'Tax Summary'].map((label) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => navigate('charts')}
                    className="flex items-center justify-between rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5 text-left text-[12px] font-semibold text-[var(--k-t1)] hover:border-[var(--k-cyan)]/40"
                  >
                    <span>{label}</span>
                    <ArrowUpRight size={13} className="text-[var(--k-cyan)]" />
                  </button>
                ))}
              </div>
            </Panel>
            <GenericParityCrudSection
              title="Custom Reports & Commentary Text Blocks"
              collection="custom_reports"
              screenLabel="M9 · Custom Reports"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'reportName', label: 'Report Title', required: true, placeholder: 'Monthly Dilip Buildcon Margin' },
                { key: 'dateRange', label: 'Date Range', placeholder: '01-04-2026 to 31-12-2026' },
                { key: 'columns', label: 'Columns / Grouping', placeholder: 'Customer, Item, HSN, Margin' },
                { key: 'commentary', label: 'Text Block / Notes', type: 'textarea', placeholder: 'Management commentary shown inside report…' },
              ]}
            />
          </div>
        );

      case 'm10_automation':
        return (
          <div className="space-y-4">
            <Panel className="p-5">
              <SectionHead
                eyebrow="WhatsApp & Email Channels (All Supported)"
                title="Provider readiness (server-side env keys only)."
              />
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { name: 'Draft + wa.me Share Link', ok: true },
                  { name: 'Meta WhatsApp Cloud API', ok: Boolean(settings?.whatsappProvidersConfigured?.metaCloud) },
                  { name: 'Gupshup / Interakt', ok: Boolean(settings?.whatsappProvidersConfigured?.gupshup || settings?.whatsappProvidersConfigured?.interakt) },
                  { name: 'Twilio WhatsApp', ok: Boolean(settings?.whatsappProvidersConfigured?.twilio) },
                ].map((ch) => (
                  <div key={ch.name} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                    <div className="text-[11.5px] font-semibold text-[var(--k-t1)]">{ch.name}</div>
                    <div className="mt-1">
                      <Chip tone={ch.ok ? 'sage' : 'amber'} dot>
                        {ch.ok ? 'Ready' : 'Add env key'}
                      </Chip>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
            <GenericParityCrudSection
              title="Workflow Rules (Trigger → Condition → Action)"
              collection="workflow_rules"
              screenLabel="M10 · Workflows"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'name', label: 'Rule Name', required: true, placeholder: 'Overdue 7d WhatsApp Draft' },
                { key: 'trigger', label: 'Trigger', type: 'select', defaultValue: 'payment_overdue', options: [{ value: 'invoice_sent', label: 'Invoice sent' }, { value: 'payment_overdue', label: 'Payment overdue' }, { value: 'quote_expiring', label: 'Quote about to expire' }, { value: 'bill_due_soon', label: 'Bill due soon' }] },
                { key: 'action', label: 'Action', type: 'select', defaultValue: 'whatsapp_draft', options: [{ value: 'whatsapp_draft', label: 'WhatsApp notification / draft' }, { value: 'email', label: 'Send Email' }, { value: 'create_task', label: 'Create task' }, { value: 'webhook', label: 'Call webhook' }] },
                { key: 'mode', label: 'Execution Mode', type: 'select', defaultValue: 'draft_for_approval', options: [{ value: 'draft_for_approval', label: 'Draft for approval (safe)' }, { value: 'paused', label: 'Off / Paused' }, { value: 'active', label: 'On (logged)' }] },
              ]}
            />
            <GenericParityCrudSection
              title="Custom Modules (Site Visits & Material Requests)"
              collection="custom_module_records"
              screenLabel="M10 · Custom Modules"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'moduleType', label: 'Record Type', type: 'select', defaultValue: 'Site Visit', options: [{ value: 'Site Visit', label: 'Site Visit' }, { value: 'Material Request', label: 'Material Request' }] },
                { key: 'site', label: 'Site / Client', required: true, placeholder: 'Dilip Buildcon — Site B' },
                { key: 'summary', label: 'Details / Qty / HSN', required: true },
                { key: 'visitDate', label: 'Date', type: 'date' },
              ]}
            />
          </div>
        );

      case 'm19_ai':
        return <Briefing0800Panel />;

      case 'm5_multicurrency':
        return (
          <GenericParityCrudSection
            title="Multi-Currency & Exchange Rates (INR Base)"
            subtitle="Low priority until Karm handles foreign currency; data model is ready now."
            collection="currencies"
            screenLabel="M5 · Multi-Currency"
            actor={actor}
            notify={notify}
            fields={[
              { key: 'code', label: 'Currency Code', required: true, placeholder: 'USD' },
              { key: 'name', label: 'Name', required: true, placeholder: 'US Dollar' },
              { key: 'rateToInr', label: 'Exchange Rate → INR', required: true, placeholder: '84.50' },
              { key: 'isBase', label: 'Base Currency', type: 'checkbox', defaultValue: false },
            ]}
          />
        );

      case 'm8_assets':
        return (
          <div className="space-y-4">
            <Panel className="p-4 rounded-xl border border-[var(--k-amber)]/35 bg-[var(--k-amber-soft)] text-[12px] text-[var(--k-t1)]">
              <strong>Plan-dependent notice:</strong> Fixed assets, budgets, and revenue recognition are higher-tier Zoho Books features (not available on Zoho Free India API). Records below work cleanly inside the local workspace register.
            </Panel>
            <GenericParityCrudSection
              title="Fixed Asset Register & Depreciation"
              collection="fixed_assets"
              screenLabel="M8 · Fixed Assets"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'assetName', label: 'Asset / Machine', required: true, placeholder: 'Tipper MP04HE1234' },
                { key: 'purchaseDate', label: 'Purchase Date', type: 'date' },
                { key: 'costText', label: 'Cost (verbatim ₹)' },
                { key: 'depreciationMethod', label: 'Method', type: 'select', defaultValue: 'wdv', options: [{ value: 'wdv', label: 'WDV (Income Tax)' }, { value: 'slm', label: 'SLM' }] },
              ]}
            />
            <GenericParityCrudSection
              title="Budgets & Forecasting Notes"
              collection="budgets"
              screenLabel="M8 · Budgets"
              actor={actor}
              notify={notify}
              fields={[
                { key: 'account', label: 'Account / Head', required: true, placeholder: 'Diesel & Fleet' },
                { key: 'period', label: 'Period', required: true, placeholder: 'Q4 FY 2026-27' },
                { key: 'budgetText', label: 'Budgeted (verbatim ₹)' },
                { key: 'note', label: 'Forecast / Rev Rec Note' },
              ]}
            />
          </div>
        );

      case 'm18_integrations':
        return (
          <GenericParityCrudSection
            title="All Zoho Suite Integrations Map"
            subtitle="Shows every Zoho app mapped to ṚTA by KARM screens with Now / Later / Never guidance."
            collection="zoho_integrations"
            screenLabel="M18 · Zoho Integrations"
            actor={actor}
            notify={notify}
            fields={[
              { key: 'app', label: 'Zoho App', required: true },
              { key: 'priority', label: 'Priority', type: 'select', defaultValue: 'later', options: [{ value: 'now', label: 'Now' }, { value: 'later', label: 'Later' }, { value: 'never', label: 'Never / Optional' }] },
              { key: 'screen', label: 'Mapped App Screen', required: true },
              { key: 'note', label: 'Status / Guidance' },
            ]}
          />
        );
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Zoho Books India · Free Plan + Elite Parity"
        title={t(UI_COPY.hubTitle)}
        description={t(UI_COPY.hubSubtitle)}
        meta={
          <>
            <Chip tone={source === 'live' ? 'cyan' : 'violet'} dot>
              {source === 'live' ? 'Zoho Live' : 'Practice mode'}
            </Chip>
            <Chip tone="amber">Zoho Free India · Parity Active</Chip>
            <Chip tone="neutral">Last loaded: {formatIstDateTime(new Date().toISOString())}</Chip>
          </>
        }
        actions={
          <Button size="sm" variant="primary" onClick={() => navigate('settings')}>
            <KeyRound size={13} /> Zoho Keys
          </Button>
        }
      />

      <div className="flex flex-wrap gap-1.5 border-b border-[var(--k-line)] pb-3">
        {[
          { id: 'modules' as const, label: 'All 19 Modules' },
          { id: 'briefing' as const, label: t(UI_COPY.briefingTab) },
          { id: 'checklist' as const, label: t(UI_COPY.checklistTab) },
          { id: 'guides' as const, label: t(UI_COPY.guideTab) },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setHubMode(tab.id)}
            className={cx(
              'rounded-xl border px-3.5 py-2 text-[12px] font-semibold transition-colors',
              hubMode === tab.id
                ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
                : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:text-[var(--k-t1)]',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {hubMode === 'briefing' ? (
        <Briefing0800Panel />
      ) : hubMode === 'checklist' ? (
        <AcceptanceChecklistPanel />
      ) : hubMode === 'guides' ? (
        <RoleGuidesPanel />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {WAVE_DEFS.map((w) => (
              <button
                key={w.key}
                type="button"
                onClick={() => selectWave(w.key)}
                className={cx(
                  'rounded-xl border px-3 py-1.5 text-[11.5px] font-semibold transition-colors',
                  wave === w.key
                    ? 'border-[var(--k-violet)] bg-[var(--k-violet-soft)] text-[var(--k-t1)]'
                    : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)]',
                )}
              >
                {t(w.label)}
              </button>
            ))}
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {waveModules.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setActiveMod(m.key)}
                className={cx(
                  'rounded-2xl border p-3 text-left transition-[transform,opacity,background-color,border-color,color,box-shadow]',
                  activeMod === m.key
                    ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)]/50'
                    : 'border-[var(--k-line)] bg-[var(--k-panel-solid)] hover:border-[var(--k-line-strong)]',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="k-mono text-[10.5px] font-bold text-[var(--k-cyan)]">M{m.number}</span>
                  <Chip tone={PARITY_STATUS_TONE[m.status]} dot>
                    {PARITY_STATUS_LABEL[m.status]}
                  </Chip>
                </div>
                <div className="mt-1.5 text-[12.5px] font-bold text-[var(--k-t1)]">{t(m.shortTitle)}</div>
                <div className="mt-0.5 k-caption truncate">{t(m.planBadge)}</div>
              </button>
            ))}
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="k-title text-[18px]">{t(meta.title)}</h2>
              <div className="flex flex-wrap gap-2">
                <Chip tone="neutral">{t(meta.planBadge)}</Chip>
                {meta.verification === 'uncertain_live' ? (
                  <Chip tone="amber" dot>Uncertain live</Chip>
                ) : (
                  <Chip tone="sage" dot>
                    <CheckCircle2 size={11} /> Verified practice
                  </Chip>
                )}
              </div>
            </div>

            <ExplainCard meta={meta} defaultOpen />

            {renderModuleBody()}
          </div>
        </div>
      )}

      <ParityApprovalModal
        open={Boolean(pendingSetting)}
        title="Approve workspace setting change"
        summary={pendingSetting?.label ?? ''}
        onCancel={() => setPendingSetting(null)}
        onApprove={applySettingPatch}
      />

      <ParityApprovalModal
        open={Boolean(pendingRbac)}
        title={`Update role permissions: ${pendingRbac?.role ?? ''}`}
        summary="Changing role access immediately updates bank-balance visibility and approval gates across Books Hub."
        details={
          pendingRbac
            ? [
                { label: 'Bank balances visible', value: pendingRbac.canViewBankBalances ? 'Yes' : 'Hidden' },
                { label: 'Can approve writes', value: pendingRbac.canApproveWrites ? 'Yes' : 'Blocked' },
              ]
            : []
        }
        onCancel={() => setPendingRbac(null)}
        onApprove={applyRbacPatch}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 k-caption">
        <span className="flex items-center gap-1.5">
          <AlertTriangle size={11} className="text-[var(--k-amber)]" />
          Every Zoho Free-plan gap is handled transparently in local workspace parity — live-only APIs are labelled Uncertain.
        </span>
        <span className="k-mono uppercase tracking-[0.1em]">ṚTA by KARM · UK EN / Hinglish / हि</span>
      </div>
    </div>
  );
};

export default ZohoParityScreen;
