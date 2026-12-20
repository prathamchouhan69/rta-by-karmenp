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

export function calculateFuelTripEstimate(input: FuelEstimateInput): FuelEstimateResult {
  const distance = Math.max(0, Number.isFinite(input.distanceKm) ? input.distanceKm : 0);
  const mileage = Math.max(0.5, Number.isFinite(input.mileageKmPerL) ? input.mileageKmPerL : 4);
  const price = Math.max(0, Number.isFinite(input.dieselPriceInr) ? input.dieselPriceInr : 0);
  const toll = Math.max(0, Number.isFinite(input.tollInr) ? input.tollInr : 0);
  const driver = Math.max(0, Number.isFinite(input.driverInr) ? input.driverInr : 0);
  const revenue = Math.max(0, Number.isFinite(input.freightRevenueInr) ? input.freightRevenueInr : 0);

  const litresNeeded = Math.round((distance / mileage) * 10) / 10;
  const fuelCostInr = Math.round(litresNeeded * price);
  const totalTripCostInr = Math.round(fuelCostInr + toll + driver);
  const netMarginInr = Math.round(revenue - totalTripCostInr);
  const marginPct = revenue > 0 ? Math.round((netMarginInr / revenue) * 1000) / 10 : 0;
  const costPerKmInr = distance > 0 ? Math.round((totalTripCostInr / distance) * 10) / 10 : 0;

  return { litresNeeded, fuelCostInr, totalTripCostInr, netMarginInr, marginPct, costPerKmInr };
}

export function sanitizeApiBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return 'http://localhost:3000';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

export function isValidPinCode(pin: string): boolean {
  return /^\d{4}$/.test(pin.trim());
}

export function hashPinLocal(pin: string): string {
  // Lightweight salted local PIN digest (non-cryptographic fallback strictly for Expo Go privacy lock screen)
  let h = 2166136261;
  const salted = `rta-karm-pin-v1:${pin.trim()}`;
  for (let i = 0; i < salted.length; i += 1) {
    h ^= salted.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `p_${(h >>> 0).toString(16)}`;
}
