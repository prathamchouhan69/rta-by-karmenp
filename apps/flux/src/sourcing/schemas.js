import { z } from 'zod';

export const sourcingSearchSchema = z.object({
  productName: z.string().trim().max(200).optional(),
  brand: z.string().trim().max(120).optional(),
  model: z.string().trim().max(120).optional(),
  specification: z.string().trim().max(1000).optional(),
  quantity: z.coerce.number().positive().optional(),
  unit: z.string().trim().max(40).optional(),
  budget: z.coerce.number().positive().optional(),
  deliveryCity: z.string().trim().max(120).optional(),
  deliveryDate: z.string().trim().max(20).optional(),
  language: z.enum(['english', 'hinglish', 'hindi']).optional(),
  scope: z.enum(['india', 'global', 'both']).optional(),
  imageBase64: z.string().optional(),
  imageMimeType: z.string().optional(),
}).strict();

export const sourcingIdentifyImageSchema = z.object({
  imageBase64: z.string().min(1),
  imageMimeType: z.string().min(1),
  productName: z.string().trim().max(200).optional(),
  deliveryCity: z.string().trim().max(120).optional(),
  scope: z.enum(['india', 'global', 'both']).optional(),
}).strict();

export const sourcingCreateEnquirySchema = z.object({
  itemName: z.string().trim().min(1).max(200),
  brand: z.string().trim().max(120).optional(),
  model: z.string().trim().max(120).optional(),
  specification: z.string().trim().max(1000).optional(),
  quantity: z.coerce.number().positive().optional(),
  unit: z.string().trim().max(40).optional(),
  budget: z.coerce.number().positive().optional(),
  deliveryCity: z.string().trim().max(120).optional(),
  deliveryDate: z.string().trim().max(20).optional(),
  requestedBy: z.string().trim().max(120).optional(),
  followUpDate: z.string().trim().max(20).optional(),
  notes: z.string().trim().max(2000).optional(),
  language: z.enum(['english', 'hinglish', 'hindi']).optional(),
  draftMessage: z.string().optional(),
  shortlist: z.array(z.object({
    supplierId: z.string().optional(),
    supplierName: z.string().trim().min(1),
    city: z.string().optional(),
    state: z.string().optional(),
    country: z.string().optional(),
    contactPhone: z.string().optional(),
    contactEmail: z.string().optional(),
    sourceUrl: z.string().url().optional().nullable(),
    priceStatus: z.string().optional(),
    numericPrice: z.number().optional().nullable(),
  })).optional(),
}).strict();

export const sourcingUpdateEnquirySchema = z.object({
  status: z.enum(['New', 'Sent', 'Awaiting Reply', 'Quotation Received', 'Negotiating', 'Approved', 'Rejected', 'Ordered', 'Closed']).optional(),
  selectedSupplier: z.string().optional(),
  followUpDate: z.string().optional(),
  notes: z.string().optional(),
}).strict();

export const sourcingAddQuotationSchema = z.object({
  supplierName: z.string().trim().min(1),
  itemPrice: z.coerce.number().positive(),
  quantity: z.coerce.number().positive().optional(),
  discount: z.coerce.number().min(0).optional(),
  gstPercent: z.coerce.number().min(0).max(100).optional(),
  freight: z.coerce.number().min(0).optional(),
  packing: z.coerce.number().min(0).optional(),
  insurance: z.coerce.number().min(0).optional(),
  customsDuty: z.coerce.number().min(0).optional(),
  deliveryTime: z.string().optional(),
  paymentTerms: z.string().optional(),
  warranty: z.string().optional(),
  priceStatus: z.enum(['Confirmed', 'Estimated', 'Outdated', 'Not available']).optional(),
}).strict();

export const sourcingGenerateRfqSchema = z.object({
  suppliers: z.array(z.object({
    supplierId: z.string(),
    supplierName: z.string().trim().min(1),
    contactEmail: z.string().email().optional().nullable(),
    contactPhone: z.string().optional(),
    city: z.string().optional(),
  })).min(1),
}).strict();

export const sourcingDispatchEnquirySchema = z.object({
  confirmed: z.literal(true),
  channel: z.enum(['Email', 'WhatsApp', 'Website Portal']),
  recipient: z.string().trim().min(1),
  message: z.string().min(1),
  approvedBy: z.string().optional(),
}).strict();

export const sourcingLogReplySchema = z.object({
  channel: z.string().trim().min(1),
  sender: z.string().trim().min(1),
  summary: z.string().min(1),
  nextStatus: z.enum(['New', 'Sent', 'Awaiting Reply', 'Quotation Received', 'Negotiating', 'Approved', 'Rejected', 'Ordered', 'Closed']).optional(),
}).strict();

export const sourcingApproveEnquirySchema = z.object({
  decision: z.enum(['approve', 'reject']),
  approvedBy: z.string().optional(),
  comment: z.string().optional(),
}).strict();

export const sourcingCreateAlertSchema = z.object({
  itemName: z.string().trim().min(1).max(200),
  targetPriceInr: z.coerce.number().positive().optional(),
  deliveryCity: z.string().trim().max(120).optional(),
}).strict();

export const sourcingUpdateAlertSchema = z.object({
  status: z.enum(['watching', 'triggered', 'acknowledged', 'paused']),
}).strict();

export const sourcingSaveSupplierSchema = z.object({
  supplier_id: z.string().optional(),
  supplierName: z.string().trim().min(1),
  city: z.string().optional(),
  state: z.string().optional(),
  country: z.string().optional(),
  marketplace: z.string().optional(),
  verified: z.boolean().optional(),
  gstin: z.string().optional(),
  contactPhone: z.string().optional(),
  contactEmail: z.string().email().optional().nullable(),
  sourceUrl: z.string().url().optional().nullable(),
  specialties: z.array(z.string()).optional(),
  scorecard: z.object({
    priceCompetitiveness: z.number().optional(),
    productQuality: z.number().optional(),
    responseTime: z.number().optional(),
    deliveryReliability: z.number().optional(),
    complaintHistory: z.number().optional(),
    repeatOrderExperience: z.number().optional(),
  }).optional(),
}).strict();

export const sourcingSaveDocSchema = z.object({
  category: z.enum(['Quotation', 'Invoice', 'Product Image', 'Specification', 'Supplier Contact', 'Purchase Order']),
  title: z.string().trim().min(1).max(200),
  supplierName: z.string().optional(),
  enquiryId: z.string().optional(),
  referenceNumber: z.string().optional(),
  fileUrl: z.string().url().optional().nullable(),
  notes: z.string().optional(),
}).strict();

export const sourcingConfigSchema = z.object({
  approvalThresholdInr: z.coerce.number().positive(),
  defaultDeliveryCity: z.string().optional(),
}).strict();

export const sourcingLandedCostSchema = z.object({
  itemPrice: z.coerce.number().positive(),
  quantity: z.coerce.number().positive(),
  discount: z.coerce.number().min(0).optional(),
  gstPercent: z.coerce.number().min(0).max(100).optional(),
  freight: z.coerce.number().min(0).optional(),
  packing: z.coerce.number().min(0).optional(),
  insurance: z.coerce.number().min(0).optional(),
  customsDuty: z.coerce.number().min(0).optional(),
}).strict();
