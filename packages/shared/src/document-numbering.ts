// Zoho Books-compatible configurable document numbering engine.
// Numbers are never hardcoded: users can configure series, prefixes, separators,
// year codes, padding, and per-document auto/manual overrides & revision suffixes.

export type TemplateDocumentType =
  | 'Tax Invoice'
  | 'Delivery Challan'
  | 'Quotation'
  | 'Purchase Order'
  | 'Credit Note'
  | 'Proforma'
  | 'Payment Reminder'
  | 'Report';

export type ZohoSyncStatus = 'synced' | 'pending_approval' | 'manual_zoho_required' | 'local_only';

export interface DocumentNumberSeries {
  id: string;
  seriesName: string;
  documentType: TemplateDocumentType;
  prefix: string;
  separator: '' | '-';
  yearCode: string;
  padding: number;
  nextNumber: number;
  highestUsedNumber: number;
  isDefault: boolean;
  branchOrProject?: string;
  zohoSyncStatus: ZohoSyncStatus;
  zohoBooksEntity: 'invoices' | 'estimates' | 'deliverychallans' | 'purchaseorders' | 'creditnotes' | 'custom';
  zohoApiWritable: boolean;
  zohoSettingsScreen: string;
  updatedAt: string;
}

export const DEFAULT_NUMBER_SERIES: DocumentNumberSeries[] = [
  {
    id: 'series-tax-invoice-default',
    seriesName: 'Tax Invoice (Default)',
    documentType: 'Tax Invoice',
    prefix: 'INV-KE-',
    separator: '',
    yearCode: '27',
    padding: 4,
    nextNumber: 33, // Next after INV-KE-270032
    highestUsedNumber: 32,
    isDefault: true,
    zohoSyncStatus: 'synced',
    zohoBooksEntity: 'invoices',
    zohoApiWritable: true,
    zohoSettingsScreen: 'Zoho Books → Settings → Preferences → Invoices → Transaction Number Series',
    updatedAt: '2026-12-05T00:00:00+05:30',
  },
  {
    id: 'series-challan-default',
    seriesName: 'Delivery Challan (Default)',
    documentType: 'Delivery Challan',
    prefix: 'KE-CM-A',
    separator: '',
    yearCode: '',
    padding: 5,
    nextNumber: 26, // Next after KE-CM-A00025
    highestUsedNumber: 25,
    isDefault: true,
    zohoSyncStatus: 'manual_zoho_required',
    zohoBooksEntity: 'deliverychallans',
    zohoApiWritable: false,
    zohoSettingsScreen: 'Zoho Books → Settings → Preferences → Delivery Challans → Transaction Number Series',
    updatedAt: '2026-12-05T00:00:00+05:30',
  },
  {
    id: 'series-quotation-default',
    seriesName: 'Quotation (Standard Compact)',
    documentType: 'Quotation',
    prefix: 'KE-CM-QT',
    separator: '',
    yearCode: '26',
    padding: 4,
    nextNumber: 27, // Next after KE-CM-QT260026
    highestUsedNumber: 26,
    isDefault: true,
    zohoSyncStatus: 'synced',
    zohoBooksEntity: 'estimates',
    zohoApiWritable: true,
    zohoSettingsScreen: 'Zoho Books → Settings → Preferences → Quotes → Transaction Number Series',
    updatedAt: '2026-12-05T00:00:00+05:30',
  },
  {
    id: 'series-quotation-paver',
    seriesName: 'Quotation (Hyphenated Paver / DBL)',
    documentType: 'Quotation',
    prefix: 'KE-CM-QT',
    separator: '-',
    yearCode: '26',
    padding: 4,
    nextNumber: 55, // Next after KE-CM-QT-260054
    highestUsedNumber: 54,
    isDefault: false,
    branchOrProject: 'Paver Block / CWS Mandideep',
    zohoSyncStatus: 'manual_zoho_required',
    zohoBooksEntity: 'estimates',
    zohoApiWritable: false,
    zohoSettingsScreen: 'Zoho Books → Settings → Preferences → Quotes → Multiple Transaction Number Series',
    updatedAt: '2026-12-05T00:00:00+05:30',
  },
  {
    id: 'series-po-default',
    seriesName: 'Purchase Order (Default)',
    documentType: 'Purchase Order',
    prefix: 'KE-PO-',
    separator: '',
    yearCode: '26',
    padding: 4,
    nextNumber: 1,
    highestUsedNumber: 0,
    isDefault: true,
    zohoSyncStatus: 'synced',
    zohoBooksEntity: 'purchaseorders',
    zohoApiWritable: true,
    zohoSettingsScreen: 'Zoho Books → Settings → Preferences → Purchase Orders → Transaction Number Series',
    updatedAt: '2026-12-05T00:00:00+05:30',
  },
  {
    id: 'series-credit-note-default',
    seriesName: 'Credit Note (Default)',
    documentType: 'Credit Note',
    prefix: 'KE-CN-',
    separator: '',
    yearCode: '26',
    padding: 4,
    nextNumber: 1,
    highestUsedNumber: 0,
    isDefault: true,
    zohoSyncStatus: 'synced',
    zohoBooksEntity: 'creditnotes',
    zohoApiWritable: true,
    zohoSettingsScreen: 'Zoho Books → Settings → Preferences → Credit Notes → Transaction Number Series',
    updatedAt: '2026-12-05T00:00:00+05:30',
  },
  {
    id: 'series-proforma-default',
    seriesName: 'Proforma Invoice (Default)',
    documentType: 'Proforma',
    prefix: 'KE-PI-',
    separator: '',
    yearCode: '26',
    padding: 4,
    nextNumber: 1,
    highestUsedNumber: 0,
    isDefault: true,
    zohoSyncStatus: 'local_only',
    zohoBooksEntity: 'custom',
    zohoApiWritable: false,
    zohoSettingsScreen: 'Zoho Books → Settings → Preferences → Quotes / Retainer Invoices',
    updatedAt: '2026-12-05T00:00:00+05:30',
  },
  {
    id: 'series-reminder-default',
    seriesName: 'Payment Reminder (Default)',
    documentType: 'Payment Reminder',
    prefix: 'KE-RM-',
    separator: '',
    yearCode: '26',
    padding: 4,
    nextNumber: 1,
    highestUsedNumber: 0,
    isDefault: true,
    zohoSyncStatus: 'local_only',
    zohoBooksEntity: 'custom',
    zohoApiWritable: false,
    zohoSettingsScreen: 'Zoho Books → Settings → Reminders',
    updatedAt: '2026-12-05T00:00:00+05:30',
  },
  {
    id: 'series-report-default',
    seriesName: 'Report (Default)',
    documentType: 'Report',
    prefix: 'KE-RP-',
    separator: '',
    yearCode: '26',
    padding: 4,
    nextNumber: 1,
    highestUsedNumber: 0,
    isDefault: true,
    zohoSyncStatus: 'local_only',
    zohoBooksEntity: 'custom',
    zohoApiWritable: false,
    zohoSettingsScreen: 'Local Report Series (not stored in Zoho Books)',
    updatedAt: '2026-12-05T00:00:00+05:30',
  },
];

export function formatSeriesNumber(
  series: Pick<DocumentNumberSeries, 'prefix' | 'separator' | 'yearCode' | 'padding' | 'nextNumber'>,
  sequenceOverride?: number,
  revisionSuffix?: string,
): string {
  const num = Math.max(1, Math.floor(sequenceOverride ?? series.nextNumber));
  const pad = Math.max(1, Math.min(8, Math.floor(series.padding || 4)));
  const seq = String(num).padStart(pad, '0');
  const cleanPrefix = (series.prefix ?? '').trim();
  const cleanYear = (series.yearCode ?? '').trim();
  const sep = series.separator === '-' ? '-' : '';
  const suffix = (revisionSuffix ?? '').trim();
  // Avoid double-hyphen if prefix already ends with '-'
  const joinedPrefix =
    sep === '-' && cleanPrefix && !cleanPrefix.endsWith('-')
      ? `${cleanPrefix}-`
      : cleanPrefix;
  return `${joinedPrefix}${cleanYear}${seq}${suffix}`;
}

export interface NumberingSafetyCheck {
  warnings: string[];
  blockingErrors: string[];
  duplicateDocIds: string[];
}

export interface MinimalNumberedDoc {
  id: string;
  seriesId?: string;
  documentNumber: string;
  status: string;
}

export function validateDocumentNumber(
  documentNumber: string,
  seriesId: string | undefined,
  currentDocId: string | undefined,
  allDocs: MinimalNumberedDoc[],
): NumberingSafetyCheck {
  const warnings: string[] = [];
  const blockingErrors: string[] = [];
  const duplicateDocIds: string[] = [];

  const clean = documentNumber.trim().toUpperCase();
  if (!clean) {
    blockingErrors.push('Document number cannot be empty.');
    return { warnings, blockingErrors, duplicateDocIds };
  }

  for (const doc of allDocs) {
    if (currentDocId && doc.id === currentDocId) continue;
    if (doc.documentNumber.trim().toUpperCase() === clean) {
      duplicateDocIds.push(doc.id);
      const sameSeries = !seriesId || !doc.seriesId || doc.seriesId === seriesId;
      if (doc.status === 'cancelled') {
        warnings.push(
          `Number ${documentNumber} belongs to a cancelled document (${doc.id}). Cancelled numbers should remain visible in grey and not be reused.`,
        );
        if (sameSeries) {
          blockingErrors.push(`Cannot reuse cancelled number ${documentNumber} within the same series.`);
        }
      } else {
        warnings.push(`Duplicate number detected: ${documentNumber} already exists on document ${doc.id} (${doc.status}).`);
        if (sameSeries) {
          blockingErrors.push(`Duplicate number ${documentNumber} is blocked from issue in this series.`);
        }
      }
    }
  }

  return { warnings, blockingErrors, duplicateDocIds };
}

export function validateSeriesNextNumber(
  series: Pick<DocumentNumberSeries, 'nextNumber' | 'highestUsedNumber' | 'prefix' | 'separator' | 'yearCode' | 'padding'>,
): string[] {
  const warnings: string[] = [];
  if (series.nextNumber <= series.highestUsedNumber) {
    warnings.push(
      `Next number (${series.nextNumber}) is at or below the highest used number (${series.highestUsedNumber}). Preview "${formatSeriesNumber(series)}" may collide with an existing document.`,
    );
  }
  if (!series.prefix.trim()) {
    warnings.push('Prefix is blank — consider keeping a short prefix such as INV-KE- or KE-CM-QT.');
  }
  return warnings;
}
