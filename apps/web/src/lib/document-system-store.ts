import {
  DEFAULT_DOCUMENT_TEMPLATE_V1,
  DEFAULT_NUMBER_SERIES,
  DEFAULT_TC_PRESETS,
  KARM_COMPANY_PROFILE,
  REFERENCE_DOCUMENTS,
  formatIstDate,
  formatSeriesNumber,
  validateDocumentNumber,
  type DocumentAuditEntry,
  type DocumentNumberSeries,
  type DocumentTemplateJson,
  type KarmCompanySettings,
  type KarmDocument,
  type TermsPreset,
} from '@karm/shared';

export interface DocumentSystemState {
  template: DocumentTemplateJson;
  company: KarmCompanySettings;
  series: DocumentNumberSeries[];
  presets: TermsPreset[];
  documents: KarmDocument[];
  audit: DocumentAuditEntry[];
}

const STORAGE_KEY = 'karm-doc-system-v1';

export function buildSeedDocumentSystemState(): DocumentSystemState {
  return {
    template: structuredClone(DEFAULT_DOCUMENT_TEMPLATE_V1),
    company: structuredClone(KARM_COMPANY_PROFILE),
    series: structuredClone(DEFAULT_NUMBER_SERIES),
    presets: structuredClone(DEFAULT_TC_PRESETS),
    documents: structuredClone(REFERENCE_DOCUMENTS),
    audit: [
      {
        id: 'audit-seed-1',
        timestampIst: `${formatIstDate()} 20:00 IST`,
        actor: 'Pratham Chouhan',
        action: 'template_initialized',
        targetId: 'karm-default-v1',
        targetNumber: 'v1.0',
        field: 'Default Document Template',
        after: 'KARM-Consolidated-Set.pdf (v1.0) seeded with 6 reference documents',
        reason: 'Initial template registration',
      },
    ],
  };
}

export function loadLocalDocumentSystem(): DocumentSystemState {
  if (typeof window === 'undefined') return buildSeedDocumentSystemState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = buildSeedDocumentSystemState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<DocumentSystemState>;
    const seed = buildSeedDocumentSystemState();
    return {
      template: parsed.template ?? seed.template,
      company: parsed.company ?? seed.company,
      series: Array.isArray(parsed.series) && parsed.series.length > 0 ? parsed.series : seed.series,
      presets: Array.isArray(parsed.presets) && parsed.presets.length > 0 ? parsed.presets : seed.presets,
      documents: Array.isArray(parsed.documents) && parsed.documents.length > 0 ? parsed.documents : seed.documents,
      audit: Array.isArray(parsed.audit) ? parsed.audit : seed.audit,
    };
  } catch {
    return buildSeedDocumentSystemState();
  }
}

export function saveLocalDocumentSystem(state: DocumentSystemState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota failures
  }
}

export function nowIstAuditStamp(): string {
  const now = new Date();
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  return `${formatIstDate(now)} ${time} IST`;
}

export function nextRevisionLetter(current?: string): string {
  const clean = String(current || '').trim().toUpperCase();
  if (!clean) return 'B';
  const code = clean.charCodeAt(clean.length - 1);
  if (code >= 65 && code < 90) return clean.slice(0, -1) + String.fromCharCode(code + 1);
  return `${clean}2`;
}

export function createBlankDocument(
  type: KarmDocument['documentType'],
  series: DocumentNumberSeries,
  company: KarmCompanySettings,
  presets: TermsPreset[],
): KarmDocument {
  const todayIst = formatIstDate();
  const validTillDate = new Date(Date.now() + 15 * 86_400_000);
  const validTillIst = formatIstDate(validTillDate);
  const defaultPreset =
    type === 'Quotation'
      ? presets.find((p) => p.category === 'general') ?? presets[0]
      : undefined;

  const isChallan = type === 'Delivery Challan';
  const docNumber = formatSeriesNumber(series);

  return {
    id: `doc-draft-${Date.now()}`,
    documentType: type,
    templateId: 'karm-default-v1',
    templateVersion: 'v1.0',
    seriesId: series.id,
    numberingMode: 'auto',
    documentNumber: docNumber,
    subtitle: `Supply of Materials / Services — ${type}`,
    status: 'draft',
    ...(type === 'Tax Invoice'
      ? { copyTag: 'ORIGINAL FOR RECIPIENT' }
      : isChallan
        ? { copyTag: 'NOT A TAX INVOICE' }
        : {}),
    ...(!isChallan ? { gstTag: 'GST @ 18% (9+9) APPLICABLE' } : {}),
    statusBadgeLabel: 'DRAFT',
    billTo: {
      name: 'Dilip Buildcon Ltd.',
      addressLines: ['Bhopal / Mandideep, Madhya Pradesh'],
      gstin: '23AACCD6124B1ZE',
      pan: 'AACCD6124B',
    },
    shipTo: {
      name: 'DBL Site, Mandideep',
      addressLines: ['Madhya Pradesh (23)'],
      siteContact: 'Mr Manish',
    },
    documentDate: todayIst,
    ...(type === 'Quotation' || type === 'Proforma' ? { validTill: validTillIst } : {}),
    ...(type === 'Tax Invoice' ? { dueDate: validTillIst, poNumber: '' } : {}),
    ...(type === 'Quotation' ? { validityLabel: '15 days', basisLabel: 'Supply Only • Per Unit excl. GST' } : {}),
    placeOfSupply: 'Madhya Pradesh (23)',
    preparedBy: company.signatoryName,
    reverseCharge: 'No',
    subject: `${type} for supply of materials as per site requirement.`,
    scopeOfSupply: 'Supply and delivery at site as per specifications below.',
    taxMode: isChallan ? 'exempt' : 'cgst_sgst',
    showSizeColumn: type === 'Quotation' || isChallan,
    showRateColumns: !isChallan,
    currencyDisplaySymbol: '₹',
    wordsCurrencyPrefix: 'Rupees',
    lines: [
      {
        id: `line-${Date.now()}`,
        description: 'Hexagonal Grey Paver Block - M-40, 80mm',
        subDescription: 'Supply of M-40 grade 80mm paver blocks · FOR site delivery',
        hsn: '68101190',
        size: '80mm M-40',
        quantity: 100,
        unit: 'Sq. Ft.',
        rate: 45.0,
        gstPercent: isChallan ? 0 : 18,
      },
    ],
    notes: isChallan
      ? [
          'Quantities and specifications received in good condition are to be confirmed by the receiver signature below.',
          'This Delivery Challan is issued for transport of goods and does not constitute a Tax Invoice.',
        ]
      : [
          'All rates are exclusive of GST. GST @ 18% (CGST 9% + SGST 9%) applicable.',
          'Subject to Raisen, Madhya Pradesh jurisdiction.',
        ],
    termsSections: defaultPreset ? structuredClone(defaultPreset.sections) : [],
    termsLayout: type === 'Quotation' ? 'compact_inline_then_page2' : 'notes_only',
    ...(type === 'Quotation'
      ? {
          acceptanceWording: `Please sign and return a copy or issue a Purchase Order (PO) referencing quote no. ${docNumber} to confirm acceptance.`,
          certifyWording:
            'We hereby certify that the prices, specifications and terms in this quotation are true and correct to the best of our knowledge.',
          clientSignatoryLabel: 'Authorised Signatory & Stamp (Client)',
        }
      : {}),
    includeBankDetails: !isChallan,
    lockedAfterIssue: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function validateBeforeIssue(doc: KarmDocument, allDocs: KarmDocument[]): string[] {
  const numCheck = validateDocumentNumber(doc.documentNumber, doc.seriesId, doc.id, allDocs);
  return numCheck.blockingErrors;
}
