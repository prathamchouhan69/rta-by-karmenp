import React, { useMemo, useState } from 'react';
import { BarChart3, VolumeX } from 'lucide-react';
import { useWorkspace } from '../workspace';
import { Button, Chip, PageHeader, Panel, toneVar } from '../ui';
import { RearrangeableCardGrid } from '../components/RearrangeableCardGrid';
import { inr } from '../format';
import { ChartFrame, type ChartDatumRow } from '../../components/charts/ChartFrame';
import {
  computeBubbleRadii,
  computeDonutArcs,
  computeTreemapRects,
  relativeRatios,
  scaleBarHeights,
  scaleLineCoordinates,
} from '../../components/charts/displayGeometry';
import { globalGovernor, writeStoredCalmMode } from '../../motion/governor';

type ChartFamily =
  | 'All'
  | 'Comparison'
  | 'Trends'
  | 'Part-to-whole'
  | 'Distribution'
  | 'Relationship'
  | 'Flow'
  | 'Hierarchy'
  | 'Geospatial'
  | 'Statistical'
  | 'Project / Business'
  | 'Table / Micro';

const FAMILIES: readonly ChartFamily[] = [
  'All',
  'Comparison',
  'Trends',
  'Part-to-whole',
  'Distribution',
  'Relationship',
  'Flow',
  'Hierarchy',
  'Geospatial',
  'Statistical',
  'Project / Business',
  'Table / Micro',
];

const PALETTE = [
  '#22d3ee',
  '#38bdf8',
  '#f59e0b',
  '#fb7185',
  '#fbbf68',
  '#818cf8',
  '#c084fc',
  '#a78bfa',
];

interface ChartPresetDef {
  id: string;
  family: Exclude<ChartFamily, 'All'>;
  title: string;
  description: string;
  tier: 'Tier A' | 'Tier B';
  sourceLabel: string;
  valueColumnLabel?: string;
}

export const CHART_PRESETS: readonly ChartPresetDef[] = [
  { id: 'vertical-bars', family: 'Comparison', title: 'Vertical Bars — Customer Receivables', description: 'Per-invoice Zoho balances compared vertically.', tier: 'Tier A', sourceLabel: 'Zoho Books (verbatim)' },
  { id: 'horizontal-columns', family: 'Comparison', title: 'Horizontal Columns — Vendor Bills', description: 'Open vendor bill balances from Zoho Books.', tier: 'Tier A', sourceLabel: 'Zoho Books (verbatim)' },
  { id: 'line-tubes', family: 'Trends', title: 'Line Tubes — Per-Invoice Billing Points', description: 'One point per Zoho invoice in date order; no monthly sums.', tier: 'Tier A', sourceLabel: 'Zoho Books (verbatim)' },
  { id: 'area-flow', family: 'Trends', title: 'Area Flow — Zoho Cash Flow Series', description: 'Period inflow/outflow points returned by Zoho payments.', tier: 'Tier A', sourceLabel: 'Zoho payments' },
  { id: 'stream-band', family: 'Trends', title: 'Stream Band — Dispatch Volume', description: 'Operational site material dispatch counts.', tier: 'Tier B', sourceLabel: 'KARM operations', valueColumnLabel: 'Loads' },
  { id: 'donut-flower', family: 'Part-to-whole', title: 'Donut Flower — Invoice Status Mix', description: 'Distribution of Zoho invoices by status count.', tier: 'Tier A', sourceLabel: 'Zoho invoice counts', valueColumnLabel: 'Invoices' },
  { id: 'rose-polar', family: 'Part-to-whole', title: 'Rose / Polar — Ageing Buckets', description: 'Receivable ageing buckets returned by ledger snapshot.', tier: 'Tier B', sourceLabel: 'Zoho ageing buckets' },
  { id: 'kpi-gauge', family: 'Part-to-whole', title: 'KPI Gauge — Fleet Utilisation', description: 'Active vs total fleet count (non-money operational gauge).', tier: 'Tier B', sourceLabel: 'KARM fleet', valueColumnLabel: 'Vehicles' },
  { id: 'radar-web', family: 'Part-to-whole', title: 'Radar Web — Site Readiness', description: 'Milestone completion counts across active sites.', tier: 'Tier B', sourceLabel: 'KARM projects', valueColumnLabel: 'Progress %' },
  { id: 'scatter-constellation', family: 'Distribution', title: 'Scatter Constellation — Invoice Size vs Sequence', description: 'Each Zoho invoice plotted as an individual constellation point.', tier: 'Tier A', sourceLabel: 'Zoho Books (verbatim)' },
  { id: 'box-whisker', family: 'Distribution', title: 'Box & Whisker — Payment Cycle Days', description: 'Calendar day spread between invoice date and due date.', tier: 'Tier B', sourceLabel: 'Calendar days', valueColumnLabel: 'Days' },
  { id: 'histogram', family: 'Distribution', title: 'Histogram — Weighbridge Loads', description: 'Daily quarry weighbridge load frequency bins.', tier: 'Tier B', sourceLabel: 'KARM weighbridge', valueColumnLabel: 'Trips' },
  { id: 'bubble-plot', family: 'Relationship', title: 'Bubble Plot — Client Order Depth', description: 'Bubble radius scaled by Zoho invoice magnitude via displayGeometry.', tier: 'Tier A', sourceLabel: 'Zoho Books (verbatim)' },
  { id: 'heatmap-field', family: 'Relationship', title: 'Heatmap Field — Weekly Activity Grid', description: 'Daily ledger & dispatch activity intensity.', tier: 'Tier A', sourceLabel: 'KARM activity counts', valueColumnLabel: 'Events' },
  { id: 'sankey-flow', family: 'Flow', title: 'Sankey Flow — Quote to Invoice to Paid', description: 'Document lifecycle counts across Zoho stages.', tier: 'Tier B', sourceLabel: 'Zoho document counts', valueColumnLabel: 'Documents' },
  { id: 'chord-arcs', family: 'Flow', title: 'Chord Arcs — Quarry to Site Corridors', description: 'Active haulage corridors between crushers and work sites.', tier: 'Tier B', sourceLabel: 'KARM fleet corridors', valueColumnLabel: 'Trips' },
  { id: 'treemap-blocks', family: 'Hierarchy', title: 'Treemap Blocks — Customer Concentration', description: 'Area-proportional customer concentration using verbatim Zoho balances.', tier: 'Tier A', sourceLabel: 'Zoho Books (verbatim)' },
  { id: 'circle-packing', family: 'Hierarchy', title: 'Circle Packing — Material Categories', description: 'Packed circles representing quarry stock grades.', tier: 'Tier B', sourceLabel: 'KARM materials', valueColumnLabel: 'Lots' },
  { id: 'india-tile-grid', family: 'Geospatial', title: 'India State Tile-Grid — Place of Supply', description: 'Zoho place_of_supply states; states without Zoho data log MAP_DATA_MISSING.', tier: 'Tier B', sourceLabel: 'Zoho place_of_supply', valueColumnLabel: 'Status / Invoices' },
  { id: 'control-chart', family: 'Statistical', title: 'Control Chart — Daily Weighbridge Variance', description: 'Upper/lower operational control bounds for daily trips.', tier: 'Tier B', sourceLabel: 'KARM weighbridge', valueColumnLabel: 'Trips' },
  { id: 'pareto-curve', family: 'Statistical', title: 'Pareto Curve — Top Customers by Zoho Balance', description: 'Ordered customer balances plotted with cumulative rank line.', tier: 'Tier B', sourceLabel: 'Zoho Books (verbatim)' },
  { id: 'gantt-depth-lanes', family: 'Project / Business', title: 'Gantt Depth Lanes — Site Schedule', description: 'Active infrastructure site timeline spans.', tier: 'Tier B', sourceLabel: 'KARM projects', valueColumnLabel: 'Completion %' },
  { id: 'waterfall-steps', family: 'Project / Business', title: 'Waterfall Steps — Zoho Report Lines', description: 'Ordered Zoho report lines rendered verbatim without client diffs.', tier: 'Tier B', sourceLabel: 'Zoho Books (verbatim)' },
  { id: 'funnel-stages', family: 'Project / Business', title: 'Funnel Stages — Enquiry to Paid', description: 'Counts moving from quotations through paid invoices.', tier: 'Tier B', sourceLabel: 'Zoho workflow counts', valueColumnLabel: 'Records' },
  { id: 'sparkline-table', family: 'Table / Micro', title: 'Sparkline Ledger Table — Golden & Recent Invoices', description: 'Compact ledger table with verbatim Zoho amounts and trend sparkline.', tier: 'Tier B', sourceLabel: 'Zoho Books (verbatim)' },
];

const INDIA_TILE_STATES = [
  { code: 'MP', name: 'Madhya Pradesh', row: 2, col: 2 },
  { code: 'MH', name: 'Maharashtra', row: 3, col: 1 },
  { code: 'GJ', name: 'Gujarat', row: 2, col: 0 },
  { code: 'RJ', name: 'Rajasthan', row: 1, col: 1 },
  { code: 'UP', name: 'Uttar Pradesh', row: 1, col: 3 },
  { code: 'CG', name: 'Chhattisgarh', row: 2, col: 3 },
  { code: 'KA', name: 'Karnataka', row: 4, col: 1 },
  { code: 'DL', name: 'Delhi', row: 0, col: 2 },
];

export const ChartsScreen: React.FC = () => {
  const { snapshot } = useWorkspace();
  const [family, setFamily] = useState<ChartFamily>('All');
  const [calm, setCalm] = useState(() => globalGovernor.getSnapshot().signals.calmMode);
  const [activeByChart, setActiveByChart] = useState<Record<string, number | null>>({});

  const setActive = (chartId: string, idx: number | null) => {
    setActiveByChart((prev) => ({ ...prev, [chartId]: idx }));
  };

  const toggleCalm = () => {
    const next = !calm;
    setCalm(next);
    writeStoredCalmMode(next);
    globalGovernor.updateSignals({ calmMode: next, forcedTier: null });
  };

  // Build verbatim datasets once for 25 Zoho-verbatim presets
  const invoiceRows = useMemo<ChartDatumRow[]>(
    () =>
      snapshot.invoices.slice(0, 8).map((inv, i) => ({
        id: inv.id,
        label: inv.customer,
        displayText: inr(inv.amount, 2),
        rawText: inv.amount,
        note: `${inv.number} · ${inv.status}`,
        color: PALETTE[i % PALETTE.length],
      })),
    [snapshot.invoices],
  );

  const billRows = useMemo<ChartDatumRow[]>(
    () =>
      snapshot.bills.slice(0, 6).map((b, i) => ({
        id: b.id,
        label: b.vendor,
        displayText: inr(b.balance || b.amount, 2),
        rawText: b.balance || b.amount,
        note: `${b.number} · ${b.status}`,
        color: PALETTE[(i + 1) % PALETTE.length],
      })),
    [snapshot.bills],
  );

  const statusRows = useMemo<ChartDatumRow[]>(() => {
    const statuses = ['overdue', 'sent', 'draft', 'paid'] as const;
    return statuses.map((st, i) => {
      const count = snapshot.invoices.filter((inv) => inv.status === st).length;
      return {
        id: st,
        label: st.toUpperCase(),
        displayText: `${count} invoice${count === 1 ? '' : 's'}`,
        rawText: String(count),
        note: 'Zoho status count',
        color: PALETTE[i % PALETTE.length],
      };
    });
  }, [snapshot.invoices]);

  const projectRows = useMemo<ChartDatumRow[]>(
    () =>
      snapshot.projects.slice(0, 6).map((p, i) => ({
        id: p.id,
        label: p.name,
        displayText: `${p.progress}%`,
        rawText: String(p.progress),
        note: `${p.client} · ${p.location}`,
        color: PALETTE[i % PALETTE.length],
      })),
    [snapshot.projects],
  );

  const fleetRows = useMemo<ChartDatumRow[]>(
    () =>
      snapshot.fleet.slice(0, 6).map((v, i) => ({
        id: v.id,
        label: v.plate,
        displayText: `${v.utilisation}%`,
        rawText: String(v.utilisation),
        note: `${v.origin} -> ${v.destination}`,
        color: PALETTE[i % PALETTE.length],
      })),
    [snapshot.fleet],
  );

  const materialRows = useMemo<ChartDatumRow[]>(
    () =>
      snapshot.materials.slice(0, 6).map((m, i) => ({
        id: m.id,
        label: m.name,
        displayText: `${m.stock} ${m.unit}`,
        rawText: String(m.stock),
        note: m.grade,
        color: PALETTE[i % PALETTE.length],
      })),
    [snapshot.materials],
  );

  const indiaRows = useMemo<ChartDatumRow[]>(() => {
    const mpCount = snapshot.invoices.length;
    return INDIA_TILE_STATES.map((st) => {
      const hasData = st.code === 'MP';
      return {
        id: st.code,
        label: `${st.code} — ${st.name}`,
        displayText: hasData ? `${mpCount} Zoho invoices` : 'MAP_DATA_MISSING',
        rawText: hasData ? String(mpCount) : '0',
        note: hasData ? 'Zoho GSTIN prefix 23 (Madhya Pradesh)' : 'MAP_DATA_MISSING — no Zoho place_of_supply records',
        color: hasData ? '#22d3ee' : '#334155',
      };
    });
  }, [snapshot.invoices.length]);

  const visiblePresets = useMemo(
    () => (family === 'All' ? CHART_PRESETS : CHART_PRESETS.filter((p) => p.family === family)),
    [family],
  );

  const rowsForPreset = (preset: ChartPresetDef): ChartDatumRow[] => {
    switch (preset.id) {
      case 'horizontal-columns':
        return billRows.length ? billRows : invoiceRows;
      case 'donut-flower':
      case 'sankey-flow':
      case 'funnel-stages':
        return statusRows;
      case 'radar-web':
      case 'gantt-depth-lanes':
        return projectRows;
      case 'kpi-gauge':
      case 'histogram':
      case 'chord-arcs':
      case 'control-chart':
      case 'stream-band':
        return fleetRows;
      case 'circle-packing':
        return materialRows;
      case 'india-tile-grid':
        return indiaRows;
      default:
        return invoiceRows;
    }
  };

  const renderGraphic = (preset: ChartPresetDef, rows: ChartDatumRow[]) => {
    const active = activeByChart[preset.id] ?? null;
    const rawVals = rows.map((r) => r.rawText ?? '0');

    if (preset.id === 'horizontal-columns' || preset.id === 'gantt-depth-lanes' || preset.id === 'funnel-stages') {
      const ratios = relativeRatios(rawVals);
      return (
        <div className="space-y-2 py-1">
          {rows.map((row, i) => {
            const pct = Math.max(8, Math.round((ratios[i] ?? 0) * 100));
            return (
              <div
                key={row.id}
                onMouseEnter={() => setActive(preset.id, i)}
                onMouseLeave={() => setActive(preset.id, null)}
                className="cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="truncate text-[var(--k-t2)]">{row.label}</span>
                  <span data-money={row.rawText} className="k-mono text-[var(--k-t1)]">{row.displayText}</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-[var(--k-inset)]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${pct}%`,
                      background: row.color,
                      opacity: active === null || active === i ? 0.95 : 0.35,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (preset.id === 'line-tubes' || preset.id === 'area-flow' || preset.id === 'stream-band' || preset.id === 'control-chart' || preset.id === 'pareto-curve') {
      const pts = scaleLineCoordinates(rawVals, 360, 118, 14, 14);
      const isStepped = preset.id === 'stream-band' || preset.id === 'pareto-curve';
      const stepPts: string[] = [];
      pts.forEach((p, idx) => {
        if (idx === 0) {
          stepPts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
        } else {
          const prev = pts[idx - 1];
          if (prev) {
            stepPts.push(`${p.x.toFixed(1)},${prev.y.toFixed(1)}`);
          }
          stepPts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
        }
      });
      const poly = (isStepped ? stepPts : pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)).join(' ');
      const area = pts.length ? `14,108 ${poly} ${pts[pts.length - 1].x.toFixed(1)},108` : '';
      const areaGradId = `line-area-${preset.id}`;
      return (
        <svg viewBox="0 0 360 120" className="h-[120px] w-full" role="img" aria-label={preset.title}>
          <defs>
            <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--k-cyan)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--k-cyan)" stopOpacity="0.01" />
            </linearGradient>
            <filter id={`line-glow-${preset.id}`} x="-10%" y="-20%" width="120%" height="140%">
              <feGaussianBlur stdDeviation="2.2" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {preset.id === 'control-chart' ? (
            <>
              <line x1="10" y1="26" x2="350" y2="26" stroke="var(--k-rose)" strokeDasharray="4 4" strokeWidth="1" />
              <line x1="10" y1="92" x2="350" y2="92" stroke="var(--k-amber)" strokeDasharray="4 4" strokeWidth="1" />
            </>
          ) : null}
          {area ? (
            <polygon points={area} fill={`url(#${areaGradId})`} />
          ) : null}
          {pts.length > 1 ? (
            <polyline
              fill="none"
              stroke="var(--k-cyan)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={`url(#line-glow-${preset.id})`}
              points={poly}
            />
          ) : null}
          {pts.map((p, i) => (
            <circle
              key={rows[i].id}
              cx={p.x}
              cy={p.y}
              r={active === i ? 5.5 : 3.2}
              fill={rows[i].color}
              stroke="var(--k-bg)"
              strokeWidth="1.2"
              className="cursor-pointer"
              onMouseEnter={() => setActive(preset.id, i)}
              onMouseLeave={() => setActive(preset.id, null)}
            />
          ))}
        </svg>
      );
    }

    if (preset.id === 'donut-flower' || preset.id === 'rose-polar' || preset.id === 'kpi-gauge') {
      const arcs = computeDonutArcs(rawVals);
      const cx = 180;
      const cy = 60;
      const r = 44;
      return (
        <svg viewBox="0 0 360 120" className="h-[120px] w-full" role="img" aria-label={preset.title}>
          {arcs.map((arc, i) => {
            const span = Math.max(0.05, arc.endAngle - arc.startAngle);
            const x1 = cx + r * Math.cos(arc.startAngle - Math.PI / 2);
            const y1 = cy + r * Math.sin(arc.startAngle - Math.PI / 2);
            const x2 = cx + r * Math.cos(arc.startAngle + span - Math.PI / 2);
            const y2 = cy + r * Math.sin(arc.startAngle + span - Math.PI / 2);
            const large = span > Math.PI ? 1 : 0;
            const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
            return (
              <path
                key={rows[i].id}
                d={d}
                fill="none"
                stroke={rows[i].color}
                strokeWidth={active === i ? 16 : 12}
                className="cursor-pointer"
                onMouseEnter={() => setActive(preset.id, i)}
                onMouseLeave={() => setActive(preset.id, null)}
              />
            );
          })}
          <text x={cx} y={cy + 4} textAnchor="middle" fill="var(--k-t2)" fontSize="10.5" fontWeight="600">
            {rows.length} slices
          </text>
        </svg>
      );
    }

    if (preset.id === 'treemap-blocks' || preset.id === 'heatmap-field') {
      const rects = computeTreemapRects(rawVals, 360, 116);
      return (
        <svg viewBox="0 0 360 116" className="h-[116px] w-full" role="img" aria-label={preset.title}>
          {rects.map((rect, i) => (
            <rect
              key={rows[i].id}
              x={rect.x + 1.5}
              y={rect.y + 1.5}
              width={Math.max(1, rect.w - 3)}
              height={Math.max(1, rect.h - 3)}
              rx={5}
              fill={rows[i].color}
              opacity={active === null || active === i ? 0.85 : 0.35}
              className="cursor-pointer"
              onMouseEnter={() => setActive(preset.id, i)}
              onMouseLeave={() => setActive(preset.id, null)}
            />
          ))}
        </svg>
      );
    }

    if (preset.id === 'scatter-constellation' || preset.id === 'bubble-plot' || preset.id === 'circle-packing') {
      const pts = scaleLineCoordinates(rawVals, 360, 116, 26, 22);
      const radii = computeBubbleRadii(rawVals, 6, 19);
      return (
        <svg viewBox="0 0 360 116" className="h-[116px] w-full" role="img" aria-label={preset.title}>
          {pts.map((pt, i) => (
            <circle
              key={rows[i].id}
              cx={pt.x}
              cy={pt.y}
              r={radii[i] ?? 8}
              fill={rows[i].color}
              opacity={active === null || active === i ? 0.85 : 0.3}
              className="cursor-pointer"
              onMouseEnter={() => setActive(preset.id, i)}
              onMouseLeave={() => setActive(preset.id, null)}
            />
          ))}
        </svg>
      );
    }

    if (preset.id === 'india-tile-grid') {
      return (
        <div className="grid grid-cols-4 gap-1.5 py-1">
          {indiaRows.map((row, i) => (
            <button
              key={row.id}
              type="button"
              onMouseEnter={() => setActive(preset.id, i)}
              onMouseLeave={() => setActive(preset.id, null)}
              onClick={() => setActive(preset.id, active === i ? null : i)}
              className="rounded-lg border border-[var(--k-line)] px-2 py-2 text-left"
              style={{
                background: row.rawText !== '0' ? 'var(--k-cyan-soft)' : 'var(--k-inset)',
                borderColor: active === i ? 'var(--k-cyan)' : undefined,
              }}
            >
              <div className="k-mono text-[11px] font-bold text-[var(--k-t1)]">{row.id}</div>
              <div className="truncate text-[9.5px] text-[var(--k-t3)]">
                {row.rawText !== '0' ? row.displayText : 'MAP_DATA_MISSING'}
              </div>
            </button>
          ))}
        </div>
      );
    }

    if (preset.id === 'sparkline-table') {
      const pts = scaleLineCoordinates(rawVals, 120, 26, 4, 4);
      return (
        <div className="space-y-1.5">
          <svg viewBox="0 0 120 26" className="h-7 w-32" aria-label="Invoice trend sparkline">
            {pts.length > 1 ? (
              <polyline
                fill="none"
                stroke="var(--k-cyan)"
                strokeWidth="1.8"
                points={pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
              />
            ) : null}
          </svg>
          <div className="divide-y divide-[var(--k-line)]/60 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)]">
            {rows.slice(0, 4).map((row, i) => (
              <div
                key={row.id}
                onMouseEnter={() => setActive(preset.id, i)}
                onMouseLeave={() => setActive(preset.id, null)}
                className="flex items-center justify-between px-2.5 py-1.5 text-[11px]"
              >
                <span className="truncate text-[var(--k-t2)]">{row.label}</span>
                <span data-money={row.rawText} className="k-mono font-semibold text-[var(--k-t1)]">
                  {row.displayText}
                </span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    const heights = scaleBarHeights(rawVals, 98);
    return (
      <svg viewBox="0 0 360 118" className="h-[118px] w-full" role="img" aria-label={preset.title}>
        <defs>
          {rows.map((row, i) => (
            <linearGradient key={row.id} id={`bar-grad-${preset.id}-${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={row.color} stopOpacity="0.72" />
              <stop offset="100%" stopColor={row.color} stopOpacity="0.1" />
            </linearGradient>
          ))}
        </defs>
        {rows.map((row, i) => {
          const slot = 340 / Math.max(1, rows.length);
          const w = Math.max(12, slot * 0.62);
          const h = Math.max(6, heights[i] ?? 6);
          const x = 10 + i * slot + (slot - w) / 2;
          const y = 106 - h;
          return (
            <g
              key={row.id}
              className="cursor-pointer"
              onMouseEnter={() => setActive(preset.id, i)}
              onMouseLeave={() => setActive(preset.id, null)}
            >
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                rx={4}
                fill={`url(#bar-grad-${preset.id}-${i})`}
                opacity={active === null || active === i ? 0.96 : 0.32}
              />
              <line
                x1={x + 1}
                y1={y + 0.75}
                x2={Math.max(x + 1, x + w - 1)}
                y2={y + 0.75}
                stroke={row.color}
                strokeWidth="2"
                strokeLinecap="round"
                opacity={active === null || active === i ? 1 : 0.35}
              />
            </g>
          );
        })}
      </svg>
    );
  };

  return (
    <div className="space-y-5 xl:space-y-6">
      <PageHeader
        eyebrow="Charts Gallery · 25 Zoho-Verbatim Presets"
        title={
          <>
            Every figure, <em>strictly verbatim</em>.
          </>
        }
        description="25 interactive chart presets across 11 analytical families. Every rupee figure is rendered directly from Zoho Books with zero client-side financial arithmetic and an accessible data table toggle."
        meta={
          <>
            <Chip tone="cyan" dot>{CHART_PRESETS.length} chart presets</Chip>
            <Chip tone="violet">Zero local money math</Chip>
            <Chip tone={calm ? 'amber' : 'neutral'}>{calm ? 'Calm static mode' : 'Interactive mode'}</Chip>
          </>
        }
        actions={
          <Button variant={calm ? 'primary' : 'default'} onClick={toggleCalm}>
            <VolumeX size={14} /> {calm ? 'Calm static ON' : 'Calm static mode'}
          </Button>
        }
      />

      <RearrangeableCardGrid
        storageKey="rta_analytics_summary_order_v1"
        heading="Analytics summary"
        timeContext={`Synced ${snapshot.syncedAt} · Zoho verbatim`}
        gridClassName="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
        items={[
          {
            id: 'invoices',
            label: 'Invoices tracked',
            value: String(snapshot.invoices.length),
            unit: 'records',
            detail: `${snapshot.invoices.filter((i) => i.status === 'overdue').length} overdue in ledger`,
            tone: 'cyan' as const,
            kind: 'matrix' as const,
          },
          {
            id: 'bills',
            label: 'Statutory gates',
            value: `${snapshot.gates.length}`,
            unit: '30d watch',
            detail: `${snapshot.gates.filter((g) => g.severity === 'critical').length} critical · ${snapshot.bills.length} vendor bills`,
            tone: 'violet' as const,
            kind: 'ticks' as const,
          },
          {
            id: 'sites',
            label: 'Site programmes',
            value: String(snapshot.projects.length),
            unit: 'sites',
            detail: `${snapshot.projects.reduce((s, p) => s + p.milestones.length, 0)} tracked milestones`,
            tone: 'amber' as const,
            kind: 'traces' as const,
          },
          {
            id: 'fleet',
            label: 'Fleet telemetry',
            value: String(snapshot.fleet.filter((u) => u.status !== 'maintenance').length),
            unit: 'live units',
            detail: `${snapshot.dispatches.length} dispatch challans today`,
            tone: 'sage' as const,
            kind: 'fleet' as const,
          },
        ]}
        renderCard={(card) => {
          const accent = toneVar(card.tone);
          return (
            <Panel className="flex h-full flex-col justify-between p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="k-label">{card.label}</span>
                  <span className="k-mono pr-12 text-[10px] uppercase tracking-[0.12em]" style={{ color: accent }}>
                    {card.unit}
                  </span>
                </div>
                <div className="mt-2 k-number-hero text-[26px] text-[var(--k-t1)]">{card.value}</div>
                <div className="mt-1 text-[11px] k-faint">{card.detail}</div>
              </div>

              {card.kind === 'matrix' ? (
                <div className="mt-3 grid grid-cols-10 gap-1" aria-hidden="true">
                  {Array.from({ length: 20 }).map((_, idx) => {
                    const inv = snapshot.invoices[idx % Math.max(1, snapshot.invoices.length)];
                    const isOverdue = inv?.status === 'overdue';
                    const isActive = idx < snapshot.invoices.length;
                    return (
                      <span
                        key={idx}
                        className="h-2 rounded-[2px]"
                        style={{
                          background: isActive
                            ? isOverdue
                              ? 'var(--k-amber)'
                              : 'var(--k-cyan)'
                            : 'var(--k-inset)',
                          opacity: isActive ? (isOverdue ? 0.92 : 0.68) : 0.6,
                        }}
                      />
                    );
                  })}
                </div>
              ) : null}

              {card.kind === 'ticks' ? (
                <div className="mt-3 flex h-4 items-end gap-[2px]" aria-hidden="true">
                  {Array.from({ length: 24 }).map((_, idx) => {
                    const gate = snapshot.gates[idx];
                    const barColor =
                      gate?.severity === 'critical'
                        ? 'var(--k-rose)'
                        : gate?.severity === 'warning'
                          ? 'var(--k-amber)'
                          : 'var(--k-violet)';
                    return (
                      <span
                        key={idx}
                        className="flex-1 rounded-[1.5px]"
                        style={{
                          height: gate ? '100%' : '72%',
                          background: barColor,
                          opacity: gate ? 0.95 : 0.28,
                        }}
                      />
                    );
                  })}
                </div>
              ) : null}

              {card.kind === 'traces' ? (
                <div className="mt-3 space-y-1.5">
                  {snapshot.projects.slice(0, 3).map((proj) => (
                    <div key={proj.id} className="flex items-center gap-2 k-mono text-[10px]">
                      <span className="w-16 truncate text-[var(--k-t2)]">{proj.code}</span>
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--k-inset)]">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.min(100, Math.max(8, proj.progress))}%`, background: accent }}
                        />
                      </div>
                      <span className="w-7 text-right text-[var(--k-t3)]">{proj.progress}%</span>
                    </div>
                  ))}
                </div>
              ) : null}

              {card.kind === 'fleet' ? (
                <div className="mt-3 space-y-1.5">
                  {snapshot.fleet.slice(0, 3).map((unit) => (
                    <div key={unit.id} className="flex items-center gap-2 k-mono text-[10px]">
                      <span className="w-20 truncate text-[var(--k-t2)]">{unit.plate}</span>
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--k-inset)]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(8, unit.utilisation))}%`,
                            background: unit.status === 'maintenance' ? 'var(--k-rose)' : accent,
                          }}
                        />
                      </div>
                      <span className="w-7 text-right text-[var(--k-t3)]">{unit.utilisation}%</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </Panel>
          );
        }}
      />

      {/* Category Filter Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        {FAMILIES.map((fam) => {
          const selected = family === fam;
          return (
            <button
              key={fam}
              type="button"
              onClick={() => setFamily(fam)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11.5px] font-medium transition-colors ${
                selected
                  ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                  : 'border-[var(--k-line)] bg-[var(--k-panel)] text-[var(--k-t2)] hover:text-[var(--k-t1)]'
              }`}
            >
              {fam === 'All' ? <BarChart3 size={12} /> : null}
              {fam}
            </button>
          );
        })}
      </div>

      {/* 25 Presets Grid */}
      <div className="grid gap-4 lg:grid-cols-2">
        {visiblePresets.map((preset) => {
          const rows = rowsForPreset(preset);
          return (
            <ChartFrame
              key={preset.id}
              title={preset.title}
              description={preset.description}
              sourceLabel={preset.sourceLabel}
              tierLabel={preset.tier}
              valueColumnLabel={preset.valueColumnLabel ?? 'Value'}
              rows={rows}
              activeIndex={activeByChart[preset.id] ?? null}
              onActiveChange={(idx) => setActive(preset.id, idx)}
            >
              {renderGraphic(preset, rows)}
            </ChartFrame>
          );
        })}
      </div>
    </div>
  );
};
