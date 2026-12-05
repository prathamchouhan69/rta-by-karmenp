import type { Tone } from '../app/types';

export const ENQUIRY_STATUSES = [
  'New',
  'Sent',
  'Awaiting Reply',
  'Quotation Received',
  'Negotiating',
  'Approved',
  'Rejected',
  'Ordered',
  'Closed',
] as const;

export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export const DOCUMENT_CATEGORIES = [
  'Quotation',
  'Invoice',
  'Product Image',
  'Specification',
  'Supplier Contact',
  'Purchase Order',
] as const;

export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export type PriceStatus = 'Confirmed' | 'Estimated' | 'Outdated' | 'Not available';

export const DEFAULT_APPROVAL_THRESHOLD_INR = 100_000;

export interface MarketplaceLink {
  marketplace: string;
  region: string;
  url: string;
  note: string;
}

export interface SourcingSupplierListing {
  id: string;
  productName: string;
  supplierName: string;
  marketplace: string;
  city: string;
  state: string;
  country: string;
  isIndia: boolean;
  priceDisplay: string;
  numericPrice: number | null;
  currency: string;
  priceStatus: PriceStatus;
  gstApplicable: string;
  moq: number | null;
  moqDisplay: string;
  deliveryTime: string;
  leadTimeDays: number | null;
  freightDisplay: string;
  freightEstimate: number | null;
  warrantyCert: string;
  rating: number | null;
  verified: boolean;
  verificationStatus: string;
  contactPhone: string;
  contactEmail: string;
  specMatchScore: number;
  imageUrl: string | null;
  sourceUrl: string | null;
  risk?: {
    riskLevel: 'low' | 'medium' | 'high';
    flags: string[];
  };
}

export interface SourcingComparison {
  counts: {
    total: number;
    india: number;
    global: number;
    confirmed: number;
    estimatedOrOutdated: number;
    unavailable: number;
  };
  highlights: {
    lowestPrice: SourcingSupplierListing | null;
    bestSpecMatch: SourcingSupplierListing | null;
    fastestDelivery: SourcingSupplierListing | null;
    bestLocalSupplier: SourcingSupplierListing | null;
    bestBulkOrder: SourcingSupplierListing | null;
    mostTrustedSupplier: SourcingSupplierListing | null;
  };
  groups: {
    confirmed: SourcingSupplierListing[];
    estimatedOrOutdated: SourcingSupplierListing[];
    unavailable: SourcingSupplierListing[];
  };
}

export interface BulkOptimizationResult {
  available: boolean;
  targetQuantity: number;
  reason?: string;
  allocations: Array<{
    supplierName: string;
    allocatedQty: number;
    unitPrice: number;
    totalCost: number;
    perUnitLandedCost: number;
    note: string;
  }>;
  totalCost: number | null;
  highestSingleCost?: number | null;
  estimatedSavings: number | null;
  summary?: string;
}

export interface SourcingBrief {
  sections: {
    requirementUnderstood: string;
    searchSummary: string;
    topSupplierOptions: Array<{
      supplierName: string;
      cityStateCountry: string;
      priceDisplay: string;
      priceStatus: string;
      gstApplicable: string;
      moq: string;
      deliveryTime: string;
      verificationStatus: string;
      sourceUrl: string | null;
    }>;
    priceAndSpecComparison: SourcingComparison['highlights'];
    recommendedOptionAndReason: string;
    draftEnquiryMessage: string;
    missingInformationOrRisks: string[];
    nextAction: string;
  };
  formattedText: string;
}

export interface SourcingSearchResult {
  aiConfigured: boolean;
  identifiedProduct: {
    name: string;
    category?: string;
    likelyBrandOrModel?: string;
    keySpecs?: string[];
    confidenceNote?: string;
  } | null;
  suppliers: SourcingSupplierListing[];
  alternatives: Array<{
    name: string;
    reason: string;
    priceComparison: string;
    specNote: string;
    sourceUrl: string | null;
  }>;
  groundingSources: Array<{ title: string; url: string }>;
  marketplaceLinks: MarketplaceLink[];
  comparison: SourcingComparison;
  bulkOptimization: BulkOptimizationResult;
  brief: SourcingBrief;
  memoryMatches: RepeatOrderMemory[];
  notice?: string;
}

export interface SourcingQuotation {
  quoteId: string;
  supplierName: string;
  itemPrice: number;
  quantity: number;
  discount: number;
  gstPercent: number;
  freight: number;
  packing: number;
  insurance: number;
  customsDuty: number;
  totalLandedCost: number;
  perUnitLandedCost: number;
  deliveryTime: string;
  paymentTerms: string;
  warranty: string;
  priceStatus: 'Confirmed' | 'Estimated';
  recordedAt: string;
}

export interface SourcingCommunication {
  commId: string;
  channel: string;
  direction: 'outbound' | 'inbound' | 'internal';
  recipient: string;
  approvedBy: string;
  timestamp: string;
  summary: string;
}

export interface SourcingRfqBundle {
  rfqId: string;
  generatedAt: string;
  enquiryId: string | null;
  supplierCount: number;
  messages: Array<{
    supplierId: string;
    supplierName: string;
    contactEmail: string | null;
    contactPhone: string | null;
    city: string;
    message: string;
  }>;
}

export interface SourcingEnquiry {
  enquiry_id: string;
  enquiryNumber: string;
  date: string;
  requestedBy: string;
  itemName: string;
  brand?: string | undefined;
  model?: string | undefined;
  specification?: string | undefined;
  quantity: number;
  unit: string;
  budget: number | null;
  deliveryCity: string;
  deliveryDate?: string | undefined;
  status: EnquiryStatus;
  selectedSupplier: string | null;
  bestQuotedPrice: number | null;
  bestQuotedPriceFormatted: string;
  requiresApproval: boolean;
  approvalStatus: 'not_required' | 'pending_approval' | 'approved' | 'rejected';
  approvedBy?: string;
  approvedAt?: string;
  followUpDate?: string;
  notes?: string;
  dataOrigin?: string;
  shortlist: Array<{
    supplierId?: string;
    supplierName: string;
    city?: string;
    state?: string;
    country?: string;
    contactPhone?: string;
    contactEmail?: string;
    sourceUrl?: string | null;
    priceStatus?: string;
    numericPrice?: number | null;
  }>;
  quotations: SourcingQuotation[];
  communications: SourcingCommunication[];
  draftMessage: string;
  rfqs: SourcingRfqBundle[];
}

export interface SupplierScorecardMetrics {
  priceCompetitiveness?: number;
  productQuality?: number;
  responseTime?: number;
  deliveryReliability?: number;
  complaintHistory?: number;
  repeatOrderExperience?: number;
}

export interface SourcingSupplier {
  supplier_id: string;
  supplierName: string;
  city: string;
  state: string;
  country: string;
  isIndia: boolean;
  marketplace: string;
  verified: boolean;
  verificationStatus: string;
  gstin?: string;
  contactPhone?: string;
  contactEmail?: string;
  sourceUrl?: string | null;
  specialties?: string[];
  scorecard: SupplierScorecardMetrics;
  score: {
    overallScore: number | null;
    tier: string;
    breakdown: Record<string, number | null>;
  };
  dataOrigin?: string;
}

export interface SourcingAlert {
  alert_id: string;
  itemName: string;
  targetPriceInr: number | null;
  deliveryCity: string;
  active: boolean;
  status: 'watching' | 'triggered' | 'acknowledged' | 'paused';
  triggerReason: string;
  createdAt: string;
  lastCheckedAt: string;
  dataOrigin?: string;
}

export interface RepeatOrderMemory {
  memory_id: string;
  itemName: string;
  normalizedKey?: string | undefined;
  brand?: string | undefined;
  specification?: string | undefined;
  preferredSupplier: string;
  lastPriceInr: number | null;
  lastPriceFormatted: string;
  unit: string;
  deliveryCity: string;
  orderCount: number;
  lastOrderedAt: string;
  priceStatus?: string | undefined;
  dataOrigin?: string | undefined;
}

export interface SourcingDoc {
  doc_id: string;
  category: DocumentCategory;
  title: string;
  supplierName?: string | undefined;
  enquiryId?: string | undefined;
  referenceNumber?: string | undefined;
  fileUrl?: string | null | undefined;
  notes?: string | undefined;
  uploadedAt: string;
  dataOrigin?: string | undefined;
}

export interface SourcingSearchHistory {
  search_id: string;
  query: string;
  deliveryCity: string;
  scope: string;
  resultCount: number;
  searchedAt: string;
  imageSearch?: boolean;
  dataOrigin?: string;
}

export interface SourcingOverview {
  enquiries: SourcingEnquiry[];
  suppliers: SourcingSupplier[];
  alerts: SourcingAlert[];
  memory: RepeatOrderMemory[];
  docs: SourcingDoc[];
  searches: SourcingSearchHistory[];
  thresholdInr: number;
  aiConfigured: boolean;
  metrics: {
    pendingEnquiries: number;
    recentSearches: number;
    bestPricesFound: number;
    quotationsReceived: number;
    approvedPurchases: number;
    avgSupplierScore: number | null;
    totalEstimatedSavings: number;
    followUpsDue: number;
  };
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatInr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) {
    return 'Not available';
  }
  return `₹${Number(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function sanitizeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2000) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function calculateLandedCost(input: {
  itemPrice: number;
  quantity: number;
  discount?: number;
  gstPercent?: number;
  freight?: number;
  packing?: number;
  insurance?: number;
  customsDuty?: number;
}) {
  const unitPrice = Math.max(0, Number(input.itemPrice) || 0);
  const quantity = Math.max(1, Number(input.quantity) || 1);
  const gstPercent = Math.max(0, Math.min(100, Number(input.gstPercent) || 0));
  const freight = Math.max(0, Number(input.freight) || 0);
  const packing = Math.max(0, Number(input.packing) || 0);
  const insurance = Math.max(0, Number(input.insurance) || 0);
  const customsDuty = Math.max(0, Number(input.customsDuty) || 0);
  const discount = Math.max(0, Number(input.discount) || 0);

  const grossItemTotal = round2(unitPrice * quantity);
  const taxableBase = round2(Math.max(0, grossItemTotal - discount));
  const gstAmount = round2((taxableBase * gstPercent) / 100);
  const totalLandedCost = round2(taxableBase + gstAmount + freight + packing + insurance + customsDuty);
  const perUnitLandedCost = round2(totalLandedCost / quantity);

  return {
    unitPrice: round2(unitPrice),
    quantity,
    grossItemTotal,
    discount: round2(discount),
    taxableBase,
    gstPercent: round2(gstPercent),
    gstAmount,
    freight: round2(freight),
    packing: round2(packing),
    insurance: round2(insurance),
    customsDuty: round2(customsDuty),
    totalLandedCost,
    perUnitLandedCost,
  };
}

export function scoreSupplierClient(metrics: SupplierScorecardMetrics = {}) {
  const weights: Record<keyof SupplierScorecardMetrics, number> = {
    priceCompetitiveness: 0.25,
    productQuality: 0.22,
    responseTime: 0.15,
    deliveryReliability: 0.18,
    complaintHistory: 0.1,
    repeatOrderExperience: 0.1,
  };
  let weighted = 0;
  let weightSum = 0;
  const breakdown: Record<string, number | null> = {};
  (Object.keys(weights) as Array<keyof SupplierScorecardMetrics>).forEach((key) => {
    const raw = Number(metrics[key]);
    if (Number.isFinite(raw) && raw >= 0) {
      const clamped = raw <= 10 ? raw * 10 : Math.min(100, raw);
      breakdown[key] = round2(clamped);
      weighted += clamped * weights[key];
      weightSum += weights[key];
    } else {
      breakdown[key] = null;
    }
  });
  const overallScore = weightSum > 0 ? round2(weighted / weightSum) : null;
  const tier = overallScore === null
    ? 'Unrated'
    : overallScore >= 85
      ? 'Preferred'
      : overallScore >= 70
        ? 'Approved'
        : overallScore >= 50
          ? 'Watchlist'
          : 'High Risk';
  return { overallScore, tier, breakdown };
}

export function detectSourcingIntent(message: string): boolean {
  const lower = String(message || '').toLowerCase();
  return /\b(new enquiry|need this item|find supplier|send enquiry|source|sourcing|rfq|supplier|indiamart|justdial|alibaba|chahiye|dhundo|bhav|rate batao|quotation|khareedna|procurement|landed cost|bulk order)\b/.test(lower);
}

export function generateMarketplaceLinks({
  query = '',
  brand = '',
  model = '',
  deliveryCity = '',
}: {
  query?: string | undefined;
  brand?: string | undefined;
  model?: string | undefined;
  deliveryCity?: string | undefined;
}): MarketplaceLink[] {
  const terms = [query, brand, model].map((v) => String(v || '').trim()).filter(Boolean).join(' ').trim();
  if (!terms) return [];
  const encoded = encodeURIComponent(terms);
  const citySlug = deliveryCity ? encodeURIComponent(deliveryCity.trim()) : 'India';
  return [
    {
      marketplace: 'IndiaMART',
      region: 'India (Priority)',
      url: `https://dir.indiamart.com/search.mp?ss=${encoded}${deliveryCity ? `&cq=${citySlug}` : ''}`,
      note: 'Indian manufacturers, wholesalers & GST suppliers',
    },
    {
      marketplace: 'Justdial / JD Mart',
      region: 'India (Local)',
      url: `https://www.justdial.com/${citySlug}/search?q=${encoded}`,
      note: 'Local distributors & fast city delivery',
    },
    {
      marketplace: 'TradeIndia',
      region: 'India B2B',
      url: `https://www.tradeindia.com/search.html?keyword=${encoded}`,
      note: 'Verified B2B suppliers across India',
    },
    {
      marketplace: 'ExportersIndia',
      region: 'India B2B',
      url: `https://www.exportersindia.com/search.php?term=${encoded}`,
      note: 'Indian wholesalers & exporters',
    },
    {
      marketplace: 'Amazon Business India',
      region: 'India GST',
      url: `https://www.amazon.in/s?k=${encoded}`,
      note: 'GST invoice commercial catalog',
    },
    {
      marketplace: 'Google Search',
      region: 'India + OEM Direct',
      url: `https://www.google.com/search?q=${encodeURIComponent(`${terms} supplier manufacturer price India ${deliveryCity}`.trim())}`,
      note: 'Direct OEM & authorized distributor search',
    },
    {
      marketplace: 'Alibaba',
      region: 'Global Import',
      url: `https://www.alibaba.com/trade/search?SearchText=${encoded}`,
      note: 'Global OEM / bulk import benchmark',
    },
    {
      marketplace: 'Made-in-China',
      region: 'Global Import',
      url: `https://www.made-in-china.com/productdirectory.do?word=${encoded}`,
      note: 'Industrial equipment & specialized imports',
    },
  ];
}

export function generateClientEnquiryMessage(input: {
  itemName: string;
  brand?: string | undefined;
  model?: string | undefined;
  specification?: string | undefined;
  quantity?: number | null | undefined;
  unit?: string | undefined;
  deliveryCity?: string | undefined;
  deliveryDate?: string | undefined;
  budget?: number | null | undefined;
  supplierName?: string | undefined;
  language?: 'english' | 'hinglish' | 'hindi' | undefined;
}): string {
  const itemName = String(input.itemName || 'Requested Item').trim();
  const brandModel = [input.brand, input.model].filter(Boolean).join(' / ');
  const specification = String(input.specification || 'Standard industrial grade').trim();
  const quantity = input.quantity ? `${input.quantity} ${input.unit || 'units'}` : 'To be confirmed per MOQ';
  const deliveryCity = String(input.deliveryCity || 'Bhopal').trim();
  const deliveryDate = String(input.deliveryDate || 'Earliest possible').trim();
  const budget = input.budget ? formatInr(input.budget) : 'Competitive market rate requested';
  const supplierName = String(input.supplierName || 'Sales Team').trim();

  if (input.language === 'hinglish' || input.language === 'hindi') {
    return [
      `Namaste ${supplierName},`,
      '',
      `Hum Karm Enterprises ki taraf se quotation (RFQ) maang rahe hain:`,
      `- Item: ${itemName}${brandModel ? ` (${brandModel})` : ''}`,
      `- Specification: ${specification}`,
      `- Required Quantity: ${quantity}`,
      `- Delivery Location: ${deliveryCity}`,
      `- Expected Delivery Date: ${deliveryDate}`,
      `- Target Budget: ${budget}`,
      '',
      'Kripya rate, GST %, MOQ, freight/packing, warranty/sample availability aur payment terms share karein.',
      '',
      'Dhanyavaad,\nProcurement Desk — Karm Enterprises',
    ].join('\n');
  }

  return [
    `Subject: Purchase Enquiry / RFQ — ${itemName} (${quantity}) | Karm Enterprises`,
    '',
    `Dear ${supplierName},`,
    '',
    'Please share your formal quotation for the following requirement:',
    `• Item Name: ${itemName}${brandModel ? ` (${brandModel})` : ''}`,
    `• Specification: ${specification}`,
    `• Required Quantity: ${quantity}`,
    `• Delivery Location: ${deliveryCity}`,
    `• Expected Delivery Date: ${deliveryDate}`,
    `• Target Budget: ${budget}`,
    '',
    'Kindly include: 1) Unit price & GST %, 2) MOQ, 3) Freight/packing to delivery city, 4) Warranty/certification/sample availability, 5) Lead time & payment terms.',
    '',
    'Regards,\nProcurement Desk\nKarm Enterprises',
  ].join('\n');
}

export function buildWhatsAppUrl(phone: string | undefined, message: string): string | null {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (digits.length < 10) return `https://wa.me/?text=${encodeURIComponent(message)}`;
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function buildMailtoUrl(email: string | undefined, subject: string, body: string): string {
  const addr = String(email || '').trim();
  return `mailto:${encodeURIComponent(addr)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function enquiryStatusKey(status: string): string {
  return status.toLowerCase().replace(/\s+/g, '_');
}

export const ENQUIRY_STATUS_TONES: Record<EnquiryStatus, Tone> = {
  New: 'violet',
  Sent: 'cyan',
  'Awaiting Reply': 'amber',
  'Quotation Received': 'cyan',
  Negotiating: 'amber',
  Approved: 'cyan',
  Rejected: 'rose',
  Ordered: 'cyan',
  Closed: 'neutral',
};

export interface EnquiryDatabaseFilter {
  search?: string;
  status?: string;
  city?: string;
  minPrice?: string;
  maxPrice?: string;
  dateStart?: string;
  dateEnd?: string;
}

export function filterSourcingEnquiries(
  enquiries: SourcingEnquiry[],
  filters: EnquiryDatabaseFilter,
): SourcingEnquiry[] {
  const q = String(filters.search || '').trim().toLowerCase();
  const city = String(filters.city || '').trim().toLowerCase();
  const minP = filters.minPrice ? Number(filters.minPrice) : null;
  const maxP = filters.maxPrice ? Number(filters.maxPrice) : null;

  return enquiries.filter((row) => {
    if (filters.status && filters.status !== 'all' && row.status !== filters.status) return false;
    if (city && !String(row.deliveryCity || '').toLowerCase().includes(city)) return false;
    if (filters.dateStart && row.date < filters.dateStart) return false;
    if (filters.dateEnd && row.date > filters.dateEnd) return false;

    const price = row.bestQuotedPrice ?? row.budget ?? null;
    if (minP !== null && Number.isFinite(minP) && (price === null || price < minP)) return false;
    if (maxP !== null && Number.isFinite(maxP) && (price === null || price > maxP)) return false;

    if (!q) return true;
    const haystack = [
      row.enquiryNumber,
      row.enquiry_id,
      row.itemName,
      row.brand,
      row.model,
      row.specification,
      row.selectedSupplier,
      row.deliveryCity,
      row.status,
      row.requestedBy,
      row.notes,
      ...row.shortlist.map((s) => s.supplierName),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function isSupportedImageMime(mime: string): boolean {
  const clean = mime.toLowerCase().trim();
  return clean === 'image/png' || clean === 'image/jpeg' || clean === 'image/jpg' || clean === 'image/webp';
}

export async function compressImageFile(file: File): Promise<{
  imageBase64: string;
  imageMimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  previewUrl: string;
}> {
  if (!isSupportedImageMime(file.type)) {
    throw new Error('Please upload a PNG, JPEG, or WEBP product photo.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  if (typeof document === 'undefined') {
    const base64 = dataUrl.split(',')[1] || '';
    return { imageBase64: base64, imageMimeType: 'image/jpeg', previewUrl: dataUrl };
  }

  return await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((img.width || maxDim) * scale));
      canvas.height = Math.max(1, Math.round((img.height || maxDim) * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const rawB64 = dataUrl.split(',')[1] || '';
        resolve({ imageBase64: rawB64, imageMimeType: 'image/jpeg', previewUrl: dataUrl });
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const outUrl = canvas.toDataURL('image/jpeg', 0.84);
      const base64 = outUrl.split(',')[1] || '';
      resolve({
        imageBase64: base64,
        imageMimeType: 'image/jpeg',
        previewUrl: outUrl,
      });
    };
    img.onerror = () => reject(new Error('Selected file could not be decoded as an image.'));
    img.src = dataUrl;
  });
}

const DEMO_STORAGE_KEY = 'karm.flux.sourcing.demo.v1';

export function buildLocalDemoOverview(): SourcingOverview {
  const suppliers: SourcingSupplier[] = [
    {
      supplier_id: 'ss-demo-1',
      supplierName: 'Vindhya Steel & Rebar Distributors (Demo Practice)',
      city: 'Mandideep',
      state: 'Madhya Pradesh',
      country: 'India',
      isIndia: true,
      marketplace: 'IndiaMART Verified',
      verified: true,
      verificationStatus: 'Verified',
      gstin: '23AAACV1234K1Z2',
      contactPhone: '+91-98260-11223',
      contactEmail: 'sales@vindhyasteel-practice.example',
      sourceUrl: 'https://dir.indiamart.com/search.mp?ss=Fe500D+TMT+Steel+Bars',
      specialties: ['TMT Steel Bars', 'Structural Steel', 'Plates'],
      scorecard: {
        priceCompetitiveness: 88,
        productQuality: 91,
        responseTime: 86,
        deliveryReliability: 90,
        complaintHistory: 94,
        repeatOrderExperience: 92,
      },
      score: scoreSupplierClient({
        priceCompetitiveness: 88,
        productQuality: 91,
        responseTime: 86,
        deliveryReliability: 90,
        complaintHistory: 94,
        repeatOrderExperience: 92,
      }),
      dataOrigin: 'demo',
    },
    {
      supplier_id: 'ss-demo-2',
      supplierName: 'Malwa Infra Cement Depot (Demo Practice)',
      city: 'Indore',
      state: 'Madhya Pradesh',
      country: 'India',
      isIndia: true,
      marketplace: 'Justdial / JD Mart',
      verified: true,
      verificationStatus: 'Verified',
      gstin: '23AABCM9876B1Z9',
      contactPhone: '+91-98262-44556',
      contactEmail: 'dispatch@malwacement-practice.example',
      sourceUrl: 'https://www.justdial.com/Indore/search?q=OPC+53+Cement',
      specialties: ['OPC 53 Cement', 'PPC Cement', 'Fly Ash'],
      scorecard: {
        priceCompetitiveness: 84,
        productQuality: 89,
        responseTime: 82,
        deliveryReliability: 87,
        complaintHistory: 90,
        repeatOrderExperience: 88,
      },
      score: scoreSupplierClient({
        priceCompetitiveness: 84,
        productQuality: 89,
        responseTime: 82,
        deliveryReliability: 87,
        complaintHistory: 90,
        repeatOrderExperience: 88,
      }),
      dataOrigin: 'demo',
    },
  ];

  const enquiries: SourcingEnquiry[] = [
    {
      enquiry_id: 'ENQ-2026-0001',
      enquiryNumber: 'ENQ-2026-0001',
      date: '2026-10-12',
      requestedBy: 'Site Procurement (Bhopal)',
      itemName: 'TMT Steel 16mm Fe500D',
      brand: 'Jindal Panther / Equivalent',
      model: 'Fe500D-16mm',
      specification: 'IS 1786 Fe500D ductile bars, test certificate mandatory',
      quantity: 25,
      unit: 'MT',
      budget: 1450000,
      deliveryCity: 'Bhopal',
      deliveryDate: '2026-10-25',
      status: 'Quotation Received',
      selectedSupplier: 'Vindhya Steel & Rebar Distributors (Demo Practice)',
      bestQuotedPrice: 1673800,
      bestQuotedPriceFormatted: '₹16,73,800.00',
      requiresApproval: true,
      approvalStatus: 'pending_approval',
      followUpDate: '2026-10-20',
      notes: 'Demo practice enquiry: compare ex-works + Mandideep freight before Owner approval.',
      dataOrigin: 'demo',
      shortlist: [
        {
          supplierId: 'ss-demo-1',
          supplierName: 'Vindhya Steel & Rebar Distributors (Demo Practice)',
          city: 'Mandideep',
          state: 'Madhya Pradesh',
          country: 'India',
          contactPhone: '+91-98260-11223',
          contactEmail: 'sales@vindhyasteel-practice.example',
          sourceUrl: 'https://dir.indiamart.com/search.mp?ss=Fe500D+TMT+Steel+Bars',
          priceStatus: 'Estimated',
          numericPrice: 55200,
        },
      ],
      quotations: [
        {
          quoteId: 'qt-demo-101',
          supplierName: 'Vindhya Steel & Rebar Distributors (Demo Practice)',
          itemPrice: 55200,
          quantity: 25,
          discount: 0,
          gstPercent: 18,
          freight: 42000,
          packing: 0,
          insurance: 3400,
          customsDuty: 0,
          totalLandedCost: 1673800,
          perUnitLandedCost: 66952,
          deliveryTime: '3 days',
          paymentTerms: '50% advance, 50% on weighbridge',
          warranty: 'MTC IS 1786 included',
          priceStatus: 'Estimated',
          recordedAt: '2026-10-13T10:30:00.000Z',
        },
        {
          quoteId: 'qt-demo-102',
          supplierName: 'Raipur Rebar Rolling Mills (Demo Practice)',
          itemPrice: 54400,
          quantity: 25,
          discount: 0,
          gstPercent: 18,
          freight: 95000,
          packing: 5000,
          insurance: 4200,
          customsDuty: 0,
          totalLandedCost: 1709000,
          perUnitLandedCost: 68360,
          deliveryTime: '6 days',
          paymentTerms: '100% proforma',
          warranty: 'Mill test certificate',
          priceStatus: 'Estimated',
          recordedAt: '2026-10-13T14:15:00.000Z',
        },
      ],
      communications: [
        {
          commId: 'comm-demo-1',
          channel: 'Email',
          direction: 'outbound',
          recipient: 'sales@vindhyasteel-practice.example',
          approvedBy: 'Owner',
          timestamp: '2026-10-12T11:00:00.000Z',
          summary: 'Sent RFQ for 25 MT Fe500D 16mm TMT delivered Bhopal.',
        },
      ],
      draftMessage: generateClientEnquiryMessage({
        itemName: 'TMT Steel 16mm Fe500D',
        brand: 'Jindal Panther / Equivalent',
        specification: 'IS 1786 Fe500D',
        quantity: 25,
        unit: 'MT',
        deliveryCity: 'Bhopal',
        deliveryDate: '2026-10-25',
        budget: 1450000,
      }),
      rfqs: [],
    },
  ];

  const memory: RepeatOrderMemory[] = [
    {
      memory_id: 'mem-demo-1',
      itemName: 'TMT Steel 16mm Fe500D',
      brand: 'Jindal / SAIL',
      specification: 'IS 1786 Fe500D',
      preferredSupplier: 'Vindhya Steel & Rebar Distributors (Demo Practice)',
      lastPriceInr: 55200,
      lastPriceFormatted: '₹55,200.00',
      unit: 'MT',
      deliveryCity: 'Bhopal',
      orderCount: 4,
      lastOrderedAt: '2026-09-18',
      priceStatus: 'Confirmed',
      dataOrigin: 'demo',
    },
  ];

  const alerts: SourcingAlert[] = [
    {
      alert_id: 'alt-demo-1',
      itemName: 'TMT Steel 16mm Fe500D',
      targetPriceInr: 54000,
      deliveryCity: 'Bhopal',
      active: true,
      status: 'triggered',
      triggerReason: 'Demo price watch: confirm current FOR Bhopal mill quote.',
      createdAt: '2026-10-10T09:00:00.000Z',
      lastCheckedAt: '2026-10-14T08:00:00.000Z',
      dataOrigin: 'demo',
    },
  ];

  const docs: SourcingDoc[] = [
    {
      doc_id: 'sdoc-demo-1',
      category: 'Quotation',
      title: 'Demo Quotation — 25 MT 16mm Fe500D TMT',
      supplierName: 'Vindhya Steel & Rebar Distributors (Demo Practice)',
      enquiryId: 'ENQ-2026-0001',
      referenceNumber: 'QT-DEMO-101',
      fileUrl: 'https://dir.indiamart.com/search.mp?ss=Fe500D+TMT+Steel+Bars',
      notes: 'Demo sample quotation link.',
      uploadedAt: '2026-10-13T10:35:00.000Z',
      dataOrigin: 'demo',
    },
  ];

  return {
    enquiries,
    suppliers,
    alerts,
    memory,
    docs,
    searches: [
      {
        search_id: 'srch-demo-1',
        query: 'TMT Steel 16mm Fe500D',
        deliveryCity: 'Bhopal',
        scope: 'both',
        resultCount: 0,
        searchedAt: '2026-10-12T10:45:00.000Z',
        dataOrigin: 'demo',
      },
    ],
    thresholdInr: DEFAULT_APPROVAL_THRESHOLD_INR,
    aiConfigured: false,
    metrics: {
      pendingEnquiries: 1,
      recentSearches: 1,
      bestPricesFound: 1,
      quotationsReceived: 2,
      approvedPurchases: 0,
      avgSupplierScore: 88,
      totalEstimatedSavings: 35200,
      followUpsDue: 1,
    },
  };
}

export function loadLocalSourcingState(): SourcingOverview {
  if (typeof window === 'undefined') return buildLocalDemoOverview();
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return buildLocalDemoOverview();
    const parsed = JSON.parse(raw) as SourcingOverview;
    if (!Array.isArray(parsed.enquiries)) return buildLocalDemoOverview();
    return recomputeOverviewMetrics(parsed);
  } catch {
    return buildLocalDemoOverview();
  }
}

export function saveLocalSourcingState(overview: SourcingOverview): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(overview));
  } catch {
    /* ignore storage quota failures */
  }
}

export function recomputeOverviewMetrics(state: SourcingOverview): SourcingOverview {
  const pendingSet = new Set(['New', 'Sent', 'Awaiting Reply', 'Quotation Received', 'Negotiating']);
  const scored = state.suppliers.filter((s) => typeof s.score?.overallScore === 'number');
  const todayCutoff = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const savings = round2(state.enquiries.reduce((sum, e) => {
    const totals = e.quotations.map((q) => q.totalLandedCost).filter((n) => n > 0);
    if (totals.length >= 2) return sum + (Math.max(...totals) - Math.min(...totals));
    if (e.budget && e.bestQuotedPrice && e.budget > e.bestQuotedPrice) return sum + (e.budget - e.bestQuotedPrice);
    return sum;
  }, 0));
  return {
    ...state,
    metrics: {
      pendingEnquiries: state.enquiries.filter((e) => pendingSet.has(e.status)).length,
      recentSearches: state.searches.length,
      bestPricesFound: state.enquiries.filter((e) => typeof e.bestQuotedPrice === 'number' && e.bestQuotedPrice > 0).length,
      quotationsReceived: state.enquiries.reduce((s, e) => s + e.quotations.length, 0),
      approvedPurchases: state.enquiries.filter((e) => e.status === 'Approved' || e.status === 'Ordered' || e.approvalStatus === 'approved').length,
      avgSupplierScore: scored.length ? round2(scored.reduce((s, x) => s + (x.score.overallScore ?? 0), 0) / scored.length) : null,
      totalEstimatedSavings: savings,
      followUpsDue: state.enquiries.filter((e) => !['Closed', 'Rejected', 'Ordered'].includes(e.status) && e.followUpDate && e.followUpDate <= todayCutoff).length,
    },
  };
}

export function runLocalDemoSourcingSearch(
  params: {
    productName?: string;
    brand?: string;
    model?: string;
    specification?: string;
    quantity?: number | null;
    unit?: string;
    budget?: number | null;
    deliveryCity?: string;
    deliveryDate?: string;
    language?: 'english' | 'hinglish' | 'hindi';
    hasImage?: boolean;
  },
  memory: RepeatOrderMemory[],
): SourcingSearchResult {
  const query = [params.productName, params.brand, params.model].filter(Boolean).join(' ').trim() || 'Industrial Procurement Item';
  const links = generateMarketplaceLinks({
    query,
    brand: params.brand,
    model: params.model,
    deliveryCity: params.deliveryCity,
  });
  const tokens = query.toLowerCase().split(/\s+/).filter((t) => t.length >= 2);
  const memoryMatches = memory.filter((m) => {
    const h = `${m.itemName} ${m.brand ?? ''} ${m.preferredSupplier}`.toLowerCase();
    return h.includes(query.toLowerCase()) || tokens.some((t) => h.includes(t));
  });
  const draft = generateClientEnquiryMessage({
    itemName: params.productName || query,
    brand: params.brand,
    model: params.model,
    specification: params.specification,
    quantity: params.quantity,
    unit: params.unit,
    deliveryCity: params.deliveryCity,
    deliveryDate: params.deliveryDate,
    budget: params.budget,
    language: params.language,
  });

  const requirement = [
    `Item: ${params.productName || query}`,
    params.brand ? `Brand: ${params.brand}` : null,
    params.model ? `Model: ${params.model}` : null,
    params.quantity ? `Qty: ${params.quantity} ${params.unit || 'units'}` : null,
    params.deliveryCity ? `Delivery: ${params.deliveryCity}` : null,
    params.budget ? `Budget: ${formatInr(params.budget)}` : null,
    params.hasImage ? 'Product photo attached for visual match' : null,
  ].filter(Boolean).join(' · ');

  const searchSummary = 'Demo workspace active: live web grounding requires signing in with an Owner Setup Code on a server with GEMINI_API_KEY configured. Direct IndiaMART, Justdial, TradeIndia, ExportersIndia, Amazon Business India, Google & Alibaba links are ready below without fabricating prices.';
  const missingInformationOrRisks = [
    'Live web prices and image identification require connected server mode + GEMINI_API_KEY.',
    'Confirm unit price, GST %, MOQ, and FOR delivery freight directly before issuing any PO.',
  ];
  const recommended = memoryMatches.length
    ? `Repeat-order memory matched: previously ordered from ${memoryMatches[0].preferredSupplier} at ${memoryMatches[0].lastPriceFormatted}.`
    : 'Open IndiaMART or Justdial local search links to obtain live GST supplier quotations.';
  const nextAction = 'Create a draft enquiry, verify supplier quotes, and explicitly approve before sending.';

  const formattedText = [
    `1. Requirement understood\n${requirement}`,
    `2. Search summary\n${searchSummary}`,
    '3. Top supplier options\nNo live web prices fabricated in Demo mode — use the IndiaMART / Justdial / Global links below or create an enquiry.',
    '4. Price and specification comparison\n• Lowest price: Not available (verify live quote)\n• Best local (India): Check IndiaMART & Justdial links\n• Fastest delivery: Verify local city distributors',
    `5. Recommended option and reason\n${recommended}`,
    `6. Draft enquiry message\n${draft}`,
    `7. Missing information or risks\n${missingInformationOrRisks.map((r) => `• ${r}`).join('\n')}`,
    `8. Next action\n${nextAction}`,
  ].join('\n\n');

  return {
    aiConfigured: false,
    identifiedProduct: null,
    suppliers: [],
    alternatives: [],
    groundingSources: [],
    marketplaceLinks: links,
    comparison: {
      counts: { total: 0, india: 0, global: 0, confirmed: 0, estimatedOrOutdated: 0, unavailable: 0 },
      highlights: {
        lowestPrice: null,
        bestSpecMatch: null,
        fastestDelivery: null,
        bestLocalSupplier: null,
        bestBulkOrder: null,
        mostTrustedSupplier: null,
      },
      groups: { confirmed: [], estimatedOrOutdated: [], unavailable: [] },
    },
    bulkOptimization: {
      available: false,
      targetQuantity: params.quantity || 1,
      reason: 'Verify at least one confirmed/estimated unit price quote to optimize bulk splits.',
      allocations: [],
      totalCost: null,
      estimatedSavings: null,
    },
    brief: {
      sections: {
        requirementUnderstood: requirement,
        searchSummary,
        topSupplierOptions: [],
        priceAndSpecComparison: {
          lowestPrice: null,
          bestSpecMatch: null,
          fastestDelivery: null,
          bestLocalSupplier: null,
          bestBulkOrder: null,
          mostTrustedSupplier: null,
        },
        recommendedOptionAndReason: recommended,
        draftEnquiryMessage: draft,
        missingInformationOrRisks,
        nextAction,
      },
      formattedText,
    },
    memoryMatches,
    notice: 'Demo mode: Marketplace links, repeat memory, landed cost calculator & enquiry pipeline work locally. Sign in with Owner Setup Code for server-grounded Gemini search.',
  };
}
