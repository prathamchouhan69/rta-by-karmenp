import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  FileScan,
  MessageSquare,
  PackageSearch,
  ReceiptText,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useWorkspace } from '../../workspace';
import { useRouter } from '../../router';
import { Amount, Button, Chip, Panel, SectionHead } from '../../ui';
import { dueLabel, inr } from '../../format';
import { ZohoWriteModal, type ZohoWritePrefill } from '../money/ZohoWriteModal';

interface ExtractedBill {
  vendorName: string;
  gstin: string;
  billNumber: string;
  billDate: string;
  dueDate: string;
  totalText: string;
  taxText: string;
  currency: string;
  notes: string;
  confidence: 'high' | 'medium' | 'low';
  lineItems: Array<{ name: string; hsn: string; quantity: string; rate: string }>;
}

type ReminderLang = 'english' | 'hinglish' | 'hindi';

function buildGstReminder(params: {
  customer: string;
  invoiceNumber: string;
  balance: string;
  dueDate: string;
  org: string;
  lang: ReminderLang;
}): string {
  const amt = inr(params.balance || '0', 2);
  if (params.lang === 'hindi') {
    return `नमस्ते ${params.customer} जी,\n\n${params.org} की ओर से विनम्र स्मरणपत्र: आपका GST इनवॉइस ${params.invoiceNumber} (देय राशि ${amt}, देय तिथि ${params.dueDate}) लंबित है।\n\nकृपया भुगतान की पुष्टि करें या यदि इनवॉइस कॉपी/GST विवरण चाहिए तो बताएं। धन्यवाद!`;
  }
  if (params.lang === 'hinglish') {
    return `Hi ${params.customer} team,\n\nGentle reminder from ${params.org}: aapka GST invoice ${params.invoiceNumber} (${amt}, due ${params.dueDate}) abhi pending hai.\n\nPlease payment status share kar dein ya agar updated copy chahiye toh batayein. Thanks!`;
  }
  return `Dear ${params.customer} team,\n\nFriendly reminder from ${params.org}: GST invoice ${params.invoiceNumber} with balance ${amt} (due ${params.dueDate}) is currently pending.\n\nPlease share the payment reference once processed, or let us know if you need the PDF copy or HSN/GST details. Thank you!`;
}

export const DailyBusinessCopilotPanel: React.FC<{
  onOpenChat: (prompt?: string) => void;
  onOpenSourcing: (seedQuery?: string) => void;
  notify: (message: string, tone?: 'success' | 'warning' | 'info') => void;
}> = ({ onOpenChat, onOpenSourcing, notify }) => {
  const { snapshot, live, source, refresh } = useWorkspace();
  const { navigate } = useRouter();

  const overdueInvoices = useMemo(
    () => snapshot.invoices.filter((inv) => inv.status === 'overdue' || inv.status === 'sent'),
    [snapshot.invoices],
  );
  const [selectedInvId, setSelectedInvId] = useState<string>('');
  const [lang, setLang] = useState<ReminderLang>('english');
  const [copiedReminder, setCopiedReminder] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<ExtractedBill | null>(null);
  const [billModalOpen, setBillModalOpen] = useState(false);
  const [billPrefill, setBillPrefill] = useState<ZohoWritePrefill | null>(null);

  const activeInvoice =
    overdueInvoices.find((i) => i.id === selectedInvId) ?? overdueInvoices[0] ?? null;

  const reminderText = activeInvoice
    ? buildGstReminder({
        customer: activeInvoice.customer,
        invoiceNumber: activeInvoice.number,
        balance: activeInvoice.balance || activeInvoice.amount,
        dueDate: activeInvoice.dueDate,
        org: snapshot.organization,
        lang,
      })
    : '';

  const handleCopyReminder = async () => {
    if (!reminderText) return;
    try {
      await navigator.clipboard.writeText(reminderText);
      setCopiedReminder(true);
      notify('GST follow-up reminder copied.', 'success');
      setTimeout(() => setCopiedReminder(false), 1800);
    } catch {
      notify('Could not copy automatically — select the text manually.', 'warning');
    }
  };

  const handleBillFile = async (file: File) => {
    if (file.size > 12 * 1024 * 1024) {
      setScanError('Please upload a PDF or image smaller than 12 MB.');
      return;
    }
    setScanError(null);
    setScanning(true);
    setExtracted(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] || '' : dataUrl;
      const res = await fetch('/api/ai-suite/extract-bill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          dataBase64: base64,
        }),
      });
      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        extracted?: ExtractedBill;
        error?: string;
      } | null;
      if (!res.ok || !payload?.ok || !payload.extracted) {
        throw new Error(payload?.error || 'Could not extract fields from this file.');
      }
      setExtracted(payload.extracted);
      notify(`Bill scanned (${payload.extracted.confidence} confidence). Review before saving to Zoho.`, 'success');
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Bill scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const openPrefilledBill = () => {
    if (!extracted) return;
    const first = extracted.lineItems[0];
    setBillPrefill({
      vendorName: extracted.vendorName,
      billNumber: extracted.billNumber,
      date: extracted.billDate,
      dueDate: extracted.dueDate || extracted.billDate,
      itemName: first?.name || `Vendor bill ${extracted.billNumber}`.trim(),
      hsn: first?.hsn || '',
      quantity: first?.quantity || '1',
      rate: first?.rate || extracted.totalText,
      notes: [
        extracted.gstin ? `GSTIN: ${extracted.gstin}` : '',
        extracted.notes || '',
      ]
        .filter(Boolean)
        .join(' · '),
    });
    setBillModalOpen(true);
  };

  const overdueCount = snapshot.invoices.filter((i) => i.status === 'overdue').length;
  const openBillCount = snapshot.bills.filter((b) => b.status !== 'paid').length;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {/* 1. Cashflow, Overdue Alerts & Zoho Q&A */}
        <Panel className="p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <SectionHead
              eyebrow="1 · Cashflow & Overdue Alerts"
              title="Live Zoho Q&A"
              subtitle="Ask Flux about pending receivables, bills due, and cash position."
              action={
                <Chip tone={overdueCount > 0 ? 'amber' : 'cyan'} dot>
                  {overdueCount} overdue
                </Chip>
              }
            />
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                <div className="k-eyebrow">Overdue Invoices</div>
                <div className="mt-1 k-mono text-[22px] font-semibold text-[var(--k-amber)]">{overdueCount}</div>
              </div>
              <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                <div className="k-eyebrow">Open Vendor Bills</div>
                <div className="mt-1 k-mono text-[22px] font-semibold text-[var(--k-cyan)]">{openBillCount}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                'Which invoices are overdue right now?',
                'Summarize cashflow & upcoming vendor bills',
                'Give me my top 3 collections to chase today',
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onOpenChat(prompt)}
                  className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-1.5 text-left text-[11.5px] text-[var(--k-t2)] hover:border-[var(--k-cyan)]/50 hover:text-[var(--k-t1)]"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={() => onOpenChat()}>
              <MessageSquare size={13} /> Ask Flux Chat
            </Button>
            <Button size="sm" onClick={() => navigate('money', { sub: 'invoices' })}>
              Open Ledger <ArrowRight size={12} />
            </Button>
          </div>
        </Panel>

        {/* 2. Automatic Bill & Receipt Reader */}
        <Panel className="p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <SectionHead
              eyebrow="2 · Automatic Bill & Receipt Reader"
              title="Scan PDF or photo → Zoho Bill"
              subtitle="Reads vendor name, GSTIN, HSN, bill number, date, and line items verbatim."
              action={<Chip tone="cyan">Gemini Vision</Chip>}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void handleBillFile(file);
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={scanning}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-dashed border-[var(--k-line-strong)] bg-[var(--k-inset)] px-4 py-5 text-[12.5px] text-[var(--k-t2)] transition-colors hover:border-[var(--k-cyan)] hover:text-[var(--k-t1)] disabled:opacity-60"
            >
              {scanning ? <FileScan size={16} className="animate-pulse text-[var(--k-cyan)]" /> : <Upload size={16} className="text-[var(--k-cyan)]" />}
              <span>{scanning ? 'Extracting bill fields verbatim…' : 'Upload bill PDF, PNG, JPG, or WebP'}</span>
            </button>

            {scanError ? (
              <div className="flex items-start gap-2 rounded-xl border border-[var(--k-amber)]/35 bg-[var(--k-amber)]/10 p-3 text-[11.5px] text-[var(--k-amber)]">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                <span>{scanError}</span>
              </div>
            ) : null}

            {extracted ? (
              <div className="space-y-2 rounded-xl border border-[var(--k-cyan)]/30 bg-[var(--k-cyan)]/5 p-3 text-[12px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-[var(--k-t1)]">{extracted.vendorName || 'Vendor detected'}</strong>
                  <Chip tone={extracted.confidence === 'high' ? 'cyan' : 'amber'}>{extracted.confidence} confidence</Chip>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[var(--k-t2)]">
                  <span>Bill #: {extracted.billNumber || '—'}</span>
                  <span>Date: {extracted.billDate || '—'}</span>
                  <span>GSTIN: {extracted.gstin || '—'}</span>
                  <span>Total (printed): {extracted.totalText || '—'}</span>
                </div>
                <Button variant="primary" size="sm" onClick={openPrefilledBill}>
                  <ReceiptText size={13} /> Review & Create Bill in Zoho
                </Button>
              </div>
            ) : null}
          </div>
        </Panel>

        {/* 3. GST Reminder & Client Follow-Up Drafter */}
        <Panel className="p-5 space-y-3">
          <SectionHead
            eyebrow="3 · GST Reminders & Follow-Ups"
            title="Draft payment nudge in 1 tap"
            subtitle="Choose any pending invoice and generate a polite English, Hinglish, or Hindi message."
          />
          {overdueInvoices.length > 0 ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Select pending invoice"
                  value={activeInvoice?.id || ''}
                  onChange={(e) => setSelectedInvId(e.target.value)}
                  className="k-input flex-1 min-w-[180px] text-[12px]"
                >
                  {overdueInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.number} · {inv.customer} ({dueLabel(inv.dueDate)})
                    </option>
                  ))}
                </select>
                <div className="flex rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-0.5">
                  {(['english', 'hinglish', 'hindi'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setLang(code)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                        lang === code
                          ? 'bg-[var(--k-cyan)]/20 text-[var(--k-cyan)]'
                          : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]'
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>
              {activeInvoice ? (
                <div className="flex items-center justify-between text-[11px] text-[var(--k-t3)]">
                  <span>Pending balance (Zoho verbatim)</span>
                  <Amount value={activeInvoice.balance || activeInvoice.amount} className="font-semibold text-[var(--k-t1)]" />
                </div>
              ) : null}
              <textarea
                readOnly
                rows={5}
                value={reminderText}
                className="k-input w-full text-[12px] leading-relaxed"
              />
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" size="sm" onClick={() => void handleCopyReminder()}>
                  {copiedReminder ? <Check size={13} /> : <Copy size={13} />}
                  {copiedReminder ? 'Copied!' : 'Copy reminder'}
                </Button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(reminderText)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 text-[12px] font-medium text-[var(--k-t1)] hover:border-[var(--k-cyan)]/45"
                >
                  <Sparkles size={12} className="text-[var(--k-cyan)]" /> Open WhatsApp draft
                </a>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4 text-[12px] text-[var(--k-t3)]">
              No overdue or open invoices right now — you’re all caught up!
            </div>
          )}
        </Panel>

        {/* 4. Vendor & Material Price Sourcing in India */}
        <Panel className="p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <SectionHead
              eyebrow="4 · Vendor & Material Sourcing (India)"
              title="Find suppliers & compare landed rates"
              subtitle="Search IndiaMART, direct dealers, and MP/central-India quotes with GST/freight landed comparison."
            />
            <div className="flex flex-wrap gap-2">
              {[
                '25 MT Fe500D TMT steel bars Bhopal',
                '20mm crushed stone aggregate rate MP',
                'OPC 53 grade cement bulk supplier',
                'Kirloskar 5HP submersible pump price',
              ].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onOpenSourcing(q)}
                  className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-1.5 text-left text-[11.5px] text-[var(--k-t2)] hover:border-[var(--k-cyan)]/50 hover:text-[var(--k-t1)]"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={() => onOpenSourcing()}>
              <PackageSearch size={13} /> Open Sourcing Workbench
            </Button>
          </div>
        </Panel>
      </div>

      <ZohoWriteModal
        open={billModalOpen}
        mode="create-bill"
        onClose={() => setBillModalOpen(false)}
        contacts={live?.contacts ?? []}
        isLiveConnected={source === 'live'}
        prefill={billPrefill}
        onCompleted={(message) => {
          notify(message, 'success');
          void refresh();
        }}
      />
    </div>
  );
};
