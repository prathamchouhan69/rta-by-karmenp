import {
  parseInput,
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
} from '../http/schemas.js';
import { HttpError } from '../http/server.js';
import { buildSourcingSearchRoutes } from './search-routes.js';

const ENQUIRY_STATUSES = ['New', 'Sent', 'Awaiting Reply', 'Quotation Received', 'Negotiating', 'Approved', 'Rejected', 'Ordered', 'Closed'];
const PRICE_STATUSES = ['Confirmed', 'Estimated', 'Outdated', 'Not available'];
const DOC_CATEGORIES = ['Quotation', 'Invoice', 'Product Image', 'Specification', 'Supplier Contact', 'Purchase Order'];
const ALERT_STATUSES = ['watching', 'triggered', 'acknowledged', 'paused'];

function ensureIn(value, allowed, code, label) {
  if (value && !allowed.includes(value)) {
    throw new HttpError(422, code, `${label} must be one of ${allowed.join(', ')}`);
  }
}

export function buildSourcingRoutes(f) {
  const { sourcing } = f;
  const R = (method, path, handler, opts) => [method, path, handler, opts];
  const actorId = (user) => user.id;

  return [
    ...buildSourcingSearchRoutes(sourcing),

    R('POST', '/v1/sourcing/enquiries', async ({ user, body }) => {
      const input = parseInput(sourcingCreateEnquirySchema, body);
      return sourcing.createEnquiry(input, actorId(user), 'Created new sourcing enquiry');
    }, { permission: 'sourcing:write' }),

    R('POST', '/v1/sourcing/enquiries/:id/status', async ({ params, user, body }) => {
      const input = parseInput(sourcingUpdateEnquirySchema, body);
      ensureIn(input.status, ENQUIRY_STATUSES, 'INVALID_STATUS', 'status');
      const updated = sourcing.updateEnquiryStatus(params.id, input, actorId(user), 'Updated enquiry status');
      if (!updated) throw new HttpError(404, 'NOT_FOUND', 'Enquiry not found');
      return updated;
    }, { permission: 'sourcing:write' }),

    R('POST', '/v1/sourcing/enquiries/:id/quotations', async ({ params, user, body }) => {
      const input = parseInput(sourcingAddQuotationSchema, body);
      ensureIn(input.priceStatus, PRICE_STATUSES, 'INVALID_PRICE_STATUS', 'priceStatus');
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
      ensureIn(input.nextStatus, ENQUIRY_STATUSES, 'INVALID_STATUS', 'nextStatus');
      const updated = sourcing.logReply(params.id, input, actorId(user), 'Logged supplier reply');
      if (!updated) throw new HttpError(404, 'NOT_FOUND', 'Enquiry not found');
      return updated;
    }, { permission: 'sourcing:write' }),

    R('POST', '/v1/sourcing/enquiries/:id/approve', async ({ params, user, body }) => {
      const input = parseInput(sourcingApproveEnquirySchema, body);
      const reason = input.decision === 'approve' ? 'Approved enquiry' : 'Rejected enquiry';
      const updated = sourcing.approveEnquiry(params.id, input, actorId(user), reason);
      if (!updated) throw new HttpError(404, 'NOT_FOUND', 'Enquiry not found');
      return updated;
    }, { permission: 'sourcing:write' }),

    R('POST', '/v1/sourcing/alerts', async ({ user, body }) => {
      const input = parseInput(sourcingCreateAlertSchema, body);
      return sourcing.createAlert(input, actorId(user), 'Created price alert');
    }, { permission: 'sourcing:write' }),

    R('POST', '/v1/sourcing/alerts/:id/status', async ({ params, user, body }) => {
      const input = parseInput(sourcingUpdateAlertSchema, body);
      ensureIn(input.status, ALERT_STATUSES, 'INVALID_ALERT_STATUS', 'status');
      const updated = sourcing.updateAlertStatus(params.id, input.status, actorId(user), 'Updated alert status');
      if (!updated) throw new HttpError(404, 'NOT_FOUND', 'Alert not found');
      return updated;
    }, { permission: 'sourcing:write' }),

    R('POST', '/v1/sourcing/suppliers', async ({ user, body }) => {
      const input = parseInput(sourcingSaveSupplierSchema, body);
      return sourcing.saveSupplier(input, actorId(user), input.supplier_id ? 'Updated supplier' : 'Created supplier');
    }, { permission: 'sourcing:write' }),

    R('POST', '/v1/sourcing/docs', async ({ user, body }) => {
      const input = parseInput(sourcingSaveDocSchema, body);
      ensureIn(input.category, DOC_CATEGORIES, 'INVALID_CATEGORY', 'category');
      return sourcing.saveDoc(input, actorId(user), 'Saved sourcing document');
    }, { permission: 'sourcing:write' }),
  ];
}