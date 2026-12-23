// Deterministic Indian financial calculations, amount-in-words, IST dates, and HSN verification.
// Never uses LLM arithmetic. All monetary figures round to 2 decimal places.

// Exact decimal-string to BigInt integer-paise helpers (half-away-from-zero, symmetric for negatives)
function numberToDecimalString(num: number): string {
  const s = String(num);
  if (!/[eE]/.test(s)) return s;
  const [coeff = '0', expStr = '0'] = s.split(/[eE]/);
  const exp = Number(expStr);
  const neg = coeff.startsWith('-');
  const unsigned = neg ? coeff.slice(1) : coeff;
  const [intPart = '0', fracPart = ''] = unsigned.split('.');
  const digits = intPart + fracPart;
  const shift = exp - fracPart.length;
  let result: string;
  if (shift >= 0) {
    result = digits + '0'.repeat(shift);
  } else {
    const pos = digits.length + shift;
    result = pos <= 0 ? `0.${'0'.repeat(-pos)}${digits}` : `${digits.slice(0, pos)}.${digits.slice(pos)}`;
  }
  return neg ? `-${result}` : result;
}

function toRoundedPaiseBigInt(num: number): bigint {
  if (!Number.isFinite(num) || num === 0) return 0n;
  const dec = numberToDecimalString(num);
  const neg = dec.startsWith('-');
  const unsigned = neg ? dec.slice(1) : dec;
  const [intPart = '0', fracPart = ''] = unsigned.split('.');
  const cleanInt = intPart.replace(/[^0-9]/g, '') || '0';
  const cleanFrac = fracPart.replace(/[^0-9]/g, '');
  const padded = (cleanFrac + '000').slice(0, 3);
  const wholePaise = BigInt(cleanInt) * 100n + BigInt(padded.slice(0, 2));
  const thirdDigit = Number(padded[2] ?? '0');
  const rounded = thirdDigit >= 5 ? wholePaise + 1n : wholePaise;
  if (rounded === 0n) return 0n;
  return neg ? -rounded : rounded;
}

function paiseToNumber(paise: bigint): number {
  if (paise === 0n) return 0;
  const neg = paise < 0n;
  const abs = neg ? -paise : paise;
  const whole = abs / 100n;
  const rem = (abs % 100n).toString().padStart(2, '0');
  return Number(`${neg ? '-' : ''}${whole.toString()}.${rem}`);
}

// Compute round((lineTaxablePaise * gstPercent) / 100) using exact integer math
function computeTaxPaise(taxablePaise: bigint, gstPercent: number): bigint {
  if (taxablePaise === 0n || !Number.isFinite(gstPercent) || gstPercent <= 0) return 0n;
  const rateDec = numberToDecimalString(gstPercent);
  const [, rateFrac = ''] = rateDec.split('.');
  const rateScale = 10n ** BigInt(rateFrac.length);
  const rateScaled = BigInt(rateDec.replace(/[^0-9]/g, '') || '0');
  const numerator = taxablePaise * rateScaled;
  const denominator = 100n * rateScale;
  return (numerator + denominator / 2n) / denominator;
}

export function round2(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return paiseToNumber(toRoundedPaiseBigInt(num));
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
  const totalPaise = toRoundedPaiseBigInt(Number(amount));
  const isNegative = totalPaise < 0n;
  const absPaise = isNegative ? -totalPaise : totalPaise;
  const whole = Number(absPaise / 100n);
  const paise = Number(absPaise % 100n);
  const prefix = isNegative ? `Minus ${currencyPrefix}` : currencyPrefix;
  const wholeWords = integerToIndianWords(whole, hyphenateTens);
  if (paise === 0) {
    return `${prefix} ${wholeWords} Only`;
  }
  const paiseWords = integerToIndianWords(paise, hyphenateTens);
  return `${prefix} ${wholeWords} and ${paiseWords} Paise Only`;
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
  let subtotalPaise = 0n;
  let cgstTotalPaise = 0n;
  let sgstTotalPaise = 0n;
  let igstTotalPaise = 0n;
  let primaryGstPercent = 0;

  const lines: ComputedDocumentLine[] = rawLines.map((line) => {
    const qty = Math.max(0, Number(line.quantity) || 0);
    const rate = Math.max(0, Number(line.rate) || 0);
    const gstPercent = taxMode === 'exempt' ? 0 : Math.max(0, Math.min(28, Number(line.gstPercent) || 0));
    if (gstPercent > primaryGstPercent) primaryGstPercent = gstPercent;

    // Exact integer-paise line math so CGST + SGST always equals total tax / IGST
    const lineTaxablePaise = toRoundedPaiseBigInt(qty * rate);
    const totalLineTaxPaise = taxMode === 'exempt' ? 0n : computeTaxPaise(lineTaxablePaise, gstPercent);
    let cgstPaise = 0n;
    let sgstPaise = 0n;
    let igstPaise = 0n;
    if (taxMode === 'cgst_sgst') {
      const half = totalLineTaxPaise / 2n;
      const rem = totalLineTaxPaise - half * 2n;
      if (rem === 0n) {
        cgstPaise = half;
        sgstPaise = half;
      } else if (cgstTotalPaise < sgstTotalPaise) {
        cgstPaise = half + 1n;
        sgstPaise = half;
      } else {
        cgstPaise = half;
        sgstPaise = half + 1n;
      }
    } else if (taxMode === 'igst') {
      igstPaise = totalLineTaxPaise;
    }
    const lineTotalPaise = lineTaxablePaise + cgstPaise + sgstPaise + igstPaise;

    totalQty = round2(totalQty + qty);
    if (line.size) {
      const sqMatch = line.size.match(/(\d+(?:\.\d+)?)\s*sq\s*ft/i);
      if (sqMatch?.[1]) {
        totalAreaSqFt = round2(totalAreaSqFt + Number(sqMatch[1]) * qty);
      }
    }
    subtotalPaise += lineTaxablePaise;
    cgstTotalPaise += cgstPaise;
    sgstTotalPaise += sgstPaise;
    igstTotalPaise += igstPaise;

    return {
      ...line,
      quantity: qty,
      rate: round2(rate),
      gstPercent,
      lineTaxable: paiseToNumber(lineTaxablePaise),
      cgstAmount: paiseToNumber(cgstPaise),
      sgstAmount: paiseToNumber(sgstPaise),
      igstAmount: paiseToNumber(igstPaise),
      lineTotal: paiseToNumber(lineTotalPaise),
      hsnCheck: verifyHsnCode(line.hsn),
    };
  });

  const taxTotalPaise = cgstTotalPaise + sgstTotalPaise + igstTotalPaise;
  const grandTotalPaise = subtotalPaise + taxTotalPaise;

  return {
    lines,
    totalQty,
    totalAreaSqFt,
    subtotal: paiseToNumber(subtotalPaise),
    cgstTotal: paiseToNumber(cgstTotalPaise),
    sgstTotal: paiseToNumber(sgstTotalPaise),
    igstTotal: paiseToNumber(igstTotalPaise),
    taxTotal: paiseToNumber(taxTotalPaise),
    grandTotal: paiseToNumber(grandTotalPaise),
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

function buildValidatedUtcDate(year: number, month: number, day: number): Date | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return dt;
}

export function parseIstDate(raw?: string): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const dmy = trimmed.match(/^(\d{2})[\/.\-](\d{2})[\/.\-](\d{4})$/);
  if (dmy?.[1] && dmy[2] && dmy[3]) {
    return buildValidatedUtcDate(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
  }
  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso?.[1] && iso[2] && iso[3]) {
    return buildValidatedUtcDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }
  return null;
}

export function daysBetweenIst(fromDateStr?: string, toDateStr?: string): number | null {
  const from = parseIstDate(fromDateStr);
  const to = parseIstDate(toDateStr);
  if (!from || !to) return null;
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}
