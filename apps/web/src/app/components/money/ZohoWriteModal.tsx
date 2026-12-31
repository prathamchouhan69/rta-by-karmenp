import React, { useEffect, useState } from 'react';
import { FilePlus2, PencilLine, ReceiptText, ShieldCheck } from 'lucide-react';
import { api, type RawContact } from '../../api';
import type { LedgerInvoice } from '../../types';
import { Button, Chip, Modal } from '../../ui';

export type ZohoWriteMode = 'create-invoice' | 'edit-invoice' | 'create-bill';

export interface ZohoWritePrefill {
  vendorName?: string;
  billNumber?: string;
  date?: string;
  dueDate?: string;
  itemName?: string;
  quantity?: string;
  rate?: string;
  hsn?: string;
  notes?: string;
}

interface ZohoWriteModalProps {
  open: boolean;
  mode: ZohoWriteMode;
  onClose: () => void;
  invoice?: LedgerInvoice | null;
  contacts?: RawContact[];
  isLiveConnected: boolean;
  prefill?: ZohoWritePrefill | null;
  onCompleted: (message: string) => void;
}

export const ZohoWriteModal: React.FC<ZohoWriteModalProps> = ({
  open,
  mode,
  onClose,
  invoice,
  contacts = [],
  isLiveConnected,
  prefill,
  onCompleted,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const [partyName, setPartyName] = useState('');
  const [contactId, setContactId] = useState('');
  const [docNumber, setDocNumber] = useState('');
  const [date, setDate] = useState(today);
  const [dueDate, setDueDate] = useState(today);
  const [itemName, setItemName] = useState('');
  const [hsn, setHsn] = useState('');
  const [qty, setQty] = useState('1');
  const [rate, setRate] = useState('');
  const [notes, setNotes] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmed(false);
    if (mode === 'edit-invoice' && invoice) {
      setPartyName(invoice.customer);
      setContactId(invoice.clientId !== 'zoho-contact' ? invoice.clientId : '');
      setDocNumber(invoice.number);
      setDate(invoice.date || today);
      setDueDate(invoice.dueDate || today);
      const firstLine = invoice.lines?.[0];
      setItemName(firstLine?.name || '');
      setHsn(firstLine?.hsn && firstLine.hsn !== '—' ? firstLine.hsn : '');
      setQty(firstLine?.qty || '1');
      setRate(firstLine?.rate || '');
      setNotes(invoice.note || '');
    } else if (mode === 'create-bill' && prefill) {
      setPartyName(prefill.vendorName || '');
      setContactId('');
      setDocNumber(prefill.billNumber || '');
      setDate(prefill.date || today);
      setDueDate(prefill.dueDate || prefill.date || today);
      setItemName(prefill.itemName || '');
      setHsn(prefill.hsn || '');
      setQty(prefill.quantity || '1');
      setRate(prefill.rate || '');
      setNotes(prefill.notes || '');
    } else {
      setPartyName('');
      setContactId('');
      setDocNumber('');
      setDate(today);
      setDueDate(today);
      setItemName('');
      setHsn('');
      setQty('1');
      setRate('');
      setNotes('');
    }
  }, [open, mode, invoice, prefill, today]);

  const filteredContacts = contacts.filter((c) => {
    const type = String(c.contact_type || '').toLowerCase();
    if (mode === 'create-bill') return !type || type === 'vendor';
    return !type || type === 'customer';
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!confirmed) {
      setError('Please tick the confirmation box before writing to Zoho Books.');
      return;
    }
    if (!partyName.trim() && !contactId.trim()) {
      setError(mode === 'create-bill' ? 'Enter a vendor name.' : 'Select or enter a customer name.');
      return;
    }
    if (!itemName.trim() || !rate.trim()) {
      setError('Enter a line item name and rate.');
      return;
    }
    if (!isLiveConnected && !api.readToken()) {
      setError('Connect your Zoho Books account in Settings → Secrets Management first (or sign in with setup code for practice mode).');
      return;
    }

    const lineItem: Record<string, unknown> = {
      name: itemName.trim(),
      quantity: qty.trim() || '1',
      rate: rate.trim(),
      ...(hsn.trim() ? { hsn_or_sac: hsn.trim() } : {}),
    };

    setSubmitting(true);
    try {
      if (mode === 'create-bill') {
        const body: Record<string, unknown> = {
          ...(contactId ? { vendor_id: contactId } : { vendor_name: partyName.trim() }),
          ...(docNumber.trim() ? { bill_number: docNumber.trim() } : {}),
          date,
          due_date: dueDate || date,
          line_items: [lineItem],
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        };
        const result = await api.createZohoRecord('bills', body);
        onCompleted(`Bill saved to ${result.mode === 'live' ? 'Zoho Books' : 'practice ledger'}. Totals & GST computed by Zoho.`);
      } else if (mode === 'edit-invoice' && invoice) {
        const body: Record<string, unknown> = {
          date,
          due_date: dueDate || date,
          line_items: [lineItem],
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        };
        const result = await api.updateZohoRecord('invoices', invoice.id, body);
        onCompleted(`${invoice.number} updated in ${result.mode === 'live' ? 'Zoho Books' : 'practice ledger'}.`);
      } else {
        const body: Record<string, unknown> = {
          ...(contactId ? { customer_id: contactId } : { customer_name: partyName.trim() }),
          date,
          due_date: dueDate || date,
          line_items: [lineItem],
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        };
        const result = await api.createZohoRecord('invoices', body);
        onCompleted(`Invoice created in ${result.mode === 'live' ? 'Zoho Books' : 'practice ledger'}. Totals & GST computed by Zoho.`);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Zoho Books rejected this write request.');
    } finally {
      setSubmitting(false);
    }
  };

  const title =
    mode === 'edit-invoice'
      ? `Edit ${invoice?.number || 'Invoice'}`
      : mode === 'create-bill'
        ? 'New Vendor Bill'
        : 'New Customer Invoice';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      eyebrow={isLiveConnected ? 'Zoho Books write approval' : 'Practice ledger blocked'}
      subtitle="Totals, CGST/SGST/IGST, and invoice numbering remain strictly owned by Zoho Books."
      width={540}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone={isLiveConnected ? 'cyan' : 'amber'} dot>
            {isLiveConnected ? 'Write approval required · server guard active' : 'Zoho not verified yet · write blocked'}
          </Chip>
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--k-t3)]">
            <ShieldCheck size={12} className="text-[var(--k-cyan)]" /> Idempotent preview & approve
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 sm:col-span-2">
            <span className="k-eyebrow">{mode === 'create-bill' ? 'Vendor' : 'Customer'}</span>
            {filteredContacts.length > 0 && mode !== 'edit-invoice' ? (
              <select
                value={contactId}
                onChange={(e) => {
                  const id = e.target.value;
                  setContactId(id);
                  const found = filteredContacts.find((c) => c.contact_id === id);
                  if (found) setPartyName(found.contact_name || found.company_name || '');
                }}
                className="k-input w-full text-[13px]"
              >
                <option value="">Choose from Zoho contacts or type below…</option>
                {filteredContacts.map((c) => (
                  <option key={c.contact_id} value={c.contact_id}>
                    {c.contact_name || c.company_name}
                  </option>
                ))}
              </select>
            ) : null}
            <input
              type="text"
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              disabled={mode === 'edit-invoice'}
              placeholder={mode === 'create-bill' ? 'e.g. Ultratech Cement Depot' : 'e.g. Dilip Buildcon Ltd'}
              className="k-input w-full text-[13px] disabled:opacity-60"
            />
          </label>

          {mode === 'create-bill' ? (
            <label className="block space-y-1 sm:col-span-2">
              <span className="k-eyebrow">Vendor Bill Number</span>
              <input
                type="text"
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value)}
                placeholder="e.g. BILL-2026-014"
                className="k-input w-full text-[13px]"
              />
            </label>
          ) : null}

          <label className="block space-y-1">
            <span className="k-eyebrow">Date</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="k-input w-full text-[13px]"
            />
          </label>

          <label className="block space-y-1">
            <span className="k-eyebrow">Due Date</span>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="k-input w-full text-[13px]"
            />
          </label>

          <label className="block space-y-1 sm:col-span-2">
            <span className="k-eyebrow">Line Item Description</span>
            <input
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="e.g. 20mm Crushed Aggregate Supply"
              className="k-input w-full text-[13px]"
            />
          </label>

          <label className="block space-y-1">
            <span className="k-eyebrow">HSN / SAC</span>
            <input
              type="text"
              value={hsn}
              onChange={(e) => setHsn(e.target.value)}
              placeholder="e.g. 2517"
              className="k-input w-full text-[13px]"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="k-eyebrow">Qty</span>
              <input
                type="text"
                inputMode="decimal"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                placeholder="1"
                className="k-input w-full text-[13px]"
              />
            </label>
            <label className="block space-y-1">
              <span className="k-eyebrow">Rate (₹)</span>
              <input
                type="text"
                inputMode="decimal"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                placeholder="0.00"
                className="k-input w-full text-[13px]"
              />
            </label>
          </div>

          <label className="block space-y-1 sm:col-span-2">
            <span className="k-eyebrow">Notes (optional)</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Site reference, PO number, or payment terms…"
              className="k-input w-full text-[13px]"
            />
          </label>
        </div>

        <label className="flex items-start gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[12px] text-[var(--k-t2)] cursor-pointer">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[var(--k-cyan)]"
          />
          <span>
            I confirm submitting this {mode === 'create-bill' ? 'bill' : 'invoice'} directly to{' '}
            <strong>{isLiveConnected ? 'my live Zoho Books organization' : 'the connected ledger'}</strong>.
            Zoho will calculate final totals and GST.
          </span>
        </label>

        {error ? (
          <div className="rounded-xl border border-[var(--k-rose)]/35 bg-[var(--k-rose-soft)] p-3 text-[12px] text-[var(--k-rose)]">
            {error}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {mode === 'edit-invoice' ? (
              <PencilLine size={14} />
            ) : mode === 'create-bill' ? (
              <ReceiptText size={14} />
            ) : (
              <FilePlus2 size={14} />
            )}
            {submitting
              ? 'Saving to Zoho…'
              : mode === 'edit-invoice'
                ? 'Save changes to Zoho'
                : mode === 'create-bill'
                  ? 'Create bill in Zoho'
                  : 'Create invoice in Zoho'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
