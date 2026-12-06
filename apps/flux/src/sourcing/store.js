import { newId } from '../util/ids.js';
import { istDate } from '../util/time.js';
import {
  DEFAULT_CONFIG,
  calculateLandedCost,
  generateClientEnquiryMessage,
  generateMarketplaceLinks,
  recomputeMetrics,
  scoreSupplier,
} from './helpers.js';
import { createSourcingRecords } from './records.js';

export function createSourcingModule(f) {
  const { store, audit, users, now } = f;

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

  function createEnquiry(data, actorId, reason) {
    const enquiry = {
      enquiry_id: newId('enq'),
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
      quoteId: newId('qt'),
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
      rfqId: newId('rfq'),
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
      commId: newId('comm'),
      channel: data.channel,
      direction: 'outbound',
      recipient: data.recipient,
      approvedBy: data.approvedBy || actorId,
      timestamp: now().toISOString(),
      summary: data.message.slice(0, 200),
    };
    const updated = { ...existing, communications: [...existing.communications, comm], status: 'Sent' };
    enquiries.put(enquiryId, updated);
    audit.append({ actor: actorId, action: 'sourcing.enquiry.dispatched', data: { enquiryId, channel: data.channel, recipient: data.recipient, reason } });
    return updated;
  }

  function logReply(enquiryId, data, actorId, reason) {
    const existing = enquiries.get(enquiryId);
    if (!existing) return null;
    const comm = {
      commId: newId('comm'),
      channel: data.channel,
      direction: 'inbound',
      recipient: data.sender,
      approvedBy: actorId,
      timestamp: now().toISOString(),
      summary: data.summary,
    };
    const updated = { ...existing, communications: [...existing.communications, comm], status: data.nextStatus || existing.status };
    enquiries.put(enquiryId, updated);
    audit.append({ actor: actorId, action: 'sourcing.reply.logged', data: { enquiryId, channel: data.channel, reason } });
    return updated;
  }

  function approveEnquiry(enquiryId, data, actorId, reason) {
    const existing = enquiries.get(enquiryId);
    if (!existing) return null;
    const approved = data.decision === 'approve';
    const updated = {
      ...existing,
      approvalStatus: approved ? 'approved' : 'rejected',
      approvedBy: approved ? actorId : undefined,
      approvedAt: approved ? now().toISOString() : undefined,
      status: approved ? 'Approved' : 'Rejected',
    };
    enquiries.put(enquiryId, updated);
    audit.append({ actor: actorId, action: approved ? 'sourcing.enquiry.approved' : 'sourcing.enquiry.rejected', data: { enquiryId, reason } });
    return updated;
  }

  const records = createSourcingRecords({ alerts, suppliers, docs, searches, memory, audit, now, getConfig });

  function getOverview() {
    const state = {
      enquiries: enquiries.all(),
      suppliers: suppliers.all(),
      alerts: alerts.all(),
      memory: memory.all(),
      docs: docs.all(),
      searches: searches.all(),
      config: getConfig(),
    };
    return {
      enquiries: state.enquiries,
      suppliers: state.suppliers,
      alerts: state.alerts,
      memory: state.memory,
      docs: state.docs,
      searches: state.searches,
      thresholdInr: state.config.approvalThresholdInr,
      aiConfigured: false,
      metrics: recomputeMetrics(state, now),
    };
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
    ...records,
    getOverview,
    calculateLandedCost,
    scoreSupplier,
    generateClientEnquiryMessage,
    generateMarketplaceLinks,
  };
}

export { DEFAULT_CONFIG };