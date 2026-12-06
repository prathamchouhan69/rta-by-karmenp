import { parseInput } from '../http/schemas.js';
import { HttpError } from '../http/server.js';
import {
  sourcingSearchSchema,
  sourcingIdentifyImageSchema,
  sourcingCreateEnquirySchema,
  sourcingUpdateEnquirySchema,
  sourcingAddQuotationSchema,
  sourcingGenerateRfqSchema,
  sourcingDispatchEnquirySchema,
  sourcingLogReplySchema,
  sourcingApproveEnquirySchema,
  sourcingCreateAlertSchema,
  sourcingUpdateAlertSchema,
  sourcingSaveSupplierSchema,
  sourcingSaveDocSchema,
  sourcingConfigSchema,
  sourcingLandedCostSchema,
} from '../http/schemas.js';

const ENQUIRY_STATUSES = ['New', 'Sent', 'Awaiting Reply', 'Quotation Received', 'Negotiating', 'Approved', 'Rejected', 'Ordered', 'Closed'];

function need(body, ...keys) {
  for (const k of keys) if (body[k] == null || body[k] === '') throw new HttpError(422, 'MISSING_FIELD', `${k} is required`);
}

function validateEnquiryStatus(status) {
  if (status && !ENQUIRY_STATUSES.includes(status)) {
    throw new HttpError(422, 'INVALID_STATUS', `status must be one of ${ENQUIRY_STATUSES.join(', ')}`);
  }
}

function validatePriceStatus(status) {
  const allowed = ['Confirmed', 'Estimated', 'Outdated', 'Not available'];
  if (status && !allowed.includes(status)) {
    throw new HttpError(422, 'INVALID_PRICE_STATUS', `priceStatus must be one of ${allowed.join(', ')}`);
  }
}

function validateDocumentCategory(category) {
  const allowed = ['Quotation', 'Invoice', 'Product Image', 'Specification', 'Supplier Contact', 'Purchase Order'];
  if (!allowed.includes(category)) {
    throw new HttpError(422, 'INVALID_CATEGORY', `category must be one of ${allowed.join(', ')}`);
  }
}

function validateAlertStatus(status) {
  const allowed = ['watching', 'triggered', 'acknowledged', 'paused'];
  if (!allowed.includes(status)) {
    throw new HttpError(422, 'INVALID_ALERT_STATUS', `status must be one of ${allowed.join(', ')}`);
  }
}

export function buildSourcingRoutes(f) {
  const { sourcing, audit, users } = f;
  const R = (method, path, handler, opts) => [method, path, handler, opts];
  const actorId = (user) => user.id;

  return [
    // Overview
    R('GET', '/v1/sourcing/overview', async ({ user }) => sourcing.getOverview(), { permission: 'sourcing:read' }),

    // Search (text-based)
    R('POST', '/v1/sourcing/search', async ({ user, body }) => {
      const input = parseInput(sourcingSearchSchema, body);

      // Record the search
      sourcing.recordSearch(
        input.productName || '',
        input.deliveryCity || '',
        input.scope || 'both',
        !!input.imageBase64,
        0,
        actorId(user)
      );

      // Return marketplace links and demo response structure
      const links = sourcing.generateMarketplaceLinks({
        query: input.productName || '',
        brand: input.brand || '',
        model: input.model || '',
        deliveryCity: input.deliveryCity || '',
      });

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
          targetQuantity: input.quantity || 1,
          reason: 'Verify at least one confirmed/estimated unit price quote to optimize bulk splits.',
          allocations: [],
          totalCost: null,
          estimatedSavings: null,
        },
        brief: {
          sections: {
            requirementUnderstood: '',
            searchSummary: 'Live web grounding requires server with GEMINI_API_KEY. Use marketplace links below.',
            topSupplierOptions: [],
            priceAndSpecComparison: {
              lowestPrice: null,
              bestSpecMatch: null,
              fastestDelivery: null,
              bestLocalSupplier: null,
              bestBulkOrder: null,
              mostTrustedSupplier: null,
            },
            recommendedOptionAndReason: 'Open IndiaMART or Justdial links to obtain live GST supplier quotations.',
            draftEnquiryMessage: '',
            missingInformationOrRisks: ['Live web prices require connected server mode + GEMINI_API_KEY.'],
            nextAction: 'Create a draft enquiry, verify supplier quotes, and explicitly approve before sending.',
          },
          formattedText: '',
        },
        memoryMatches: [],
        notice: 'Demo mode: Marketplace links, repeat memory, landed cost calculator & enquiry pipeline work locally.',
      };
    }, { permission: 'sourcing:read' }),

    // Image identification
    R('POST', '/v1/sourcing/identify-image', async ({ user, body }) => {
      const input = parseInput(sourcingIdentifyImageSchema, body);

      sourcing.recordSearch(
        `Image: ${input.productName || 'visual match'}`,
        input.deliveryCity || '',
        input.scope || 'both',
        true,
        0,
        actorId(user)
      );

      const links = sourcing.generateMarketplaceLinks({
        query: input.productName || '',
        deliveryCity: input.deliveryCity || '',
      });

      return {
        aiConfigured: false,
        identifiedProduct: null,
        suppliers: [],
        alternatives: [],
        groundingSources: [],
        marketplaceLinks: links,
        comparison: {
          counts: { total: 0, india: 0, global: 0, confirmed: 0, estimatedOrOutdated: 0, unavailable: 0 },
          highlights: { lowestPrice: null, bestSpecMatch: null, fastestDelivery: null, bestLocalSupplier: null, bestBulkOrder: null, mostTrustedSupplier: null },
          groups: { confirmed: [], estimatedOrOutdated: [], unavailable: [] },
        },
        bulkOptimization: { available: false, targetQuantity: 1, reason: 'Image identification requires live AI model.', allocations: [], totalCost: null, estimatedSavings: null },
        brief: {
          sections: {
            requirementUnderstood: '',
            searchSummary: 'Image identification requires live AI model (GEMINI_API_KEY). Use marketplace links below.',
            topSupplierOptions: [],
            priceAndSpecComparison: { lowestPrice: null, bestSpecMatch: null, fastestDelivery: null, bestLocalSupplier: null, bestBulkOrder: null, mostTrustedSupplier: null },
            recommendedOptionAndReason: 'Upload product photo to IndiaMART/Justdial or create enquiry manually.',
            draftEnquiryMessage: '',
            missingInformationOrRisks: ['Visual search requires server-side AI model.'],
            nextAction: 'Create enquiry manually using the product details you have.',
          },
          formattedText: '',
        },
        memoryMatches: [],
        notice: 'Demo mode: Image identification not available without live AI model.',
      };
    }, { permission: 'sourcing:read' }),

    // Enquiries
    R('POST', '/v1/sourcing/enquiries', async ({ user, body }) => {
      const input = parseInput(sourcingCreateEnquirySchema, body);

      const enquiry = sourcing.createEnquiry(input, actorId(user), 'Created new sourcing enquiry');
      return enquiry;
    }, { permission: 'sourcing:write' }),

    R('POST', '/v1/sourcing/enquiries/:id/status', async ({ params, user, body }) => {
      const input = parseInput(sourcingUpdateEnquirySchema, body);

      validateEnquiryStatus(input.status);
      const updated = sourcing.updateEnquiryStatus(params.id, input, actorId(user), 'Updated enquiry status');
      if (!updated) throw new HttpError(404, 'NOT_FOUND', 'Enquiry not found');
      return updated;
    }, { permission: 'sourcing:write' }),

    R('POST', '/v1/sourcing/enquiries/:id/quotations', async ({ params, user, body }) => {
      const input = parseInput({
        supplierName: { type: 'string', required: true },
        itemPrice: { type: 'number', required: true },
        quantity: { type: 'number', required: false },
        discount: { type: 'number', required: false },
        gstPercent: { type: 'number', required: false },
        freight: { type: 'number', required: false },
        packing: { type: 'number', required: false },
        insurance: { type: 'number', required: false },
        customsDuty: { type: 'number', required: false },
        deliveryTime: { type: 'string', required: false },
        paymentTerms: { type: 'string', required: false },
        warranty: { type: 'string', required: false },
        priceStatus: { type: 'string', required: false },
      }, body);

      validatePriceStatus(input.priceStatus);
      const updated = sourcing.addQuotation(params.id, input, actorId(user), 'Added quotation to enquiry');
      if (!updated) throw new HttpError(404, 'NOT_FOUND', 'Enquiry not found');
      return updated;
    }, { permission: 'sourcing:write' }),

    R('POST', '/v1/sourcing/enquiries/:id/rfq', async ({ params, user, body }) => {
      const input = parseInput(sourcingGenerateRfqSchema, body);

      const result = sourcing.generateRfq(params.id, input.suppliers, actorId(user), 'Generated RFQ bundle');
      if (!result) throw new HttpError(404, 'NOT_FOUND', 'Enquiry not found');
      return result;
    }, { permission: 'sourcing:write' }),

    R('POST', '/v1/sourcing/enquiries/:id/dispatch', async ({ params, user, body }) => {
      const input = parseInput(sourcingDispatchEnquirySchema, body);

      if (!input.confirmed) throw new HttpError(422, 'NOT_CONFIRMED', 'User must confirm before dispatch');
      const updated = sourcing.dispatchEnquiry(params.id, input, actorId(user), 'Dispatched enquiry to supplier');
      if (!updated) throw new HttpError(404, 'NOT_FOUND', 'Enquiry not found');
      return updated;
    }, { permission: 'sourcing:write' }),

    R('POST', '/v1/sourcing/enquiries/:id/reply', async ({ params, user, body }) => {
      const input = parseInput(sourcingLogReplySchema, body);

      validateEnquiryStatus(input.nextStatus);
      const updated = sourcing.logReply(params.id, input, actorId(user), 'Logged supplier reply');
      if (!updated) throw new HttpError(404, 'NOT_FOUND', 'Enquiry not found');
      return updated;
    }, { permission: 'sourcing:write' }),

    R('POST', '/v1/sourcing/enquiries/:id/approve', async ({ params, user, body }) => {
      const input = parseInput(sourcingApproveEnquirySchema, body);

      const updated = sourcing.approveEnquiry(params.id, input, actorId(user), input.decision === 'approve' ? 'Approved enquiry' : 'Rejected enquiry');
      if (!updated) throw new HttpError(404, 'NOT_FOUND', 'Enquiry not found');
      return updated;
    }, { permission: 'sourcing:write' }),

    // Alerts
    R('POST', '/v1/sourcing/alerts', async ({ user, body }) => {
      const input = parseInput(sourcingCreateAlertSchema, body);

      const alert = sourcing.createAlert(input, actorId(user), 'Created price alert');
      return alert;
    }, { permission: 'sourcing:write' }),

    R('POST', '/v1/sourcing/alerts/:id/status', async ({ params, user, body }) => {
      const input = parseInput(sourcingUpdateAlertSchema, body);

      validateAlertStatus(input.status);
      const updated = sourcing.updateAlertStatus(params.id, input.status, actorId(user), 'Updated alert status');
      if (!updated) throw new HttpError(404, 'NOT_FOUND', 'Alert not found');
      return updated;
    }, { permission: 'sourcing:write' }),

    // Suppliers
    R('POST', '/v1/sourcing/suppliers', async ({ user, body }) => {
      const input = parseInput(sourcingSaveSupplierSchema, body);

      const supplier = sourcing.saveSupplier(input, actorId(user), input.supplier_id ? 'Updated supplier' : 'Created supplier');
      return supplier;
    }, { permission: 'sourcing:write' }),

    // Documents
    R('POST', '/v1/sourcing/docs', async ({ user, body }) => {
      const input = parseInput(sourcingSaveDocSchema, body);

      validateDocumentCategory(input.category);
      const doc = sourcing.saveDoc(input, actorId(user), 'Saved sourcing document');
      return doc;
    }, { permission: 'sourcing:write' }),

    // Config
    R('POST', '/v1/sourcing/config', async ({ user, body }) => {
      const input = parseInput(sourcingConfigSchema, body);

      sourcing.setConfig(input, actorId(user), 'Updated sourcing configuration');
      return sourcing.config();
    }, { permission: 'sourcing:admin' }),

    // Landed cost calculator (utility)
    R('POST', '/v1/sourcing/landed-cost', async ({ body }) => {
      const input = parseInput(sourcingLandedCostSchema, body);

      return sourcing.calculateLandedCost(input);
    }, { permission: 'sourcing:read' }),
  ];
}