export const DEFAULT_CONFIG = {
  approvalThresholdInr: 100000,
  defaultDeliveryCity: 'Bhopal',
};

export function recomputeMetrics(state, now) {
  const pendingSet = new Set(['New', 'Sent', 'Awaiting Reply', 'Quotation Received', 'Negotiating']);
  const scored = state.suppliers.filter((s) => typeof s.score?.overallScore === 'number');
  const todayCutoff = new Date(now().getTime() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const savings = state.enquiries.reduce((sum, e) => {
    const totals = e.quotations.map((q) => q.totalLandedCost).filter((n) => n > 0);
    if (totals.length >= 2) return sum + (Math.max(...totals) - Math.min(...totals));
    if (e.budget && e.bestQuotedPrice && e.budget > e.bestQuotedPrice) return sum + (e.budget - e.bestQuotedPrice);
    return sum;
  }, 0);
  return {
    pendingEnquiries: state.enquiries.filter((e) => pendingSet.has(e.status)).length,
    recentSearches: state.searches.length,
    bestPricesFound: state.enquiries.filter((e) => typeof e.bestQuotedPrice === 'number' && e.bestQuotedPrice > 0).length,
    quotationsReceived: state.enquiries.reduce((s, e) => s + e.quotations.length, 0),
    approvedPurchases: state.enquiries.filter((e) => e.status === 'Approved' || e.status === 'Ordered' || e.approvalStatus === 'approved').length,
    avgSupplierScore: scored.length ? Math.round((scored.reduce((s, x) => s + (x.score.overallScore ?? 0), 0) / scored.length) * 100) / 100 : null,
    totalEstimatedSavings: Math.round(savings * 100) / 100,
    followUpsDue: state.enquiries.filter((e) => !['Closed', 'Rejected', 'Ordered'].includes(e.status) && e.followUpDate && e.followUpDate <= todayCutoff).length,
  };
}

export function calculateLandedCost(input) {
  const unitPrice = Math.max(0, Number(input.itemPrice) || 0);
  const quantity = Math.max(1, Number(input.quantity) || 1);
  const gstPercent = Math.max(0, Math.min(100, Number(input.gstPercent) || 0));
  const freight = Math.max(0, Number(input.freight) || 0);
  const packing = Math.max(0, Number(input.packing) || 0);
  const insurance = Math.max(0, Number(input.insurance) || 0);
  const customsDuty = Math.max(0, Number(input.customsDuty) || 0);
  const discount = Math.max(0, Number(input.discount) || 0);

  const grossItemTotal = Math.round((unitPrice * quantity + Number.EPSILON) * 100) / 100;
  const taxableBase = Math.round((Math.max(0, grossItemTotal - discount) + Number.EPSILON) * 100) / 100;
  const gstAmount = Math.round(((taxableBase * gstPercent) / 100 + Number.EPSILON) * 100) / 100;
  const totalLandedCost = Math.round((taxableBase + gstAmount + freight + packing + insurance + customsDuty + Number.EPSILON) * 100) / 100;
  const perUnitLandedCost = Math.round((totalLandedCost / quantity + Number.EPSILON) * 100) / 100;

  return {
    unitPrice: Math.round((unitPrice + Number.EPSILON) * 100) / 100,
    quantity,
    grossItemTotal,
    discount: Math.round((discount + Number.EPSILON) * 100) / 100,
    taxableBase,
    gstPercent: Math.round((gstPercent + Number.EPSILON) * 100) / 100,
    gstAmount,
    freight: Math.round((freight + Number.EPSILON) * 100) / 100,
    packing: Math.round((packing + Number.EPSILON) * 100) / 100,
    insurance: Math.round((insurance + Number.EPSILON) * 100) / 100,
    customsDuty: Math.round((customsDuty + Number.EPSILON) * 100) / 100,
    totalLandedCost,
    perUnitLandedCost,
  };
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
  let weighted = 0;
  let weightSum = 0;
  const breakdown = {};
  Object.keys(weights).forEach((key) => {
    const raw = Number(metrics[key]);
    if (Number.isFinite(raw) && raw >= 0) {
      const clamped = raw <= 10 ? raw * 10 : Math.min(100, raw);
      breakdown[key] = Math.round((clamped + Number.EPSILON) * 100) / 100;
      weighted += clamped * weights[key];
      weightSum += weights[key];
    } else {
      breakdown[key] = null;
    }
  });
  const overallScore = weightSum > 0 ? Math.round((weighted / weightSum + Number.EPSILON) * 100) / 100 : null;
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

export function generateClientEnquiryMessage(input) {
  const itemName = String(input.itemName || 'Requested Item').trim();
  const brandModel = [input.brand, input.model].filter(Boolean).join(' / ');
  const specification = String(input.specification || 'Standard industrial grade').trim();
  const quantity = input.quantity ? `${input.quantity} ${input.unit || 'units'}` : 'To be confirmed per MOQ';
  const deliveryCity = String(input.deliveryCity || 'Bhopal').trim();
  const deliveryDate = String(input.deliveryDate || 'Earliest possible').trim();
  const budget = input.budget ? `₹${Number(input.budget).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Competitive market rate requested';
  const supplierName = String(input.supplierName || 'Sales Team').trim();

  if (input.language === 'hinglish' || input.language === 'hindi') {
    return [
      `Namaste ${supplierName},`,
      '',
      'Hum Karm Enterprises ki taraf se quotation (RFQ) maang rahe hain:',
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

export function generateMarketplaceLinks({ query = '', brand = '', model = '', deliveryCity = '' }) {
  const terms = [query, brand, model].map((v) => String(v || '').trim()).filter(Boolean).join(' ').trim();
  if (!terms) return [];
  const encoded = encodeURIComponent(terms);
  const citySlug = deliveryCity ? encodeURIComponent(deliveryCity.trim()) : 'India';
  return [
    { marketplace: 'IndiaMART', region: 'India (Priority)', url: `https://dir.indiamart.com/search.mp?ss=${encoded}${deliveryCity ? `&cq=${citySlug}` : ''}`, note: 'Indian manufacturers, wholesalers & GST suppliers' },
    { marketplace: 'Justdial / JD Mart', region: 'India (Local)', url: `https://www.justdial.com/${citySlug}/search?q=${encoded}`, note: 'Local distributors & fast city delivery' },
    { marketplace: 'TradeIndia', region: 'India B2B', url: `https://www.tradeindia.com/search.html?keyword=${encoded}`, note: 'Verified B2B suppliers across India' },
    { marketplace: 'ExportersIndia', region: 'India B2B', url: `https://www.exportersindia.com/search.php?term=${encoded}`, note: 'Indian wholesalers & exporters' },
    { marketplace: 'Amazon Business India', region: 'India GST', url: `https://www.amazon.in/s?k=${encoded}`, note: 'GST invoice commercial catalog' },
    { marketplace: 'Google Search', region: 'India + OEM Direct', url: `https://www.google.com/search?q=${encodeURIComponent(`${terms} supplier manufacturer price India ${deliveryCity}`.trim())}`, note: 'Direct OEM & authorized distributor search' },
    { marketplace: 'Alibaba', region: 'Global Import', url: `https://www.alibaba.com/trade/search?SearchText=${encoded}`, note: 'Global OEM / bulk import benchmark' },
    { marketplace: 'Made-in-China', region: 'Global Import', url: `https://www.made-in-china.com/productdirectory.do?word=${encoded}`, note: 'Industrial equipment & specialized imports' },
  ];
}
