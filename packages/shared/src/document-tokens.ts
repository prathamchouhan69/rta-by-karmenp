// Locked brand, colour-meaning tokens, and single-source company profile
// Sampled directly from KARM-Consolidated-Set.pdf (v1.0).
// Users can choose document status; only the product owner may alter token definitions.

export type ColorTokenRole = 'structure' | 'meaning';

export type StructureColorKey = 'navy' | 'deepNavy' | 'lightBlue' | 'palePanel' | 'midBlue';
export type MeaningColorKey = 'red' | 'amber' | 'teal' | 'grey';
export type ColorTokenKey = StructureColorKey | MeaningColorKey;

export interface ColorTokenDefinition {
  key: ColorTokenKey;
  name: string;
  role: ColorTokenRole;
  hex: string;
  borderHex: string;
  fillHex: string;
  textOnFillHex: string;
  textOnBadgeHex: string;
  contrastLabel: string;
  iconLabel: string;
  purpose: string;
  allowedUsage: string;
  locked: true;
}

export const KARM_COLOR_TOKENS: Readonly<Record<ColorTokenKey, ColorTokenDefinition>> = Object.freeze({
  navy: {
    key: 'navy',
    name: 'Navy',
    role: 'structure',
    hex: '#24425F',
    borderHex: '#24425F',
    fillHex: '#24425F',
    textOnFillHex: '#FFFFFF',
    textOnBadgeHex: '#FFFFFF',
    contrastLabel: '10.3:1',
    iconLabel: '■',
    purpose: 'Primary structural bars',
    allowedUsage: 'Info bar, footer, totals rows, Terms & Conditions header bar (white text only).',
    locked: true,
  },
  deepNavy: {
    key: 'deepNavy',
    name: 'Deep Navy',
    role: 'structure',
    hex: '#1F344A',
    borderHex: '#1F344A',
    fillHex: '#1F344A',
    textOnFillHex: '#FFFFFF',
    textOnBadgeHex: '#FFFFFF',
    contrastLabel: '12.7:1',
    iconLabel: '■',
    purpose: 'Primary figure & title emphasis',
    allowedUsage: 'GRAND TOTAL bar and main document title text.',
    locked: true,
  },
  lightBlue: {
    key: 'lightBlue',
    name: 'Light Blue',
    role: 'structure',
    hex: '#D8E5EF',
    borderHex: '#B8CBDC',
    fillHex: '#D8E5EF',
    textOnFillHex: '#1F344A',
    textOnBadgeHex: '#1F344A',
    contrastLabel: '10.1:1',
    iconLabel: '■',
    purpose: 'Table headings',
    allowedUsage: 'Item table headers, bank table headers, and column headings only.',
    locked: true,
  },
  palePanel: {
    key: 'palePanel',
    name: 'Pale Panel',
    role: 'structure',
    hex: '#F4F7FA',
    borderHex: '#C9D6E3',
    fillHex: '#F4F7FA',
    textOnFillHex: '#1F344A',
    textOnBadgeHex: '#1F344A',
    contrastLabel: '12.0:1',
    iconLabel: '■',
    purpose: 'Information panels',
    allowedUsage: 'Bill To, Ship To / Site, reference grid, bank details, and alternate table rows.',
    locked: true,
  },
  midBlue: {
    key: 'midBlue',
    name: 'Mid Blue',
    role: 'structure',
    hex: '#2F65A0',
    borderHex: '#2F65A0',
    fillHex: '#EAF1F8',
    textOnFillHex: '#1F344A',
    textOnBadgeHex: '#FFFFFF',
    contrastLabel: '6.08:1',
    iconLabel: 'ℹ',
    purpose: 'Neutral information tags',
    allowedUsage: 'GST applicability, copy type (ORIGINAL FOR RECIPIENT), supply category tags.',
    locked: true,
  },
  red: {
    key: 'red',
    name: 'Alert Red',
    role: 'meaning',
    hex: '#B8421F',
    borderHex: '#B8421F',
    fillHex: '#FDF0EC',
    textOnFillHex: '#8F2D12',
    textOnBadgeHex: '#FFFFFF',
    contrastLabel: '5.31:1 / 7.9:1',
    iconLabel: '⚠',
    purpose: 'ALERT / URGENT / BLOCKING',
    allowedUsage: 'Urgent work notices, overdue payment, missing mandatory GSTIN/PO, expired validity, REVISED & EXECUTED, duplicate issue block.',
    locked: true,
  },
  amber: {
    key: 'amber',
    name: 'Attention Amber',
    role: 'meaning',
    hex: '#E0882F',
    borderHex: '#E0882F',
    fillHex: '#FDF2E3',
    textOnFillHex: '#8F4E0E',
    textOnBadgeHex: '#1F344A',
    contrastLabel: '6.3:1 / 6.7:1',
    iconLabel: '!',
    purpose: 'WARNING / ATTENTION',
    allowedUsage: 'Notice boxes, validity ending in <=3 days, PO pending, payment due soon, unverified HSN ("uncertain"), duplicate draft warning.',
    locked: true,
  },
  teal: {
    key: 'teal',
    name: 'Brand Teal',
    role: 'meaning',
    hex: '#177474',
    borderHex: '#177474',
    fillHex: '#EAF5F5',
    textOnFillHex: '#115858',
    textOnBadgeHex: '#FFFFFF',
    contrastLabel: '5.35:1 / 8.2:1',
    iconLabel: '✓',
    purpose: 'SUCCESS / APPROVED / COMPLETED',
    allowedUsage: 'QUOTATION ISSUED, PAID, DELIVERED, APPROVED, verified HSN. Replaces green everywhere.',
    locked: true,
  },
  grey: {
    key: 'grey',
    name: 'Neutral Grey',
    role: 'meaning',
    hex: '#5B6773',
    borderHex: '#8E99A4',
    fillHex: '#F1F4F7',
    textOnFillHex: '#3F4954',
    textOnBadgeHex: '#FFFFFF',
    contrastLabel: '5.75:1 / 9.1:1',
    iconLabel: '•',
    purpose: 'SECONDARY / DRAFT / CANCELLED',
    allowedUsage: 'Helper text, field labels, DRAFT, CANCELLED, and superseded revisions.',
    locked: true,
  },
});

export type DocumentSemanticStatus =
  | 'draft'
  | 'cancelled'
  | 'superseded'
  | 'issued'
  | 'approved'
  | 'paid'
  | 'delivered'
  | 'pending'
  | 'due_soon'
  | 'needs_review'
  | 'urgent'
  | 'overdue'
  | 'expired'
  | 'missing_data'
  | 'revised_executed';

export interface StatusTagStyle {
  status: DocumentSemanticStatus;
  label: string;
  tokenKey: ColorTokenKey;
  icon: string;
}

export const STATUS_TAG_MAP: Readonly<Record<DocumentSemanticStatus, StatusTagStyle>> = Object.freeze({
  draft: { status: 'draft', label: 'DRAFT', tokenKey: 'grey', icon: '•' },
  cancelled: { status: 'cancelled', label: 'CANCELLED', tokenKey: 'grey', icon: '×' },
  superseded: { status: 'superseded', label: 'SUPERSEDED', tokenKey: 'grey', icon: '↺' },
  issued: { status: 'issued', label: 'ISSUED', tokenKey: 'teal', icon: '✓' },
  approved: { status: 'approved', label: 'APPROVED', tokenKey: 'teal', icon: '✓' },
  paid: { status: 'paid', label: 'PAID', tokenKey: 'teal', icon: '✓' },
  delivered: { status: 'delivered', label: 'DELIVERED', tokenKey: 'teal', icon: '✓' },
  pending: { status: 'pending', label: 'PENDING', tokenKey: 'amber', icon: '!' },
  due_soon: { status: 'due_soon', label: 'DUE SOON', tokenKey: 'amber', icon: '!' },
  needs_review: { status: 'needs_review', label: 'NEEDS REVIEW', tokenKey: 'amber', icon: '!' },
  urgent: { status: 'urgent', label: 'URGENT', tokenKey: 'red', icon: '⚠' },
  overdue: { status: 'overdue', label: 'OVERDUE', tokenKey: 'red', icon: '⚠' },
  expired: { status: 'expired', label: 'EXPIRED', tokenKey: 'red', icon: '⚠' },
  missing_data: { status: 'missing_data', label: 'MISSING MANDATORY DATA', tokenKey: 'red', icon: '⚠' },
  revised_executed: { status: 'revised_executed', label: 'REVISED & EXECUTED', tokenKey: 'red', icon: '⚠' },
});

export interface KarmCompanySettings {
  id: string;
  legalName: string;
  tagline: string;
  registeredAddress: string;
  footerAddress: string;
  gstin: string;
  pan: string;
  email: string;
  phone: string;
  signatoryName: string;
  signatoryRole: string;
  bankAccountName: string;
  bankAccountNumber: string;
  bankIfsc: string;
  bankNameBranch: string;
  bankBranchAddress: string;
  bankAccountType: string;
  upiPhonePe: string;
  logoLightBgUrl: string;
  logoDarkBgUrl: string;
  watermarkLightBgUrl: string;
  watermarkDarkBgUrl: string;
  watermarkOpacity: number;
}

export const KARM_COMPANY_PROFILE: KarmCompanySettings = {
  id: 'default',
  legalName: 'KARM ENTERPRISES',
  tagline: 'BUILDING TRUST, DELIVERING STRENGTH. POWERING PROJECTS.',
  registeredAddress: 'H No 65, Ward 08, Pal Mohalla, Mandideep, Raisen, Madhya Pradesh - 462046',
  footerAddress: 'H No 65, Ward 08, Pal Mohalla, Mandideep, Raisen, MP - 462046',
  gstin: '23CVNPC6543E1ZR',
  pan: 'CVNPC6543E',
  email: 'KARMENTERPRISES69@GMAIL.COM',
  phone: '+91 9111446847',
  signatoryName: 'Pratham Chouhan',
  signatoryRole: 'Proprietor · Authorised Signatory',
  bankAccountName: 'KARM ENTERPRISES',
  bankAccountNumber: '24380210004654',
  bankIfsc: 'UCBA0002438',
  bankNameBranch: 'UCO Bank, Mandideep',
  bankBranchAddress: 'Plot No. B-200, Indra Nagar, Mandideep, MP 461046',
  bankAccountType: 'CAA (Current Account)',
  upiPhonePe: '+91 9111446847',
  logoLightBgUrl: '/karm-logo-transparent.png',
  logoDarkBgUrl: '/karm-symbol-white.png',
  watermarkLightBgUrl: '/karm-watermark-dotmatrix-blue.png',
  watermarkDarkBgUrl: '/karm-watermark-dotmatrix-light.png',
  watermarkOpacity: 0.07,
};
