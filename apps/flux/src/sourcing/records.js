import { newId } from '../util/ids.js';
import { istDate } from '../util/time.js';
import { scoreSupplier } from './helpers.js';

export function createSourcingRecords({ alerts, suppliers, docs, searches, memory, audit, now, getConfig }) {
  function createAlert(data, actorId, reason) {
    const alert = {
      alert_id: newId('alt'),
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
      supplier_id: existing?.supplier_id || newId('ss'),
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
      doc_id: newId('sdoc'),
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
      search_id: newId('srch'),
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
        memory_id: newId('mem'),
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

  return { createAlert, updateAlertStatus, saveSupplier, saveDoc, recordSearch, updateMemoryFromEnquiry };
}
