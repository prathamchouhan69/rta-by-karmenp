import type { RouteKey } from '../../app/nav';
import { REFS_PART_1 } from './refsPart1';
import { REFS_PART_2 } from './refsPart2';
import { CHARTS_95 } from './charts95';
import type {
  BusinessChartDef,
  MergedWorkflowVisual,
  UsageMatrixRow,
  WorkflowReference,
} from './types';

export const ALL_REFERENCES: WorkflowReference[] = [...REFS_PART_1, ...REFS_PART_2];
export const ALL_CHARTS: BusinessChartDef[] = CHARTS_95;

export const REFERENCE_BY_ID = new Map<number, WorkflowReference>(
  ALL_REFERENCES.map((ref) => [ref.id, ref]),
);

export const CHART_BY_ID = new Map<number, BusinessChartDef>(
  ALL_CHARTS.map((chart) => [chart.id, chart]),
);

export const MERGED_WORKFLOW_VISUALS: MergedWorkflowVisual[] = [
  {
    id: 'notification-sync-beacon',
    title: 'Notification & Sync Beacon',
    subtitle: 'Live Zoho IST heartbeat, sync health, and priority gate pulse',
    screen: 'today',
    domainLabel: 'Command Deck',
    archetype: 'beacon',
    accent: '#22d3ee',
    secondaryAccent: '#60a5fa',
    referenceIds: [65, 145, 59, 117, 57],
    chartIds: [83, 88, 1],
    dataBindingKey: 'sync_beacon',
    actionLabel: 'Inspect overdue & gates',
    actionRoute: 'gates',
    textFallback: 'Sync beacon: shows last IST sync time, live urgent count, and offline queue status.',
    dataHonestyNote: 'Live sync timestamp & urgent count; 30-day historical notification trend is marked uncertain.',
  },
  {
    id: 'live-activity-signal-field',
    title: 'Live Activity & Signal Field',
    subtitle: 'Real-time operational ripples across urgent alerts and background syncs',
    screen: 'today',
    domainLabel: 'Command Deck',
    archetype: 'signal-field',
    accent: '#38bdf8',
    secondaryAccent: '#c084fc',
    referenceIds: [56, 142, 116, 134, 152],
    chartIds: [74, 75],
    dataBindingKey: 'activity_field',
    actionLabel: 'Open Flux briefing',
    actionRoute: 'flux',
    textFallback: 'Activity field: summarises urgent workspace events, active alerts, and background sync state.',
    dataHonestyNote: 'Live alert count connected; long-horizon event log is marked uncertain until server audit connects.',
  },
  {
    id: 'command-os-vitality',
    title: 'Six-Domain Executive Hexagon',
    subtitle: 'Coherent matte overview uniting Business OS, Civil, Finance, Fleet, HR & Clients',
    screen: 'dashboard',
    domainLabel: 'Business OS',
    archetype: 'hexagon',
    accent: '#22d3ee',
    secondaryAccent: '#818cf8',
    referenceIds: [154, 130, 150, 136, 164],
    chartIds: [1, 2, 8, 9],
    dataBindingKey: 'executive_hex',
    actionLabel: 'Open Money ledger',
    actionRoute: 'money',
    textFallback: 'Executive hexagon: compares live Zoho KPIs across six operating domains.',
    dataHonestyNote: 'Zoho KPIs & revenue series verbatim; department budgets & employee productivity are marked uncertain.',
  },
  {
    id: 'schedule-horizon-radar',
    title: 'Schedule Horizon & Task Radar',
    subtitle: 'Daily IST handover cadence across Google Workspace and operational tasks',
    screen: 'workspace',
    domainLabel: 'Google Workspace',
    archetype: 'radar',
    accent: '#38bdf8',
    secondaryAccent: '#a78bfa',
    referenceIds: [113, 114, 115, 64, 77],
    chartIds: [91, 93, 77],
    dataBindingKey: 'schedule_radar',
    actionLabel: 'Review due gates',
    actionRoute: 'gates',
    textFallback: 'Schedule radar: lists upcoming milestones, Workspace sync state, and pending tasks.',
    dataHonestyNote: 'Live gates & tasks connected; automated workflow run-rate is marked uncertain.',
  },
  {
    id: 'quantum-forecast-verification',
    title: 'Quantum Forecast & Verification',
    subtitle: 'Separating verified Zoho ledger facts from uncertain probabilistic bounds',
    screen: 'flux',
    domainLabel: 'Flux / Intelligence',
    archetype: 'quantum-cloud',
    accent: '#a78bfa',
    secondaryAccent: '#22d3ee',
    referenceIds: [129, 118, 125, 127, 166, 121, 128],
    chartIds: [4, 34, 35],
    dataBindingKey: 'quantum_verification',
    actionLabel: 'Inspect Zoho GST & bank',
    actionRoute: 'money',
    textFallback: 'Verification cloud: distinguishes verified Zoho ledger facts from uncertain forecast bounds.',
    dataHonestyNote: 'GST & bank feed verbatim from Zoho Books; forward cash-flow forecast is honestly marked uncertain.',
  },
  {
    id: 'live-accounting-current',
    title: 'Live Accounting Current',
    subtitle: 'Live Zoho Books scanning, money flow current, and overdue collection alerts',
    screen: 'money',
    domainLabel: 'Accounting',
    archetype: 'tesla-eel',
    accent: '#22d3ee',
    secondaryAccent: '#38ccdc',
    referenceIds: [112, 8, 52, 163, 9],
    chartIds: [26, 27, 31, 3],
    dataBindingKey: 'accounting_current',
    actionLabel: 'Review overdue invoices',
    actionRoute: 'money',
    actionSub: 'invoices',
    textFallback: 'Live accounting current: displays Zoho cash flow, P&L, and overdue receivables verbatim.',
    dataHonestyNote: 'All rupee figures come verbatim from Zoho Books with zero client-side money math.',
  },
  {
    id: 'risk-delay-singularity',
    title: 'Risk & Delay Singularity',
    subtitle: 'Critical 90+ day overdue receivables, ageing pressure, and deadline collisions',
    screen: 'money',
    domainLabel: 'Accounting',
    archetype: 'black-hole',
    accent: '#fb7185',
    secondaryAccent: '#fbbf68',
    referenceIds: [140, 135, 92, 147, 141, 143],
    chartIds: [86, 27, 36],
    dataBindingKey: 'risk_singularity',
    actionLabel: 'Open critical Gates',
    actionRoute: 'gates',
    textFallback: 'Risk singularity: highlights overdue receivable buckets and approaching statutory deadlines.',
    dataHonestyNote: 'Overdue receivables & gates live; fixed-asset depreciation schedule is marked uncertain.',
  },
  {
    id: 'payables-reconciliation-shield',
    title: 'Payables & Reconciliation Shield',
    subtitle: 'Unmatched vendor bill isolation, contra settlement, and supplier density',
    screen: 'vendors',
    domainLabel: 'Accounting & Vendors',
    archetype: 'meissner-shield',
    accent: '#38bdf8',
    secondaryAccent: '#38ccdc',
    referenceIds: [132, 133, 131, 155, 144],
    chartIds: [28, 25, 33, 35],
    dataBindingKey: 'payables_shield',
    actionLabel: 'Inspect Zoho bills',
    actionRoute: 'documents',
    textFallback: 'Payables shield: tracks open Zoho vendor bills and bank reconciliation status.',
    dataHonestyNote: 'Vendor bills & bank rows from Zoho Books; debt-to-equity balance-sheet trend is uncertain.',
  },
  {
    id: 'margin-working-capital-discipline',
    title: 'Margin & Working-Capital Discipline',
    subtitle: 'Indian FY cycle standing, operating expense pools, and site-level scrutiny',
    screen: 'money',
    domainLabel: 'Accounting',
    archetype: 'capital-rings',
    accent: '#fbbf68',
    secondaryAccent: '#38ccdc',
    referenceIds: [26, 30, 47, 158, 168],
    chartIds: [32, 29, 30, 7],
    dataBindingKey: 'working_capital',
    actionLabel: 'Explore Accounting charts',
    actionRoute: 'charts',
    textFallback: 'Working-capital discipline: compares verbatim Zoho reserves and expense heads.',
    dataHonestyNote: 'Zoho reserves & expenses live; FY budget targets and unit economics are marked uncertain.',
  },
  {
    id: 'growth-spiral-s-curve',
    title: 'Growth Spiral & S-Curve Trajectory',
    subtitle: 'Compounding civil site completion, milestone billing, and final-10% closure',
    screen: 'projects',
    domainLabel: 'Civil Engineering',
    archetype: 'fibonacci-scurve',
    accent: '#22d3ee',
    secondaryAccent: '#fb7185',
    referenceIds: [66, 106, 160, 161, 108],
    chartIds: [14, 10, 16, 23],
    dataBindingKey: 'projects_scurve',
    actionLabel: 'Open S-Curve charts',
    actionRoute: 'charts',
    textFallback: 'S-curve spiral: reports completion percentages across active Mandideep & Bhopal sites.',
    dataHonestyNote: 'Site completion percentages live; formal BOQ earned-value baseline is marked uncertain.',
  },
  {
    id: 'long-span-schedule-spine',
    title: 'Long-Span Schedule & Milestone Spine',
    subtitle: 'Sequential earthwork-to-handover Gantt spine and plant resource balance',
    screen: 'projects',
    domainLabel: 'Civil Engineering',
    archetype: 'siphonophore-gantt',
    accent: '#38bdf8',
    secondaryAccent: '#f59e0b',
    referenceIds: [16, 17, 80, 79, 157],
    chartIds: [13, 15, 19, 24],
    dataBindingKey: 'projects_gantt',
    actionLabel: 'Inspect Fleet plant',
    actionRoute: 'fleet',
    textFallback: 'Milestone spine: shows site schedule spans, milestone counts, and plant utilisation.',
    dataHonestyNote: 'Active sites & equipment live; daily cubic-metre productivity log is partial/uncertain.',
  },
  {
    id: 'site-quality-material-spectrum',
    title: 'Site Quality & Material Spectrum',
    subtitle: 'Multi-band inspection tiers, structural spec checks, and stop-work safety alerts',
    screen: 'projects',
    domainLabel: 'Civil Engineering',
    archetype: 'spectrum-bar',
    accent: '#f472b6',
    secondaryAccent: '#fb7185',
    referenceIds: [5, 18, 6, 4, 146],
    chartIds: [20, 21],
    dataBindingKey: 'site_quality',
    actionLabel: 'Check safety gates',
    actionRoute: 'gates',
    textFallback: 'Quality spectrum: lists site inspection checks and open safety incident flags.',
    dataHonestyNote: 'Safety gates live; civil QA lab cube-test telemetry is marked uncertain.',
  },
  {
    id: 'delay-freeze-control',
    title: 'Monsoon Freeze & Site Delay Control',
    subtitle: 'Controlled weather holds, standby overhead discipline, and cascade prevention',
    screen: 'projects',
    domainLabel: 'Civil Engineering',
    archetype: 'freeze-gauge',
    accent: '#60a5fa',
    secondaryAccent: '#7dd3fc',
    referenceIds: [46, 45, 50, 43, 44, 100],
    chartIds: [22, 17],
    dataBindingKey: 'delay_freeze',
    actionLabel: 'Check Material stock',
    actionRoute: 'materials',
    textFallback: 'Delay control: identifies weather-paused works and crew reallocation queues.',
    dataHonestyNote: 'Project statuses & site teams live; historical weather-delay telemetry is partial.',
  },
  {
    id: 'material-harvest-inventory-flow',
    title: 'Material Harvest & Inventory Flow',
    subtitle: 'Zero-leakage HSN stock tracking from quarry stone to active site consumption',
    screen: 'materials',
    domainLabel: 'Materials & Stock',
    archetype: 'harvest-flow',
    accent: '#38ccdc',
    secondaryAccent: '#fb923c',
    referenceIds: [41, 94, 95, 96, 97, 99],
    chartIds: [18, 11],
    dataBindingKey: 'materials_flow',
    actionLabel: 'View Fleet dispatches',
    actionRoute: 'fleet',
    textFallback: 'Inventory flow: monitors stock on hand, HSN consumption rows, and reorder triggers.',
    dataHonestyNote: 'Live HSN material rows connected; historical turnover ratio & salvage logs are uncertain.',
  },
  {
    id: 'smart-work-delivery-routing',
    title: 'Smart Work & Delivery Routing',
    subtitle: 'Optimal quarry-to-site pathfinding, non-overlapping zones, and crew task balance',
    screen: 'fleet',
    domainLabel: 'Transportation',
    archetype: 'slime-routing',
    accent: '#facc15',
    secondaryAccent: '#22d3ee',
    referenceIds: [76, 78, 111, 137, 169],
    chartIds: [41, 92, 94],
    dataBindingKey: 'smart_routing',
    actionLabel: 'Open spatial Atlas',
    actionRoute: 'atlas',
    textFallback: 'Smart routing: displays active dispatches, transit routes, and workload balance.',
    dataHonestyNote: 'Live Fleet dispatches & site zones connected.',
  },
  {
    id: 'fleet-endurance-maintenance-matrix',
    title: 'Fleet Endurance & Maintenance Matrix',
    subtitle: 'Heavy quarry traction, summer heat service checks, and payload utilisation',
    screen: 'fleet',
    domainLabel: 'Transportation',
    archetype: 'endurance-matrix',
    accent: '#fbbf24',
    secondaryAccent: '#fb923c',
    referenceIds: [36, 37, 40, 51, 54],
    chartIds: [38, 43, 45, 42],
    dataBindingKey: 'fleet_endurance',
    actionLabel: 'View Transportation charts',
    actionRoute: 'charts',
    textFallback: 'Fleet endurance: summarises active vehicles, maintenance holds, and load utilisation.',
    dataHonestyNote: 'Vehicle status, load & maintenance live; in-cab driver telematics score is uncertain.',
  },
  {
    id: 'delivery-carrier-watch',
    title: '360° Delivery & Carrier Watch',
    subtitle: 'Overhead corridor sightline, regional hub lens, and ad-hoc dispatch audit',
    screen: 'atlas',
    domainLabel: 'Spatial Atlas',
    archetype: 'ocular-radar',
    accent: '#22d3ee',
    secondaryAccent: '#38ccdc',
    referenceIds: [20, 12, 70, 139, 159],
    chartIds: [37, 40, 46, 47],
    dataBindingKey: 'delivery_watch',
    actionLabel: 'Inspect Fleet queue',
    actionRoute: 'fleet',
    textFallback: 'Delivery watch: lists consignment transit status and quarry-to-site arrival checks.',
    dataHonestyNote: 'Consignment statuses & site pins live; third-party carrier SLA telemetry is partial.',
  },
  {
    id: 'fleet-economy-fuel-glide',
    title: 'Fleet Economy & Fuel Glide',
    subtitle: 'Highway vs quarry fuel discipline, idle-burn watch, and transport cost visibility',
    screen: 'fleet',
    domainLabel: 'Transportation',
    archetype: 'fuel-glide',
    accent: '#38bdf8',
    secondaryAccent: '#14b8a6',
    referenceIds: [38, 39, 55, 101, 102],
    chartIds: [39, 44, 48],
    dataBindingKey: 'fuel_glide',
    actionLabel: 'Review Money expenses',
    actionRoute: 'money',
    textFallback: 'Fuel glide: reports diesel efficiency where connected, or clearly marks OBD telemetry uncertain.',
    dataHonestyNote: 'Uncertain — live diesel sensor, fuel-card, and GPS odometer feeds are not yet connected.',
  },
  {
    id: 'capability-training-regrowth',
    title: 'Capability & Training Regrowth',
    subtitle: 'Team role geometry, safety certification regrowth, and honest HR feed transparency',
    screen: 'people',
    domainLabel: 'Human Resources',
    archetype: 'phyllotaxis-donut',
    accent: '#f472b6',
    secondaryAccent: '#fbbf24',
    referenceIds: [24, 107, 25, 53, 31],
    chartIds: [57, 59, 55],
    dataBindingKey: 'capability_regrowth',
    actionLabel: 'Review HR charts',
    actionRoute: 'charts',
    textFallback: 'Capability regrowth: maps active team roles and labels unlinked training/diversity feeds uncertain.',
    dataHonestyNote: 'Team roles live; LMS training completion, HR diversity, and appraisal feeds are uncertain.',
  },
  {
    id: 'organisational-spine-cohesion',
    title: 'Organisational Spine & Team Cohesion',
    subtitle: 'Unified Karm Enterprises headcount, site autonomy, and peak tender capacity',
    screen: 'people',
    domainLabel: 'Human Resources',
    archetype: 'pando-roots',
    accent: '#38ccdc',
    secondaryAccent: '#38bdf8',
    referenceIds: [73, 21, 22, 27, 165],
    chartIds: [49, 50, 51, 56],
    dataBindingKey: 'org_spine',
    actionLabel: 'View Projects allocation',
    actionRoute: 'projects',
    textFallback: 'Organisational spine: reports live headcount by site and marks unlinked payroll/hiring charts uncertain.',
    dataHonestyNote: 'Live team roster connected; ATS hiring funnel, time-to-hire, and Zoho Payroll are uncertain.',
  },
  {
    id: 'succession-institutional-memory',
    title: 'Succession & Institutional Memory',
    subtitle: 'Veteran foreman continuity, daily attendance presence, and statutory discipline',
    screen: 'people',
    domainLabel: 'Human Resources',
    archetype: 'memory-rings',
    accent: '#a78bfa',
    secondaryAccent: '#facc15',
    referenceIds: [23, 71, 72, 69, 67, 42],
    chartIds: [60, 52, 53, 54, 58],
    dataBindingKey: 'institutional_memory',
    actionLabel: 'Check statutory Gates',
    actionRoute: 'gates',
    textFallback: 'Institutional memory: displays active presence and marks unlinked attrition/overtime logs uncertain.',
    dataHonestyNote: 'Current presence live; historical attrition, retention cohorts, and overtime feeds are uncertain.',
  },
  {
    id: 'referral-relationship-web',
    title: 'Referral & Relationship Web',
    subtitle: 'Regional MP client network, repeat account momentum, and referral attribution',
    screen: 'clients',
    domainLabel: 'Business Relationships',
    archetype: 'mycorrhizal-web',
    accent: '#38ccdc',
    secondaryAccent: '#60a5fa',
    referenceIds: [75, 110, 151, 74, 88],
    chartIds: [85, 67, 66],
    dataBindingKey: 'referral_web',
    actionLabel: 'Open Customers ledger',
    actionRoute: 'customers',
    textFallback: 'Relationship web: maps active client accounts and flags unlinked referral attribution uncertain.',
    dataHonestyNote: 'Active client accounts live; referral-source tags and multi-FY CLV are marked uncertain.',
  },
  {
    id: 'lead-beacon-pipeline-arch',
    title: 'Lead Beacon & Pipeline Architecture',
    subtitle: 'Commercial Zoho quotations, sector-fit qualification, and proposal cadence',
    screen: 'clients',
    domainLabel: 'Business Relationships',
    archetype: 'lure-funnel',
    accent: '#fbbf24',
    secondaryAccent: '#f472b6',
    referenceIds: [10, 63, 83, 84, 85, 86],
    chartIds: [61, 62, 63, 5],
    dataBindingKey: 'lead_pipeline',
    actionLabel: 'Open Zoho Estimates',
    actionRoute: 'documents',
    textFallback: 'Pipeline beacon: tracks active commercial proposals and Zoho Books estimates.',
    dataHonestyNote: 'Zoho Estimates & Clients live; CRM lead-source and full win-loss logs are uncertain.',
  },
  {
    id: 'account-pulse-followup-radar',
    title: 'Account Pulse & Follow-Up Radar',
    subtitle: 'On-time buyer trust, GSTIN/PO precision, and quiet payment slowdown signals',
    screen: 'customers',
    domainLabel: 'Customers',
    archetype: 'account-pulse',
    accent: '#38ccdc',
    secondaryAccent: '#a78bfa',
    referenceIds: [35, 82, 87, 11, 60, 61],
    chartIds: [64, 68, 69, 71],
    dataBindingKey: 'account_pulse',
    actionLabel: 'Open Money receivables',
    actionRoute: 'money',
    textFallback: 'Account pulse: monitors Zoho customer health and labels unlinked NPS/complaint feeds uncertain.',
    dataHonestyNote: 'Zoho customer balances live; NPS survey and complaint ticketing feeds are marked uncertain.',
  },
  {
    id: 'retention-renewal-horizon',
    title: 'Retention, Renewal & Partner Horizon',
    subtitle: 'Multi-year buyer continuity, seasonal account care, and stalled-approval unblocking',
    screen: 'customers',
    domainLabel: 'Customers',
    archetype: 'retention-horizon',
    accent: '#60a5fa',
    secondaryAccent: '#c084fc',
    referenceIds: [19, 62, 126, 15, 120],
    chartIds: [65, 72, 70, 6, 12],
    dataBindingKey: 'retention_horizon',
    actionLabel: 'View Vendor partners',
    actionRoute: 'vendors',
    textFallback: 'Renewal horizon: tracks repeat billing accounts and marks unlinked churn cohorts uncertain.',
    dataHonestyNote: 'Repeat Zoho customers & vendors live; churn cohorts and multi-FY CLV are marked uncertain.',
  },
  {
    id: 'document-tree-file-network',
    title: 'Document Tree & File Network',
    subtitle: '13 Zoho accounting voucher kinds linked live from quotation to verified PDF',
    screen: 'documents',
    domainLabel: 'Documents',
    archetype: 'fractal-network',
    accent: '#38bdf8',
    secondaryAccent: '#22d3ee',
    referenceIds: [109, 124, 119, 122, 148],
    chartIds: [81, 95],
    dataBindingKey: 'document_network',
    actionLabel: 'Browse Charts gallery',
    actionRoute: 'charts',
    textFallback: 'Document network: connects all 13 Zoho accounting kinds and live PDF previews.',
    dataHonestyNote: 'All 13 Zoho voucher kinds and workspace documents connected.',
  },
  {
    id: 'offline-vault-replay',
    title: 'Offline Vault & Replay Engine',
    subtitle: 'Cryptobiotic offline write queue, validation seal, and IST replay ordering',
    screen: 'documents',
    domainLabel: 'Documents & Resilience',
    archetype: 'cryptobiosis-vault',
    accent: '#67e8f9',
    secondaryAccent: '#818cf8',
    referenceIds: [3, 68, 103, 104, 138, 48],
    chartIds: [87, 79, 88],
    dataBindingKey: 'offline_vault',
    actionLabel: 'Run device Self-Test',
    actionRoute: 'selftest',
    textFallback: 'Offline vault: displays queued offline writes, storage quota, and replay readiness.',
    dataHonestyNote: 'Live offline queue count & browser storage API connected.',
  },
  {
    id: 'recovery-resilience-vault',
    title: 'Recovery & Resilience Vault',
    subtitle: 'Version rollback readiness, offline survival, and automatic reconnect rehydration',
    screen: 'settings',
    domainLabel: 'Settings & Recovery',
    archetype: 'jellyfish-vault',
    accent: '#38bdf8',
    secondaryAccent: '#38ccdc',
    referenceIds: [1, 2, 49, 28, 29],
    chartIds: [84, 80, 88],
    dataBindingKey: 'recovery_vault',
    actionLabel: 'Run diagnostics',
    actionRoute: 'selftest',
    textFallback: 'Resilience vault: monitors offline survival, sync health, and workspace recovery state.',
    dataHonestyNote: 'Sync health & offline cache live; server-side deletion audit log is marked uncertain.',
  },
  {
    id: 'audit-threat-quarantine',
    title: 'Decisive Gate & Anomaly Quarantine',
    subtitle: 'Statutory breach containment, role-separation logic, and overdue escalation guard',
    screen: 'gates',
    domainLabel: 'Compliance & Audit',
    archetype: 'quarantine-gate',
    accent: '#f43f5e',
    secondaryAccent: '#fb923c',
    referenceIds: [7, 89, 90, 91, 93, 162, 167],
    chartIds: [73, 76],
    dataBindingKey: 'gate_quarantine',
    actionLabel: 'Open Lock privacy desk',
    actionRoute: 'lock',
    textFallback: 'Gate quarantine: surfaces critical statutory gates, access controls, and audit trail items.',
    dataHonestyNote: 'Live statutory gates & approval statuses connected.',
  },
  {
    id: 'telemetry-data-horizon',
    title: 'Telemetry & Data Horizon',
    subtitle: 'Honest completeness map separating connected Zoho datasets from planned feeds',
    screen: 'charts',
    domainLabel: 'Charts & Telemetry',
    archetype: 'horizon-telemetry',
    accent: '#38bdf8',
    secondaryAccent: '#67e8f9',
    referenceIds: [98, 58, 149, 153, 156, 105],
    chartIds: [78, 79],
    dataBindingKey: 'data_horizon',
    actionLabel: 'Open Reference Index',
    actionRoute: 'gallery',
    textFallback: 'Data horizon: counts live Zoho records and clearly labels unconnected chart datasets.',
    dataHonestyNote: 'Live audit of all 95 charts: connected vs partial vs uncertain explicitly tallied.',
  },
  {
    id: 'system-symbiosis-vitals',
    title: 'System Symbiosis & Vitals Engine',
    subtitle: 'Adaptive runtime telemetry across iPhone, iPad, and desktop paint budgets',
    screen: 'vitals',
    domainLabel: 'System Vitals',
    archetype: 'vitals-symbiosis',
    accent: '#38ccdc',
    secondaryAccent: '#22d3ee',
    referenceIds: [34],
    chartIds: [89, 90],
    dataBindingKey: 'vitals_engine',
    actionLabel: 'Open Motion Lab',
    actionRoute: 'motion-lab',
    textFallback: 'System vitals: displays live browser LCP, INP, CLS, and frame-governor telemetry.',
    dataHonestyNote: 'Live browser Web Vitals and governor frame telemetry connected.',
  },
  {
    id: 'selftest-integration-diagnostic',
    title: 'Self-Test & Integration Diagnostic',
    subtitle: 'Deterministic device probes confirming proxy, storage, and service-worker health',
    screen: 'selftest',
    domainLabel: 'Diagnostics',
    archetype: 'eraser-check',
    accent: '#22d3ee',
    secondaryAccent: '#38ccdc',
    referenceIds: [123],
    chartIds: [82],
    dataBindingKey: 'selftest_probe',
    actionLabel: 'Check System Vitals',
    actionRoute: 'vitals',
    textFallback: 'Integration diagnostic: verifies proxy reachability, offline storage, and service worker.',
    dataHonestyNote: 'Live on-device diagnostic probes executed directly in browser.',
  },
  {
    id: 'zero-glare-privacy-shield',
    title: 'Zero-Glare Privacy & Access Shield',
    subtitle: 'Matte light-absorbing operator lock concealing sensitive Zoho rupee figures',
    screen: 'lock',
    domainLabel: 'Privacy & Access',
    archetype: 'dragonfish-shield',
    accent: '#64748b',
    secondaryAccent: '#94a3b8',
    referenceIds: [13, 14],
    chartIds: [73],
    dataBindingKey: 'privacy_shield',
    actionLabel: 'Review Access Gates',
    actionRoute: 'gates',
    textFallback: 'Privacy shield: protects sensitive Zoho figures behind a matte zero-glare lock screen.',
    dataHonestyNote: 'Live local operator lock state connected.',
  },
  {
    id: 'adaptive-display-calm-studio',
    title: 'Adaptive Display & Calm Motion Studio',
    subtitle: 'Matte contrast tuning, shape-first legibility, and reduced-motion stillness control',
    screen: 'motion-lab',
    domainLabel: 'Motion & Accessibility',
    archetype: 'cuttlefish-studio',
    accent: '#22d3ee',
    secondaryAccent: '#38bdf8',
    referenceIds: [32, 33],
    chartIds: [90],
    dataBindingKey: 'calm_studio',
    actionLabel: 'Open Settings theme',
    actionRoute: 'settings',
    textFallback: 'Motion studio: tunes matte contrast, colourblind legibility, and reduced-motion stillness.',
    dataHonestyNote: 'Live theme mode & motion governor state connected.',
  },
  {
    id: 'curated-reference-index',
    title: 'Curated Reference & Chart Index',
    subtitle: 'Cross-linked directory pointing every reference and chart straight to its live screen',
    screen: 'gallery',
    domainLabel: 'Unified Index',
    archetype: 'bowerbird-index',
    accent: '#38bdf8',
    secondaryAccent: '#22d3ee',
    referenceIds: [81],
    chartIds: [95],
    dataBindingKey: 'curated_index',
    actionLabel: 'Open Charts gallery',
    actionRoute: 'charts',
    textFallback: 'Curated index: links all 169 references and 95 business charts directly to their live screens.',
    dataHonestyNote: '100% live registry coverage verified by automated test suite.',
  },
];

function joinWithOxfordComma(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

export function formatInspirationLabel(visual: MergedWorkflowVisual): string {
  const refNames = visual.referenceIds
    .map((id) => REFERENCE_BY_ID.get(id)?.shortName)
    .filter((name): name is string => Boolean(name));
  const chartNames = visual.chartIds
    .map((id) => CHART_BY_ID.get(id)?.shortName)
    .filter((name): name is string => Boolean(name));
  return `Inspired by ${joinWithOxfordComma([...refNames, ...chartNames])}.`;
}

export function getVisualsForScreen(screen: RouteKey): MergedWorkflowVisual[] {
  return MERGED_WORKFLOW_VISUALS.filter((visual) => visual.screen === screen);
}

export function findVisualByReference(refId: number): MergedWorkflowVisual | undefined {
  return MERGED_WORKFLOW_VISUALS.find((visual) => visual.referenceIds.includes(refId));
}

export function findVisualByChart(chartId: number): MergedWorkflowVisual | undefined {
  return MERGED_WORKFLOW_VISUALS.find((visual) => visual.chartIds.includes(chartId));
}

export function buildUsageMatrix(): {
  rows: UsageMatrixRow[];
  totalReferences: number;
  totalCharts: number;
  duplicateRefsOnSameScreen: Array<{ screen: RouteKey; referenceId: number }>;
  missingReferences: number[];
  missingCharts: number[];
} {
  const rows: UsageMatrixRow[] = MERGED_WORKFLOW_VISUALS.map((visual) => ({
    screen: visual.screen,
    visualId: visual.id,
    visualTitle: visual.title,
    referenceIds: visual.referenceIds,
    chartIds: visual.chartIds,
    inspirationFooter: formatInspirationLabel(visual),
  }));

  const seenRefs = new Set<number>();
  const seenCharts = new Set<number>();
  const perScreenRefs = new Map<RouteKey, Set<number>>();
  const duplicateRefsOnSameScreen: Array<{ screen: RouteKey; referenceId: number }> = [];

  for (const visual of MERGED_WORKFLOW_VISUALS) {
    const bucket = perScreenRefs.get(visual.screen) ?? new Set<number>();
    for (const refId of visual.referenceIds) {
      if (bucket.has(refId)) {
        duplicateRefsOnSameScreen.push({ screen: visual.screen, referenceId: refId });
      }
      bucket.add(refId);
      seenRefs.add(refId);
    }
    perScreenRefs.set(visual.screen, bucket);
    for (const chartId of visual.chartIds) {
      seenCharts.add(chartId);
    }
  }

  const missingReferences: number[] = [];
  for (let id = 1; id <= 169; id += 1) {
    if (!seenRefs.has(id)) missingReferences.push(id);
  }
  const missingCharts: number[] = [];
  for (let id = 1; id <= 95; id += 1) {
    if (!seenCharts.has(id)) missingCharts.push(id);
  }

  return {
    rows,
    totalReferences: seenRefs.size,
    totalCharts: seenCharts.size,
    duplicateRefsOnSameScreen,
    missingReferences,
    missingCharts,
  };
}

let matrixLogged = false;

/**
 * Logs the structured Reference & Chart Usage Matrix once per session
 * so operators and QA can verify zero unintended collisions.
 */
/* eslint-disable no-console */
export function logReferenceUsageMatrix(): void {
  if (matrixLogged || typeof console === 'undefined') return;
  matrixLogged = true;
  const matrix = buildUsageMatrix();
  const summary = `ṚTA by KARM · Usage Matrix: ${matrix.rows.length} merged visuals · ${matrix.totalReferences}/169 references · ${matrix.totalCharts}/95 charts · ${matrix.duplicateRefsOnSameScreen.length} collisions`;
  if (typeof console.groupCollapsed === 'function') {
    console.groupCollapsed(summary);
    if (typeof console.table === 'function') {
      console.table(
        matrix.rows.map((row) => ({
          screen: `/${row.screen}`,
          visual: row.visualTitle,
          refs: row.referenceIds.map((id) => `#${id}`).join(', '),
          charts: row.chartIds.map((id) => `C${id}`).join(', '),
        })),
      );
    } else {
      console.info(matrix.rows);
    }
    console.groupEnd();
  } else {
    console.info(summary);
  }
}
/* eslint-enable no-console */
