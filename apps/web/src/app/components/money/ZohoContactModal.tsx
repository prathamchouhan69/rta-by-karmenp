import React, { useEffect, useState } from 'react';
import { Building2, Factory, ShieldCheck } from 'lucide-react';
import { api } from '../../api';
import { Button, Chip, Modal } from '../../ui';

export interface EditableZohoContact {
  contact_id: string;
  contact_name: string;
  company_name?: string;
  gst_no?: string;
  email?: string;
  phone?: string;
}

interface ZohoContactModalProps {
  open: boolean;
  contactType: 'customer' | 'vendor';
  existing?: EditableZohoContact | null;
  isLiveConnected: boolean;
  onClose: () => void;
  onCompleted: (message: string) => void;
}

export const ZohoContactModal: React.FC<ZohoContactModalProps> = ({
  open,
  contactType,
  existing,
  isLiveConnected,
  onClose,
  onCompleted,
}) => {
  const [contactName, setContactName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [gstin, setGstin] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmed(false);
    setContactName(existing?.contact_name || '');
    setCompanyName(existing?.company_name || existing?.contact_name || '');
    setGstin(existing?.gst_no || '');
    setEmail(existing?.email || '');
    setPhone(existing?.phone || '');
  }, [open, existing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!confirmed) {
      setError('Please confirm submitting this contact to Zoho Books.');
      return;
    }
    if (!contactName.trim()) {
      setError('Enter a contact name.');
      return;
    }
    if (!api.readToken()) {
      setError('Connect live Zoho Books in Settings → Secrets Management first.');
      return;
    }

    const payload: Record<string, unknown> = {
      contact_name: contactName.trim(),
      contact_type: contactType,
      ...(companyName.trim() ? { company_name: companyName.trim() } : {}),
      ...(gstin.trim() ? { gst_no: gstin.trim().toUpperCase(), gst_treatment: 'business_gst' } : {}),
      ...(email.trim() ? { email: email.trim() } : {}),
      ...(phone.trim() ? { phone: phone.trim() } : {}),
    };

    setSubmitting(true);
    try {
      if (existing?.contact_id) {
        await api.updateZohoRecord('contacts', existing.contact_id, payload);
        onCompleted(`${contactName.trim()} updated in Zoho Books.`);
      } else {
        await api.createZohoRecord('contacts', payload);
        onCompleted(`${contactName.trim()} added to Zoho Books.`);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Zoho Books rejected this contact update.');
    } finally {
      setSubmitting(false);
    }
  };

  const label = contactType === 'vendor' ? 'Vendor' : 'Customer';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={existing ? `Edit ${label}` : `New ${label}`}
      eyebrow="Zoho Books Contacts"
      subtitle="Creates or updates the contact record directly in your Zoho Books account."
      width={500}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone={isLiveConnected ? 'cyan' : 'amber'} dot>
            {isLiveConnected ? 'Live Zoho Books' : 'Check Zoho connection'}
          </Chip>
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--k-t3)]">
            <ShieldCheck size={12} className="text-[var(--k-cyan)]" /> Confirmed write
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 sm:col-span-2">
            <span className="k-eyebrow">{label} Name</span>
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder={contactType === 'vendor' ? 'e.g. MP Steel Traders' : 'e.g. Bhopal Infra Corp'}
              className="k-input w-full text-[13px]"
            />
          </label>
          <label className="block space-y-1 sm:col-span-2">
            <span className="k-eyebrow">Company Name</span>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Legal business name"
              className="k-input w-full text-[13px]"
            />
          </label>
          <label className="block space-y-1 sm:col-span-2">
            <span className="k-eyebrow">GSTIN (optional)</span>
            <input
              type="text"
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              placeholder="e.g. 23AABCM1234F1Z5"
              className="k-input k-mono w-full text-[13px]"
            />
          </label>
          <label className="block space-y-1">
            <span className="k-eyebrow">Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="accounts@company.in"
              className="k-input w-full text-[13px]"
            />
          </label>
          <label className="block space-y-1">
            <span className="k-eyebrow">Phone</span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98XXXXXXXX"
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
          <span>I confirm saving this {label.toLowerCase()} directly to Zoho Books.</span>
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
            {contactType === 'vendor' ? <Factory size={14} /> : <Building2 size={14} />}
            {submitting ? 'Saving…' : existing ? `Update ${label}` : `Create ${label}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
