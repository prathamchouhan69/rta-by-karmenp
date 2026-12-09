import React, { useEffect, useState } from 'react';
import { Plus, Trash2, CloudUpload, WifiOff } from 'lucide-react';
import { Button, Chip, Modal } from '../../ui';
import {
  INDIAN_GST_STATES,
  ZOHO_TAX_OPTIONS,
  getTermsPresetsForKind,
  type ZohoDocKindSpec,
} from '../../../lib/zoho-documents-catalog';
import {
  enqueueZohoWrite,
  generateIdempotencyKey,
} from '../../../lib/offline-queue';

export interface ZohoLineInput {
  item_id: string;
  name: string;
  quantity: string;
  rate: string;
  discount: string;
  tax_id: string;
}

export interface ZohoContactOption {
  id: string;
  name: string;
  gstin?: string;
}

export interface ZohoItemOption {
  id: string;
  name: string;
  rateText: string;
  unit?: string;
}

export interface ZohoDocumentEditorModalProps {
  open: boolean;
  onClose: () => void;
  kind: ZohoDocKindSpec;
  contacts: ZohoContactOption[];
  items: ZohoItemOption[];
  onSaved: (record: Record<string, unknown>, queuedOffline: boolean) => void;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export const ZohoDocumentEditorModal: React.FC<ZohoDocumentEditorModalProps> = ({
  open,
  onClose,
  kind,
  contacts,
  items,
  onSaved,
}) => {
  const presets = getTermsPresetsForKind(kind.entity);
  const [partyId, setPartyId] = useState(contacts[0]?.id ?? 'c1');
  const [partySearch, setPartySearch] = useState('');
  const [date, setDate] = useState(todayIso());
  const [dueDate, setDueDate] = useState(todayIso());
  const [placeOfSupply, setPlaceOfSupply] = useState(INDIAN_GST_STATES[0]);
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState(presets[0]?.id ?? '');
  const [terms, setTerms] = useState(presets[0]?.body ?? '');
  const [lines, setLines] = useState<ZohoLineInput[]>([
    {
      item_id: items[0]?.id ?? 'i1',
      name: items[0]?.name ?? '20mm Crushed Stone Aggregate',
      quantity: '10',
      rate: items[0]?.rateText ?? '950.00',
      discount: '0',
      tax_id: ZOHO_TAX_OPTIONS[0].id,
    },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [keyboardOffset, setKeyboardOffset] = useState(0);

  useEffect(() => {
    const nextPresets = getTermsPresetsForKind(kind.entity);
    setSelectedPresetId(nextPresets[0]?.id ?? '');
    setTerms(nextPresets[0]?.body ?? '');
    setErrorMsg(null);
  }, [kind.entity, open]);

  useEffect(() => {
    if (!open || typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const onResize = () => {
      const diff = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setKeyboardOffset(diff > 80 ? diff : 0);
    };
    vv.addEventListener('resize', onResize);
    return () => vv.removeEventListener('resize', onResize);
  }, [open]);

  const filteredContacts = contacts.filter(
    (c) => !partySearch.trim() || c.name.toLowerCase().includes(partySearch.trim().toLowerCase()),
  );

  const selectedContact = contacts.find((c) => c.id === partyId) ?? contacts[0];

  const updateLine = (idx: number, patch: Partial<ZohoLineInput>) => {
    setLines((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const applyCatalogItem = (idx: number, itemId: string) => {
    const found = items.find((it) => it.id === itemId);
    if (!found) {
      updateLine(idx, { item_id: itemId });
      return;
    }
    updateLine(idx, {
      item_id: found.id,
      name: found.name,
      rate: found.rateText,
    });
  };

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      {
        item_id: items[0]?.id ?? 'i1',
        name: items[0]?.name ?? 'Line item',
        quantity: '1',
        rate: items[0]?.rateText ?? '0.00',
        discount: '0',
        tax_id: ZOHO_TAX_OPTIONS[0].id,
      },
    ]);
  };

  const removeLine = (idx: number) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);

    // Strictly raw inputs ONLY — NEVER send total, sub_total, tax_total, tax_amount, balance, or round_off
    const payload: Record<string, unknown> = {
      status: 'draft',
      date,
      due_date: dueDate,
      place_of_supply: placeOfSupply,
      reference_number: referenceNumber.trim() || undefined,
      notes: notes.trim(),
      terms: terms.trim(),
      line_items: lines.map((l) => ({
        item_id: l.item_id,
        name: l.name.trim() || 'Item',
        quantity: l.quantity.trim() || '1',
        rate: l.rate.trim() || '0.00',
        discount_percentage: l.discount.trim() || '0',
        tax_id: l.tax_id,
      })),
    };

    if (kind.partyRole === 'customer') {
      payload.customer_id = selectedContact?.id ?? 'c1';
      payload.customer_name = selectedContact?.name ?? 'Dilip Buildcon Ltd';
    } else if (kind.partyRole === 'vendor') {
      payload.vendor_id = selectedContact?.id ?? 'v1';
      payload.vendor_name = selectedContact?.name ?? 'MP Quarry Supplies';
    }

    const idempotencyKey = generateIdempotencyKey();
    const apiPath = `/api/v1/${kind.entity}`;
    const label = `${kind.label} draft · ${String(payload.customer_name || payload.vendor_name || referenceNumber || date)}`;

    // If browser is offline, enqueue directly in IndexedDB
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      await enqueueZohoWrite({
        entity: kind.entity,
        label,
        method: 'POST',
        path: apiPath,
        payload,
        idempotencyKey,
      });
      setSubmitting(false);
      onSaved({ ...payload, status: 'waiting_for_zoho' }, true);
      onClose();
      return;
    }

    try {
      const response = await fetch(apiPath, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(payload),
      });
      const json = await response.json().catch(() => null);

      if (response.ok && json?.ok) {
        onSaved((json.data as Record<string, unknown>) ?? payload, false);
        onClose();
        return;
      }

      // 401 (Demo workspace without proxy session): Queue safely in IndexedDB until signed in
      if (response.status === 401) {
        await enqueueZohoWrite({
          entity: kind.entity,
          label,
          method: 'POST',
          path: apiPath,
          payload,
          idempotencyKey,
        });
        onSaved({ ...payload, status: 'waiting_for_zoho' }, true);
        onClose();
        return;
      }

      // 4xx validation error: Show exact Zoho/proxy error message and keep modal open for correction
      if (response.status >= 400 && response.status < 500) {
        const msg = json?.error?.message || `Zoho rejected draft (${response.status})`;
        const hint = json?.error?.hint ? ` — ${json.error.hint}` : '';
        setErrorMsg(`${msg}${hint}`);
        return;
      }

      // 5xx: Queue safely in IndexedDB for automatic retry
      await enqueueZohoWrite({
        entity: kind.entity,
        label,
        method: 'POST',
        path: apiPath,
        payload,
        idempotencyKey,
      });
      onSaved({ ...payload, status: 'waiting_for_zoho' }, true);
      onClose();
    } catch {
      // Network failure: Queue safely in IndexedDB
      await enqueueZohoWrite({
        entity: kind.entity,
        label,
        method: 'POST',
        path: apiPath,
        payload,
        idempotencyKey,
      });
      onSaved({ ...payload, status: 'waiting_for_zoho' }, true);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`New ${kind.label} Draft`}
      subtitle="Raw inputs only — Zoho Books computes all taxes, discounts, round-off, and totals."
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        data-open-form="true"
        className="space-y-4"
        style={keyboardOffset > 0 ? { paddingBottom: `${keyboardOffset}px` } : undefined}
      >
        {errorMsg ? (
          <div role="alert" className="rounded-xl border border-[var(--k-rose)]/40 bg-[var(--k-rose-soft)] px-3.5 py-2.5 text-[12px] text-[var(--k-t1)]">
            {errorMsg}
          </div>
        ) : null}

        {/* Party & Place of Supply */}
        <div className="grid gap-3 sm:grid-cols-2">
          {kind.partyRole !== 'none' ? (
            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--k-t3)]">
                {kind.partyRole === 'customer' ? 'Customer (Zoho contact)' : 'Vendor (Zoho contact)'}
              </label>
              <input
                type="text"
                value={partySearch}
                onChange={(e) => setPartySearch(e.target.value)}
                placeholder="Filter contacts…"
                className="w-full rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[16px] text-[var(--k-t1)] sm:text-[13px]"
              />
              <select
                value={partyId}
                onChange={(e) => setPartyId(e.target.value)}
                className="w-full rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[16px] text-[var(--k-t1)] sm:text-[13px]"
              >
                {filteredContacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.gstin ? `(${c.gstin})` : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--k-t3)]">
              Place of Supply (Zoho GST State)
            </label>
            <select
              value={placeOfSupply}
              onChange={(e) => setPlaceOfSupply(e.target.value)}
              className="w-full rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[16px] text-[var(--k-t1)] sm:text-[13px]"
            >
              {INDIAN_GST_STATES.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
            <input
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="PO / Site reference number"
              className="w-full rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[16px] text-[var(--k-t1)] sm:text-[13px]"
            />
          </div>
        </div>

        {/* Dates */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--k-t3)]">
              Document Date
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[16px] text-[var(--k-t1)] sm:text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--k-t3)]">
              Due / Validity Date
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[16px] text-[var(--k-t1)] sm:text-[13px]"
            />
          </div>
        </div>

        {/* Line Items (Raw inputs ONLY — ZERO calculated subtotals or totals) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--k-t3)]">
              Line Items (raw inputs sent to Zoho)
            </span>
            <Button type="button" size="sm" onClick={addLine}>
              <Plus size={12} /> Add line
            </Button>
          </div>
          {lines.map((line, idx) => (
            <div key={idx} className="space-y-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
              <div className="grid gap-2 sm:grid-cols-[1.3fr_1fr]">
                <select
                  value={line.item_id}
                  onChange={(e) => applyCatalogItem(idx, e.target.value)}
                  className="rounded-lg border border-[var(--k-line)] bg-[var(--k-bg)] px-2.5 py-1.5 text-[16px] text-[var(--k-t1)] sm:text-[12.5px]"
                >
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} (Zoho rate: {it.rateText})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={line.name}
                  onChange={(e) => updateLine(idx, { name: e.target.value })}
                  placeholder="Line description"
                  className="rounded-lg border border-[var(--k-line)] bg-[var(--k-bg)] px-2.5 py-1.5 text-[16px] text-[var(--k-t1)] sm:text-[12.5px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <input
                  type="text"
                  inputMode="decimal"
                  value={line.quantity}
                  onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                  placeholder="Qty"
                  aria-label={`Line ${idx + 1} quantity`}
                  className="rounded-lg border border-[var(--k-line)] bg-[var(--k-bg)] px-2.5 py-1.5 k-mono text-[16px] text-[var(--k-t1)] sm:text-[12.5px]"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  value={line.rate}
                  onChange={(e) => updateLine(idx, { rate: e.target.value })}
                  placeholder="Rate (text)"
                  aria-label={`Line ${idx + 1} rate`}
                  className="rounded-lg border border-[var(--k-line)] bg-[var(--k-bg)] px-2.5 py-1.5 k-mono text-[16px] text-[var(--k-t1)] sm:text-[12.5px]"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  value={line.discount}
                  onChange={(e) => updateLine(idx, { discount: e.target.value })}
                  placeholder="Discount %"
                  aria-label={`Line ${idx + 1} discount percent`}
                  className="rounded-lg border border-[var(--k-line)] bg-[var(--k-bg)] px-2.5 py-1.5 k-mono text-[16px] text-[var(--k-t1)] sm:text-[12.5px]"
                />
                <div className="flex items-center gap-1">
                  <select
                    value={line.tax_id}
                    onChange={(e) => updateLine(idx, { tax_id: e.target.value })}
                    aria-label={`Line ${idx + 1} Zoho tax`}
                    className="w-full rounded-lg border border-[var(--k-line)] bg-[var(--k-bg)] px-2 py-1.5 text-[12px] text-[var(--k-t1)]"
                  >
                    {ZOHO_TAX_OPTIONS.map((t) => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </select>
                  {lines.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeLine(idx)}
                      aria-label={`Remove line ${idx + 1}`}
                      className="rounded-lg border border-[var(--k-line)] p-1.5 text-[var(--k-rose)] hover:bg-[var(--k-rose-soft)]"
                    >
                      <Trash2 size={13} />
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Terms & Conditions Presets */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--k-t3)]">
              Terms & Conditions Preset ({presets.length} available)
            </label>
            <select
              value={selectedPresetId}
              onChange={(e) => {
                const chosen = presets.find((p) => p.id === e.target.value);
                setSelectedPresetId(e.target.value);
                if (chosen) setTerms(chosen.body);
              }}
              className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-1 text-[12px] text-[var(--k-t1)]"
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </div>
          <textarea
            rows={4}
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
            className="w-full rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[16px] text-[var(--k-t1)] sm:text-[12.5px]"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Customer / internal notes (optional)"
            className="w-full rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[16px] text-[var(--k-t1)] sm:text-[13px]"
          />
        </div>

        {/* Sticky Footer — Mandatory Exact Money-Law Sentence & CTA */}
        <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-cyan)]/30 bg-[var(--k-bg)]/95 px-4 py-3 backdrop-blur">
          <div className="space-y-0.5">
            <div className="text-[12.5px] font-semibold text-[var(--k-cyan)]">
              Total will be calculated by Zoho Books
            </div>
            <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--k-t3)]">
              {typeof navigator !== 'undefined' && navigator.onLine === false ? (
                <>
                  <WifiOff size={11} className="text-[var(--k-amber)]" />
                  <span>Offline: draft will queue as &ldquo;Waiting for Zoho&rdquo;</span>
                </>
              ) : (
                <Chip tone="neutral">Idempotency-Key attached</Chip>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              <CloudUpload size={14} /> {submitting ? 'Sending…' : 'Save as draft in Zoho'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
