export type MobileDealStage = 'discovery' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';

export interface MobileDealInput {
  stage: MobileDealStage;
  valueInr: number;
  probability: number;
  momentum: 'accelerating' | 'steady' | 'stalling' | 'at_risk';
  riskFlag?: string;
}

export interface ForecastPoint {
  period: string;
  conservativeInr: number;
  baseInr: number;
  upsideInr: number;
}

export interface FunnelStageSummary {
  stageKey: MobileDealStage;
  stage: string;
  count: number;
  totalInr: number;
  weightedInr: number;
}

const STAGE_LABELS: Array<{ key: MobileDealStage; label: string }> = [
  { key: 'discovery', label: 'Discovery' },
  { key: 'qualified', label: 'Qualified' },
  { key: 'proposal', label: 'Proposal' },
  { key: 'negotiation', label: 'Negotiation' },
  { key: 'won', label: 'Won' },
];

export const STAGE_FLOW: MobileDealStage[] = ['discovery', 'qualified', 'proposal', 'negotiation', 'won'];

export function computeNextStage(current: MobileDealStage): { stage: MobileDealStage; probabilityBump: number } {
  if (current === 'lost') return { stage: 'discovery', probabilityBump: 20 };
  const idx = STAGE_FLOW.indexOf(current);
  if (idx < 0 || idx >= STAGE_FLOW.length - 1) return { stage: 'won', probabilityBump: 0 };
  const next = STAGE_FLOW[idx + 1];
  return { stage: next, probabilityBump: next === 'won' ? 100 : 20 };
}

export function computePipelineBi(
  deals: MobileDealInput[],
  monthlyActualInr: number,
  monthlyTargetInr: number,
  completedTasks: number,
  totalTasks: number,
) {
  const openDeals = deals.filter((d) => d.stage !== 'won' && d.stage !== 'lost');
  const weighted = Math.round(openDeals.reduce((sum, d) => sum + d.valueInr * (d.probability / 100), 0));
  const totalOpen = openDeals.reduce((sum, d) => sum + d.valueInr, 0);
  const won = deals.filter((d) => d.stage === 'won').reduce((sum, d) => sum + d.valueInr, 0);
  const baseRun = Math.max(400_000, monthlyActualInr);

  const forecast: ForecastPoint[] = [
    { period: 'M-2', conservativeInr: baseRun * 0.86, baseInr: baseRun * 0.86, upsideInr: baseRun * 0.86 },
    { period: 'M-1', conservativeInr: baseRun * 0.94, baseInr: baseRun * 0.94, upsideInr: baseRun * 0.94 },
    { period: 'Now', conservativeInr: baseRun, baseInr: baseRun, upsideInr: baseRun },
    {
      period: 'M+1',
      conservativeInr: baseRun * 0.92 + weighted * 0.12,
      baseInr: baseRun * 1.04 + weighted * 0.22,
      upsideInr: baseRun * 1.15 + weighted * 0.34,
    },
    {
      period: 'M+2',
      conservativeInr: baseRun * 0.96 + weighted * 0.16,
      baseInr: baseRun * 1.11 + weighted * 0.28,
      upsideInr: baseRun * 1.24 + weighted * 0.42,
    },
    {
      period: 'M+3',
      conservativeInr: baseRun * 1.01 + weighted * 0.18,
      baseInr: baseRun * 1.18 + weighted * 0.33,
      upsideInr: baseRun * 1.34 + weighted * 0.48,
    },
  ];

  const totals90d = {
    conservative: Math.round(forecast.slice(3).reduce((s, p) => s + p.conservativeInr, 0)),
    base: Math.round(forecast.slice(3).reduce((s, p) => s + p.baseInr, 0)),
    upside: Math.round(forecast.slice(3).reduce((s, p) => s + p.upsideInr, 0)),
  };

  const funnel: FunnelStageSummary[] = STAGE_LABELS.map(({ key, label }) => {
    const matched = deals.filter((d) => d.stage === key);
    return {
      stageKey: key,
      stage: label,
      count: matched.length,
      totalInr: matched.reduce((s, d) => s + d.valueInr, 0),
      weightedInr: Math.round(matched.reduce((s, d) => s + d.valueInr * (d.probability / 100), 0)),
    };
  });

  const attainmentPct = Math.min(100, Math.round((monthlyActualInr / Math.max(1, monthlyTargetInr)) * 100));
  const taskPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return { weighted, totalOpen, won, forecast, totals90d, funnel, attainmentPct, taskPct };
}

const GST_STATE_CODES: Record<string, string> = {
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '19': 'West Bengal',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '33': 'Tamil Nadu',
  '36': 'Telangana',
};

export interface GstinCheckResult {
  validFormat: boolean;
  gstin: string;
  stateCode: string;
  stateName: string;
  pan: string;
  entityCode: string;
  message: string;
}

export function validateGstinLocal(raw: string): GstinCheckResult {
  const gstin = raw.trim().toUpperCase().replace(/\s+/g, '');
  const re = /^([0-9]{2})([A-Z]{5}[0-9]{4}[A-Z]{1})([1-9A-Z]{1})Z([0-9A-Z]{1})$/;
  const match = re.exec(gstin);
  if (!match) {
    return {
      validFormat: false,
      gstin,
      stateCode: gstin.slice(0, 2) || '--',
      stateName: 'Unknown',
      pan: '',
      entityCode: '',
      message: 'Invalid GSTIN format. Expected 15 characters (e.g. 23AABCK1234F1Z5).',
    };
  }
  const stateCode = match[1];
  const stateName = GST_STATE_CODES[stateCode] ?? `State ${stateCode}`;
  return {
    validFormat: true,
    gstin,
    stateCode,
    stateName,
    pan: match[2],
    entityCode: match[3],
    message: `Valid GSTIN structure · Registered in ${stateName} (${stateCode}). Connect to Flux for live taxpayer status.`,
  };
}

export interface FuelEstimateInput {
  distanceKm: number;
  mileageKmPerL: number;
  dieselPriceInr: number;
  tollInr: number;
  driverInr: number;
  freightRevenueInr: number;
}

export interface FuelEstimateResult {
  litresNeeded: number;
  fuelCostInr: number;
  totalTripCostInr: number;
  netMarginInr: number;
  marginPct: number;
  costPerKmInr: number;
}

function roundHalfAwayFromZero(val: number, decimals = 0): number {
  if (!Number.isFinite(val) || val === 0) return 0;
  const factor = 10 ** decimals;
  const scaled = Math.abs(val) * factor;
  // Tiny epsilon strictly scaled to magnitude to eliminate decimal*10^d noise like 33.3*95 = 3163.4999999999995
  const eps = Math.max(1e-12, scaled * 1e-12);
  const rounded = Math.floor(scaled + 0.5 + eps) / factor;
  return val < 0 ? -rounded : rounded;
}

export function calculateFuelTripEstimate(input: FuelEstimateInput): FuelEstimateResult {
  const distance = Math.max(0, Number.isFinite(input.distanceKm) ? input.distanceKm : 0);
  const mileage = Math.max(0.5, Number.isFinite(input.mileageKmPerL) ? input.mileageKmPerL : 4);
  const price = Math.max(0, Number.isFinite(input.dieselPriceInr) ? input.dieselPriceInr : 0);
  const toll = Math.max(0, Number.isFinite(input.tollInr) ? input.tollInr : 0);
  const driver = Math.max(0, Number.isFinite(input.driverInr) ? input.driverInr : 0);
  const revenue = Math.max(0, Number.isFinite(input.freightRevenueInr) ? input.freightRevenueInr : 0);

  // Use exact unrounded litres for monetary calculation; round litres only for display
  const rawLitres = distance / mileage;
  const litresNeeded = roundHalfAwayFromZero(rawLitres, 1);
  const fuelCostInr = roundHalfAwayFromZero(rawLitres * price, 0);
  const totalTripCostInr = roundHalfAwayFromZero(fuelCostInr + toll + driver, 0);
  const netMarginInr = roundHalfAwayFromZero(revenue - totalTripCostInr, 0);
  const marginPct = revenue > 0 ? roundHalfAwayFromZero((netMarginInr / revenue) * 100, 1) : 0;
  const costPerKmInr = distance > 0 ? roundHalfAwayFromZero(totalTripCostInr / distance, 1) : 0;

  return { litresNeeded, fuelCostInr, totalTripCostInr, netMarginInr, marginPct, costPerKmInr };
}

function isLocalOrPrivateHost(hostPort: string): boolean {
  const host = (hostPort.split('/')[0] ?? '').split(':')[0]?.toLowerCase() ?? '';
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  const m172 = /^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(host);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export function sanitizeApiBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return 'http://localhost:3000';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return isLocalOrPrivateHost(trimmed) ? `http://${trimmed}` : `https://${trimmed}`;
}

export function isValidPinCode(pin: string): boolean {
  return /^\d{4}$/.test(pin.trim());
}

// Pure-TypeScript SHA-256 (FIPS 180-4) so stretched PIN hashing works in both Expo Go & Node tests.
const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function sha256Hex(message: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < message.length; i += 1) {
    let code = message.charCodeAt(i);
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < message.length) {
      i += 1;
      const next = message.charCodeAt(i);
      code = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }

  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  for (let i = 3; i >= 0; i -= 1) bytes.push((highBits >>> (i * 8)) & 0xff);
  for (let i = 3; i >= 0; i -= 1) bytes.push((lowBits >>> (i * 8)) & 0xff);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Array<number>(64).fill(0);

  for (let offset = 0; offset < bytes.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      const idx = offset + i * 4;
      w[i] =
        ((bytes[idx]! << 24) | (bytes[idx + 1]! << 16) | (bytes[idx + 2]! << 8) | bytes[idx + 3]!) >>> 0;
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i]! + w[i]!) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, '0')).join('');
}

const PIN_STRETCH_ROUNDS = 4096;

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function legacyHashPinLocal(pin: string): string {
  let h = 2166136261;
  const salted = `rta-karm-pin-v1:${pin.trim()}`;
  for (let i = 0; i < salted.length; i += 1) {
    h ^= salted.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `p_${(h >>> 0).toString(16)}`;
}

export function generatePinSalt(): string {
  const bytes = new Uint8Array(16);
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new Error('Cryptographically secure RNG (crypto.getRandomValues) is required to generate a PIN salt.');
  }
  cryptoObj.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function hashPinLocal(pin: string, salt = 'rta-karm-default-salt-v2'): string {
  const cleanSalt = salt.trim() || 'rta-karm-default-salt-v2';
  let digest = `${cleanSalt}:${pin.trim()}`;
  for (let i = 0; i < PIN_STRETCH_ROUNDS; i += 1) {
    digest = sha256Hex(`${digest}:${cleanSalt}:${i}`);
  }
  return `s256_v2$${cleanSalt}$${digest}`;
}

export function verifyPinLocal(pin: string, storedHash: string): boolean {
  if (!storedHash) return false;
  if (storedHash.startsWith('s256_v2$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3 || !parts[1] || !parts[2]) return false;
    const candidate = hashPinLocal(pin, parts[1]);
    return constantTimeEqual(candidate, storedHash);
  }
  // Backwards compatibility for legacy p_... PIN hashes already stored on device
  return constantTimeEqual(legacyHashPinLocal(pin), storedHash);
}
