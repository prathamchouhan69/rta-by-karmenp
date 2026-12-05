// Deterministic Indian financial calculations, amount-in-words, IST dates, and HSN verification.
// Never uses LLM arithmetic. All monetary figures round to 2 decimal places.

export function round2(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function formatIndianNumber(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatIndianCurrency(value: number, symbol: '₹' | 'Rs. ' = '₹'): string {
  return `${symbol}${formatIndianNumber(round2(value), 2)}`;
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seven', 'Eighty', 'Ninety'];
// Fix 'Seventy' carefully below!
const TENS_WORDS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
void TENS;

function twoDigitsToWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n] ?? '';
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o === 0 ? (TENS_WORDS[t] ?? '') : `${TENS_WORDS[t] ?? ''}-${ONES[o] ?? ''}`;
}

function twoDigitsSpaceWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n] ?? '';
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o === 0 ? (TENS_WORDS[t] ?? '') : `${TENS_WORDS[t] ?? ''} ${ONES[o] ?? ''}`;
}

export function integerToIndianWords(num: number, hyphenateTens = true): string {
  const n = Math.floor(Math.abs(num));
  if (n === 0) return 'Zero';
  const two = hyphenateTens ? twoDigitsToWords : twoDigitsSpaceWords;

  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  const lakh = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1_000);
  const hundred = Math.floor((n % 1_000) / 100);
  const remainder = n % 100;

  if (crore > 0) parts.push(`${integerToIndianWords(crore, hyphenateTens)} Crore`);
  if (lakh > 0) parts.push(`${two(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${two(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ONES[hundred] ?? ''} Hundred`);
  if (remainder > 0) parts.push(two(remainder));

  return parts.join(' ').trim();
}

export function amountInWordsINR(
  amount: number,
  currencyPrefix: 'Rupees' | 'Indian Rupee' = 'Rupees',
  hyphenateTens = true,
): string {
  const rounded = round2(Math.max(0, amount));
  const whole = Math.floor(rounded);
  const paise = Math.round((rounded - whole) * 100);
  const wholeWords = integerToIndianWords(whole, hyphenateTens);
  if (paise === 0) {
    return `${currencyPrefix} ${wholeWords} Only`;
  }
  const paiseWords = integerToIndianWords(paise, hyphenateTens);
  return `${currencyPrefix} ${wholeWords} and ${paiseWords} Paise Only`;
}

export interface DocumentLineInput {
  id: string;
  description: string;
  subDescription?: string;
  brandNote?: string;
  hsn?: string;
  size?: string;
  quantity: number;
  unit?: string;
  rate: number;
  gstPercent: number;
}

export interface ComputedDocumentLine extends DocumentLineInput {
  lineTaxable: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  lineTotal: number;
  hsnCheck: HsnVerificationResult;
}

export interface ComputedDocumentTotals {
  lines: ComputedDocumentLine[];
  totalQty: number;
  totalAreaSqFt: number;
  subtotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  taxTotal: number;
  grandTotal: number;
  primaryGstPercent: number;
  taxMode: 'cgst_sgst' | 'igst' | 'exempt';
}

export function calculateDocumentTotals(
  rawLines: DocumentLineInput[],
  taxMode: 'cgst_sgst' | 'igst' | 'exempt' = 'cgst_sgst',
): ComputedDocumentTotals {
  let totalQty = 0;
  let totalAreaSqFt = 0;
  let subtotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;
  let primaryGstPercent = 0;

  const lines: ComputedDocumentLine[] = rawLines.map((line) => {
    const qty = Math.max(0, Number(line.quantity) || 0);
    const rate = Math.max(0, Number(line.rate) || 0);
    const gstPercent = taxMode === 'exempt' ? 0 : Math.max(0, Math.min(28, Number(line.gstPercent) || 0));
    if (gstPercent > primaryGstPercent) primaryGstPercent = gstPercent;

    const lineTaxable = round2(qty * rate);
    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;
    if (taxMode === 'cgst_sgst') {
      cgstAmount = round2((lineTaxable * (gstPercent / 2)) / 100);
      sgstAmount = round2((lineTaxable * (gstPercent / 2)) / 100);
    } else if (taxMode === 'igst') {
      igstAmount = round2((lineTaxable * gstPercent) / 100);
    }
    const lineTotal = round2(lineTaxable + cgstAmount + sgstAmount + igstAmount);

    totalQty = round2(totalQty + qty);
    if (line.size) {
      const sqMatch = line.size.match(/(\d+(?:\.\d+)?)\s*sq\s*ft/i);
      if (sqMatch?.[1]) {
        totalAreaSqFt = round2(totalAreaSqFt + Number(sqMatch[1]) * qty);
      }
    }
    subtotal = round2(subtotal + lineTaxable);
    cgstTotal = round2(cgstTotal + cgstAmount);
    sgstTotal = round2(sgstTotal + sgstAmount);
    igstTotal = round2(igstTotal + igstAmount);

    return {
      ...line,
      quantity: qty,
      rate: round2(rate),
      gstPercent,
      lineTaxable,
      cgstAmount,
      sgstAmount,
      igstAmount,
      lineTotal,
      hsnCheck: verifyHsnCode(line.hsn),
    };
  });

  const taxTotal = round2(cgstTotal + sgstTotal + igstTotal);
  const grandTotal = round2(subtotal + taxTotal);

  return {
    lines,
    totalQty,
    totalAreaSqFt,
    subtotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    taxTotal,
    grandTotal,
    primaryGstPercent,
    taxMode,
  };
}

export interface HsnVerificationResult {
  code: string;
  verified: boolean;
  status: 'verified' | 'uncertain';
  description: string;
}

const VERIFIED_HSN_REGISTRY: Readonly<Record<string, string>> = Object.freeze({
  '4418100': 'Builders joinery and carpentry of wood — doors, windows & frames',
  '441810': 'Windows, French-windows and their frames of wood',
  '4418': 'Builders joinery and carpentry of wood',
  '7308100': 'Structures and parts of structures of iron or steel',
  '7308': 'Structures of iron or steel (frames, partitions, bridges)',
  '700719': 'Toughened (tempered) safety glass — partitions & architectural',
  '7007': 'Safety glass, consisting of toughened or laminated glass',
  '68101190': 'Prefabricated paver blocks, tiles, flagstones of cement/concrete',
  '6810': 'Articles of cement, concrete or artificial stone',
  '2517': 'Pebbles, gravel, broken or crushed stone, stone dust',
  '2505': 'Natural sands of all kinds',
  '2523': 'Portland cement, aluminous cement, slag cement',
  '7214': 'Bars and rods of iron or non-alloy steel (TMT)',
  '7318': 'Screws, bolts, nuts, couplers of iron or steel',
  '3917': 'Tubes, pipes and hoses of plastics (HDPE/PVC)',
  '3916': 'Monofilament, rods, waterstops of plastics',
  '3921': 'Plates, sheets, film, geomembrane of plastics',
  '3824': 'Prepared binders / concrete admixtures / curing compounds',
  '5603': 'Nonwovens / geotextiles',
  '6903': 'Refractory ceramic pipes & RCC pipe goods',
  '2621': 'Fly ash / slag and ash',
  '2618': 'Granulated slag (GGBS)',
  '3802': 'Activated carbon / silica fume',
  '9954': 'Construction services (SAC)',
  '9987': 'Maintenance, repair and installation services (SAC)',
});

export function verifyHsnCode(rawHsn?: string): HsnVerificationResult {
  const clean = String(rawHsn ?? '').trim().replace(/\s+/g, '');
  if (!clean) {
    return {
      code: '',
      verified: false,
      status: 'uncertain',
      description: 'Missing HSN/SAC — verify before issue',
    };
  }
  const exact = VERIFIED_HSN_REGISTRY[clean];
  if (exact) {
    return { code: clean, verified: true, status: 'verified', description: exact };
  }
  const prefix4 = clean.slice(0, 4);
  if (/^\d{4,8}$/.test(clean) && VERIFIED_HSN_REGISTRY[prefix4]) {
    return {
      code: clean,
      verified: true,
      status: 'verified',
      description: VERIFIED_HSN_REGISTRY[prefix4] ?? 'Verified HSN heading',
    };
  }
  return {
    code: clean,
    verified: false,
    status: 'uncertain',
    description: 'Unverified HSN/SAC — marked uncertain until checked against GST portal',
  };
}

export function formatIstDate(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date);
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  return `${d}/${m}/${y}`;
}

export function parseIstDate(raw?: string): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const dmy = trimmed.match(/^(\d{2})[\/.\-](\d{2})[\/.\-](\d{4})$/);
  if (dmy?.[1] && dmy[2] && dmy[3]) {
    const dt = new Date(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])));
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso?.[1] && iso[2] && iso[3]) {
    const dt = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  return null;
}

export function daysBetweenIst(fromDateStr?: string, toDateStr?: string): number | null {
  const from = parseIstDate(fromDateStr);
  const to = parseIstDate(toDateStr);
  if (!from || !to) return null;
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}
