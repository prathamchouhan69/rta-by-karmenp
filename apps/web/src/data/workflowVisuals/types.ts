import type { RouteKey } from '../../app/nav';

export type ReferenceCategory =
  | 'Animals: extreme biology & survival'
  | 'Regeneration'
  | 'Camouflage, movement & adaptation'
  | 'Cold, drought & survival'
  | 'Light & bioluminescence'
  | 'Living fossils & ancient survivors'
  | 'Collective intelligence, builders & display'
  | 'Control, parasites & invisible influence'
  | 'Deep earth & ocean life'
  | 'Natural patterns & swarms'
  | 'Electricity, fields & resonance'
  | 'Quantum physics'
  | 'Relativity & gravity'
  | 'Cosmos & planets'
  | 'Paradoxes & mathematics';

export type ChartDomain =
  | 'Business OS'
  | 'Civil Engineering'
  | 'Accounting'
  | 'Transportation'
  | 'Human Resources'
  | 'Business Relationships'
  | 'Cross-Department Workflow & System';

export type VisualArchetype =
  | 'beacon'
  | 'signal-field'
  | 'hexagon'
  | 'radar'
  | 'quantum-cloud'
  | 'tesla-eel'
  | 'black-hole'
  | 'meissner-shield'
  | 'capital-rings'
  | 'fibonacci-scurve'
  | 'siphonophore-gantt'
  | 'spectrum-bar'
  | 'freeze-gauge'
  | 'harvest-flow'
  | 'slime-routing'
  | 'endurance-matrix'
  | 'ocular-radar'
  | 'fuel-glide'
  | 'phyllotaxis-donut'
  | 'pando-roots'
  | 'memory-rings'
  | 'mycorrhizal-web'
  | 'lure-funnel'
  | 'account-pulse'
  | 'retention-horizon'
  | 'fractal-network'
  | 'cryptobiosis-vault'
  | 'jellyfish-vault'
  | 'quarantine-gate'
  | 'horizon-telemetry'
  | 'vitals-symbiosis'
  | 'eraser-check'
  | 'dragonfish-shield'
  | 'cuttlefish-studio'
  | 'bowerbird-index';

export interface WorkflowReference {
  id: number;
  name: string;
  shortName: string;
  category: ReferenceCategory;
  accent: string;
  metaphor: string;
  businessRole: string;
  visualCue: string;
  textFallback: string;
  dossierFile: string;
}

export interface BusinessChartDef {
  id: number;
  name: string;
  shortName: string;
  domain: ChartDomain;
  liveFeedStatus: 'connected' | 'partial' | 'uncertain';
  sourceNote: string;
  emptyReason: string;
}

export interface MergedWorkflowVisual {
  id: string;
  title: string;
  subtitle: string;
  screen: RouteKey;
  domainLabel: string;
  archetype: VisualArchetype;
  accent: string;
  secondaryAccent: string;
  referenceIds: number[];
  chartIds: number[];
  dataBindingKey: string;
  actionLabel: string;
  actionRoute: RouteKey;
  actionSub?: string;
  textFallback: string;
  dataHonestyNote: string;
}

export interface UsageMatrixRow {
  screen: RouteKey;
  visualId: string;
  visualTitle: string;
  referenceIds: number[];
  chartIds: number[];
  inspirationFooter: string;
}
