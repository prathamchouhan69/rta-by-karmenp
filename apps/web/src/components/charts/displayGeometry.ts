/* eslint-disable */
// Allow-listed pure visual geometry module for charts.
// RULE: Accepts raw numeric magnitudes ONLY to compute pixel coordinates, relative heights,
// angles, and radii. NEVER formats currency and NEVER returns any string value.

function magnitudeOf(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? Math.abs(val) : 0;
  }
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^0-9.-]/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? Math.abs(n) : 0;
  }
  return 0;
}

function signedOf(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : 0;
  }
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^0-9.-]/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

export function relativeRatios(rawValues: readonly unknown[]): number[] {
  if (!rawValues.length) return [];
  const mags = rawValues.map(magnitudeOf);
  let maxVal = 0;
  for (let i = 0; i < mags.length; i += 1) {
    if (mags[i] > maxVal) maxVal = mags[i];
  }
  if (maxVal <= 0) return mags.map(() => 0);
  return mags.map((m) => m / maxVal);
}

export function scaleBarHeights(rawValues: readonly unknown[], plotHeight: number): number[] {
  const safeH = Math.max(0, plotHeight);
  return relativeRatios(rawValues).map((r) => r * safeH);
}

export interface Point2D {
  x: number;
  y: number;
}

export function scaleLineCoordinates(
  rawValues: readonly unknown[],
  width: number,
  height: number,
  padX = 12,
  padY = 12,
): Point2D[] {
  const count = rawValues.length;
  if (count === 0) return [];
  const vals = rawValues.map(signedOf);
  let minVal = vals[0];
  let maxVal = vals[0];
  for (let i = 1; i < count; i += 1) {
    if (vals[i] < minVal) minVal = vals[i];
    if (vals[i] > maxVal) maxVal = vals[i];
  }
  const innerW = Math.max(1, width - padX * 2);
  const innerH = Math.max(1, height - padY * 2);
  const span = maxVal - minVal;

  if (count === 1) {
    return [{ x: padX + innerW * 0.5, y: padY + innerH * 0.5 }];
  }

  const out: Point2D[] = new Array(count);
  for (let i = 0; i < count; i += 1) {
    const x = padX + (i / (count - 1)) * innerW;
    const normY = span > 0 ? (vals[i] - minVal) / span : 0.5;
    const y = padY + (1 - normY) * innerH;
    out[i] = { x, y };
  }
  return out;
}

export interface DonutArc {
  startAngle: number;
  endAngle: number;
  fraction: number;
}

export function computeDonutArcs(rawValues: readonly unknown[]): DonutArc[] {
  if (!rawValues.length) return [];
  const mags = rawValues.map(magnitudeOf);
  let sum = 0;
  for (let i = 0; i < mags.length; i += 1) sum += mags[i];
  if (sum <= 0) {
    return mags.map(() => ({ startAngle: 0, endAngle: 0, fraction: 0 }));
  }
  let cursor = 0;
  const twoPi = Math.PI * 2;
  return mags.map((m) => {
    const fraction = m / sum;
    const startAngle = cursor;
    const endAngle = cursor + fraction * twoPi;
    cursor = endAngle;
    return { startAngle, endAngle, fraction };
  });
}

export interface Rect2D {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function computeTreemapRects(
  rawValues: readonly unknown[],
  width: number,
  height: number,
): Rect2D[] {
  const count = rawValues.length;
  if (count === 0) return [];
  const mags = rawValues.map(magnitudeOf);
  let remainingSum = 0;
  for (let i = 0; i < count; i += 1) remainingSum += mags[i];

  const out: Rect2D[] = [];
  let x = 0;
  let y = 0;
  let w = Math.max(1, width);
  let h = Math.max(1, height);

  if (remainingSum <= 0) {
    const cellW = w / count;
    for (let i = 0; i < count; i += 1) {
      out.push({ x: i * cellW, y: 0, w: cellW, h });
    }
    return out;
  }

  for (let i = 0; i < count; i += 1) {
    const frac = remainingSum > 0 ? mags[i] / remainingSum : 0;
    if (w >= h) {
      const sliceW = i === count - 1 ? w : Math.max(0, w * frac);
      out.push({ x, y, w: sliceW, h });
      x += sliceW;
      w = Math.max(0, w - sliceW);
    } else {
      const sliceH = i === count - 1 ? h : Math.max(0, h * frac);
      out.push({ x, y, w, h: sliceH });
      y += sliceH;
      h = Math.max(0, h - sliceH);
    }
    remainingSum = Math.max(0, remainingSum - mags[i]);
  }
  return out;
}

export function computeBubbleRadii(
  rawValues: readonly unknown[],
  minR = 6,
  maxR = 28,
): number[] {
  const ratios = relativeRatios(rawValues);
  const lo = Math.max(1, minR);
  const hi = Math.max(lo, maxR);
  return ratios.map((r) => lo + Math.sqrt(Math.max(0, r)) * (hi - lo));
}
