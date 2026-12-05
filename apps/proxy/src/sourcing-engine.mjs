import { randomUUID } from 'node:crypto';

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
];

export const DOCUMENT_CATEGORIES = [
  'Quotation',
  'Invoice',
  'Product Image',
  'Specification',
  'Supplier Contact',
  'Purchase Order',
];

export const PRICE_STATUSES = ['Confirmed', 'Estimated', 'Outdated', 'Not available'];

export const DEFAULT_APPROVAL_THRESHOLD_INR = 100_000;

export function round2(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function sanitizeExternalUrl(raw) {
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

export function formatInrDisplay(amount) {
  if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) {
    return 'Not available';
  }
  return `₹${Number(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function calculateLandedCost(input = {}) {
  const unitPrice = Math.max(0, Number(input.itemPrice) || 0);
  const quantity = Math.max(1, Number(input.quantity) || 1);
  const gstPercent = Math.max(0, Math.min(100, Number(input.gstPercent) || 0));
  const freight = Math.max(0, Number(input.freight) || 0);
  const packing = Math.max(0, Number(input.packing) || 0);
  const insurance = Math.max(0, Number(input.insurance) || 0);
  const customsDuty = Math.max(0, Number(input.customsDuty) || 0);
  const discount = Math.max(0, Number(input.discount) || 0);

  const grossItemTotal = round2(unitPrice * quantity);
  const discountedBase = round2(Math.max(0, grossItemTotal - discount));
  const gstAmount = round2((discountedBase * gstPercent) / 100);
  const totalLandedCost = round2(discountedBase + gstAmount + freight + packing + insurance + customsDuty);
  const perUnitLandedCost = round2(totalLandedCost / quantity);

  return {
    unitPrice: round2(unitPrice),
    quantity,
    grossItemTotal,
    discount: round2(discount),
    taxableBase: discountedBase,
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

export function assessListingRisk(listing = {}, referenceMedianPrice = null) {
  const flags = [];
  const price = typeof listing.numericPrice === 'number' && Number.isFinite(listing.numericPrice) && listing.numericPrice > 0
    ? listing.numericPrice
    : null;

  if (price !== null && typeof referenceMedianPrice === 'number' && referenceMedianPrice > 0) {
    if (price < referenceMedianPrice * 0.45) {
      flags.push('Unrealistically low price (<45% of peer median) — verify authenticity before advance payment.');
    } else if (price < referenceMedianPrice * 0.65) {
      flags.push('Significantly below peer range — confirm exact grade, brand, and GST inclusion.');
    }
  }

  const hasContact = Boolean(
    (typeof listing.contactPhone === 'string' && listing.contactPhone.trim().length >= 6) ||
    (typeof listing.contactEmail === 'string' && listing.contactEmail.includes('@')) ||
    sanitizeExternalUrl(listing.sourceUrl),
  );
  if (!hasContact || (!listing.contactPhone && !listing.contactEmail)) {
    flags.push('Missing direct phone/email contact details — confirm GSTIN and official company address.');
  }

  if (listing.verified === false || String(listing.verificationStatus || '').toLowerCase() === 'unverified') {
    flags.push('Unverified supplier status — request GST certificate, PAN, and sample dispatch before PO.');
  }

  const rating = Number(listing.rating);
  if (Number.isFinite(rating) && rating > 0 && rating < 3.4) {
    flags.push(`Low supplier rating (${rating.toFixed(1)}/5) — review past buyer complaints.`);
  }

  if (!listing.city && !listing.country) {
    flags.push('Missing supplier city/country location.');
  }

  if (listing.priceStatus === 'Outdated') {
    flags.push('Listed price may be outdated — confirm current ex-works/FOR rate.');
  }

  const highCount = flags.filter((f) => f.includes('Unrealistically') || f.includes('Low supplier rating')).length;
  const riskLevel = highCount > 0 || flags.length >= 3 ? 'high' : flags.length >= 1 ? 'medium' : 'low';
  return { riskLevel, flags };
}

export function scoreSupplier(metrics = {}) {
  const weights = {
    priceCompetitiveness: 0.25,
    productQuality: 0.22,
    responseTime: 0.15,
    deliveryReliability: 0.18,
    complaintHistory: 0.1,
    repeatOrderExperience: 0.1,
  };
  let weightedSum = 0;
  let activeWeight = 0;
  const normalized = {};

  for (const [key, weight] of Object.entries(weights)) {
    const raw = Number(metrics[key]);
    if (Number.isFinite(raw) && raw >= 0) {
      const clamped = raw <= 10 ? raw * 10 : Math.min(100, raw);
      normalized[key] = round2(clamped);
      weightedSum += clamped * weight;
      activeWeight += weight;
    } else {
      normalized[key] = null;
    }
  }

  const overallScore = activeWeight > 0 ? round2(weightedSum / activeWeight) : null;
  const tier = overallScore === null
    ? 'Unrated'
    : overallScore >= 85
      ? 'Preferred'
      : overallScore >= 70
        ? 'Approved'
        : overallScore >= 50
          ? 'Watchlist'
          : 'High Risk';

  return { overallScore, tier, breakdown: normalized };
}

export function optimizeBulkOrder(options = [], targetQuantity = 1) {
  const qty = Math.max(1, Number(targetQuantity) || 1);
  const priced = (Array.isArray(options) ? options : [])
    .map((item) => {
      const basePrice = Number(item.numericPrice);
      if (!Number.isFinite(basePrice) || basePrice <= 0) return null;
      const moq = Math.max(1, Number(item.moq) || 1);
      const maxCap = Number(item.maxCapacity) > 0 ? Number(item.maxCapacity) : qty * 10;
      const freight = Math.max(0, Number(item.freightEstimate) || 0);
      const gstPercent = Number.isFinite(Number(item.gstPercent)) ? Number(item.gstPercent) : 18;
      const bulkTiers = Array.isArray(item.bulkTiers) ? item.bulkTiers : [];
      let effectiveUnitPrice = basePrice;
      for (const tier of bulkTiers) {
        if (qty >= Number(tier.minQty || 0) && Number(tier.unitPrice) > 0 && Number(tier.unitPrice) < effectiveUnitPrice) {
          effectiveUnitPrice = Number(tier.unitPrice);
        }
      }
      const orderQty = Math.max(qty, moq);
      const landed = calculateLandedCost({
        itemPrice: effectiveUnitPrice,
        quantity: orderQty,
        gstPercent,
        freight,
      });
      return {
        supplierId: item.id || item.supplierName,
        supplierName: item.supplierName || 'Unknown supplier',
        productName: item.productName || 'Requested item',
        effectiveUnitPrice: round2(effectiveUnitPrice),
        moq,
        maxCap,
        orderQty,
        gstPercent,
        freightEstimate: round2(freight),
        totalLandedCost: landed.totalLandedCost,
        perUnitLandedCost: landed.perUnitLandedCost,
        isIndia: Boolean(item.isIndia || String(item.country || '').toLowerCase().includes('india')),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.perUnitLandedCost - b.perUnitLandedCost);

  if (!priced.length) {
    return {
      available: false,
      targetQuantity: qty,
      reason: 'Confirmed or estimated numeric prices are not available yet to run a bulk split optimization.',
      allocations: [],
      totalCost: null,
      estimatedSavings: null,
    };
  }

  // Greedy capacity-aware allocation + comparison against single-supplier baseline
  let remaining = qty;
  const allocations = [];
  for (const candidate of priced) {
    if (remaining <= 0) break;
    if (remaining < candidate.moq && priced.length > 1 && candidate.moq > qty) continue;
    const take = Math.min(remaining, candidate.maxCap);
    const allocQty = Math.max(take, candidate.moq);
    const landed = calculateLandedCost({
      itemPrice: candidate.effectiveUnitPrice,
      quantity: allocQty,
      gstPercent: candidate.gstPercent,
      freight: candidate.freightEstimate,
    });
    allocations.push({
      supplierName: candidate.supplierName,
      allocatedQty: allocQty,
      unitPrice: candidate.effectiveUnitPrice,
      totalCost: landed.totalLandedCost,
      perUnitLandedCost: landed.perUnitLandedCost,
      note: allocQty > take ? `MOQ adjusted (${candidate.moq} min)` : 'Optimal allocation',
    });
    remaining = Math.max(0, remaining - take);
  }

  if (!allocations.length) {
    const first = priced[0];
    allocations.push({
      supplierName: first.supplierName,
      allocatedQty: Math.max(qty, first.moq),
      unitPrice: first.effectiveUnitPrice,
      totalCost: first.totalLandedCost,
      perUnitLandedCost: first.perUnitLandedCost,
      note: first.moq > qty ? `Minimum order quantity is ${first.moq}` : 'Single best supplier',
    });
  }

  const totalCost = round2(allocations.reduce((sum, a) => sum + a.totalCost, 0));
  const highestSingleCost = Math.max(...priced.map((p) => p.totalLandedCost));
  const estimatedSavings = round2(Math.max(0, highestSingleCost - totalCost));

  return {
    available: true,
    targetQuantity: qty,
    allocations,
    totalCost,
    highestSingleCost: round2(highestSingleCost),
    estimatedSavings,
    summary: allocations.length === 1
      ? `Single-source with ${allocations[0].supplierName} for ${allocations[0].allocatedQty} units yields lowest landed cost (${formatInrDisplay(totalCost)}).`
      : `Split order across ${allocations.length} suppliers reduces landed cost to ${formatInrDisplay(totalCost)} (est. savings ${formatInrDisplay(estimatedSavings)} vs highest quote).`,
  };
}

export function buildComparisonMatrix(listings = []) {
  const list = Array.isArray(listings) ? listings : [];
  const confirmed = list.filter((item) => item.priceStatus === 'Confirmed');
  const estimatedOrOutdated = list.filter((item) => item.priceStatus === 'Estimated' || item.priceStatus === 'Outdated');
  const unavailable = list.filter((item) => !item.priceStatus || item.priceStatus === 'Not available');

  const withPrice = list
    .filter((item) => typeof item.numericPrice === 'number' && Number.isFinite(item.numericPrice) && item.numericPrice > 0)
    .sort((a, b) => a.numericPrice - b.numericPrice);

  const indiaList = list.filter((item) => item.isIndia || String(item.country || '').toLowerCase() === 'india');

  const lowestPrice = withPrice[0] || null;
  const bestSpecMatch = [...list].sort((a, b) => (Number(b.specMatchScore) || 0) - (Number(a.specMatchScore) || 0))[0] || null;
  const fastestDelivery = [...list]
    .filter((item) => Number.isFinite(Number(item.leadTimeDays)) && Number(item.leadTimeDays) > 0)
    .sort((a, b) => Number(a.leadTimeDays) - Number(b.leadTimeDays))[0] || null;
  const bestLocalSupplier = [...indiaList].sort((a, b) => {
    const pA = typeof a.numericPrice === 'number' && Number.isFinite(a.numericPrice) && a.numericPrice > 0
      ? a.numericPrice
      : Number.MAX_SAFE_INTEGER;
    const pB = typeof b.numericPrice === 'number' && Number.isFinite(b.numericPrice) && b.numericPrice > 0
      ? b.numericPrice
      : Number.MAX_SAFE_INTEGER;
    if (a.verified !== b.verified) return a.verified ? -1 : 1;
    return pA - pB;
  })[0] || null;
  const bestBulkOrder = [...withPrice].sort((a, b) => {
    const moqA = Number(a.moq) || 1;
    const moqB = Number(b.moq) || 1;
    return a.numericPrice * (moqA > 10 ? 0.95 : 1) - b.numericPrice * (moqB > 10 ? 0.95 : 1);
  })[0] || null;
  const mostTrustedSupplier = [...list].sort((a, b) => {
    if (Boolean(a.verified) !== Boolean(b.verified)) return a.verified ? -1 : 1;
    return (Number(b.rating) || 0) - (Number(a.rating) || 0);
  })[0] || null;

  return {
    counts: {
      total: list.length,
      india: indiaList.length,
      global: list.length - indiaList.length,
      confirmed: confirmed.length,
      estimatedOrOutdated: estimatedOrOutdated.length,
      unavailable: unavailable.length,
    },
    highlights: {
      lowestPrice,
      bestSpecMatch,
      fastestDelivery,
      bestLocalSupplier,
      bestBulkOrder,
      mostTrustedSupplier,
    },
    groups: {
      confirmed,
      estimatedOrOutdated,
      unavailable,
    },
  };
}

export function generateMarketplaceLinks({ query = '', brand = '', model = '', deliveryCity = '' } = {}) {
  const terms = [query, brand, model].map((s) => String(s || '').trim()).filter(Boolean).join(' ').trim();
  if (!terms) return [];
  const encoded = encodeURIComponent(terms);
  const citySlug = deliveryCity ? encodeURIComponent(String(deliveryCity).trim()) : 'India';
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
      region: 'India + Manufacturer Direct',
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

export function generateEnquiryMessage(input = {}) {
  const itemName = String(input.itemName || 'Requested Industrial Item').trim();
  const brandModel = [input.brand, input.model].filter(Boolean).join(' / ');
  const specification = String(input.specification || 'Standard commercial grade (please confirm datasheet)').trim();
  const quantity = input.quantity ? `${input.quantity} ${input.unit || 'units'}` : 'To be confirmed based on MOQ';
  const deliveryCity = String(input.deliveryCity || 'Bhopal, Madhya Pradesh').trim();
  const deliveryDate = String(input.deliveryDate || 'Earliest possible').trim();
  const budget = input.budget ? formatInrDisplay(input.budget) : 'Competitive market rate requested';
  const supplierName = String(input.supplierName || 'Sales Team').trim();
  const buyerOrg = String(input.buyerOrg || 'Karm Enterprises').trim();
  const contactName = String(input.contactName || 'Procurement Desk').trim();
  const language = String(input.language || 'english').toLowerCase();

  if (language === 'hinglish' || language === 'hindi') {
    return [
      `Namaste ${supplierName},`,
      '',
      `Hum ${buyerOrg} ki taraf se niche diye gaye item ke liye quotation (RFQ) maang rahe hain:`,
      `- Item: ${itemName}${brandModel ? ` (${brandModel})` : ''}`,
      `- Specification: ${specification}`,
      `- Required Quantity: ${quantity}`,
      `- Delivery Location: ${deliveryCity}`,
      `- Expected Delivery Date: ${deliveryDate}`,
      `- Target Budget: ${budget}`,
      '',
      'Kripya quotation mein ye details zaroor share karein:',
      '1. Ex-works / FOR unit price aur GST %',
      '2. Minimum Order Quantity (MOQ)',
      '3. Freight / packing charges delivery city tak',
      '4. Warranty, test certificate aur sample availability',
      '5. Dispatch timeline aur payment terms',
      '',
      `Dhanyavaad,\n${contactName} — ${buyerOrg}`,
    ].join('\n');
  }

  return [
    `Subject: Purchase Enquiry / RFQ — ${itemName} (${quantity}) | ${buyerOrg}`,
    '',
    `Dear ${supplierName},`,
    '',
    `We are inviting your formal quotation from ${buyerOrg} for the following requirement:`,
    `• Item Name: ${itemName}${brandModel ? ` (${brandModel})` : ''}`,
    `• Specification: ${specification}`,
    `• Required Quantity: ${quantity}`,
    `• Delivery Location: ${deliveryCity}`,
    `• Expected Delivery Date: ${deliveryDate}`,
    `• Target Price / Budget: ${budget}`,
    '',
    'Kindly include the following details in your quotation:',
    '1. Unit rate (explicitly stating GST % & HSN code)',
    '2. Minimum Order Quantity (MOQ) and bulk tier pricing',
    '3. Estimated freight, packing, and transit insurance to the delivery city',
    '4. Warranty / certification / datasheet & sample availability',
    '5. Exact lead time and standard payment terms',
    '',
    `Regards,\n${contactName}\n${buyerOrg}`,
  ].join('\n');
}

export function generateRfqBundle({ enquiry = {}, suppliers = [], buyerOrg = 'Karm Enterprises' } = {}) {
  const rfqId = `RFQ-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${randomUUID().slice(0, 4).toUpperCase()}`;
  const messages = (Array.isArray(suppliers) ? suppliers : []).map((sup) => ({
    supplierId: sup.supplierId || sup.id || randomUUID(),
    supplierName: sup.supplierName || 'Supplier',
    contactEmail: sup.contactEmail || null,
    contactPhone: sup.contactPhone || null,
    city: sup.city || 'Not available',
    message: generateEnquiryMessage({
      itemName: enquiry.itemName,
      brand: enquiry.brand,
      model: enquiry.model,
      specification: enquiry.specification,
      quantity: enquiry.quantity,
      unit: enquiry.unit,
      deliveryCity: enquiry.deliveryCity,
      deliveryDate: enquiry.deliveryDate,
      budget: enquiry.budget,
      supplierName: sup.supplierName,
      buyerOrg,
      language: enquiry.language || 'english',
    }),
  }));
  return {
    rfqId,
    generatedAt: new Date().toISOString(),
    enquiryId: enquiry.enquiry_id || enquiry.id || null,
    supplierCount: messages.length,
    messages,
  };
}

export function requiresOwnerApproval(amountInr, thresholdInr = DEFAULT_APPROVAL_THRESHOLD_INR) {
  const numeric = Number(amountInr);
  const threshold = Number(thresholdInr) || DEFAULT_APPROVAL_THRESHOLD_INR;
  if (!Number.isFinite(numeric) || numeric <= 0) return false;
  return numeric >= threshold;
}

export function detectSourcingIntent(message = '') {
  const lower = String(message || '').toLowerCase();
  return /\b(new enquiry|need this item|find supplier|send enquiry|source|sourcing|rfq|supplier|indiamart|justdial|alibaba|chahiye|dhundo|bhav|rate batao|quotation|khareedna|procurement|landed cost|bulk order)\b/.test(lower);
}

export function parseSourcingPrompt(message = '') {
  const text = String(message || '').trim();
  const qtyMatch = text.match(/(\d+(?:\.\d+)?)\s*(mt|tons?|tonnes?|kg|bags?|pcs?|pieces?|units?|ltrs?|meters?|mtrs?|cum|nos?)\b/i);
  const cityMatch = text.match(/(?:in|to|at|for|deliver(?:y)?\s*(?:to|in|at)?|ke\s+liye)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
  const budgetMatch = text.match(/(?:budget|under|below|max|target)\s*(?:rs\.?|inr|₹)?\s*(\d[\d,]*(?:\.\d+)?)\s*(lakh|lac|cr|k)?/i);

  let budget = null;
  if (budgetMatch) {
    let val = Number(budgetMatch[1].replace(/,/g, ''));
    const suffix = (budgetMatch[2] || '').toLowerCase();
    if (suffix === 'k') val *= 1_000;
    else if (suffix === 'lakh' || suffix === 'lac') val *= 100_000;
    else if (suffix === 'cr') val *= 10_000_000;
    if (Number.isFinite(val) && val > 0) budget = round2(val);
  }

  let cleanedItem = text
    .replace(/^(new enquiry|need this item|find supplier|send enquiry|find|search|source|mujhe|humein)\s*[:,-]?\s*/i, '')
    .replace(/\b(chahiye|dhundo|batao|ke liye|please|karna hai)\b/gi, '')
    .trim();
  if (!cleanedItem || cleanedItem.length < 2) cleanedItem = text;

  const isHindiOrHinglish = /[\u0900-\u097F]|\b(chahiye|dhundo|batao|bhav|ke liye|kahan|sasta|karna)\b/i.test(text);

  return {
    itemName: cleanedItem.slice(0, 140),
    quantity: qtyMatch ? Number(qtyMatch[1]) : null,
    unit: qtyMatch ? qtyMatch[2] : 'units',
    deliveryCity: cityMatch ? cityMatch[1] : 'Bhopal',
    budget,
    language: isHindiOrHinglish ? 'hinglish' : 'english',
  };
}

export function formatEightSectionSourcingBrief({
  requirement,
  searchSummary,
  listings = [],
  comparison,
  recommended,
  draftMessage,
  missingOrRisks = [],
  nextAction,
}) {
  const sections = {
    requirementUnderstood: requirement,
    searchSummary,
    topSupplierOptions: listings.slice(0, 6).map((item) => ({
      supplierName: item.supplierName,
      cityStateCountry: [item.city, item.state, item.country].filter(Boolean).join(', ') || 'Not available',
      priceDisplay: item.priceDisplay || 'Not available',
      priceStatus: item.priceStatus || 'Not available',
      gstApplicable: item.gstApplicable || 'Not available',
      moq: item.moqDisplay || (item.moq ? String(item.moq) : 'Not available'),
      deliveryTime: item.deliveryTime || 'Not available',
      verificationStatus: item.verified ? 'Verified' : (item.verificationStatus || 'Unverified'),
      sourceUrl: sanitizeExternalUrl(item.sourceUrl),
    })),
    priceAndSpecComparison: comparison?.highlights || {},
    recommendedOptionAndReason: recommended || 'No single supplier can be recommended until live quotes are verified.',
    draftEnquiryMessage: draftMessage,
    missingInformationOrRisks: missingOrRisks,
    nextAction: nextAction || 'Review the supplier shortlist and approve the enquiry message before sending.',
  };

  const lines = [
    `1. Requirement understood\n${sections.requirementUnderstood}`,
    `2. Search summary\n${sections.searchSummary}`,
    `3. Top supplier options\n${sections.topSupplierOptions.length ? sections.topSupplierOptions.map((s, idx) => `${idx + 1}) ${s.supplierName} (${s.cityStateCountry}) — ${s.priceDisplay} [${s.priceStatus}] · MOQ: ${s.moq} · Delivery: ${s.deliveryTime} · GST: ${s.gstApplicable}${s.sourceUrl ? ` · Source: ${s.sourceUrl}` : ''}`).join('\n') : 'No live supplier listings retrieved yet — use the verified marketplace search links or configure server search.'}`,
    `4. Price and specification comparison\n• Lowest price: ${sections.priceAndSpecComparison.lowestPrice?.supplierName || 'Not available'}\n• Best local (India): ${sections.priceAndSpecComparison.bestLocalSupplier?.supplierName || 'Not available'}\n• Fastest delivery: ${sections.priceAndSpecComparison.fastestDelivery?.supplierName || 'Not available'}\n• Most trusted: ${sections.priceAndSpecComparison.mostTrustedSupplier?.supplierName || 'Not available'}`,
    `5. Recommended option and reason\n${sections.recommendedOptionAndReason}`,
    `6. Draft enquiry message\n${sections.draftEnquiryMessage}`,
    `7. Missing information or risks\n${sections.missingInformationOrRisks.length ? sections.missingInformationOrRisks.map((r) => `• ${r}`).join('\n') : '• Confirm final GST, freight, and lead time directly on supplier letterhead before PO.'}`,
    `8. Next action\n${sections.nextAction}`,
  ];

  return {
    sections,
    formattedText: lines.join('\n\n'),
  };
}
