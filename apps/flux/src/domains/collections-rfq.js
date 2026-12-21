// D1: Collections Autopilot (comparison-only ageing rank, verbatim Zoho balances, G4 manual send).
// D2: RFQ-to-Quote Agent (verbatim extraction, no silent unit conversion, HSN gate, floor-margin guard).
import { daysBetween, istDate } from '../util/time.js';

export function buildCollectionsPlan({ invoices = [], promises = [], disputes = [], doNotContact = [], asOf = istDate() }) {
  const blocked = new Set((doNotContact || []).map((x) => String(x).toLowerCase()));
  const disputedIds = new Set((disputes || []).map((d) => String(d.invoiceId || d)));
  const activePromises = new Map((promises || []).map((p) => [String(p.invoiceId), p]));

  const rows = invoices
    .map((inv) => {
      const dueDate = inv.dueDate || inv.due_date || null;
      const daysOverdue = dueDate ? Math.max(0, daysBetween(dueDate, asOf)) : null;
      const customerKey = String(inv.customer || inv.customer_name || '').toLowerCase();
      const stage = daysOverdue == null ? 'Unknown due date' : daysOverdue <= 0 ? 'Pre-due' : daysOverdue <= 7 ? 'Gentle' : daysOverdue <= 30 ? 'Firm' : 'Escalation';
      const isDnc = blocked.has(customerKey) || blocked.has(String(inv.customerId || '').toLowerCase());
      const isDisputed = disputedIds.has(String(inv.id || inv.invoiceNumber));
      const promise = activePromises.get(String(inv.id || inv.invoiceNumber)) || null;
      const pausedReason = isDnc ? 'do_not_contact' : isDisputed ? 'dispute_active' : promise?.promiseDate && daysBetween(asOf, promise.promiseDate) >= 0 ? 'promise_to_pay' : null;
      const verbatimBalance = String(inv.balanceFormatted ?? inv.balance_formatted ?? inv.balanceText ?? 'Not supplied');
      return {
        invoiceId: inv.id || inv.invoiceNumber,
        invoiceNumber: inv.invoiceNumber || inv.invoice_number || 'UNKNOWN',
        customer: inv.customer || inv.customer_name || 'Unknown customer',
        dueDate,
        daysOverdue,
        balanceVerbatim: verbatimBalance,
        stage,
        pausedReason,
        gateRequired: 'G4',
        draftOnly: true,
        draftMessage: pausedReason
          ? null
          : `[${stage} reminder — DRAFT ONLY, never sent automatically] Dear ${inv.customer || 'Sir/Madam'}, reference invoice ${inv.invoiceNumber || ''} (balance as shown in Zoho Books: ${verbatimBalance}). Kindly share your payment update.`,
      };
    })
    .sort((a, b) => (b.daysOverdue ?? -1) - (a.daysOverdue ?? -1));

  return {
    ok: true,
    domain: 'D1_collections',
    asOf,
    rankedBy: 'days_overdue_comparison_only',
    autoSendAllowed: false,
    gateRequired: 'G4',
    count: rows.length,
    draftsReady: rows.filter((r) => r.draftMessage).length,
    pausedCount: rows.filter((r) => r.pausedReason).length,
    items: rows,
    note: 'Balances are copied verbatim from caller/Zoho strings with zero local ledger arithmetic.',
  };
}

export function buildRfqQuoteDraft({ rawText = '', items = [], hsnMap = {}, priceBook = [], floorMarginPct = null, estimatedMarginPct = null, freightNote = '', validityDate = null }) {
  const missing = [];
  const lines = items.map((it, i) => {
    const qtyVerbatim = String(it.qtyVerbatim ?? it.qty ?? '').trim();
    const unit = String(it.unit || '').trim();
    const hsnRecord = hsnMap[String(it.item || '').toLowerCase()] || null;
    const hsnConfirmed = Boolean(it.hsnConfirmed || hsnRecord?.confirmed);
    if (!qtyVerbatim) missing.push(`Item ${i + 1}: quantity missing`);
    if (!unit) missing.push(`Item ${i + 1}: unit missing`);
    if (!hsnConfirmed) missing.push(`Item ${i + 1}: HSN/SAC needs confirmation`);

    const sourceOrder = ['zoho_last_rate', 'confirmed_price_book', 'vendor_quote'];
    const match = priceBook.find((p) => String(p.item || '').toLowerCase() === String(it.item || '').toLowerCase());
    const priceSource = it.priceSource || match?.source || 'missing';
    if (priceSource === 'missing') missing.push(`Item ${i + 1}: rate source missing (owner must confirm)`);

    return {
      item: String(it.item || `Item ${i + 1}`),
      qtyVerbatim: qtyVerbatim || 'Missing',
      unit: unit || 'Missing',
      silentUnitConversion: false,
      hsn: it.hsn || hsnRecord?.code || 'Needs verification',
      hsnConfirmed,
      rateVerbatim: String(it.rateVerbatim ?? match?.rateVerbatim ?? 'Not available'),
      priceSource,
      priceSourceOrder: sourceOrder,
    };
  });

  if (!freightNote) missing.push('Freight line must be listed separately or marked ex-works');
  if (!validityDate) missing.push('Quote validity date is mandatory');

  let floorMarginBlocked = false;
  let floorMarginReason = null;
  if (estimatedMarginPct != null) {
    if (floorMarginPct == null) {
      floorMarginBlocked = true;
      floorMarginReason = 'Owner floor margin is not configured; quote held for review.';
    } else if (Number(estimatedMarginPct) < Number(floorMarginPct)) {
      floorMarginBlocked = true;
      floorMarginReason = `Estimated margin ${estimatedMarginPct}% is below floor ${floorMarginPct}%.`;
    }
  }

  return {
    ok: true,
    domain: 'D2_rfq_quote',
    rawExcerpt: String(rawText).slice(0, 400),
    lines,
    freightLine: freightNote || 'REQUIRED — keep separate from material rates',
    validityDate: validityDate || 'REQUIRED',
    floorMarginBlocked,
    floorMarginReason,
    missingData: missing,
    readyForPropose: missing.length === 0 && !floorMarginBlocked,
    gateRequired: 'G2',
    followUpScheduleDays: [2, 5, 9],
    note: 'Numbers are kept verbatim. No unit conversions or ledger totals are computed silently.',
  };
}
