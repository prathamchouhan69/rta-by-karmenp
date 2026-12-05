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

  const popup = window.open('', '_blank', 'width=900,height=1100');
  if (!popup) {
    // Fallback to in-window print if popup blocked
    const prevTitle = document.title;
    document.title = safeFilename;
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
    }, 800);
    return true;
  }

  const origin = window.location.origin;
  // Convert relative image paths to absolute URLs so popup loads them cleanly
  clone.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src');
    if (src && src.startsWith('/')) {
      img.setAttribute('src', `${origin}${src}`);
    }
  });

  popup.document.open();
  popup.document.write(`<!DOCTYPE html>
<html lang="en-GB">
<head>
  <meta charset="UTF-8" />
  <title>${safeFilename}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 portrait;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif;
    }
    .karm-a4-page {
      width: 210mm !important;
      min-height: 297mm !important;
      box-shadow: none !important;
      margin: 0 !important;
    }
  </style>
</head>
<body>
  ${clone.outerHTML}
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () {
        window.focus();
        window.print();
      }, 350);
    });
  </script>
</body>
</html>`);
  popup.document.close();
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
