import {
  daysBetweenIst,
  formatIstDate,
  verifyHsnCode,
  type DocumentLineInput,
} from './document-math.js';
import {
  validateDocumentNumber,
  type MinimalNumberedDoc,
  type TemplateDocumentType,
} from './document-numbering.js';
import {
  STATUS_TAG_MAP,
  type ColorTokenKey,
  type DocumentSemanticStatus,
} from './document-tokens.js';

export type FixedSectionKey =
  | 'header'
  | 'info_bar'
  | 'title_row'
  | 'parties'
  | 'reference_grid'
  | 'subject_scope'
  | 'item_table'
  | 'totals'
  | 'bank_details'
  | 'notes_terms'
  | 'signature_block'
  | 'footer';

export const FIXED_LAYOUT_ORDER: readonly FixedSectionKey[] = Object.freeze([
  'header',
  'info_bar',
  'title_row',
  'parties',
  'reference_grid',
  'subject_scope',
  'item_table',
  'totals',
  'bank_details',
  'notes_terms',
  'signature_block',
  'footer',
]);

export const LOCKED_TEMPLATE_FIELDS: readonly string[] = Object.freeze([
  'Original KARM swirl logo (KARM_Logo_Transparent_High_Quality.png) & >=25% clear space',
  'Brand tagline ("Building Trust, Delivering Strength. Powering Projects.")',
  '7% dot-matrix swirl watermark centred behind every page',
  'Colour tokens & colour-meaning system (structure vs meaning tokens)',
  'Fixed layout order (Header → Info bar → Title → Parties → Ref grid → Table & Totals → Bank → Notes/Terms → Signature → Footer)',
  'Navy info bar & Navy footer geometry + Page X of Y format',
  'Single-source company GSTIN, PAN, email, phone & UCO Bank record',
]);

export const EDITABLE_DOCUMENT_FIELDS: readonly string[] = Object.freeze([
  'Document number (Auto-generate or Enter manually + revision suffix)',
  'Document status (Draft, Issued, Approved, Paid, Delivered, Urgent, Cancelled)',
  'Bill To & Ship To / Site party details, GSTIN, PAN, site contact, vendor code',
  'Reference grid (Document date, Valid till, PO ref, Quotation ref, Challan ref, Place of supply, Prepared by, Basis, Reverse charge)',
  'Subject & Scope of Supply',
  'Line items (description, size, HSN, qty, unit, rate, GST %)',
  'Notes & Terms & Conditions (rich numbered clauses, add/delete/reorder, annexure overflow, presets)',
  'Payment terms, delivery terms, validity, jurisdiction, and acceptance wording',
  'Urgent / attention notice banner copy (when situation applies)',
]);

export interface TermsClause {
  id: string;
  lead?: string;
  text: string;
}

export interface TermsSection {
  id: string;
  number: string;
  title: string;
  intro?: string;
  subgroups?: Array<{
    id: string;
    heading: string;
    clauses: TermsClause[];
  }>;
  clauses: TermsClause[];
  callout?: {
    label: string;
    text: string;
    tone: 'amber' | 'midBlue';
  };
}

export interface TermsPreset {
  id: string;
  name: string;
  category: 'paver' | 'doors' | 'grid_ceiling' | 'general';
  description: string;
  summaryRows?: Array<{ label: string; text: string }>;
  annexureIntro?: string;
  sections: TermsSection[];
  closingNote?: string;
  isBuiltIn: boolean;
}

export interface DocumentTemplateJson {
  id: string;
  name: string;
  version: 'v1.0';
  updatedAt: string;
  sourceReference: string;
  fixedLayoutOrder: readonly FixedSectionKey[];
  watermarkOpacity: number;
  logoClearSpaceRatio: number;
  dateFormat: 'DD/MM/YYYY';
  timezone: 'Asia/Kolkata';
  locale: 'en-GB';
  currencyFormat: 'en-IN';
  defaultJurisdiction: string;
  defaultPaymentTerms: string;
  defaultDeliveryTerms: string;
  defaultValidityDays: number;
  annexureMode: 'auto_paginate';
  supportedTypes: TemplateDocumentType[];
}

export const DEFAULT_DOCUMENT_TEMPLATE_V1: DocumentTemplateJson = {
  id: 'karm-default-v1',
  name: 'KARM Enterprises Consolidated Default Template',
  version: 'v1.0',
  updatedAt: '2026-12-05T00:00:00+05:30',
  sourceReference: 'KARM-Consolidated-Set.pdf (11 pages)',
  fixedLayoutOrder: FIXED_LAYOUT_ORDER,
  watermarkOpacity: 0.07,
  logoClearSpaceRatio: 0.25,
  dateFormat: 'DD/MM/YYYY',
  timezone: 'Asia/Kolkata',
  locale: 'en-GB',
  currencyFormat: 'en-IN',
  defaultJurisdiction: 'Raisen, Madhya Pradesh',
  defaultPaymentTerms: '50% advance with confirmed Purchase Order; 50% before dispatch.',
  defaultDeliveryTerms: 'FOR Site, within 7–10 working days from order confirmation & advance.',
  defaultValidityDays: 15,
  annexureMode: 'auto_paginate',
  supportedTypes: [
    'Tax Invoice',
    'Delivery Challan',
    'Quotation',
    'Purchase Order',
    'Credit Note',
    'Proforma',
    'Payment Reminder',
    'Report',
  ],
};

export interface DocumentParty {
  name: string;
  kindAttn?: string;
  addressLines: string[];
  gstin?: string;
  pan?: string;
  siteContact?: string;
  vendorCode?: string;
}

export interface DocumentNoticeBox {
  title: string;
  body: string;
  tone: 'red' | 'amber' | 'midBlue';
}

export interface DocumentAuditEntry {
  id: string;
  timestampIst: string;
  actor: string;
  action: string;
  targetId: string;
  targetNumber: string;
  field: string;
  before?: string;
  after?: string;
  reason?: string;
}

export interface KarmDocument {
  id: string;
  documentType: TemplateDocumentType;
  templateId: string;
  templateVersion: string;
  seriesId: string;
  numberingMode: 'auto' | 'manual';
  documentNumber: string;
  revisionSuffix?: string;
  titleOverride?: string;
  titleQualifier?: string; // e.g. "(REVISED)"
  subtitle: string;
  status: DocumentSemanticStatus;
  supplyTag?: string; // e.g. "PAVER BLOCK SUPPLY"
  copyTag?: string; // e.g. "ORIGINAL FOR RECIPIENT" or "NOT A TAX INVOICE"
  gstTag?: string; // e.g. "GST @ 18% (9+9) APPLICABLE"
  statusBadgeLabel?: string; // e.g. "STATUS: QUOTATION ISSUED" or "GOODS DELIVERED AT SITE"
  noticeBox?: DocumentNoticeBox;
  billTo: DocumentParty;
  shipTo: DocumentParty;
  documentDate: string; // DD/MM/YYYY
  dueDate?: string; // DD/MM/YYYY
  validTill?: string; // DD/MM/YYYY
  validityLabel?: string; // e.g. "15 days"
  poNumber?: string;
  poDate?: string;
  quotationRef?: string;
  challanRef?: string;
  modeVehicleNo?: string;
  placeOfSupply: string;
  preparedBy: string;
  reverseCharge?: 'No' | 'Yes';
  rateUnitLabel?: string;
  basisLabel?: string;
  paymentSummaryLabel?: string;
  subject?: string;
  scopeOfSupply?: string;
  salutation?: string;
  taxMode: 'cgst_sgst' | 'igst' | 'exempt';
  showSizeColumn?: boolean;
  showRateColumns?: boolean; // false for Delivery Challan
  currencyDisplaySymbol?: '₹' | 'Rs. ';
  wordsCurrencyPrefix?: 'Rupees' | 'Indian Rupee';
  lines: DocumentLineInput[];
  inlineRowCallout?: {
    afterLineIndex: number;
    title: string;
    body: string;
  };
  notes: string[];
  termsSummaryRows?: Array<{ label: string; text: string }>;
  termsIntro?: string;
  termsSections: TermsSection[];
  termsClosingNote?: string;
  termsLayout: 'compact_inline_then_page2' | 'summary_then_annexure' | 'notes_only';
  acceptanceWording?: string;
  certifyWording?: string;
  clientSignatoryLabel?: string;
  footerInfoLine?: string;
  footerExtraNote?: string;
  includeBankDetails: boolean;
  bankDetailsOverrideNote?: string;
  bankBranchPending?: boolean;
  isReferenceSeed?: boolean;
  lockedAfterIssue: boolean;
  amountPaid?: number;
  createdAt: string;
  updatedAt: string;
  auditTrail?: DocumentAuditEntry[];
}

export interface DocumentTagPill {
  label: string;
  tokenKey: ColorTokenKey;
  icon: string;
  automatic?: boolean;
}

export interface DocumentEvaluation {
  tags: DocumentTagPill[];
  warnings: string[];
  blockingErrors: string[];
  uncertainHsnLines: number[];
  missingClauses: string[];
  isExpired: boolean;
  daysToExpiry: number | null;
  isOverdue: boolean;
  isMissingPo: boolean;
  isMissingGstin: boolean;
  hasAnyRed: boolean;
  hasAnyAmber: boolean;
}

export function evaluateDocumentSignals(
  doc: KarmDocument,
  allDocs: KarmDocument[],
  referenceTodayIst: string = formatIstDate(),
): DocumentEvaluation {
  const warnings: string[] = [];
  const blockingErrors: string[] = [];
  const tags: DocumentTagPill[] = [];
  const uncertainHsnLines: number[] = [];
  const missingClauses: string[] = [];

  // 1. Copy / GST / Supply neutral midBlue structure tags
  if (doc.copyTag) {
    tags.push({ label: doc.copyTag, tokenKey: 'midBlue', icon: 'ℹ' });
  }
  if (doc.supplyTag) {
    tags.push({ label: doc.supplyTag, tokenKey: 'midBlue', icon: 'ℹ' });
  }
  if (doc.gstTag) {
    tags.push({ label: doc.gstTag, tokenKey: 'midBlue', icon: 'ℹ' });
  }

  // 2. Primary semantic status tag
  const baseTag = STATUS_TAG_MAP[doc.status] ?? STATUS_TAG_MAP.draft;
  const statusDisplayLabel = doc.statusBadgeLabel || baseTag.label;
  tags.push({
    label: statusDisplayLabel,
    tokenKey: baseTag.tokenKey,
    icon: baseTag.icon,
  });

  // 3. Numbering duplicate check
  const minimalDocs: MinimalNumberedDoc[] = allDocs.map((d) => ({
    id: d.id,
    seriesId: d.seriesId,
    documentNumber: d.documentNumber,
    status: d.status,
  }));
  const numCheck = validateDocumentNumber(doc.documentNumber, doc.seriesId, doc.id, minimalDocs);
  warnings.push(...numCheck.warnings);
  blockingErrors.push(...numCheck.blockingErrors);

  // 4. HSN check (mandatory on Tax Invoices; verified when provided on Quotations/POs)
  if (doc.showRateColumns !== false) {
    doc.lines.forEach((line, idx) => {
      const hasHsnValue = Boolean(line.hsn && line.hsn.trim().length > 0);
      if (!hasHsnValue && doc.documentType !== 'Tax Invoice') return;
      const check = verifyHsnCode(line.hsn);
      if (!check.verified) {
        uncertainHsnLines.push(idx);
        warnings.push(`Line ${idx + 1} (${line.description || 'Unnamed item'}): HSN "${line.hsn || 'blank'}" marked UNCERTAIN.`);
      }
    });
  }

  // 5. Missing mandatory data checks (GSTIN on taxable B2B invoice; PO on Tax Invoice / Challan when verbal/blank)
  const isCancelled = doc.status === 'cancelled' || doc.status === 'superseded';
  const billToGstin = (doc.billTo.gstin ?? '').trim();
  const isMissingGstin =
    !isCancelled &&
    doc.showRateColumns !== false &&
    doc.documentType === 'Tax Invoice' &&
    (!billToGstin || billToGstin.length < 15);
  if (isMissingGstin) {
    tags.push({ label: 'MISSING GSTIN', tokenKey: 'red', icon: '⚠', automatic: true });
    blockingErrors.push('Buyer GSTIN is missing or incomplete for Tax Invoice.');
  }

  const poClean = (doc.poNumber ?? '').trim().toLowerCase();
  const isMissingPo =
    !isCancelled &&
    (doc.documentType === 'Tax Invoice' || doc.documentType === 'Delivery Challan') &&
    (!poClean || poClean.includes('to follow') || poClean.includes('verbal') || poClean.includes('no po'));
  if (isMissingPo) {
    if (doc.status === 'urgent' || doc.status === 'revised_executed') {
      tags.push({ label: 'PO PENDING (URGENT)', tokenKey: 'red', icon: '⚠', automatic: true });
      warnings.push('PO is pending / verbal instruction — attach formal PO before payment reconciliation.');
    } else {
      tags.push({ label: 'PO PENDING', tokenKey: 'amber', icon: '!', automatic: true });
      warnings.push('Purchase Order number is pending ("To follow / verbal").');
    }
  }

  // 6. Validity expiry check (Quotations / Proforma)
  let isExpired = false;
  let daysToExpiry: number | null = null;
  const terminalPositive =
    doc.status === 'paid' ||
    doc.status === 'delivered' ||
    doc.status === 'approved' ||
    doc.status === 'revised_executed' ||
    isCancelled;

  if (!terminalPositive && doc.validTill && (doc.documentType === 'Quotation' || doc.documentType === 'Proforma')) {
    daysToExpiry = daysBetweenIst(referenceTodayIst, doc.validTill);
    if (daysToExpiry !== null) {
      if (daysToExpiry < 0) {
        isExpired = true;
        tags.push({ label: `EXPIRED (${doc.validTill})`, tokenKey: 'red', icon: '⚠', automatic: true });
        warnings.push(`Quotation validity expired on ${doc.validTill}.`);
      } else if (daysToExpiry <= 3) {
        tags.push({
          label: daysToExpiry === 0 ? 'EXPIRES TODAY' : `EXPIRING IN ${daysToExpiry}D`,
          tokenKey: 'amber',
          icon: '!',
          automatic: true,
        });
        warnings.push(`Quotation validity ends within ${daysToExpiry} day(s) (${doc.validTill}).`);
      }
    }
  }

  // 7. Overdue invoice check
  let isOverdue = false;
  if (!isCancelled && doc.documentType === 'Tax Invoice' && doc.status !== 'paid') {
    if (doc.status === 'overdue') {
      isOverdue = true;
    } else if (doc.dueDate) {
      const daysToDue = daysBetweenIst(referenceTodayIst, doc.dueDate);
      if (daysToDue !== null && daysToDue < 0) {
        isOverdue = true;
        tags.push({ label: `OVERDUE (${Math.abs(daysToDue)}D)`, tokenKey: 'red', icon: '⚠', automatic: true });
        warnings.push(`Invoice payment is overdue since ${doc.dueDate}.`);
      } else if (daysToDue !== null && daysToDue <= 3) {
        tags.push({ label: 'PAYMENT DUE SOON', tokenKey: 'amber', icon: '!', automatic: true });
        warnings.push(`Payment due within ${daysToDue} day(s) (${doc.dueDate}).`);
      }
    }
  }

  // 8. Terms & Conditions clause completeness check (for Quotations & Invoices)
  if (!isCancelled && (doc.documentType === 'Quotation' || doc.documentType === 'Tax Invoice' || doc.documentType === 'Purchase Order')) {
    const combinedText = [
      ...doc.notes,
      ...(doc.termsSummaryRows ?? []).map((r) => `${r.label} ${r.text}`),
      ...doc.termsSections.flatMap((s) => [
        s.title,
        s.intro ?? '',
        ...s.clauses.map((c) => `${c.lead ?? ''} ${c.text}`),
        ...(s.subgroups ?? []).flatMap((sg) => [sg.heading, ...sg.clauses.map((c) => `${c.lead ?? ''} ${c.text}`)]),
      ]),
    ]
      .join(' ')
      .toLowerCase();

    if (!combinedText.includes('payment') && !combinedText.includes('advance') && !combinedText.includes('ifc')) {
      missingClauses.push('Payment terms clause is missing.');
      warnings.push('Missing payment terms clause in Notes / Terms & Conditions.');
    }
    if (!combinedText.includes('jurisdiction') && !combinedText.includes('courts')) {
      missingClauses.push('Jurisdiction clause is missing.');
      warnings.push('Missing jurisdiction clause (e.g. Raisen / Bhopal, Madhya Pradesh).');
    }
    if (doc.documentType === 'Quotation' && !combinedText.includes('valid')) {
      missingClauses.push('Validity clause is missing.');
      warnings.push('Quotation validity clause is missing.');
    }
  }

  const hasAnyRed =
    tags.some((t) => t.tokenKey === 'red') ||
    blockingErrors.length > 0 ||
    doc.noticeBox?.tone === 'red';
  const hasAnyAmber =
    tags.some((t) => t.tokenKey === 'amber') ||
    warnings.length > 0 ||
    doc.noticeBox?.tone === 'amber';

  return {
    tags,
    warnings,
    blockingErrors,
    uncertainHsnLines,
    missingClauses,
    isExpired,
    daysToExpiry,
    isOverdue,
    isMissingPo,
    isMissingGstin,
    hasAnyRed,
    hasAnyAmber,
  };
}

export const DEFAULT_TC_PRESETS: TermsPreset[] = [
  {
    id: 'preset-paver-m40-treds',
    name: 'Paver Block Supply (Option A Advance + Option B TReDS, Curing & Breakage)',
    category: 'paver',
    description:
      'Complete 3-page paver block annexure matching KE-CM-QT-260054: Option A (29% advance), Option B (9.99% advance via TReDS), 20-day curing, batch testing, 24h claim window, 1–3% breakage margin, >4% colour customisation.',
    summaryRows: [
      { label: 'Rate:', text: 'Rs. 45.00 per Sq. Ft. (excl. GST), incl. loading, unloading and delivery. GST @ 18% extra.' },
      { label: 'Scope:', text: 'Supply of Hexagonal Grey Paver Block 80mm - 36,285 Sq. Ft., at CWS Mandideep, as per Purchase Order.' },
      { label: 'Prices:', text: 'FOR Site, CWS Mandideep. Validity 15 days from date of issue (till 20/12/2026).' },
      { label: 'Payment:', text: 'Option A (Direct Advance) or Option B (Reduced Advance via TReDS) - see Terms & Conditions annexure (pages 2-3).' },
      { label: 'Important:', text: 'Issuance of a Purchase Order (PO) constitutes full acceptance of all terms and conditions in the annexure.' },
    ],
    annexureIntro:
      'We are grateful for the opportunity to partner with the buyer on this project. The terms below keep our working relationship transparent, structured, and dispute-free from day one.',
    sections: [
      {
        id: 'sec-paver-1',
        number: '1',
        title: 'Payment Terms',
        intro: 'To give flexibility, we offer two payment routes. Please select whichever works best and record it on the corresponding Purchase Order.',
        subgroups: [
          {
            id: 'sg-opt-a',
            heading: 'Option A — Direct Advance (Standard Route / Without TReDS)',
            clauses: [
              { id: 'c-a1', lead: '29% Advance Payment:', text: 'A 29% advance, cleared along with the official Purchase Order (PO), helps mobilise raw materials and manufacturing resources promptly.' },
              { id: 'c-a2', lead: 'Advance Adjustment:', text: 'The 29% advance will be recovered gradually — by deducting 20% from each subsequent invoice raised against every DC — with any remaining balance settled in the final bill.' },
            ],
          },
          {
            id: 'sg-opt-b',
            heading: 'Option B — Reduced Advance via TReDS Bill Discounting',
            clauses: [
              { id: 'c-b1', lead: 'Lower Upfront Advance:', text: 'Advance can be reduced from 29% to 9.99% of the total quoted value (Rs. 1,92,480.68), provided the TReDS route below is used for the balance.' },
              { id: 'c-b2', lead: 'TReDS Onboarding & Invoice Acceptance:', text: 'The corporate buyer confirms onboarding on a TReDS platform (RXIL, M1xchange, or Invoicemart) and accepts each invoice raised against the relevant DC within 15–20 days.' },
              { id: 'c-b3', lead: 'Early Realisation, Same Due-Date for Buyer:', text: 'Once an invoice is accepted on TReDS, Karm Enterprises receives early payment (net of financier discount) from the financier while the buyer pays invoice face value on the agreed due date.' },
              { id: 'c-b4', lead: 'Fallback:', text: 'If an invoice is not accepted on TReDS within 15–20 days for reasons attributable to the buyer, that invoice defaults to standard Option A terms (6–7 day direct payment, 20% advance recovery).' },
            ],
          },
          {
            id: 'sg-both',
            heading: 'Terms Applicable to Both Options',
            clauses: [
              { id: 'c-c1', lead: 'Progressive / DC-wise Invoicing:', text: 'Invoicing raised progressively against each Delivery Challan (DC) as batches complete. Under Option A, 100% of invoice value is payable within 6–7 days of invoice/delivery.' },
              { id: 'c-c2', lead: 'PO Confirmation:', text: 'The chosen payment option and corresponding terms must be clearly stated on the Purchase Order before the first dispatch is scheduled.' },
              { id: 'c-c3', lead: 'Bank Account Details:', text: 'For Option A, payments are made directly to Karm Enterprises UCO Bank account printed on the quotation. For Option B, instructions follow the TReDS financier.' },
            ],
          },
        ],
        clauses: [],
        callout: {
          label: 'Negotiable at PO Stage:',
          text: 'The payment terms outlined above — including advance percentage and chosen payment route — are indicative and open to mutual discussion, to be finalised on the Purchase Order (PO).',
          tone: 'midBlue',
        },
      },
      {
        id: 'sec-paver-2',
        number: '2',
        title: 'Delivery Timeline, Curing Period, Dispatch & E-Way Bill Compliance',
        clauses: [
          { id: 'c-2-1', lead: 'Delivery Schedule:', text: 'Material delivery commences within 20 days of receiving the confirmed Purchase Order and cleared advance payment.' },
          { id: 'c-2-2', lead: 'Quality & Curing Period:', text: 'To meet heavy-duty structural strength required for M-40 grade specification, a minimum 20-day wet curing period is required post-casting.' },
          { id: 'c-2-3', lead: 'Site Readiness:', text: 'Buyer confirms the project site is fully base-ready to receive and lay the material before dispatch is scheduled.' },
          { id: 'c-2-4', lead: '48-Hour Advance Notice:', text: 'A delivery schedule shared at least 48 hours ahead of expected dispatch ensures smooth transport, loading, and site unloading.' },
          { id: 'c-2-5', lead: 'E-Way Bill Compliance:', text: 'Karm Enterprises will generate the GST E-Way Bill ahead of every dispatch per CGST Rule 138; buyer shares vehicle/site-access details in advance.' },
        ],
      },
      {
        id: 'sec-paver-3',
        number: '3',
        title: 'Material Quality Testing & Reports',
        clauses: [
          { id: 'c-3-1', lead: 'Standard Batch Testing:', text: 'Karm Enterprises shares an official product test report with the buyer for every completed batch of 8,000 Sq. Ft.' },
          { id: 'c-3-2', lead: 'Independent / Specific Testing:', text: 'Additional third-party laboratory testing can be accommodated with testing cost arranged and borne independently by the buyer.' },
          { id: 'c-3-3', lead: 'Natural Quality Tolerance:', text: 'A minor quality/strength variance of 2–5% across batches is normal industry-wide and not grounds for rejection.' },
        ],
      },
      {
        id: 'sec-paver-4',
        number: '4',
        title: 'Defects, Claims, and Inspection Window',
        clauses: [
          { id: 'c-4-1', lead: '24-Hour Claim Window:', text: 'Claims regarding material defects, quality issues, or quantity discrepancies must be raised in writing within 24 hours of the Delivery Challan (DC) being generated or received.' },
        ],
      },
      {
        id: 'sec-paver-5',
        number: '5',
        title: 'Colour Specifications & Customisation Charges',
        clauses: [
          { id: 'c-5-1', lead: 'Standard Colour:', text: 'The quoted rate applies to the standard colour option noted in the quotation.' },
          { id: 'c-5-2', lead: 'Specific / Custom Colours:', text: 'A modest additional premium applies only if required specialised pigment/colour content exceeds 4% of the standard mix design or cost.' },
        ],
      },
      {
        id: 'sec-paver-6',
        number: '6',
        title: 'Transit Breakdown & Breakage Margin',
        clauses: [
          { id: 'c-6-1', lead: 'Wastage / Damage Margin:', text: 'A standard breakdown/damage margin of 1–3% of total quantity during heavy transit, loading, and unloading is accepted industry-wide and not eligible for replacement claims.' },
        ],
      },
      {
        id: 'sec-paver-7',
        number: '7',
        title: 'Price Validity',
        clauses: [
          { id: 'c-7-1', text: 'This quotation is valid for 15 days from the quote date. If advance payment/PO confirmation and TReDS onboarding are delayed beyond this window, prices may be revised in line with raw material movements.' },
        ],
      },
      {
        id: 'sec-paver-8',
        number: '8',
        title: 'Jurisdiction',
        clauses: [
          { id: 'c-8-1', text: 'In the rare case a dispute requires formal resolution, it shall be subject to the exclusive jurisdiction of the competent courts in Mandideep / Bhopal (Madhya Pradesh) only.' },
        ],
      },
    ],
    closingNote: 'Thank you again for trusting Karm Enterprises with this order. We look forward to a smooth execution and a long-term working relationship.',
    isBuiltIn: true,
  },
  {
    id: 'preset-doors-advance-gold',
    name: 'Flush & WPC Doors (Advance Gold Standard T&C)',
    category: 'doors',
    description: 'Standard 8-section T&C for 32mm Flush Doors & WPC Doors with frame and installation (matches KE-CM-QT260025B).',
    sections: [
      {
        id: 'sec-door-1',
        number: '1',
        title: 'Payment Terms',
        clauses: [
          { id: 'd-1-1', text: '50% advance payment at the time of order confirmation.' },
          { id: 'd-1-2', text: 'Remaining 50% before dispatch / delivery of goods.' },
          { id: 'd-1-3', text: 'Payment via NEFT / RTGS / UPI / Cheque in favour of Karm Enterprises.' },
          { id: 'd-1-4', text: 'No goods dispatched without full payment clearance. Outstation cheques not accepted; subject to realisation.' },
        ],
      },
      {
        id: 'sec-door-2',
        number: '2',
        title: 'Delivery & Dispatch',
        clauses: [
          { id: 'd-2-1', text: 'Delivery within 7–10 working days from order confirmation & advance receipt.' },
          { id: 'd-2-2', text: 'Beyond 3 km, transport at actuals.' },
          { id: 'd-2-3', text: 'Risk of goods passes to buyer upon delivery at site. No liability for delays due to force majeure or raw material shortage.' },
        ],
      },
      {
        id: 'sec-door-3',
        number: '3',
        title: 'Validity & Pricing',
        clauses: [
          { id: 'd-3-1', text: 'Quotation valid for 14 days from date of issue. Rates subject to revision post validity without prior notice.' },
          { id: 'd-3-2', text: 'GST charged extra as per prevailing Government rates.' },
        ],
      },
      {
        id: 'sec-door-4',
        number: '4',
        title: 'Scope of Supply',
        clauses: [
          { id: 'd-4-1', text: 'Supply of flush doors with installation & hardware fixing included; lock supply excluded unless separately agreed in writing.' },
          { id: 'd-4-2', text: 'Sunmica / Mica shade to be confirmed by buyer at order stage. Frame: 18mm commercial ply; Panel: Advance Gold pinewood (32mm).' },
        ],
      },
      {
        id: 'sec-door-5',
        number: '5',
        title: 'Quality & Inspection',
        clauses: [
          { id: 'd-5-1', text: 'Doors manufactured as per standard industry specifications; buyer may inspect goods prior to dispatch by prior appointment.' },
          { id: 'd-5-2', text: 'No claims for quality or dimension after delivery & acceptance at site. Minor natural wood grain variation is not a defect.' },
        ],
      },
      {
        id: 'sec-door-6',
        number: '6',
        title: 'Cancellation & Returns',
        clauses: [
          { id: 'd-6-1', text: 'Orders confirmed and put into production cannot be cancelled; no returns for custom-size doors after fabrication begins.' },
          { id: 'd-6-2', text: 'Cancellation before production: 15% of order value retained as charges. Transit damage must be reported within 24 hours with photographic evidence.' },
        ],
      },
      {
        id: 'sec-door-7',
        number: '7',
        title: 'GST & Taxation',
        clauses: [
          { id: 'd-7-1', text: 'GST @ 18% (CGST 9% + SGST 9%) applicable on all taxable supplies. Buyer is responsible for providing correct GSTIN for ITC benefit.' },
        ],
      },
      {
        id: 'sec-door-8',
        number: '8',
        title: 'Jurisdiction & Disputes',
        clauses: [
          { id: 'd-8-1', text: 'All disputes subject to jurisdiction of courts in Raisen, Madhya Pradesh only. Disputes to be resolved amicably within 15 days before legal recourse.' },
        ],
      },
    ],
    isBuiltIn: true,
  },
  {
    id: 'preset-grid-ceiling',
    name: 'Grid Ceiling & Partition Supply',
    category: 'grid_ceiling',
    description: 'Standard T&C for modular grid ceiling, acoustic tiles, T-grid suspension, and glass/gypsum partitions.',
    sections: [
      {
        id: 'sec-grid-1',
        number: '1',
        title: 'Payment Terms',
        clauses: [
          { id: 'g-1-1', text: '60% advance along with confirmed Purchase Order; 30% on material delivery at site; 10% on installation handover.' },
          { id: 'g-1-2', text: 'Payment via NEFT / RTGS / UPI in favour of Karm Enterprises.' },
        ],
      },
      {
        id: 'sec-grid-2',
        number: '2',
        title: 'Site Readiness & Storage',
        clauses: [
          { id: 'g-2-1', text: 'Buyer shall provide dry, covered, lockable storage at site and ensure roof waterproofing and MEP above-ceiling clearance before installation.' },
          { id: 'g-2-2', text: 'Standard cutting wastage of 3–5% on grid runners and mineral fibre tiles is included in billed measurement.' },
        ],
      },
      {
        id: 'sec-grid-3',
        number: '3',
        title: 'Validity, GST & Jurisdiction',
        clauses: [
          { id: 'g-3-1', text: 'Quotation valid for 15 days from date of issue. GST @ 18% extra as applicable.' },
          { id: 'g-3-2', text: 'All disputes subject to jurisdiction of courts in Raisen, Madhya Pradesh only.' },
        ],
      },
    ],
    isBuiltIn: true,
  },
  {
    id: 'preset-general-supply',
    name: 'General Karm Enterprises Supply & Service T&C',
    category: 'general',
    description: 'Clean default T&C block for general industrial materials, hardware, and site services.',
    sections: [
      {
        id: 'sec-gen-1',
        number: '1',
        title: 'Payment Terms',
        clauses: [
          { id: 'gen-1-1', text: 'Payment due within 15 days from date of delivery / invoice unless otherwise agreed in the Purchase Order.' },
          { id: 'gen-1-2', text: 'Payment via NEFT / RTGS / UPI / Cheque in favour of Karm Enterprises.' },
        ],
      },
      {
        id: 'sec-gen-2',
        number: '2',
        title: 'Validity, GST & Jurisdiction',
        clauses: [
          { id: 'gen-2-1', text: 'Quotation valid for 15 days from date of issue. GST @ 18% (CGST 9% + SGST 9%) or IGST charged as applicable.' },
          { id: 'gen-2-2', text: 'Risk passes to buyer upon delivery & acceptance at site. Subject to Raisen, Madhya Pradesh jurisdiction.' },
        ],
      },
    ],
    isBuiltIn: true,
  },
];
