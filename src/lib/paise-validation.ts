/**
 * Strict server-side integer-paise financial validation & conversion utilities.
 * Uses BigInt minor units (1 INR = 100 paise) to guarantee zero IEEE-754 floating-point drift.
 */

const DECIMAL_INR_RE = /^-?\d+(?:\.\d{1,2})?$/;

export function isValidInrDecimalInput(value: number | string): boolean {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return false;
    // Reject scientific notation extremes or floats with > 2 decimal places
    const str = value.toString();
    if (/e/i.test(str)) {
      const fixed = value.toFixed(10).replace(/0+$/, '').replace(/\.$/, '');
      return DECIMAL_INR_RE.test(fixed);
    }
    return DECIMAL_INR_RE.test(str);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return DECIMAL_INR_RE.test(trimmed);
  }
  return false;
}

/**
 * Strictly converts an INR amount (string or number) to exact integer paise (BigInt).
 * Throws if the value is NaN, infinite, has more than 2 decimal places, or is negative
 * when `allowNegative` is false (default).
 */
export function inrToPaiseBigIntStrict(
  value: number | string,
  options: { allowNegative?: boolean; fieldName?: string } = {},
): bigint {
  const { allowNegative = false, fieldName = 'amount' } = options;

  let raw: string;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error(`${fieldName} must be a finite number.`);
    }
    raw = /e/i.test(value.toString())
      ? value.toFixed(10).replace(/0+$/, '').replace(/\.$/, '')
      : value.toString();
  } else if (typeof value === 'string') {
    raw = value.trim();
  } else {
    throw new Error(`${fieldName} must be a valid decimal number or string.`);
  }

  if (!DECIMAL_INR_RE.test(raw)) {
    throw new Error(`${fieldName} must have at most 2 decimal places (received "${raw}").`);
  }

  const isNegative = raw.startsWith('-');
  if (isNegative && !allowNegative) {
    throw new Error(`${fieldName} must be non-negative.`);
  }

  const unsigned = isNegative ? raw.slice(1) : raw;
  const [intPart = '0', fracPart = ''] = unsigned.split('.');
  const paddedFrac = fracPart.padEnd(2, '0').slice(0, 2);
  const paise = BigInt(intPart) * 100n + BigInt(paddedFrac);
  return isNegative && paise !== 0n ? -paise : paise;
}

/**
 * Converts exact integer paise (BigInt) back to a canonical 2-decimal INR string.
 */
export function paiseBigIntToInrString(paise: bigint): string {
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  const rupees = abs / 100n;
  const rem = abs % 100n;
  return `${negative ? '-' : ''}${rupees.toString()}.${rem.toString().padStart(2, '0')}`;
}

/**
 * Safely converts integer paise (BigInt) to JS number only when within safe integer bounds.
 */
export function paiseBigIntToInrNumber(paise: bigint): number {
  const maxSafe = BigInt(Number.MAX_SAFE_INTEGER);
  if (paise > maxSafe || paise < -maxSafe) {
    throw new Error('Monetary value exceeds safe JavaScript integer bounds; keep as string/BigInt.');
  }
  return Number(paise) / 100;
}

/**
 * Asserts that a list of integer-paise components sums exactly to the expected total.
 */
export function assertPaiseSumEquals(parts: readonly bigint[], expectedTotal: bigint, label = 'ledger'): void {
  const sum = parts.reduce((acc, item) => acc + item, 0n);
  if (sum !== expectedTotal) {
    throw new Error(
      `${label} imbalance: sum(${paiseBigIntToInrString(sum)}) !== expected(${paiseBigIntToInrString(expectedTotal)}).`,
    );
  }
}
