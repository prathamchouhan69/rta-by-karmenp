import { REFERENCES } from '../data/references';
import type { WorkspaceSnapshot } from './types';

/**
 * Blank, live-only starting state. Contains no sample or cached figures: the UI
 * must show blocking loading/empty states until real Zoho/KARM records arrive.
 */
export const EMPTY_LIVE_SNAPSHOT: WorkspaceSnapshot = {
  source: 'practice',
  organization: 'Karm Enterprises',
  operator: '',
  syncedAt: 'Awaiting live sync',
  kpis: [
    { id: 'cash', label: 'Cash & bank', value: '—', raw: 0, unit: 'INR', delta: 'Awaiting live sync', direction: 'flat', caption: 'No live records loaded', tone: 'cyan', spark: [] },
    { id: 'receivables', label: 'Receivables', value: '—', raw: 0, unit: 'INR', delta: 'Awaiting live sync', direction: 'flat', caption: 'No live records loaded', tone: 'amber', spark: [] },
    { id: 'revenue', label: 'Billings', value: '—', raw: 0, unit: 'INR', delta: 'Awaiting live sync', direction: 'flat', caption: 'No live records loaded', tone: 'violet', spark: [] },
    { id: 'gst', label: 'GST payable', value: '—', raw: 0, unit: 'INR', delta: 'Awaiting live sync', direction: 'flat', caption: 'No live records loaded', tone: 'rose', spark: [] },
  ],
  invoices: [],
  bills: [],
  bank: [],
  projects: [],
  fleet: [],
  materials: [],
  gates: [],
  team: [],
  clients: [],
  documents: [],
  activity: [],
  insights: [],
  dispatches: [],
  cashflow: [],
  receivables: [],
  revenue: [],
  references: REFERENCES,
};

export const EMPTY_FLUX_GREETING =
  'Connect a live Zoho Books session to see real figures. I never substitute sample or cached financial data.';
