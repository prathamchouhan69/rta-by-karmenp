import {
  Activity,
  BarChart3,
  Boxes,
  Building2,
  Compass,
  Factory,
  Files,
  Gauge,
  Globe,
  Handshake,
  HardHat,
  Layers,
  LayoutDashboard,
  Lock,
  Palette,
  Settings,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type RouteKey =
  | 'dashboard'
  | 'today'
  | 'money'
  | 'parity'
  | 'projects'
  | 'fleet'
  | 'materials'
  | 'gates'
  | 'people'
  | 'clients'
  | 'customers'
  | 'vendors'
  | 'documents'
  | 'charts'
  | 'atlas'
  | 'workspace'
  | 'flux'
  | 'agent'
  | 'gallery'
  | 'motion-lab'
  | 'selftest'
  | 'lock'
  | 'settings'
  | 'vitals'
  | 'login';

export interface NavItem {
  key: RouteKey;
  label: string;
  short: string;
  icon: LucideIcon;
  group: 'Core Finance' | 'Operations' | 'System';
  hint: string;
  showcase?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', short: 'Dash', icon: Gauge, group: 'Core Finance', hint: 'Live command center' },
  { key: 'today', label: 'Command deck', short: 'Today', icon: LayoutDashboard, group: 'Core Finance', hint: 'The morning decision stack' },
  { key: 'money', label: 'Money', short: 'Money', icon: Wallet, group: 'Core Finance', hint: 'Zoho Books verbatim ledger' },
  { key: 'parity', label: 'Books Hub', short: 'Hub', icon: Layers, group: 'Core Finance', hint: 'All 19 Zoho parity modules, GST/TDS/MSME & 08:00 briefing' },
  { key: 'documents', label: 'Documents', short: 'Docs', icon: Files, group: 'Core Finance', hint: '13 Zoho accounting kinds & PDF viewer' },
  { key: 'customers', label: 'Customers', short: 'Customers', icon: Building2, group: 'Core Finance', hint: 'Live Zoho customer receivables' },
  { key: 'vendors', label: 'Vendors', short: 'Vendors', icon: Factory, group: 'Core Finance', hint: 'Live Zoho vendor payables' },
  { key: 'flux', label: 'Flux / Agent', short: 'Flux', icon: Sparkles, group: 'Core Finance', hint: 'Daily Copilot, bill scanner, GST reminders & sourcing' },
  { key: 'projects', label: 'Projects', short: 'Sites', icon: HardHat, group: 'Operations', hint: 'Delivery, S-curve & milestones' },
  { key: 'fleet', label: 'Fleet', short: 'Fleet', icon: Truck, group: 'Operations', hint: 'Dispatch, plant & telemetry' },
  { key: 'materials', label: 'Materials', short: 'Stock', icon: Boxes, group: 'Operations', hint: 'Stock, rates & HSN' },
  { key: 'gates', label: 'Gates', short: 'Gates', icon: ShieldCheck, group: 'Operations', hint: 'Statutory approvals & audit' },
  { key: 'people', label: 'People', short: 'People', icon: Users, group: 'Operations', hint: 'Team, load & field presence' },
  { key: 'clients', label: 'Clients', short: 'Clients', icon: Handshake, group: 'Operations', hint: 'Relationships & site history' },
  { key: 'workspace', label: 'Google Workspace', short: 'Workspace', icon: Globe, group: 'Operations', hint: 'Drive, Gmail, Calendar, Sheets & Docs' },
  { key: 'charts', label: 'Charts gallery', short: 'Charts', icon: BarChart3, group: 'System', hint: '25 Zoho-verbatim chart presets', showcase: true },
  { key: 'atlas', label: 'Atlas', short: 'Atlas', icon: Compass, group: 'System', hint: 'Spatial & quarry site atlas', showcase: true },
  { key: 'motion-lab', label: 'Motion Lab', short: 'Motion', icon: Activity, group: 'System', hint: 'Physics springs, depth & governor tiers', showcase: true },
  { key: 'gallery', label: 'Gallery', short: 'Gallery', icon: Palette, group: 'System', hint: 'Design system & component specimens', showcase: true },
  { key: 'selftest', label: 'Self-Test', short: 'Self-Test', icon: Stethoscope, group: 'System', hint: 'On-device PWA & hardware diagnostics', showcase: true },
  { key: 'lock', label: 'Lock desk', short: 'Lock', icon: Lock, group: 'System', hint: 'Operator privacy screen' },
  { key: 'settings', label: 'Settings', short: 'Settings', icon: Settings, group: 'System', hint: 'Workspace, theme, install & security' },
];

export const CORE_NAV_ITEMS: NavItem[] = NAV_ITEMS.filter((item) => !item.showcase);

export const SHOWCASE_NAV_ITEMS: NavItem[] = NAV_ITEMS.filter((item) => Boolean(item.showcase));

export const NAV_GROUPS: Array<{ label: NavItem['group']; items: NavItem[] }> = [
  { label: 'Core Finance', items: CORE_NAV_ITEMS.filter((item) => item.group === 'Core Finance') },
  { label: 'Operations', items: CORE_NAV_ITEMS.filter((item) => item.group === 'Operations') },
  { label: 'System', items: CORE_NAV_ITEMS.filter((item) => item.group === 'System') },
];

export const ROUTE_LABELS: Record<RouteKey, string> = {
  dashboard: 'Dashboard',
  today: 'Command deck',
  money: 'Money',
  parity: 'Books Hub',
  projects: 'Projects',
  fleet: 'Fleet',
  materials: 'Materials',
  gates: 'Gates',
  people: 'People',
  clients: 'Clients',
  customers: 'Customers',
  vendors: 'Vendors',
  documents: 'Documents',
  charts: 'Charts gallery',
  atlas: 'Atlas',
  workspace: 'Google Workspace',
  flux: 'Flux',
  agent: 'Agent',
  gallery: 'Gallery',
  'motion-lab': 'Motion Lab',
  selftest: 'Self-Test',
  lock: 'Lock',
  settings: 'Settings',
  vitals: 'Web Vitals',
  login: 'Sign in',
};

export const MOBILE_ITEMS: NavItem[] = [
  NAV_ITEMS.find((i) => i.key === 'today')!,
  NAV_ITEMS.find((i) => i.key === 'money')!,
  NAV_ITEMS.find((i) => i.key === 'documents')!,
  NAV_ITEMS.find((i) => i.key === 'flux')!,
  NAV_ITEMS.find((i) => i.key === 'settings')!,
];
