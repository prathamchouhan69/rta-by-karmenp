import {
  ALL_REFERENCES,
  CHART_BY_ID,
  findVisualByReference,
  formatInspirationLabel,
} from './workflowVisuals';

export interface ReferenceItem {
  num: number;
  name: string;
  category: string;
  scientific: string;
  nature: string;
  business: string;
  workflow: string;
  app_data: string;
  screen: string;
  user_action: string;
  connected_chart: string;
  motion: string;
  visual: string;
  interaction: string;
  states: string;
  why_unique: string;
}

export const REFERENCES: ReferenceItem[] = ALL_REFERENCES.map((ref) => {
  const merged = findVisualByReference(ref.id);
  const charts = (merged?.chartIds ?? [])
    .map((id) => CHART_BY_ID.get(id)?.name)
    .filter((name): name is string => Boolean(name));

  return {
    num: ref.id,
    name: ref.name,
    category: ref.category,
    scientific: ref.visualCue,
    nature: ref.metaphor,
    business: ref.businessRole,
    workflow: merged?.title ?? 'Operating Deck',
    app_data: merged?.dataHonestyNote ?? 'Live workspace records',
    screen: merged ? `/${merged.screen}` : '/today',
    user_action: merged?.actionLabel ?? 'Open live workflow view',
    connected_chart: charts.join(', ') || 'KPI Scorecard',
    motion: 'Meaning-driven matte physics motion; pauses cleanly under prefers-reduced-motion and Calm mode.',
    visual: ref.visualCue,
    interaction: merged ? `${merged.actionLabel} · ${formatInspirationLabel(merged)}` : ref.textFallback,
    states: 'Live, Practice/Demo, Uncertain/Empty, Reduced-Motion Text Fallback',
    why_unique: `${ref.metaphor} — ${ref.businessRole}`,
  };
});
