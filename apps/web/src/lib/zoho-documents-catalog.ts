export interface ZohoDocKindSpec {
  id: string;
  entity: string;
  label: string;
  shortLabel: string;
  group: 'Sales' | 'Purchases' | 'Accounting';
  partyRole: 'customer' | 'vendor' | 'none';
  numberField: string;
  idField: string;
  supportsPdf: boolean;
  supportsConvertToInvoice?: boolean;
  supportsVoid?: boolean;
}

export const ZOHO_ACCOUNTING_KINDS: readonly ZohoDocKindSpec[] = [
  { id: 'invoices', entity: 'invoices', label: 'Tax Invoice', shortLabel: 'Invoice', group: 'Sales', partyRole: 'customer', numberField: 'invoice_number', idField: 'invoice_id', supportsPdf: true, supportsVoid: true },
  { id: 'estimates', entity: 'estimates', label: 'Quotation / Estimate', shortLabel: 'Quotation', group: 'Sales', partyRole: 'customer', numberField: 'estimate_number', idField: 'estimate_id', supportsPdf: true, supportsConvertToInvoice: true },
  { id: 'salesorders', entity: 'salesorders', label: 'Sales Order', shortLabel: 'Sales Order', group: 'Sales', partyRole: 'customer', numberField: 'salesorder_number', idField: 'salesorder_id', supportsPdf: true, supportsConvertToInvoice: true },
  { id: 'deliverychallans', entity: 'deliverychallans', label: 'Delivery Challan', shortLabel: 'Challan', group: 'Sales', partyRole: 'customer', numberField: 'deliverychallan_number', idField: 'deliverychallan_id', supportsPdf: true },
  { id: 'creditnotes', entity: 'creditnotes', label: 'Credit Note', shortLabel: 'Credit Note', group: 'Sales', partyRole: 'customer', numberField: 'creditnote_number', idField: 'creditnote_id', supportsPdf: true },
  { id: 'customerpayments', entity: 'customerpayments', label: 'Customer Payment', shortLabel: 'Receipt', group: 'Sales', partyRole: 'customer', numberField: 'payment_number', idField: 'payment_id', supportsPdf: true },
  { id: 'retainerinvoices', entity: 'retainerinvoices', label: 'Retainer Invoice', shortLabel: 'Retainer', group: 'Sales', partyRole: 'customer', numberField: 'retainerinvoice_number', idField: 'retainerinvoice_id', supportsPdf: true },
  { id: 'purchaseorders', entity: 'purchaseorders', label: 'Purchase Order', shortLabel: 'PO', group: 'Purchases', partyRole: 'vendor', numberField: 'purchaseorder_number', idField: 'purchaseorder_id', supportsPdf: true },
  { id: 'bills', entity: 'bills', label: 'Vendor Bill', shortLabel: 'Bill', group: 'Purchases', partyRole: 'vendor', numberField: 'bill_number', idField: 'bill_id', supportsPdf: true },
  { id: 'vendorcredits', entity: 'vendorcredits', label: 'Vendor Credit', shortLabel: 'Vendor Credit', group: 'Purchases', partyRole: 'vendor', numberField: 'vendor_credit_number', idField: 'vendor_credit_id', supportsPdf: true },
  { id: 'vendorpayments', entity: 'vendorpayments', label: 'Vendor Payment', shortLabel: 'Payout', group: 'Purchases', partyRole: 'vendor', numberField: 'payment_number', idField: 'payment_id', supportsPdf: true },
  { id: 'expenses', entity: 'expenses', label: 'Expense', shortLabel: 'Expense', group: 'Accounting', partyRole: 'vendor', numberField: 'reference_number', idField: 'expense_id', supportsPdf: true },
  { id: 'journals', entity: 'journals', label: 'Manual Journal', shortLabel: 'Journal', group: 'Accounting', partyRole: 'none', numberField: 'journal_number', idField: 'journal_id', supportsPdf: true },
];

export interface ZohoReportTileSpec {
  id: string;
  label: string;
  description: string;
  zohoUrl: string;
}

export const ZOHO_ONLY_REPORT_TILES: readonly ZohoReportTileSpec[] = [
  { id: 'balance-sheet', label: 'Balance Sheet', description: 'Statutory assets, liabilities, and equity statement.', zohoUrl: 'https://books.zoho.in/app#/reports/balancesheet' },
  { id: 'profit-loss', label: 'Profit & Loss Statement', description: 'Official operating income and expense ledger.', zohoUrl: 'https://books.zoho.in/app#/reports/profitandloss' },
  { id: 'trial-balance', label: 'Trial Balance', description: 'Full debit/credit account balancing report.', zohoUrl: 'https://books.zoho.in/app#/reports/trialbalance' },
  { id: 'gst-ledger', label: 'GST Ledger & GSTR Returns', description: 'GSTR-1, GSTR-3B, ITC, and GST filing workspace.', zohoUrl: 'https://books.zoho.in/app#/reports/gst' },
  { id: 'audit-trail', label: 'Audit Trail & Activity Logs', description: 'Immutable bookkeeper change history.', zohoUrl: 'https://books.zoho.in/app#/reports/activitylogs' },
  { id: 'customer-statements', label: 'Customer Ledger Statements', description: 'Running customer account statements with ageing.', zohoUrl: 'https://books.zoho.in/app#/reports/customerbalances' },
  { id: 'vendor-statements', label: 'Vendor Ledger Statements', description: 'Running vendor payable statements.', zohoUrl: 'https://books.zoho.in/app#/reports/vendorbalances' },
];

export const INDIAN_GST_STATES: readonly string[] = [
  'Madhya Pradesh (23)',
  'Maharashtra (27)',
  'Gujarat (24)',
  'Rajasthan (08)',
  'Uttar Pradesh (09)',
  'Chhattisgarh (22)',
  'Delhi (07)',
  'Karnataka (29)',
  'Telangana (36)',
  'Tamil Nadu (33)',
  'Haryana (06)',
  'West Bengal (19)',
];

export const ZOHO_TAX_OPTIONS: readonly { id: string; label: string }[] = [
  { id: 'tax-gst-18', label: 'GST 18% (Zoho Tax ID)' },
  { id: 'tax-gst-12', label: 'GST 12% (Zoho Tax ID)' },
  { id: 'tax-gst-5', label: 'GST 5% (Zoho Tax ID)' },
  { id: 'tax-gst-28', label: 'GST 28% (Zoho Tax ID)' },
  { id: 'tax-igst-18', label: 'IGST 18% (Zoho Tax ID)' },
  { id: 'tax-exempt', label: 'GST Exempt / Nil Rated' },
];

export interface TermsPreset {
  id: string;
  label: string;
  ownerApproved?: boolean;
  body: string;
}

const OWNER_QUOTATION_8_CLAUSES = `1. Prices quoted are ex-quarry / site delivered as specified per line item and exclude GST unless expressly stated.
2. Material weighment at Karm Enterprises calibrated weighbridge shall be final and binding for billing.
3. Unloading access, safe approach road, and site clearance shall be arranged by the buyer prior to dispatch.
4. Payment terms are strictly as agreed on the order confirmation; overdue balances may pause subsequent dispatches.
5. Royalty passes, transit permits, and statutory levies prevailing on the dispatch date shall apply as per government notification.
6. Any quantity or quality discrepancy must be reported in writing at the time of delivery before vehicle release.
7. Delivery schedules are subject to quarry operations, weather conditions, and force majeure events.
8. All disputes are subject to Bhopal, Madhya Pradesh jurisdiction only.`;

export function getTermsPresetsForKind(entity: string): TermsPreset[] {
  const draftBanner = 'DRAFT – owner to review. Not legal advice.\n';
  if (entity === 'estimates') {
    return [
      {
        id: 'est-owner-8',
        label: 'Owner Standard Quotation (8 Clauses)',
        ownerApproved: true,
        body: OWNER_QUOTATION_8_CLAUSES,
      },
      {
        id: 'est-infra-epc',
        label: 'EPC / Highway Supply Quotation (Draft)',
        body: `${draftBanner}1. Validity is limited to the calendar window shown above.\n2. Rates follow quarry royalty and diesel index prevailing at dispatch.\n3. GST and statutory levies are charged separately as calculated in Zoho Books.`,
      },
      {
        id: 'est-spot',
        label: 'Spot / Immediate Dispatch Quotation (Draft)',
        body: `${draftBanner}1. Spot quotation subject to stock availability at confirmation.\n2. Weighbridge slip accompanies every tipper load.\n3. Settlement prior to or on delivery as agreed.`,
      },
    ];
  }

  return [
    {
      id: `${entity}-standard`,
      label: 'Standard Commercial Terms (Draft)',
      body: `${draftBanner}1. Goods/services supplied strictly against confirmed purchase/work reference.\n2. All tax calculations and totals are governed by the official Zoho Books tax document.\n3. Subject to Bhopal, Madhya Pradesh jurisdiction.`,
    },
    {
      id: `${entity}-site-supply`,
      label: 'Quarry & Bulk Material Supply (Draft)',
      body: `${draftBanner}1. Weighbridge slip and delivery challan form proof of delivery.\n2. Buyer is responsible for safe unloading approach at site.\n3. Disputes must be raised in writing within agreed inspection period.`,
    },
    {
      id: `${entity}-minimal`,
      label: 'Concise Accounting Note (Draft)',
      body: `${draftBanner}1. Please quote the document number on NEFT/RTGS remittances.\n2. Statutory GST compliance as per Zoho Books record.`,
    },
  ];
}
