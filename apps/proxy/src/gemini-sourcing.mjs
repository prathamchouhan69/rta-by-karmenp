import { GoogleGenAI } from '@google/genai';
import {
  assessListingRisk,
  buildComparisonMatrix,
  formatEightSectionSourcingBrief,
  generateEnquiryMessage,
  generateMarketplaceLinks,
  optimizeBulkOrder,
  sanitizeExternalUrl,
} from './sourcing-engine.mjs';

const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

let cachedClient = null;
let cachedKey = '';

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) return null;
  if (cachedClient && cachedKey === apiKey) return cachedClient;
  cachedClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  cachedKey = apiKey;
  return cachedClient;
}

export function validateUploadedImage(imageBase64, mimeType) {
  if (!imageBase64) return { ok: true, value: null };
  if (typeof imageBase64 !== 'string' || typeof mimeType !== 'string') {
    return { ok: false, message: 'Invalid image payload format' };
  }
  const cleanMime = mimeType.toLowerCase().trim() === 'image/jpg' ? 'image/jpeg' : mimeType.toLowerCase().trim();
  if (!ALLOWED_IMAGE_MIME.has(cleanMime)) {
    return { ok: false, message: 'Supported product image formats are PNG, JPEG, and WEBP' };
  }
  const stripped = imageBase64.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '').replace(/\s+/g, '');
  const approxBytes = Math.floor((stripped.length * 3) / 4);
  if (approxBytes < 32 || approxBytes > MAX_IMAGE_BYTES) {
    return { ok: false, message: 'Product image must be under 5 MB' };
  }
  return { ok: true, value: { data: stripped, mimeType: cleanMime } };
}

function parseJsonBlock(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const fenced = text.match(/```json\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1] : text;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace <= firstBrace) return null;
  try {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  } catch {
    return null;
  }
}

function extractGroundingSources(response) {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set();
  const sources = [];
  for (const chunk of chunks) {
    const uri = sanitizeExternalUrl(chunk?.web?.uri);
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    sources.push({
      title: String(chunk?.web?.title || uri).slice(0, 180),
      url: uri,
    });
  }
  return sources;
}

function normalizeGroundedSupplier(raw = {}, groundingSources = [], index = 0) {
  const numericPrice = Number(raw.numericPrice);
  const hasNumeric = Number.isFinite(numericPrice) && numericPrice > 0;
  const validStatuses = new Set(['Confirmed', 'Estimated', 'Outdated', 'Not available']);
  const priceStatus = validStatuses.has(raw.priceStatus)
    ? raw.priceStatus
    : hasNumeric
      ? 'Estimated'
      : 'Not available';
  const rawUrl = sanitizeExternalUrl(raw.sourceUrl);
  const matchedChunk = groundingSources[index]?.url || null;
  const sourceUrl = rawUrl || matchedChunk;

  const country = String(raw.country || '').trim() || 'Not available';
  const isIndia = country.toLowerCase().includes('india') || Boolean(raw.isIndia);

  return {
    id: `sup-${index + 1}-${Date.now().toString(36)}`,
    productName: String(raw.productName || 'Not available').trim(),
    supplierName: String(raw.supplierName || 'Not available').trim(),
    marketplace: String(raw.marketplace || (isIndia ? 'IndiaMART / Web' : 'Global B2B')).trim(),
    city: String(raw.city || '').trim(),
    state: String(raw.state || '').trim(),
    country,
    isIndia,
    priceDisplay: String(raw.priceDisplay || (hasNumeric ? `₹${numericPrice.toLocaleString('en-IN')}` : 'Not available')).trim(),
    numericPrice: hasNumeric ? numericPrice : null,
    currency: String(raw.currency || (isIndia ? 'INR' : 'USD')).trim(),
    priceStatus,
    gstApplicable: String(raw.gstApplicable || (isIndia ? 'Verify GST on quote' : 'Import IGST / Customs')).trim(),
    moq: Number.isFinite(Number(raw.moq)) && Number(raw.moq) > 0 ? Number(raw.moq) : null,
    moqDisplay: String(raw.moqDisplay || (raw.moq ? String(raw.moq) : 'Not available')).trim(),
    deliveryTime: String(raw.deliveryTime || 'Not available').trim(),
    leadTimeDays: Number.isFinite(Number(raw.leadTimeDays)) && Number(raw.leadTimeDays) > 0 ? Number(raw.leadTimeDays) : null,
    freightEstimate: Number.isFinite(Number(raw.freightEstimate)) && Number(raw.freightEstimate) >= 0 ? Number(raw.freightEstimate) : null,
    freightDisplay: String(raw.freightDisplay || 'Not available').trim(),
    warrantyCert: String(raw.warrantyCert || 'Not available').trim(),
    rating: Number.isFinite(Number(raw.rating)) && Number(raw.rating) > 0 ? Math.min(5, Number(raw.rating)) : null,
    verified: Boolean(raw.verified),
    verificationStatus: raw.verified ? 'Verified' : String(raw.verificationStatus || 'Unverified'),
    contactPhone: typeof raw.contactPhone === 'string' ? raw.contactPhone.trim() : '',
    contactEmail: typeof raw.contactEmail === 'string' ? raw.contactEmail.trim() : '',
    specMatchScore: Number.isFinite(Number(raw.specMatchScore)) ? Math.min(100, Math.max(0, Number(raw.specMatchScore))) : 75,
    imageUrl: sanitizeExternalUrl(raw.imageUrl),
    sourceUrl,
  };
}

export async function runGroundedProductSearch(params = {}, memoryMatches = []) {
  const {
    productName = '',
    brand = '',
    model = '',
    specification = '',
    quantity = null,
    unit = 'units',
    budget = null,
    deliveryCity = 'Bhopal',
    deliveryDate = '',
    language = 'english',
    scope = 'both', // 'india' | 'global' | 'both'
    image = null, // { data, mimeType }
  } = params;

  const queryParts = [productName, brand, model, specification].map((v) => String(v || '').trim()).filter(Boolean);
  const queryString = queryParts.join(' ');
  const marketplaceLinks = generateMarketplaceLinks({
    query: queryString || 'industrial product',
    brand,
    model,
    deliveryCity,
  });

  const requirementText = [
    productName ? `Product: ${productName}` : 'Image-based product identification & search',
    brand ? `Brand: ${brand}` : null,
    model ? `Model: ${model}` : null,
    specification ? `Spec: ${specification}` : null,
    quantity ? `Qty: ${quantity} ${unit}` : null,
    budget ? `Budget: ₹${Number(budget).toLocaleString('en-IN')}` : null,
    deliveryCity ? `Delivery City: ${deliveryCity}` : null,
    deliveryDate ? `Required Date: ${deliveryDate}` : null,
  ].filter(Boolean).join(' · ');

  const draftMessage = generateEnquiryMessage({
    itemName: productName || 'Identified Product',
    brand,
    model,
    specification,
    quantity,
    unit,
    deliveryCity,
    deliveryDate,
    budget,
    language,
  });

  const client = getGeminiClient();
  if (!client) {
    const emptyComparison = buildComparisonMatrix([]);
    const brief = formatEightSectionSourcingBrief({
      requirement: requirementText,
      searchSummary: 'Live web grounding requires GEMINI_API_KEY on the server. Marketplace verification links and repeat-order memory are ready below; no synthetic prices or fake suppliers are shown.',
      listings: [],
      comparison: emptyComparison,
      recommended: memoryMatches.length
        ? `Past approved order found with ${memoryMatches[0].preferredSupplier} at ${memoryMatches[0].lastPriceFormatted}. Confirm current availability via verified marketplace links.`
        : 'Open the IndiaMART / Justdial / Google / Alibaba links below or configure GEMINI_API_KEY on the server for grounded live comparison.',
      draftMessage,
      missingOrRisks: [
        'Server live web-search API key (GEMINI_API_KEY) is not configured — live web prices could not be fetched.',
        'Per KARM policy, no placeholder prices, supplier contacts, or delivery commitments have been invented.',
      ],
      nextAction: 'Configure GEMINI_API_KEY in server environment for live grounded search, or open the marketplace links and create a draft enquiry.',
    });

    return {
      aiConfigured: false,
      identifiedProduct: null,
      suppliers: [],
      alternatives: [],
      groundingSources: [],
      marketplaceLinks,
      comparison: emptyComparison,
      bulkOptimization: optimizeBulkOrder([], quantity || 1),
      brief,
      memoryMatches,
      notice: 'GEMINI_API_KEY is not configured on this server. Showing verified marketplace search URLs and historical repeat-order memory without fabricating quotes.',
    };
  }

  const systemInstruction = [
    'You are Flux Sourcing Intelligence for Karm Enterprises (India).',
    'Search using Google Search across IndiaMART, Justdial / JD Mart, TradeIndia, ExportersIndia, Amazon Business India, manufacturer/distributor websites, and global B2B marketplaces (Alibaba, Made-in-China) when needed.',
    'Prioritize Indian suppliers first (local delivery, GST invoicing, faster support), then include global alternatives when specialized, imported, or significantly more cost-effective.',
    'STRICT NON-INVENTION RULE:',
    '- NEVER invent, guess, or fabricate any supplier name, price, phone number, email, certification, delivery date, or URL.',
    '- Every URL must come strictly from actual web pages surfaced in your Google Search tool results.',
    '- If a price is not explicitly found on a live page, set numericPrice to null, priceDisplay to "Not available", and priceStatus to "Not available".',
    '- Label priceStatus strictly as one of: "Confirmed", "Estimated", "Outdated", or "Not available".',
    '- Support English, Hindi, and Hinglish product requests.',
    'Return ONLY valid JSON inside a ```json ... ``` fence matching this schema:',
    '{',
    '  "identifiedProduct": { "name": "string", "category": "string", "likelyBrandOrModel": "string", "keySpecs": ["string"], "confidenceNote": "string" } | null,',
    '  "searchSummary": "concise summary of India and global search findings",',
    '  "recommendedReason": "why the top option is recommended or what must be verified first",',
    '  "missingOrRisks": ["string"],',
    '  "suppliers": [',
    '    {',
    '      "productName": "string",',
    '      "supplierName": "string",',
    '      "marketplace": "IndiaMART | Justdial | TradeIndia | Manufacturer | Alibaba | Google",',
    '      "city": "string",',
    '      "state": "string",',
    '      "country": "India | China | ...",',
    '      "isIndia": true,',
    '      "priceDisplay": "e.g. ₹54,500 / MT or Not available",',
    '      "numericPrice": 54500 or null,',
    '      "currency": "INR | USD",',
    '      "priceStatus": "Confirmed | Estimated | Outdated | Not available",',
    '      "gstApplicable": "Yes (18% GST) | Verify GST | Export | Not available",',
    '      "moq": 10 or null,',
    '      "moqDisplay": "10 MT or Not available",',
    '      "deliveryTime": "3-5 days or Not available",',
    '      "leadTimeDays": 4 or null,',
    '      "freightDisplay": "Extra at actuals or Not available",',
    '      "freightEstimate": 0 or null,',
    '      "warrantyCert": "BIS IS:1786 or Not available",',
    '      "rating": 4.4 or null,',
    '      "verified": true or false,',
    '      "contactPhone": "",',
    '      "contactEmail": "",',
    '      "specMatchScore": 88,',
    '      "sourceUrl": "https://..."',
    '    }',
    '  ],',
    '  "alternatives": [',
    '    { "name": "string", "reason": "string", "priceComparison": "string", "specNote": "string", "sourceUrl": "https://... or null" }',
    '  ]',
    '}',
  ].join('\n');

  const promptText = [
    `Find suppliers and current prices (${scope === 'india' ? 'India only' : scope === 'global' ? 'Global priority' : 'India priority + Global benchmark'}) for:`,
    requirementText,
    image ? 'An image of the product is attached. Identify the product accurately first, then search matching suppliers in India and globally.' : null,
  ].filter(Boolean).join('\n');

  const parts = [{ text: promptText }];
  if (image) {
    parts.push({
      inlineData: {
        data: image.data,
        mimeType: image.mimeType,
      },
    });
  }

  let response;
  try {
    response = await client.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [{ role: 'user', parts }],
      config: {
        systemInstruction,
        tools: [{ googleSearch: {} }],
        temperature: 0.2,
      },
    });
  } catch (error) {
    const emptyComparison = buildComparisonMatrix([]);
    const safeErr = String(error?.message || 'Live search request could not be completed').slice(0, 180);
    const brief = formatEightSectionSourcingBrief({
      requirement: requirementText,
      searchSummary: `Live Gemini web search could not be completed right now (${safeErr}). Marketplace verification links and repeat-order memory are ready below; no synthetic prices were created.`,
      listings: [],
      comparison: emptyComparison,
      recommended: memoryMatches.length
        ? `Historical repeat-order record found with ${memoryMatches[0].preferredSupplier} (${memoryMatches[0].lastPriceFormatted}). Verify current live quote using the marketplace links.`
        : 'Use the verified IndiaMART / Justdial / TradeIndia / Alibaba links below to verify current rates.',
      draftMessage,
      missingOrRisks: [
        `Live search unavailable: ${safeErr}`,
        'Per KARM accuracy rules, no fallback prices or suppliers were fabricated.',
      ],
      nextAction: 'Retry search once API connectivity is restored, or use the direct marketplace search links to request quotes.',
    });
    return {
      aiConfigured: true,
      identifiedProduct: null,
      suppliers: [],
      alternatives: [],
      groundingSources: [],
      marketplaceLinks,
      comparison: emptyComparison,
      bulkOptimization: optimizeBulkOrder([], quantity || 1),
      brief,
      memoryMatches,
      notice: `Live grounded search failed (${safeErr}). Showing verified marketplace URLs and repeat-order memory without fabricating prices.`,
    };
  }

  const groundingSources = extractGroundingSources(response);
  const parsed = parseJsonBlock(response.text || '');

  const rawSuppliers = Array.isArray(parsed?.suppliers) ? parsed.suppliers : [];
  const normalizedSuppliers = rawSuppliers
    .slice(0, 12)
    .map((item, idx) => normalizeGroundedSupplier(item, groundingSources, idx));

  const numericPrices = normalizedSuppliers
    .map((s) => s.numericPrice)
    .filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
  const medianPrice = numericPrices.length
    ? numericPrices[Math.floor(numericPrices.length / 2)]
    : null;

  const suppliersWithRisk = normalizedSuppliers.map((supplier) => ({
    ...supplier,
    risk: assessListingRisk(supplier, medianPrice),
  }));

  // Prioritize Indian suppliers first while keeping global alternatives visible
  suppliersWithRisk.sort((a, b) => {
    if (a.isIndia !== b.isIndia) return a.isIndia ? -1 : 1;
    if (a.verified !== b.verified) return a.verified ? -1 : 1;
    const pA = a.numericPrice ?? Number.MAX_SAFE_INTEGER;
    const pB = b.numericPrice ?? Number.MAX_SAFE_INTEGER;
    return pA - pB;
  });

  const comparison = buildComparisonMatrix(suppliersWithRisk);
  const bulkOptimization = optimizeBulkOrder(suppliersWithRisk, quantity || 1);

  const identifiedProduct = parsed?.identifiedProduct || null;
  const resolvedProductName = identifiedProduct?.name || productName || 'Identified Item';
  const finalDraftMessage = generateEnquiryMessage({
    itemName: resolvedProductName,
    brand: brand || identifiedProduct?.likelyBrandOrModel || '',
    model,
    specification: specification || (Array.isArray(identifiedProduct?.keySpecs) ? identifiedProduct.keySpecs.join(', ') : ''),
    quantity,
    unit,
    deliveryCity,
    deliveryDate,
    budget,
    language,
  });

  const searchSummary = parsed?.searchSummary ||
    `Searched IndiaMART, Justdial, B2B portals & Google${groundingSources.length ? ` (${groundingSources.length} verified web sources grounded)` : ''}.`;
  const missingOrRisks = Array.isArray(parsed?.missingOrRisks) && parsed.missingOrRisks.length
    ? parsed.missingOrRisks
    : ['Verify live unit price, GST %, freight to delivery city, and warranty terms directly with the supplier before issuing a PO.'];

  const brief = formatEightSectionSourcingBrief({
    requirement: requirementText,
    searchSummary,
    listings: suppliersWithRisk,
    comparison,
    recommended: parsed?.recommendedReason || (comparison.highlights.bestLocalSupplier
      ? `${comparison.highlights.bestLocalSupplier.supplierName} (India) balances verification status, local GST invoicing, and logistics.`
      : 'Confirm quotes from the shortlisted sources before placing an order.'),
    draftMessage: finalDraftMessage,
    missingOrRisks,
    nextAction: 'Select suppliers to create an Enquiry or batch RFQ, review and approve the enquiry message, then send.',
  });

  const alternatives = (Array.isArray(parsed?.alternatives) ? parsed.alternatives : []).slice(0, 5).map((alt) => ({
    name: String(alt.name || 'Alternative option'),
    reason: String(alt.reason || ''),
    priceComparison: String(alt.priceComparison || 'Not available'),
    specNote: String(alt.specNote || ''),
    sourceUrl: sanitizeExternalUrl(alt.sourceUrl),
  }));

  return {
    aiConfigured: true,
    identifiedProduct,
    suppliers: suppliersWithRisk,
    alternatives,
    groundingSources,
    marketplaceLinks,
    comparison,
    bulkOptimization,
    brief,
    memoryMatches,
  };
}
