import { calculateDocumentTotals, formatIndianCurrency, type KarmDocument } from '@karm/shared';

export function exportDocumentAsSelectableA4Pdf(containerEl: HTMLElement | null, documentNumber: string): boolean {
  if (typeof window === 'undefined' || !containerEl) return false;
  const safeFilename = (documentNumber || 'KARM-Document').replace(/[^A-Za-z0-9._-]+/g, '-');

  const clone = containerEl.cloneNode(true) as HTMLElement;
  clone.style.transform = 'none';
  clone.style.gap = '0';

  const pages = clone.querySelectorAll('.karm-a4-page');
  pages.forEach((p, idx) => {
    const el = p as HTMLElement;
    el.style.boxShadow = 'none';
    el.style.margin = '0';
    el.style.pageBreakAfter = idx === pages.length - 1 ? 'auto' : 'always';
    el.style.breakAfter = idx === pages.length - 1 ? 'auto' : 'page';
  });

  const origin = window.location.origin;
  clone.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src');
    if (src && src.startsWith('/')) {
      img.setAttribute('src', `${origin}${src}`);
    }
  });

  // Safe hidden iframe print flow (works inside iframes and iOS Safari without popup blockers)
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!frameDoc || !iframe.contentWindow) {
    iframe.remove();
    const prevTitle = document.title;
    document.title = safeFilename;
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
    }, 800);
    return true;
  }

  frameDoc.title = safeFilename;
  const styleEl = frameDoc.createElement('style');
  styleEl.textContent = `
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { margin: 0; padding: 0; background: #ffffff; font-family: 'Plus Jakarta Sans', 'Noto Sans', 'Noto Sans Devanagari', 'Segoe UI', Arial, sans-serif; }
    .karm-a4-page { width: 210mm !important; min-height: 297mm !important; box-shadow: none !important; margin: 0 !important; }
  `;
  frameDoc.head.appendChild(styleEl);
  frameDoc.body.appendChild(frameDoc.importNode(clone, true));

  const prevTitle = document.title;
  document.title = safeFilename;
  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        document.title = prevTitle;
        iframe.remove();
      }, 1000);
    }
  }, 250);
  return true;
}

export function buildDocumentWhatsAppShareUrl(doc: KarmDocument): string {
  const totals = calculateDocumentTotals(doc.lines, doc.taxMode);
  const lines = [
    `*KARM ENTERPRISES*`,
    `${doc.documentType}: *${doc.documentNumber}*`,
    `Client: ${doc.billTo.name}`,
    `Date: ${doc.documentDate}${doc.validTill ? ` | Valid Till: ${doc.validTill}` : ''}`,
    doc.showRateColumns !== false
      ? `Total (Incl. GST): *${formatIndianCurrency(totals.grandTotal, doc.currencyDisplaySymbol ?? '₹')}*`
      : `Total Qty Delivered: *${totals.totalQty} Nos*`,
    `Subject: ${doc.subject || doc.subtitle}`,
    `— Sent from ṚTA by KARM`,
  ];
  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildDocumentEmailShareUrl(doc: KarmDocument): string {
  const totals = calculateDocumentTotals(doc.lines, doc.taxMode);
  const subject = `${doc.documentType} ${doc.documentNumber} — ${doc.billTo.name} | KARM Enterprises`;
  const body = [
    `Dear Sir/Madam,`,
    ``,
    `Please find the details of ${doc.documentType} ${doc.documentNumber} dated ${doc.documentDate} from KARM Enterprises:`,
    `- Buyer: ${doc.billTo.name}`,
    `- Site / Project: ${doc.shipTo.name}`,
    doc.showRateColumns !== false
      ? `- Grand Total (Incl. GST): ${formatIndianCurrency(totals.grandTotal, doc.currencyDisplaySymbol ?? '₹')}`
      : `- Total Qty Delivered: ${totals.totalQty} Nos`,
    doc.validTill ? `- Valid Till: ${doc.validTill}` : '',
    ``,
    `Please attach the exported A4 PDF (${doc.documentNumber}.pdf) to this email before sending.`,
    ``,
    `Regards,`,
    `Pratham Chouhan`,
    `KARM ENTERPRISES | +91 9111446847 | KARMENTERPRISES69@GMAIL.COM`,
  ]
    .filter((l) => l !== '')
    .join('\n');
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
