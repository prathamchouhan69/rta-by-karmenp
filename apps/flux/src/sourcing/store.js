import { newId } from '../util/ids.js';
import { istDate } from '../util/time.js';

const DEFAULT_CONFIG = {
  approvalThresholdInr: 100000,
  defaultDeliveryCity: 'Bhopal',
};

function makeId(prefix) {
  return newId(prefix);
}

export function createSourcingModule(f) {
  const { store, audit, users, now } = f;

  function recomputeMetrics(state) {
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
      avgSupplierScore: scored.length ? Math.round(scored.reduce((s, x) => s + (x.score.overallScore ?? 0), 0) / scored.length * 100) / 100 : null,
      totalEstimatedSavings: Math.round(savings * 100) / 100,
      followUpsDue: state.enquiries.filter((e) => !['Closed', 'Rejected', 'Ordered'].includes(e.status) && e.followUpDate && e.followUpDate <= todayCutoff).length,
    };
  }

  function buildOverview(enquiries, suppliers, alerts, memory, docs, searches, config) {
    return {
      enquiries,
      suppliers,
      alerts,
      memory,
      docs,
      searches,
      thresholdInr: config.approvalThresholdInr,
      aiConfigured: false,
      metrics: recomputeMetrics({ enquiries, suppliers, alerts, memory, docs, searches, config }),
    };
  }

  const enquiries = store.collection('sourcing_enquiries');
  const suppliers = store.collection('sourcing_suppliers');
  const alerts = store.collection('sourcing_alerts');
  const memory = store.collection('sourcing_memory');
  const docs = store.collection('sourcing_docs');
  const searches = store.collection('sourcing_searches');
  const configStore = store.collection('sourcing_config');

  let configCache = null;

  function getConfig() {
    if (configCache) return configCache;
    const stored = configStore.get('config');
    configCache = stored ? { ...DEFAULT_CONFIG, ...stored } : { ...DEFAULT_CONFIG };
    return configCache;
  }

  function setConfig(newConfig, actorId, reason) {
    configCache = { ...getConfig(), ...newConfig };
    configStore.put('config', configCache);
    audit.append({ actor: actorId, action: 'sourcing.config.updated', data: { config: configCache, reason } });
  }

  function generateEnquiryNumber() {
    const date = new Date();
    const year = date.getFullYear().toString().slice(-2);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const existing = enquiries.all().filter((e) => e.enquiryNumber?.startsWith(`ENQ-${year}${month}`)).length;
    return `ENQ-${year}${month}${String(existing + 1).padStart(4, '0')}`;
  }

  function generateAlertId() {
    return makeId('alt');
  }

  function generateSearchId() {
    return makeId('srch');
  }

  function generateDocId() {
    return makeId('sdoc');
  }

  function generateSupplierId() {
    return makeId('ss');
  }

  function generateQuoteId() {
    return makeId('qt');
  }

  function generateCommId() {
    return makeId('comm');
  }

  function generateRfqId() {
    return makeId('rfq');
  }

  function generateMemoryId() {
    return makeId('mem');
  }

  function calculateLandedCost(input) {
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

  function scoreSupplier(metrics = {}) {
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

  function generateClientEnquiryMessage(input) {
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

  function generateMarketplaceLinks({ query = '', brand = '', model = '', deliveryCity = '' }) {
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

  function createEnquiry(data, actorId, reason) {
    const enquiry = {
      enquiry_id: makeId('enq'),
      enquiryNumber: generateEnquiryNumber(),
      date: istDate(now()),
      requestedBy: data.requestedBy || users.get(actorId)?.name || 'Unknown',
      itemName: data.itemName,
      brand: data.brand,
      model: data.model,
      specification: data.specification,
      quantity: Number(data.quantity) || 1,
      unit: data.unit || 'units',
      budget: data.budget ? Number(data.budget) : null,
      deliveryCity: data.deliveryCity || getConfig().defaultDeliveryCity,
      deliveryDate: data.deliveryDate,
      status: 'New',
      selectedSupplier: null,
      bestQuotedPrice: null,
      bestQuotedPriceFormatted: 'Not available',
      requiresApproval: (data.budget && Number(data.budget) >= getConfig().approvalThresholdInr) || false,
      approvalStatus: 'not_required',
      approvedBy: undefined,
      approvedAt: undefined,
      followUpDate: data.followUpDate,
      notes: data.notes,
      dataOrigin: 'user',
      shortlist: data.shortlist || [],
      quotations: [],
      communications: [],
      draftMessage: data.draftMessage || generateClientEnquiryMessage({ ...data, language: data.language }),
      rfqs: [],
    };
    enquiries.put(enquiry.enquiry_id, enquiry);
    audit.append({ actor: actorId, action: 'sourcing.enquiry.created', data: { enquiryId: enquiry.enquiry_id, enquiryNumber: enquiry.enquiryNumber, reason } });
    return enquiry;
  }

  function updateEnquiryStatus(enquiryId, patch, actorId, reason) {
    const existing = enquiries.get(enquiryId);
    if (!existing) return null;
    const updated = { ...existing, ...patch };
    if (patch.bestQuotedPrice !== undefined) {
      updated.bestQuotedPriceFormatted = patch.bestQuotedPrice ? `₹${Number(patch.bestQuotedPrice).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Not available';
    }
    enquiries.put(enquiryId, updated);
    audit.append({ actor: actorId, action: 'sourcing.enquiry.updated', data: { enquiryId, patch, reason } });
    return updated;
  }

  function addQuotation(enquiryId, data, actorId, reason) {
    const existing = enquiries.get(enquiryId);
    if (!existing) return null;
    const landed = calculateLandedCost({
      itemPrice: data.itemPrice,
      quantity: data.quantity || existing.quantity,
      discount: data.discount,
      gstPercent: data.gstPercent,
      freight: data.freight,
      packing: data.packing,
      insurance: data.insurance,
      customsDuty: data.customsDuty,
    });
    const quote = {
      quoteId: generateQuoteId(),
      supplierName: data.supplierName,
      itemPrice: data.itemPrice,
      quantity: data.quantity || existing.quantity,
      discount: data.discount || 0,
      gstPercent: data.gstPercent || 0,
      freight: data.freight || 0,
      packing: data.packing || 0,
      insurance: data.insurance || 0,
      customsDuty: data.customsDuty || 0,
      totalLandedCost: landed.totalLandedCost,
      perUnitLandedCost: landed.perUnitLandedCost,
      deliveryTime: data.deliveryTime,
      paymentTerms: data.paymentTerms,
      warranty: data.warranty,
      priceStatus: data.priceStatus || 'Estimated',
      recordedAt: now().toISOString(),
    };
    const updated = { ...existing, quotations: [...existing.quotations, quote] };
    const allPrices = updated.quotations.map((q) => q.totalLandedCost).filter((n) => n > 0);
    if (allPrices.length > 0) {
      updated.bestQuotedPrice = Math.min(...allPrices);
      updated.bestQuotedPriceFormatted = `₹${updated.bestQuotedPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (updated.quotations.length > 0 && updated.status === 'New') {
      updated.status = 'Quotation Received';
    }
    enquiries.put(enquiryId, updated);
    audit.append({ actor: actorId, action: 'sourcing.quotation.added', data: { enquiryId, quoteId: quote.quoteId, reason } });
    return updated;
  }

  function generateRfq(enquiryId, shortlist, actorId, reason) {
    const existing = enquiries.get(enquiryId);
    if (!existing) return null;
    const messages = shortlist.map((s) => ({
      supplierId: s.supplierId,
      supplierName: s.supplierName,
      contactEmail: s.contactEmail,
      contactPhone: s.contactPhone,
      city: s.city,
      message: generateClientEnquiryMessage({
        itemName: existing.itemName,
        brand: existing.brand,
        model: existing.model,
        specification: existing.specification,
        quantity: existing.quantity,
        unit: existing.unit,
        deliveryCity: existing.deliveryCity,
        deliveryDate: existing.deliveryDate,
        budget: existing.budget,
        supplierName: s.supplierName,
      }),
    }));
    const bundle = {
      rfqId: generateRfqId(),
      generatedAt: now().toISOString(),
      enquiryId,
      supplierCount: messages.length,
      messages,
    };
    const updated = { ...existing, rfqs: [...existing.rfqs, bundle] };
    enquiries.put(enquiryId, updated);
    audit.append({ actor: actorId, action: 'sourcing.rfq.generated', data: { enquiryId, rfqId: bundle.rfqId, supplierCount: messages.length, reason } });
    return { enquiry: updated, bundle };
  }

  function dispatchEnquiry(enquiryId, data, actorId, reason) {
    const existing = enquiries.get(enquiryId);
    if (!existing) return null;
    const comm = {
      commId: generateCommId(),
      channel: data.channel,
      direction: 'outbound',
      recipient: data.recipient,
      approvedBy: data.approvedBy || actorId,
      timestamp: now().toISOString(),
      summary: data.message.slice(0, 200),
    };
    const updated = {
      ...existing,
      communications: [...existing.communications, comm],
      status: 'Sent',
    };
    enquiries.put(enquiryId, updated);
    audit.append({ actor: actorId, action: 'sourcing.enquiry.dispatched', data: { enquiryId, channel: data.channel, recipient: data.recipient, reason } });
    return updated;
  }

  function logReply(enquiryId, data, actorId, reason) {
    const existing = enquiries.get(enquiryId);
    if (!existing) return null;
    const comm = {
      commId: generateCommId(),
      channel: data.channel,
      direction: 'inbound',
      recipient: data.sender,
      approvedBy: actorId,
      timestamp: now().toISOString(),
      summary: data.summary,
    };
    const updated = {
      ...existing,
      communications: [...existing.communications, comm],
      status: data.nextStatus || existing.status,
    };
    enquiries.put(enquiryId, updated);
    audit.append({ actor: actorId, action: 'sourcing.reply.logged', data: { enquiryId, channel: data.channel, reason } });
    return updated;
  }

  function approveEnquiry(enquiryId, data, actorId, reason) {
    const existing = enquiries.get(enquiryId);
    if (!existing) return null;
    const updated = {
      ...existing,
      approvalStatus: data.decision === 'approve' ? 'approved' : 'rejected',
      approvedBy: data.decision === 'approve' ? actorId : undefined,
      approvedAt: data.decision === 'approve' ? now().toISOString() : undefined,
      status: data.decision === 'approve' ? 'Approved' : 'Rejected',
    };
    enquiries.put(enquiryId, updated);
    audit.append({ actor: actorId, action: data.decision === 'approve' ? 'sourcing.enquiry.approved' : 'sourcing.enquiry.rejected', data: { enquiryId, reason } });
    return updated;
  }

  function createAlert(data, actorId, reason) {
    const alert = {
      alert_id: generateAlertId(),
      itemName: data.itemName,
      targetPriceInr: data.targetPriceInr ? Number(data.targetPriceInr) : null,
      deliveryCity: data.deliveryCity || getConfig().defaultDeliveryCity,
      active: true,
      status: 'watching',
      triggerReason: '',
      createdAt: now().toISOString(),
      lastCheckedAt: now().toISOString(),
      dataOrigin: 'user',
    };
    alerts.put(alert.alert_id, alert);
    audit.append({ actor: actorId, action: 'sourcing.alert.created', data: { alertId: alert.alert_id, itemName: alert.itemName, reason } });
    return alert;
  }

  function updateAlertStatus(alertId, status, actorId, reason) {
    const existing = alerts.get(alertId);
    if (!existing) return null;
    const updated = { ...existing, status, lastCheckedAt: now().toISOString() };
    alerts.put(alertId, updated);
    audit.append({ actor: actorId, action: 'sourcing.alert.updated', data: { alertId, status, reason } });
    return updated;
  }

  function saveSupplier(data, actorId, reason) {
    const existingId = data.supplier_id;
    const existing = existingId ? suppliers.get(existingId) : null;
    const supplier = {
      supplier_id: existing?.supplier_id || generateSupplierId(),
      supplierName: data.supplierName,
      city: data.city,
      state: data.state,
      country: data.country,
      isIndia: (data.country || 'India').toLowerCase() === 'india',
      marketplace: data.marketplace,
      verified: data.verified || false,
      verificationStatus: data.verificationStatus || (data.verified ? 'Verified' : 'Unverified'),
      gstin: data.gstin,
      contactPhone: data.contactPhone,
      contactEmail: data.contactEmail,
      sourceUrl: data.sourceUrl,
      specialties: data.specialties || [],
      scorecard: data.scorecard || {},
      score: scoreSupplier(data.scorecard || {}),
      dataOrigin: 'user',
    };
    suppliers.put(supplier.supplier_id, supplier);
    audit.append({ actor: actorId, action: existing ? 'sourcing.supplier.updated' : 'sourcing.supplier.created', data: { supplierId: supplier.supplier_id, supplierName: supplier.supplierName, reason } });
    return supplier;
  }

  function saveDoc(data, actorId, reason) {
    const doc = {
      doc_id: generateDocId(),
      category: data.category,
      title: data.title,
      supplierName: data.supplierName,
      enquiryId: data.enquiryId,
      referenceNumber: data.referenceNumber,
      fileUrl: data.fileUrl,
      notes: data.notes,
      uploadedAt: now().toISOString(),
      dataOrigin: 'user',
    };
    docs.put(doc.doc_id, doc);
    audit.append({ actor: actorId, action: 'sourcing.doc.created', data: { docId: doc.doc_id, category: doc.category, reason } });
    return doc;
  }

  function recordSearch(query, deliveryCity, scope, imageSearch, resultCount, actorId) {
    const search = {
      search_id: generateSearchId(),
      query,
      deliveryCity,
      scope,
      resultCount,
      searchedAt: now().toISOString(),
      imageSearch,
      dataOrigin: 'user',
    };
    searches.put(search.search_id, search);
    audit.append({ actor: actorId, action: 'sourcing.search.recorded', data: { searchId: search.search_id, query, resultCount } });
    return search;
  }

  function getOverview() {
    return buildOverview(
      enquiries.all(),
      suppliers.all(),
      alerts.all(),
      memory.all(),
      docs.all(),
      searches.all(),
      getConfig(),
    );
  }

  function updateMemoryFromEnquiry(enquiry) {
    if (!enquiry.selectedSupplier || enquiry.status !== 'Ordered') return;
    const existing = memory.all().find((m) => m.itemName === enquiry.itemName && m.preferredSupplier === enquiry.selectedSupplier);
    const price = enquiry.bestQuotedPrice;
    if (existing) {
      const updated = {
        ...existing,
        orderCount: existing.orderCount + 1,
        lastOrderedAt: istDate(now()),
        lastPriceInr: price,
        lastPriceFormatted: price ? `₹${price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Not available',
      };
      memory.put(existing.memory_id, updated);
    } else {
      const mem = {
        memory_id: generateMemoryId(),
        itemName: enquiry.itemName,
        brand: enquiry.brand,
        specification: enquiry.specification,
        preferredSupplier: enquiry.selectedSupplier,
        lastPriceInr: price,
        lastPriceFormatted: price ? `₹${price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Not available',
        unit: enquiry.unit,
        deliveryCity: enquiry.deliveryCity,
        orderCount: 1,
        lastOrderedAt: istDate(now()),
        priceStatus: 'Confirmed',
        dataOrigin: 'user',
      };
      memory.put(mem.memory_id, mem);
    }
  }

  return {
    enquiries,
    suppliers,
    alerts,
    memory,
    docs,
    searches,
    config: getConfig,
    setConfig,
    createEnquiry,
    updateEnquiryStatus,
    addQuotation,
    generateRfq,
    dispatchEnquiry,
    logReply,
    approveEnquiry,
    createAlert,
    updateAlertStatus,
    saveSupplier,
    saveDoc,
    recordSearch,
    getOverview,
    updateMemoryFromEnquiry,
    calculateLandedCost,
    scoreSupplier,
    generateClientEnquiryMessage,
    generateMarketplaceLinks,
  };
}

export { DEFAULT_CONFIG };