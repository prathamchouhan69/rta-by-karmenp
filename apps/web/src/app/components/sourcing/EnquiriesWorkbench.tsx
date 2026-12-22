import React, { useEffect, useState } from 'react';
import {
  Calculator,
  Check,
  CheckCircle2,
  ClipboardCopy,
  FileText,
  Layers,
  Mail,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  Button,
  Chip,
  EmptyState,
  Modal,
  Panel,
  SectionHead,
  StatusChip,
} from '../../ui';
import {
  ENQUIRY_STATUSES,
  buildMailtoUrl,
  buildWhatsAppUrl,
  calculateLandedCost,
  enquiryStatusKey,
  formatInr,
  generateClientEnquiryMessage,
  type EnquiryStatus,
  type SourcingEnquiry,
} from '../../../lib/sourcing-helpers';

interface Props {
  enquiries: SourcingEnquiry[];
  selectedId: string | null;
  onSelectId: (id: string) => void;
  thresholdInr: number;
  onCreateEnquiry: (payload: {
    itemName: string;
    brand?: string;
    model?: string;
    specification?: string;
    quantity: number;
    unit: string;
    budget: number | null;
    deliveryCity: string;
    deliveryDate?: string;
    requestedBy?: string;
    followUpDate?: string;
    language?: 'english' | 'hinglish' | 'hindi';
  }) => Promise<SourcingEnquiry | void>;
  onUpdateStatus: (
    id: string,
    payload: { status?: EnquiryStatus; selectedSupplier?: string; followUpDate?: string; notes?: string },
  ) => Promise<void>;
  onAddQuotation: (
    id: string,
    payload: {
      supplierName: string;
      itemPrice: number;
      quantity: number;
      discount: number;
      gstPercent: number;
      freight: number;
      packing: number;
      insurance: number;
      customsDuty: number;
      deliveryTime: string;
      paymentTerms: string;
      warranty: string;
      priceStatus: 'Confirmed' | 'Estimated';
    },
  ) => Promise<void>;
  onGenerateRfq: (id: string) => Promise<void>;
  onDispatchEnquiry: (
    id: string,
    payload: { confirmed: boolean; channel: 'Email' | 'WhatsApp' | 'Website Portal'; recipient: string; message: string; approvedBy: string },
  ) => Promise<void>;
  onLogReply: (
    id: string,
    payload: { channel: string; sender: string; summary: string; nextStatus?: EnquiryStatus },
  ) => Promise<void>;
  onApprovePurchase: (
    id: string,
    payload: { decision: 'approve' | 'reject'; approvedBy: string; comment: string },
  ) => Promise<void>;
}

export const EnquiriesWorkbench: React.FC<Props> = ({
  enquiries,
  selectedId,
  onSelectId,
  thresholdInr,
  onCreateEnquiry,
  onUpdateStatus,
  onAddQuotation,
  onGenerateRfq,
  onDispatchEnquiry,
  onLogReply,
  onApprovePurchase,
}) => {
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [newOpen, setNewOpen] = useState(false);
  const [confirmDispatchOpen, setConfirmDispatchOpen] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);

  const visibleEnquiries = stageFilter === 'all'
    ? enquiries
    : enquiries.filter((e) => e.status === stageFilter);
  const active = enquiries.find((e) => e.enquiry_id === selectedId || e.enquiryNumber === selectedId)
    ?? visibleEnquiries[0]
    ?? enquiries[0]
    ?? null;

  const [newForm, setNewForm] = useState({
    itemName: '',
    brand: '',
    specification: '',
    quantity: '10',
    unit: 'MT',
    budget: '',
    deliveryCity: 'Bhopal',
    deliveryDate: '',
    requestedBy: 'Site Procurement',
    followUpDate: '',
  });

  const [msgLang, setMsgLang] = useState<'english' | 'hinglish'>('english');
  const [draftText, setDraftText] = useState('');
  const [dispatchChannel, setDispatchChannel] = useState<'Email' | 'WhatsApp' | 'Website Portal'>('Email');
  const [recipient, setRecipient] = useState('');
  const [approverName, setApproverName] = useState('Workspace Owner');

  const [quoteForm, setQuoteForm] = useState({
    supplierName: '',
    itemPrice: '',
    quantity: '1',
    discount: '0',
    gstPercent: '18',
    freight: '0',
    packing: '0',
    insurance: '0',
    customsDuty: '0',
    deliveryTime: '4-6 days',
    paymentTerms: '30 days net',
    warranty: '12 months',
    priceStatus: 'Confirmed' as 'Confirmed' | 'Estimated',
  });

  const [replyForm, setReplyForm] = useState({
    channel: 'WhatsApp',
    sender: '',
    summary: '',
    nextStatus: 'Quotation Received' as EnquiryStatus,
  });

  const [metaEdits, setMetaEdits] = useState({
    selectedSupplier: '',
    followUpDate: '',
    notes: '',
  });

  const [approvalComment, setApprovalComment] = useState('');

  useEffect(() => {
    if (!active) return;
    setDraftText(active.draftMessage || '');
    setRecipient(active.shortlist?.[0]?.contactEmail || active.shortlist?.[0]?.contactPhone || active.selectedSupplier || '');
    setQuoteForm((prev) => ({
      ...prev,
      quantity: String(active.quantity || 1),
      supplierName: active.selectedSupplier || active.shortlist?.[0]?.supplierName || '',
    }));
    setMetaEdits({
      selectedSupplier: active.selectedSupplier || '',
      followUpDate: active.followUpDate || '',
      notes: active.notes || '',
    });
    setReplyForm((prev) => ({
      ...prev,
      sender: active.selectedSupplier || '',
    }));
  }, [active]);

  const landedPreview = calculateLandedCost({
    itemPrice: Number(quoteForm.itemPrice) || 0,
    quantity: Number(quoteForm.quantity) || 1,
    discount: Number(quoteForm.discount) || 0,
    gstPercent: Number(quoteForm.gstPercent) || 0,
    freight: Number(quoteForm.freight) || 0,
    packing: Number(quoteForm.packing) || 0,
    insurance: Number(quoteForm.insurance) || 0,
    customsDuty: Number(quoteForm.customsDuty) || 0,
  });

  const handleRegenerateMessage = (lang: 'english' | 'hinglish') => {
    if (!active) return;
    setMsgLang(lang);
    setDraftText(
      generateClientEnquiryMessage({
        itemName: active.itemName,
        brand: active.brand,
        model: active.model,
        specification: active.specification,
        quantity: active.quantity,
        unit: active.unit,
        deliveryCity: active.deliveryCity,
        deliveryDate: active.deliveryDate,
        budget: active.budget,
        supplierName: active.selectedSupplier || 'Sales Team',
        language: lang,
      }),
    );
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.itemName.trim()) return;
    await onCreateEnquiry({
      itemName: newForm.itemName.trim(),
      brand: newForm.brand.trim(),
      specification: newForm.specification.trim(),
      quantity: Math.max(1, Number(newForm.quantity) || 1),
      unit: newForm.unit.trim() || 'units',
      budget: newForm.budget ? Number(newForm.budget) : null,
      deliveryCity: newForm.deliveryCity.trim() || 'Bhopal',
      deliveryDate: newForm.deliveryDate,
      requestedBy: newForm.requestedBy.trim() || 'Procurement Desk',
      followUpDate: newForm.followUpDate,
    });
    setNewOpen(false);
    setNewForm({
      itemName: '',
      brand: '',
      specification: '',
      quantity: '10',
      unit: 'MT',
      budget: '',
      deliveryCity: 'Bhopal',
      deliveryDate: '',
      requestedBy: 'Site Procurement',
      followUpDate: '',
    });
  };

  const handleQuoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !quoteForm.supplierName.trim() || !(Number(quoteForm.itemPrice) > 0)) return;
    await onAddQuotation(active.enquiry_id, {
      supplierName: quoteForm.supplierName.trim(),
      itemPrice: Number(quoteForm.itemPrice),
      quantity: Number(quoteForm.quantity) || 1,
      discount: Number(quoteForm.discount) || 0,
      gstPercent: Number(quoteForm.gstPercent) || 0,
      freight: Number(quoteForm.freight) || 0,
      packing: Number(quoteForm.packing) || 0,
      insurance: Number(quoteForm.insurance) || 0,
      customsDuty: Number(quoteForm.customsDuty) || 0,
      deliveryTime: quoteForm.deliveryTime.trim() || 'Standard',
      paymentTerms: quoteForm.paymentTerms.trim() || 'Net 30',
      warranty: quoteForm.warranty.trim() || 'Standard',
      priceStatus: quoteForm.priceStatus,
    });
    setQuoteForm((prev) => ({ ...prev, itemPrice: '' }));
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !replyForm.summary.trim()) return;
    await onLogReply(active.enquiry_id, {
      channel: replyForm.channel,
      sender: replyForm.sender.trim() || 'Supplier',
      summary: replyForm.summary.trim(),
      nextStatus: replyForm.nextStatus,
    });
    setReplyForm((prev) => ({ ...prev, summary: '' }));
  };

  const lowestQuoteTotal = active?.quotations?.length
    ? Math.min(...active.quotations.map((q) => q.totalLandedCost))
    : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStageFilter('all')}
            className={`k-btn !min-h-[30px] !px-2.5 !text-[10.5px] ${stageFilter === 'all' ? 'k-btn-primary' : ''}`}
          >
            All ({enquiries.length})
          </button>
          {ENQUIRY_STATUSES.map((status) => {
            const count = enquiries.filter((e) => e.status === status).length;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStageFilter(status)}
                className={`k-btn !min-h-[30px] !px-2.5 !text-[10.5px] ${stageFilter === status ? 'k-btn-primary' : ''}`}
              >
                {status} ({count})
              </button>
            );
          })}
        </div>
        <Button variant="primary" size="sm" onClick={() => setNewOpen(true)}>
          <Plus size={13} /> New Enquiry
        </Button>
      </div>

      <div className="grid gap-4 xl:grid-cols-[0.95fr_1.65fr]">
        <Panel className="space-y-2 p-3">
          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider k-faint">
            Enquiry Pipeline ({visibleEnquiries.length})
          </div>
          {visibleEnquiries.length === 0 ? (
            <EmptyState
              title="No enquiries in this stage"
              detail="Select another status filter or create a new sourcing enquiry."
            />
          ) : (
            <div className="max-h-[680px] space-y-2 overflow-y-auto pr-1">
              {visibleEnquiries.map((row) => {
                const isActive = active?.enquiry_id === row.enquiry_id;
                return (
                  <button
                    key={row.enquiry_id}
                    type="button"
                    onClick={() => onSelectId(row.enquiry_id)}
                    className={`w-full rounded-xl border p-3 text-left transition-[transform,opacity,background-color,border-color,color,box-shadow] ${
                      isActive
                        ? 'border-[var(--k-cyan)]/50 bg-[var(--k-cyan-soft)]/50'
                        : 'border-[var(--k-line)] bg-[var(--k-inset)] hover:border-[var(--k-cyan)]/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="k-mono text-[10px] font-bold text-[var(--k-cyan)]">{row.enquiryNumber}</span>
                      <StatusChip status={enquiryStatusKey(row.status)} label={row.status} />
                    </div>
                    <div className="mt-1 text-[12.5px] font-bold text-[var(--k-t1)]">{row.itemName}</div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[10.5px] k-muted">
                      <span>{row.quantity} {row.unit} · {row.deliveryCity}</span>
                      <span className="k-num font-semibold text-[var(--k-t1)]">
                        {row.bestQuotedPrice ? formatInr(row.bestQuotedPrice) : (row.budget ? `Budget ${formatInr(row.budget)}` : 'Awaiting quote')}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Panel>

        {active ? (
          <div className="space-y-4">
            <Panel className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--k-line)] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="k-mono text-[11px] font-bold text-[var(--k-cyan)]">{active.enquiryNumber}</span>
                    <StatusChip status={enquiryStatusKey(active.status)} label={active.status} />
                    {active.dataOrigin === 'practice' || active.dataOrigin === 'demo' ? (
                      <Chip tone="amber">{active.dataOrigin} record</Chip>
                    ) : null}
                  </div>
                  <h3 className="k-title mt-1 text-[18.5px]">{active.itemName}</h3>
                  <div className="mt-1 text-[11.5px] k-muted">
                    {active.quantity} {active.unit} · Delivery: {active.deliveryCity}
                    {active.deliveryDate ? ` by ${active.deliveryDate}` : ''} · Requested by {active.requestedBy}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Update enquiry status"
                    value={active.status}
                    onChange={(e) => onUpdateStatus(active.enquiry_id, { status: e.target.value as EnquiryStatus })}
                    className="k-input !min-h-[34px] !py-1 text-[11.5px]"
                  >
                    {ENQUIRY_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    onClick={() => onGenerateRfq(active.enquiry_id)}
                    disabled={!active.shortlist?.length}
                  >
                    <Layers size={12} /> Generate Batch RFQ ({active.shortlist?.length ?? 0})
                  </Button>
                </div>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="k-eyebrow mb-1 block">Selected Supplier</label>
                  <input
                    value={metaEdits.selectedSupplier}
                    onChange={(e) => setMetaEdits((p) => ({ ...p, selectedSupplier: e.target.value }))}
                    placeholder="Supplier name"
                    className="k-input"
                  />
                </div>
                <div>
                  <label className="k-eyebrow mb-1 block">Follow-Up Date</label>
                  <input
                    type="date"
                    value={metaEdits.followUpDate}
                    onChange={(e) => setMetaEdits((p) => ({ ...p, followUpDate: e.target.value }))}
                    className="k-input"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="k-eyebrow mb-1 block">Notes</label>
                    <input
                      value={metaEdits.notes}
                      onChange={(e) => setMetaEdits((p) => ({ ...p, notes: e.target.value }))}
                      placeholder="Follow-up notes"
                      className="k-input"
                    />
                  </div>
                  <Button
                    size="sm"
                    onClick={() => onUpdateStatus(active.enquiry_id, metaEdits)}
                  >
                    Save
                  </Button>
                </div>
              </div>
            </Panel>

            {active.requiresApproval ? (
              <Panel className="border-[var(--k-amber)]/40 bg-[var(--k-amber-soft)]/50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-[12.5px] font-bold text-[var(--k-t1)]">
                      <ShieldCheck size={15} className="text-[var(--k-amber)]" />
                      Owner / Manager Approval Workflow Required (Threshold: {formatInr(thresholdInr)})
                    </div>
                    <p className="mt-1 text-[11px] k-muted">
                      Purchase value ({active.bestQuotedPrice ? formatInr(active.bestQuotedPrice) : formatInr(active.budget)}) meets or exceeds the configured approval threshold.
                      Current state: <strong className="uppercase">{active.approvalStatus.replace('_', ' ')}</strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={approvalComment}
                      onChange={(e) => setApprovalComment(e.target.value)}
                      placeholder="Approval note…"
                      className="k-input !min-h-[32px] w-44 !py-1 text-[11px]"
                    />
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => onApprovePurchase(active.enquiry_id, { decision: 'approve', approvedBy: approverName, comment: approvalComment })}
                    >
                      <Check size={12} /> Approve Order
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => onApprovePurchase(active.enquiry_id, { decision: 'reject', approvedBy: approverName, comment: approvalComment })}
                    >
                      <XCircle size={12} /> Reject
                    </Button>
                  </div>
                </div>
              </Panel>
            ) : null}

            <Panel className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SectionHead
                  eyebrow="Automatic Enquiry Message & Dispatch Gate"
                  title="Review, approve, and send to supplier"
                />
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant={msgLang === 'english' ? 'primary' : 'default'} onClick={() => handleRegenerateMessage('english')}>
                    English
                  </Button>
                  <Button size="sm" variant={msgLang === 'hinglish' ? 'primary' : 'default'} onClick={() => handleRegenerateMessage('hinglish')}>
                    Hinglish
                  </Button>
                </div>
              </div>

              <textarea
                rows={6}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                className="k-input k-textarea mt-3 font-mono text-[11px]"
              />

              <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="k-eyebrow mb-1 block">Channel</label>
                  <select
                    value={dispatchChannel}
                    onChange={(e) => setDispatchChannel(e.target.value as typeof dispatchChannel)}
                    className="k-input"
                  >
                    <option value="Email">Email</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Website Portal">Website Portal</option>
                  </select>
                </div>
                <div>
                  <label className="k-eyebrow mb-1 block">Supplier Email / Phone</label>
                  <input
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    placeholder="sales@supplier.com or +91..."
                    className="k-input"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <Button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(draftText);
                      setCopiedNotice(true);
                      setTimeout(() => setCopiedNotice(false), 1800);
                    }}
                  >
                    <ClipboardCopy size={13} /> {copiedNotice ? 'Copied' : 'Copy'}
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => setConfirmDispatchOpen(true)}
                  >
                    <Send size={13} /> Approve & Send
                  </Button>
                </div>
              </div>
            </Panel>

            {active.rfqs && active.rfqs.length > 0 ? (
              <Panel className="p-4">
                <SectionHead eyebrow="Generated Batch RFQs" title={`${active.rfqs.length} RFQ packet(s) ready`} />
                <div className="mt-2 space-y-2">
                  {active.rfqs.slice(0, 2).map((rfq) => (
                    <div key={rfq.rfqId} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="k-mono font-bold text-[var(--k-cyan)]">{rfq.rfqId}</span>
                        <span className="k-faint">{rfq.supplierCount} suppliers</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {rfq.messages.map((m) => (
                          <Chip key={m.supplierId} tone="neutral">{m.supplierName}</Chip>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            ) : null}

            <Panel className="p-5">
              <SectionHead
                eyebrow="Side-by-Side Quotation Comparison"
                title={`Landed cost breakdown (${active.quotations.length} quotation${active.quotations.length === 1 ? '' : 's'})`}
              />
              {active.quotations.length > 0 ? (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead className="border-b border-[var(--k-line)] text-[11px] uppercase tracking-wider k-faint">
                      <tr>
                        <th className="py-2 pr-3">Supplier</th>
                        <th className="py-2 pr-3">Unit Price</th>
                        <th className="py-2 pr-3">GST %</th>
                        <th className="py-2 pr-3">Freight</th>
                        <th className="py-2 pr-3">Pack/Ins/Duty</th>
                        <th className="py-2 pr-3">Total Landed</th>
                        <th className="py-2 pr-3">Delivery</th>
                        <th className="py-2 pr-3">Payment</th>
                        <th className="py-2">Warranty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--k-line)]">
                      {active.quotations.map((q) => {
                        const isBest = lowestQuoteTotal !== null && q.totalLandedCost === lowestQuoteTotal;
                        return (
                          <tr key={q.quoteId} className={isBest ? 'bg-[var(--k-cyan-soft)]/35' : ''}>
                            <td className="py-2 pr-3 font-semibold text-[var(--k-t1)]">
                              {q.supplierName} {isBest ? <Chip tone="cyan">Lowest</Chip> : null}
                            </td>
                            <td className="py-2 pr-3 k-num">{formatInr(q.itemPrice)} × {q.quantity}</td>
                            <td className="py-2 pr-3 k-num">{q.gstPercent}%</td>
                            <td className="py-2 pr-3 k-num">{formatInr(q.freight)}</td>
                            <td className="py-2 pr-3 k-num">{formatInr(q.packing + q.insurance + q.customsDuty)}</td>
                            <td className="py-2 pr-3 k-num font-bold text-[var(--k-cyan)]">{formatInr(q.totalLandedCost)}</td>
                            <td className="py-2 pr-3">{q.deliveryTime}</td>
                            <td className="py-2 pr-3">{q.paymentTerms}</td>
                            <td className="py-2">{q.warranty}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="mt-2 text-[11.5px] k-muted">No supplier quotations recorded yet. Use the Landed Cost Calculator below to log a quotation.</div>
              )}

              <div className="mt-4 border-t border-[var(--k-line)] pt-4">
                <div className="flex items-center gap-2 text-[12px] font-bold text-[var(--k-t1)]">
                  <Calculator size={14} className="text-[var(--k-cyan)]" /> Landed Cost Calculator & Record Quotation
                </div>
                <form onSubmit={handleQuoteSubmit} className="mt-3 space-y-2.5">
                  <div className="grid gap-2.5 sm:grid-cols-4">
                    <div>
                      <label className="k-eyebrow mb-1 block">Supplier Name</label>
                      <input
                        required
                        value={quoteForm.supplierName}
                        onChange={(e) => setQuoteForm({ ...quoteForm, supplierName: e.target.value })}
                        placeholder="Supplier name"
                        className="k-input"
                      />
                    </div>
                    <div>
                      <label className="k-eyebrow mb-1 block">Unit Price (INR)</label>
                      <input
                        required
                        type="number"
                        min="1"
                        step="any"
                        value={quoteForm.itemPrice}
                        onChange={(e) => setQuoteForm({ ...quoteForm, itemPrice: e.target.value })}
                        placeholder="54500"
                        className="k-input"
                      />
                    </div>
                    <div>
                      <label className="k-eyebrow mb-1 block">Qty</label>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        value={quoteForm.quantity}
                        onChange={(e) => setQuoteForm({ ...quoteForm, quantity: e.target.value })}
                        className="k-input"
                      />
                    </div>
                    <div>
                      <label className="k-eyebrow mb-1 block">GST %</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        value={quoteForm.gstPercent}
                        onChange={(e) => setQuoteForm({ ...quoteForm, gstPercent: e.target.value })}
                        className="k-input"
                      />
                    </div>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-5">
                    <div>
                      <label className="k-eyebrow mb-1 block">Freight (INR)</label>
                      <input type="number" min="0" value={quoteForm.freight} onChange={(e) => setQuoteForm({ ...quoteForm, freight: e.target.value })} className="k-input" />
                    </div>
                    <div>
                      <label className="k-eyebrow mb-1 block">Packing (INR)</label>
                      <input type="number" min="0" value={quoteForm.packing} onChange={(e) => setQuoteForm({ ...quoteForm, packing: e.target.value })} className="k-input" />
                    </div>
                    <div>
                      <label className="k-eyebrow mb-1 block">Insurance (INR)</label>
                      <input type="number" min="0" value={quoteForm.insurance} onChange={(e) => setQuoteForm({ ...quoteForm, insurance: e.target.value })} className="k-input" />
                    </div>
                    <div>
                      <label className="k-eyebrow mb-1 block">Customs Duty</label>
                      <input type="number" min="0" value={quoteForm.customsDuty} onChange={(e) => setQuoteForm({ ...quoteForm, customsDuty: e.target.value })} className="k-input" />
                    </div>
                    <div>
                      <label className="k-eyebrow mb-1 block">Discount (INR)</label>
                      <input type="number" min="0" value={quoteForm.discount} onChange={(e) => setQuoteForm({ ...quoteForm, discount: e.target.value })} className="k-input" />
                    </div>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-4">
                    <div>
                      <label className="k-eyebrow mb-1 block">Delivery Time</label>
                      <input value={quoteForm.deliveryTime} onChange={(e) => setQuoteForm({ ...quoteForm, deliveryTime: e.target.value })} className="k-input" />
                    </div>
                    <div>
                      <label className="k-eyebrow mb-1 block">Payment Terms</label>
                      <input value={quoteForm.paymentTerms} onChange={(e) => setQuoteForm({ ...quoteForm, paymentTerms: e.target.value })} className="k-input" />
                    </div>
                    <div>
                      <label className="k-eyebrow mb-1 block">Warranty</label>
                      <input value={quoteForm.warranty} onChange={(e) => setQuoteForm({ ...quoteForm, warranty: e.target.value })} className="k-input" />
                    </div>
                    <div>
                      <label className="k-eyebrow mb-1 block">Price Type</label>
                      <select
                        value={quoteForm.priceStatus}
                        onChange={(e) => setQuoteForm({ ...quoteForm, priceStatus: e.target.value as 'Confirmed' | 'Estimated' })}
                        className="k-input"
                      >
                        <option value="Confirmed">Confirmed Quote</option>
                        <option value="Estimated">Estimated</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5 text-[11.5px]">
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      <span>Taxable Base: <strong className="k-num">{formatInr(landedPreview.taxableBase)}</strong></span>
                      <span>GST: <strong className="k-num">{formatInr(landedPreview.gstAmount)}</strong></span>
                      <span>Total Landed Cost: <strong className="k-num text-[var(--k-cyan)]">{formatInr(landedPreview.totalLandedCost)}</strong></span>
                      <span>Per Unit: <strong className="k-num">{formatInr(landedPreview.perUnitLandedCost)}</strong></span>
                    </div>
                    <Button type="submit" variant="primary" size="sm" disabled={!quoteForm.supplierName.trim() || !(Number(quoteForm.itemPrice) > 0)}>
                      Save Quotation
                    </Button>
                  </div>
                </form>
              </div>
            </Panel>

            <Panel className="p-5">
              <SectionHead eyebrow="WhatsApp & Email History" title="Communication log & supplier replies" />
              <form onSubmit={handleReplySubmit} className="mt-3 space-y-2">
                <div className="grid gap-2 sm:grid-cols-3">
                  <select value={replyForm.channel} onChange={(e) => setReplyForm({ ...replyForm, channel: e.target.value })} className="k-input">
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Email">Email</option>
                    <option value="Phone">Phone</option>
                  </select>
                  <input
                    value={replyForm.sender}
                    onChange={(e) => setReplyForm({ ...replyForm, sender: e.target.value })}
                    placeholder="Supplier name"
                    className="k-input"
                  />
                  <select
                    value={replyForm.nextStatus}
                    onChange={(e) => setReplyForm({ ...replyForm, nextStatus: e.target.value as EnquiryStatus })}
                    className="k-input"
                  >
                    {ENQUIRY_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    value={replyForm.summary}
                    onChange={(e) => setReplyForm({ ...replyForm, summary: e.target.value })}
                    placeholder="Log supplier reply, counter-offer, or follow-up…"
                    className="k-input flex-1"
                  />
                  <Button type="submit" size="sm" disabled={!replyForm.summary.trim()}>Log Reply</Button>
                </div>
              </form>

              <div className="mt-3 space-y-2">
                {active.communications.length === 0 ? (
                  <div className="text-[11px] k-muted">No outreach or supplier replies logged yet.</div>
                ) : (
                  active.communications.map((c) => (
                    <div key={c.commId} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[var(--k-t1)]">
                          [{c.direction.toUpperCase()}] {c.channel} · {c.recipient}
                        </span>
                        <span className="k-mono text-[11px] k-faint">{c.timestamp.slice(0, 16).replace('T', ' ')} · {c.approvedBy}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-[11px] k-muted">{c.summary}</p>
                    </div>
                  ))
                )}
              </div>
            </Panel>
          </div>
        ) : (
          <EmptyState icon={<FileText size={24} />} title="Select or create an enquiry" detail="Track status, RFQs, quotations, landed costs, and approvals." />
        )}
      </div>

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Create Purchase Enquiry" eyebrow="Enquiry Management">
        <form onSubmit={handleCreateSubmit} className="space-y-3">
          <div>
            <label className="k-eyebrow mb-1 block">Item Name *</label>
            <input required value={newForm.itemName} onChange={(e) => setNewForm({ ...newForm, itemName: e.target.value })} placeholder="e.g. Bitumen VG-30 Bulk / Drum" className="k-input" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="k-eyebrow mb-1 block">Brand / Spec</label>
              <input value={newForm.brand} onChange={(e) => setNewForm({ ...newForm, brand: e.target.value })} placeholder="e.g. IOCL / BPCL" className="k-input" />
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Requested By</label>
              <input value={newForm.requestedBy} onChange={(e) => setNewForm({ ...newForm, requestedBy: e.target.value })} className="k-input" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="k-eyebrow mb-1 block">Quantity</label>
              <input type="number" min="1" value={newForm.quantity} onChange={(e) => setNewForm({ ...newForm, quantity: e.target.value })} className="k-input" />
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Unit</label>
              <input value={newForm.unit} onChange={(e) => setNewForm({ ...newForm, unit: e.target.value })} className="k-input" />
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Budget (INR)</label>
              <input type="number" min="0" value={newForm.budget} onChange={(e) => setNewForm({ ...newForm, budget: e.target.value })} placeholder="150000" className="k-input" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="k-eyebrow mb-1 block">Delivery City</label>
              <input value={newForm.deliveryCity} onChange={(e) => setNewForm({ ...newForm, deliveryCity: e.target.value })} className="k-input" />
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Follow-Up Date</label>
              <input type="date" value={newForm.followUpDate} onChange={(e) => setNewForm({ ...newForm, followUpDate: e.target.value })} className="k-input" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" onClick={() => setNewOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Draft Enquiry</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={confirmDispatchOpen && Boolean(active)}
        onClose={() => setConfirmDispatchOpen(false)}
        title="Confirm Before Sending Enquiry"
        eyebrow="Mandatory Human Approval Gate"
      >
        {active ? (
          <div className="space-y-3 text-[11.5px]">
            <div className="rounded-xl border border-[var(--k-amber)]/35 bg-[var(--k-amber-soft)] p-3 text-[var(--k-amber)]">
              Flux never sends any WhatsApp, Email, or portal enquiry automatically. Verify the recipient and message carefully before confirming.
            </div>
            <div>
              <div className="k-eyebrow">Channel & Recipient</div>
              <div className="mt-1 font-bold text-[var(--k-t1)]">{dispatchChannel} → {recipient || 'Shortlisted supplier'}</div>
            </div>
            <div>
              <div className="k-eyebrow mb-1">Approved By</div>
              <input value={approverName} onChange={(e) => setApproverName(e.target.value)} className="k-input" />
            </div>
            <div>
              <div className="k-eyebrow mb-1">Message Preview</div>
              <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[10.5px] text-[var(--k-t1)]">
                {draftText}
              </pre>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-2">
                {dispatchChannel === 'WhatsApp' ? (
                  <a
                    href={buildWhatsAppUrl(recipient, draftText) || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="k-btn !min-h-[32px] !text-[11px]"
                  >
                    <MessageSquare size={12} /> Open WhatsApp Web
                  </a>
                ) : (
                  <a
                    href={buildMailtoUrl(recipient.includes('@') ? recipient : '', `RFQ: ${active.itemName} (${active.enquiryNumber})`, draftText)}
                    className="k-btn !min-h-[32px] !text-[11px]"
                  >
                    <Mail size={12} /> Open Email Client
                  </a>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" onClick={() => setConfirmDispatchOpen(false)}>Cancel</Button>
                <Button
                  type="button"
                  variant="primary"
                  onClick={async () => {
                    await onDispatchEnquiry(active.enquiry_id, {
                      confirmed: true,
                      channel: dispatchChannel,
                      recipient: recipient || 'Shortlisted supplier',
                      message: draftText,
                      approvedBy: approverName || 'Workspace Owner',
                    });
                    setConfirmDispatchOpen(false);
                  }}
                >
                  <CheckCircle2 size={13} /> Confirm & Mark Sent
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};
