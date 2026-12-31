import React, { useEffect, useState } from 'react';
import { Banknote, Mail, ShieldCheck } from 'lucide-react';
import { api } from '../../api';
import type { LedgerBill, LedgerInvoice } from '../../types';
import { Button, Chip, Modal } from '../../ui';

export type ZohoActionModalMode = 'customer-payment' | 'vendor-payment' | 'email-invoice';

interface ZohoActionsModalProps {
  open: boolean;
  mode: ZohoActionModalMode;
  onClose: () => void;
  invoice?: LedgerInvoice | null;
  bill?: LedgerBill | null;
  defaultEmail?: string;
  isLiveConnected: boolean;
  onCompleted: (message: string) => void;
}

export const ZohoActionsModal: React.FC<ZohoActionsModalProps> = ({
  open,
  mode,
  onClose,
  invoice,
  bill,
  defaultEmail = '',
  isLiveConnected,
  onCompleted,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [paymentMode, setPaymentMode] = useState('Bank Transfer');
  const [reference, setReference] = useState('');
  const [emailTo, setEmailTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmed(false);
    setDate(today);
    setReference('');
    if (mode === 'customer-payment' && invoice) {
      setAmount(invoice.balance || invoice.amount || '');
    } else if (mode === 'vendor-payment' && bill) {
      setAmount(bill.balance || bill.amount || '');
    } else if (mode === 'email-invoice' && invoice) {
      setEmailTo(defaultEmail);
      setSubject(`Invoice ${invoice.number} — ${invoice.customer}`);
      setBody(
        `Please find attached invoice ${invoice.number} due on ${invoice.dueDate}. Let us know once payment is processed.`,
      );
    }
  }, [open, mode, invoice, bill, defaultEmail, today]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!confirmed) {
      setError('Please tick the confirmation box before sending this action to Zoho Books.');
      return;
    }
    if (!api.readToken()) {
      setError('Connect live Zoho Books (or sign in with setup code) before submitting this action.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'email-invoice' && invoice) {
        const recipients = emailTo
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        if (recipients.length === 0) {
          setError('Enter at least one recipient email address.');
          setSubmitting(false);
          return;
        }
        await api.emailInvoice(invoice.id, {
          to_mail_ids: recipients,
          ...(subject.trim() ? { subject: subject.trim() } : {}),
          ...(body.trim() ? { body: body.trim() } : {}),
        });
        onCompleted(`Invoice ${invoice.number} PDF emailed via Zoho Books.`);
      } else if (mode === 'customer-payment' && invoice) {
        const cleanAmt = amount.trim().replace(/[,₹\s]/g, '');
        if (!cleanAmt) {
          setError('Enter the payment amount received.');
          setSubmitting(false);
          return;
        }
        await api.recordCustomerPayment({
          customer_id: invoice.clientId,
          payment_mode: paymentMode,
          amount: cleanAmt,
          date,
          ...(reference.trim() ? { reference_number: reference.trim() } : {}),
          invoices: [{ invoice_id: invoice.id, amount_applied: cleanAmt }],
        });
        onCompleted(`Payment recorded against ${invoice.number} in Zoho Books.`);
      } else if (mode === 'vendor-payment' && bill) {
        const cleanAmt = amount.trim().replace(/[,₹\s]/g, '');
        if (!cleanAmt) {
          setError('Enter the payment amount sent.');
          setSubmitting(false);
          return;
        }
        await api.recordVendorPayment({
          vendor_id: bill.vendor,
          payment_mode: paymentMode,
          amount: cleanAmt,
          date,
          ...(reference.trim() ? { reference_number: reference.trim() } : {}),
          bills: [{ bill_id: bill.id, amount_applied: cleanAmt }],
        });
        onCompleted(`Vendor payment recorded for ${bill.number} in Zoho Books.`);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Zoho Books rejected this request.');
    } finally {
      setSubmitting(false);
    }
  };

  const title =
    mode === 'email-invoice'
      ? `Email ${invoice?.number || 'Invoice'} PDF`
      : mode === 'vendor-payment'
        ? `Record Payment · ${bill?.number || 'Bill'}`
        : `Record Payment · ${invoice?.number || 'Invoice'}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      eyebrow={isLiveConnected ? 'Live Zoho Books action' : 'Requires live Zoho session'}
      subtitle="Verified by Zoho Books preview-and-approve protection with idempotency keys."
      width={500}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone={isLiveConnected ? 'cyan' : 'amber'} dot>
            {isLiveConnected ? 'Write approval required · server guard active' : 'Not verified live yet'}
          </Chip>
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--k-t3)]">
            <ShieldCheck size={12} className="text-[var(--k-cyan)]" /> Duplicate-safe
          </span>
        </div>

        {mode === 'email-invoice' ? (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="k-eyebrow">Recipient Email(s)</span>
              <input
                type="text"
                value={emailTo}
                onChange={(e) => setEmailTo(e.target.value)}
                placeholder="accounts@client.in, billing@client.in"
                className="k-input w-full text-[13px]"
              />
            </label>
            <label className="block space-y-1">
              <span className="k-eyebrow">Subject</span>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="k-input w-full text-[13px]"
              />
            </label>
            <label className="block space-y-1">
              <span className="k-eyebrow">Message</span>
              <textarea
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="k-input w-full text-[13px]"
              />
            </label>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="k-eyebrow">Amount (₹)</span>
              <input
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="k-input w-full text-[13px]"
              />
            </label>
            <label className="block space-y-1">
              <span className="k-eyebrow">Payment Date</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="k-input w-full text-[13px]"
              />
            </label>
            <label className="block space-y-1">
              <span className="k-eyebrow">Mode</span>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
                className="k-input w-full text-[13px]"
              >
                <option value="Bank Transfer">Bank Transfer / NEFT / RTGS</option>
                <option value="UPI">UPI</option>
                <option value="Check">Cheque</option>
                <option value="Cash">Cash</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="k-eyebrow">UTR / Reference #</span>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. UTR12345678"
                className="k-input w-full text-[13px]"
              />
            </label>
          </div>
        )}

        <label className="flex items-start gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[12px] text-[var(--k-t2)] cursor-pointer">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[var(--k-cyan)]"
          />
          <span>
            I confirm submitting this {mode === 'email-invoice' ? 'email' : 'payment entry'} directly to Zoho Books.
          </span>
        </label>

        {error ? (
          <div className="rounded-xl border border-[var(--k-rose)]/35 bg-[var(--k-rose-soft)] p-3 text-[12px] text-[var(--k-rose)]">
            {error}
          </div>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {mode === 'email-invoice' ? <Mail size={14} /> : <Banknote size={14} />}
            {submitting
              ? 'Submitting…'
              : mode === 'email-invoice'
                ? 'Send Email via Zoho'
                : 'Record Payment in Zoho'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
