// Digit grouping and compact formatting in Indian numbering system by string slicing only.
// Zero float arithmetic, zero Number(), zero parseFloat(), zero Intl.NumberFormat, zero .toFixed().

const DIGITS_AND_DOT = /[^0-9.-]/g;

function normalizeNumericText(rawInput: string | null | undefined): {
  negative: boolean;
  integerPart: string;
  fractionPart: string;
} | null {
  const raw = String(rawInput ?? '').trim();
  if (!raw) return null;
  const cleaned = raw.replace(DIGITS_AND_DOT, '');
  if (!cleaned || cleaned === '-' || cleaned === '.' || cleaned === '-.') return null;

  const negative = cleaned.startsWith('-');
  const unsigned = negative ? cleaned.slice(1).replace(/-/g, '') : cleaned.replace(/-/g, '');
  const dotIdx = unsigned.indexOf('.');
  const rawInt = dotIdx === -1 ? unsigned : unsigned.slice(0, dotIdx);
  const rawFrac = dotIdx === -1 ? '' : unsigned.slice(dotIdx + 1).replace(/\./g, '');

  const trimmedInt = rawInt.replace(/^0+(?=\d)/, '') || '0';
  return {
    negative: negative && !(trimmedInt === '0' && /^0*$/.test(rawFrac)),
    integerPart: trimmedInt,
    fractionPart: rawFrac,
  };
}

export function groupDigits(rawInput: string): string {
  const parsed = normalizeNumericText(rawInput);
  if (!parsed) return '';

  const { negative, integerPart, fractionPart } = parsed;
  const suffix = fractionPart.length > 0 ? `.${fractionPart}` : '';

  if (integerPart.length <= 3) {
    return `${negative ? '-' : ''}${integerPart}${suffix}`;
  }

  const lastThree = integerPart.slice(-3);
  let remaining = integerPart.slice(0, -3);
  const chunks: string[] = [];

  while (remaining.length > 2) {
    chunks.unshift(remaining.slice(-2));
    remaining = remaining.slice(0, -2);
  }
  if (remaining.length > 0) {
    chunks.unshift(remaining);
  }

  const groupedInteger = `${chunks.join(',')},${lastThree}`;
  return `${negative ? '-' : ''}${groupedInteger}${suffix}`;
}

export const formatIndianGrouping = groupDigits;

export function formatZohoMoney(
  rawInput: string | null | undefined,
  symbol = '₹',
  decimals?: number,
): string {
  const raw = String(rawInput ?? '').trim();
  if (!raw) return `${symbol}0.00`;
  const parsed = normalizeNumericText(raw);
  if (!parsed) return raw;

  let frac = parsed.fractionPart;
  if (decimals === 0) {
    frac = '';
  } else if (typeof decimals === 'number' && decimals > 0) {
    frac = frac.padEnd(decimals, '0').slice(0, decimals);
  }

  const combined = frac.length > 0 ? `${parsed.integerPart}.${frac}` : parsed.integerPart;
  const grouped = groupDigits(combined);
  return `${parsed.negative ? '-' : ''}${symbol}${grouped}`;
}

export function formatIndianCompact(
  rawInput: string | null | undefined,
  symbol = '₹',
): string {
  const raw = String(rawInput ?? '').trim();
  if (!raw) return `${symbol}0`;
  const parsed = normalizeNumericText(raw);
  if (!parsed) return raw;

  const { negative, integerPart } = parsed;
  const sign = negative ? '-' : '';
  const len = integerPart.length;

  // 1 Crore = 10,000,000 (8+ digits)
  if (len >= 8) {
    const whole = integerPart.slice(0, len - 7);
    const dec = integerPart.slice(len - 7, len - 5).padEnd(2, '0');
    return `${sign}${symbol}${groupDigits(whole)}.${dec} Cr`;
  }
  // 1 Lakh = 100,000 (6-7 digits)
  if (len >= 6) {
    const whole = integerPart.slice(0, len - 5);
    const dec = integerPart.slice(len - 5, len - 4);
    return `${sign}${symbol}${groupDigits(whole)}.${dec} L`;
  }
  // 1 Thousand = 1,000 (4-5 digits)
  if (len >= 4) {
    const whole = integerPart.slice(0, len - 3);
    return `${sign}${symbol}${groupDigits(whole)}k`;
  }
  return `${sign}${symbol}${integerPart}`;
}
