// D5: Material Price Watch & Buy-Timing Advisor (last 5 verbatim vendor rates, no seasonality < 24 months).
// D6: Fleet, Trip & Diesel Agent (exact 100km / 4 / 6 / ₹90 = 41.67L & ₹3,750 benchmark, 10-trip median).
import { fuelTrip } from '../calc/fuel.js';
import { daysBetween, istDate } from '../util/time.js';

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function median(nums = []) {
  const sorted = nums.filter((n) => Number.isFinite(Number(n))).map(Number).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : r2((sorted[mid - 1] + sorted[mid]) / 2);
}

export function analysePriceWatch({ material = '', observations = [], monthsOfHistory = 0, upcomingDemandQty = null }) {
  const ordered = [...observations].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const last5 = ordered.slice(0, 5).map((o) => ({
    vendor: String(o.vendor || 'Unknown'),
    date: o.date || 'Unknown',
    rateVerbatim: String(o.rateVerbatim ?? o.rate ?? 'Missing'),
    rateNumeric: Number.isFinite(Number(o.rate)) ? Number(o.rate) : null,
    unit: o.unit || '',
    source: o.source || 'owner-recorded',
  }));
  const numericRates = last5.map((x) => x.rateNumeric).filter((n) => n != null);
  const med = median(numericRates);
  const latest = numericRates[0] ?? null;
  const seasonalityAllowed = Number(monthsOfHistory) >= 24;
  const pctVsMedian = latest != null && med ? r2(((latest - med) / med) * 100) : null;

  let timingAdvice = 'Insufficient price observations to advise buy timing.';
  let confidence = 'low';
  if (numericRates.length >= 3 && pctVsMedian != null) {
    confidence = numericRates.length >= 5 && seasonalityAllowed ? 'medium' : 'low';
    timingAdvice = pctVsMedian <= -3
      ? `Latest rate is ${Math.abs(pctVsMedian)}% below the 5-quote median — consider locking near-term need.`
      : pctVsMedian >= 5
        ? `Latest rate is ${pctVsMedian}% above the 5-quote median — compare extra vendors before bulk buying.`
        : 'Latest rate is close to the recent median; buy to match site schedule.';
  }

  return {
    ok: true,
    domain: 'D5_price_watch',
    material,
    last5VendorRates: last5,
    monthsOfHistory: Number(monthsOfHistory) || 0,
    seasonalityAllowed,
    seasonalityNote: seasonalityAllowed ? 'Sufficient history for seasonal checks.' : 'No seasonal claim allowed with less than 24 months of history.',
    estimate: true,
    medianRate: med,
    pctVsMedian,
    formula: '((latestRate - medianOfLast5Rates) / medianOfLast5Rates) x 100',
    upcomingDemandQty,
    confidence,
    timingAdvice,
  };
}

export function analyseFleetTrip({
  distanceKm,
  loadedKmpl,
  emptyKmpl,
  dieselPrice,
  loadMt = 1,
  actualLitres = null,
  freightPerMt = null,
  otherCosts = 0,
  last10TripLitres = [],
  documents = [],
  asOf = istDate(),
}) {
  const calc = fuelTrip({
    distanceKm,
    loadedKmpl,
    emptyKmpl,
    dieselPrice,
    loadMt,
    actualLitres,
    freightPerMt,
    otherCosts,
    returnMode: 'empty',
  });
  if (!calc.ok) return calc;

  const baseline10 = last10TripLitres.length >= 10 ? median(last10TripLitres.slice(-10)) : null;
  const variancePct = calc.variance?.pct ?? null;
  const neutralVarianceNote = variancePct == null
    ? null
    : Math.abs(variancePct) > 10
      ? `Fuel used differed by ${variancePct > 0 ? '+' : ''}${variancePct}% versus the benchmark. Check route diversion, idling, load weight, tyre pressure, or receipt entry before drawing conclusions.`
      : `Fuel used is within the 10% benchmark band (${variancePct > 0 ? '+' : ''}${variancePct}%).`;

  const expiringDocs = documents
    .map((d) => {
      const daysLeft = d.expiryDate ? daysBetween(asOf, d.expiryDate) : null;
      return {
        vehicle: d.vehicle || 'Unknown',
        docType: d.docType || 'Document',
        expiryDate: d.expiryDate || null,
        daysLeft,
        alert: daysLeft != null && daysLeft <= 30,
      };
    })
    .filter((d) => d.alert);

  return {
    ok: true,
    domain: 'D6_fleet_trips',
    estimate: true,
    benchmark: {
      litresPerTrip: calc.litresPerTrip,
      fuelCostInr: calc.fuelCost,
      fuelPlusOtherInr: calc.fuelPlusOther,
      leftAfterCostsInr: calc.leftAfterCosts ?? null,
      formula: calc.formulas,
    },
    baseline10TripMedianLitres: baseline10,
    baselineNote: baseline10 == null ? 'Fewer than 10 trips supplied; using formula benchmark only.' : 'Using median of last 10 trips as operational baseline.',
    variance: calc.variance || null,
    neutralVarianceNote,
    expiringDocuments30d: expiringDocs,
  };
}
