import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CircleGauge,
  Fuel,
  MapPin,
  Navigation,
  RefreshCw,
  Truck,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { useRouter } from '../router';
import { useWorkspace } from '../workspace';
import {
  Avatar,
  Button,
  Chip,
  PageHeader,
  Panel,
  Progress,
  Ring,
  SectionHead,
  StatusChip,
  Tabs,
  toneVar,
} from '../ui';
import { DispatchMap, type DispatchRouteTile } from '../charts';
import { cx } from '../format';
import type { FleetUnit, Tone } from '../types';
import { toCsv, triggerBrowserDownload } from '../../lib/export-helpers';

type FleetTab = 'board' | 'vehicles' | 'maintenance';

const STATUS_LABEL: Record<FleetUnit['status'], string> = {
  in_transit: 'In transit',
  loading: 'Loading',
  idle: 'Idle',
  maintenance: 'Workshop',
};

const KIND_ICON: Record<FleetUnit['kind'], LucideIcon> = {
  tipper: Truck,
  excavator: Wrench,
  loader: Wrench,
  pickup: Navigation,
};

const routeText = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
const matchesCorridor = (id: string, from: string, to: string) =>
  [from, to].some((label) => routeText(label).includes(id));

function healthTone(health: number): Tone {
  if (health >= 85) return 'cyan';
  if (health >= 65) return 'amber';
  return 'rose';
}

export const FleetScreen: React.FC = () => {
  const { snapshot, source, notify, refresh, loading } = useWorkspace();
  const { navigate } = useRouter();
  const [tab, setTab] = useState<FleetTab>('board');
  const [kind, setKind] = useState<'all' | FleetUnit['kind']>('all');
  const [selectedRouteId, setSelectedRouteId] = useState<string>('kolar');
  const [filterByRoute, setFilterByRoute] = useState(false);

  const active = snapshot.fleet.filter((unit) => unit.status !== 'maintenance');
  const workshop = snapshot.fleet.filter((unit) => unit.status === 'maintenance');
  const moving = snapshot.fleet.filter((unit) => unit.status === 'in_transit' || unit.status === 'loading');
  const avgUtilisation = Math.round(
    active.reduce((sum, unit) => sum + unit.utilisation, 0) / Math.max(1, active.length),
  );
  const avgFuel = Math.round(
    active.reduce((sum, unit) => sum + unit.fuel, 0) / Math.max(1, active.length),
  );

  const routeTiles = useMemo<DispatchRouteTile[]>(() => {
    const corridors = [
      { id: 'kolar', label: 'Kolar Quarry', coords: '23.1640° N, 77.4190° E', cx: 86, cy: 164 },
      { id: 'nh46', label: 'NH-46 · Pier 11', coords: '23.2599° N, 77.4126° E', cx: 284, cy: 150 },
      { id: 'metro', label: 'Metro V4', coords: '23.2312° N, 77.4344° E', cx: 434, cy: 170 },
    ];
    return corridors.map((corridor) => {
      const records = snapshot.dispatches.filter((row) => matchesCorridor(corridor.id, row.from, row.to));
      const onHold = records.filter((row) => row.status === 'hold').length;
      const open = records.filter((row) => row.status !== 'delivered').length;
      const project = snapshot.projects.find((row) => row.id === corridor.id)
        ?? snapshot.projects.find((row) => routeText(row.name).includes(corridor.id));
      return {
        ...corridor,
        corridor: corridor.label,
        distance: project ? `${project.progress}% complete` : 'Route marker',
        units: snapshot.fleet.filter((unit) => matchesCorridor(corridor.id, unit.origin, unit.destination)).length,
        challans: records.length,
        statusLabel: onHold ? `${onHold} on hold` : open ? `${open} open` : 'No open dispatches',
        tone: onHold ? 'amber' : open ? 'cyan' : 'violet',
        ...(project ? { projectId: project.id } : {}),
      };
    });
  }, [snapshot.dispatches, snapshot.fleet, snapshot.projects]);

  const visibleDispatches = useMemo(() => {
    if (!filterByRoute) return snapshot.dispatches;
    return snapshot.dispatches.filter((row) => matchesCorridor(selectedRouteId, row.from, row.to));
  }, [filterByRoute, selectedRouteId, snapshot.dispatches]);

  const filtered = useMemo(
    () => snapshot.fleet.filter((unit) => kind === 'all' || unit.kind === kind),
    [kind, snapshot.fleet],
  );

  return (
    <div className="space-y-5 xl:space-y-6">
      <PageHeader
        eyebrow="Fleet · dispatch and plant"
        title={
          <>
            Every tonne, <em>tracked</em> to the gate.
          </>
        }
        description="Dispatch, plant utilisation and workshop health from the loaded workspace records. The corridor map is schematic, not GPS tracking."
        meta={
          <>
            <Chip tone="cyan" dot>{moving.length} units moving</Chip>
            <Chip tone="amber">{workshop.length} in workshop</Chip>
            <Chip tone="neutral">{snapshot.dispatches.length} challans · {source}</Chip>
          </>
        }
        actions={
          <Button variant="primary" onClick={() => void refresh()} disabled={loading}>
            <RefreshCw size={14} /> {loading ? 'Refreshing…' : 'Refresh workspace'}
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          { label: 'Active units', value: `${active.length}/${snapshot.fleet.length}`, hint: `${workshop.length} in workshop`, tone: 'cyan' as const, icon: Truck },
          { label: 'Fleet utilisation', value: `${avgUtilisation}%`, hint: 'Weighted across plant', tone: 'violet' as const, icon: CircleGauge },
          { label: 'Average fuel', value: active.length ? `${avgFuel}%` : '—', hint: 'Active units with loaded telemetry', tone: 'amber' as const, icon: Fuel },
          { label: 'Open challans', value: String(snapshot.dispatches.filter((dispatch) => dispatch.status !== 'delivered').length), hint: `${snapshot.dispatches.length} loaded challans`, tone: 'rose' as const, icon: MapPin },
        ].map((stat) => (
          <Panel key={stat.label} className="k-reveal p-4">
            <div className="flex items-start justify-between">
              <span className="k-label">{stat.label}</span>
              <span
                className="flex h-7 w-7 items-center justify-center rounded-lg"
                style={{ background: `color-mix(in srgb, ${toneVar(stat.tone)} 12%, transparent)`, color: toneVar(stat.tone) }}
              >
                <stat.icon size={13} />
              </span>
            </div>
            <div className="mt-2.5 k-number-hero text-[24px] text-[var(--k-t1)]">{stat.value}</div>
            <div className="mt-1.5 text-[10px] k-faint">{stat.hint}</div>
          </Panel>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          active={tab}
          onChange={(id) => setTab(id as FleetTab)}
          items={[
            { id: 'board', label: 'Routes board', count: moving.length },
            { id: 'vehicles', label: 'Vehicles', count: snapshot.fleet.length },
            { id: 'maintenance', label: 'Maintenance', count: workshop.length },
          ]}
        />
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'tipper', 'excavator', 'loader', 'pickup'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={kind === value}
              onClick={() => setKind(value)}
              className={cx(
                'min-h-11 rounded-full border px-3 text-sm font-semibold capitalize focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)] motion-safe:transition-colors',
                kind === value
                  ? 'border-[var(--k-cyan)]/30 bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                  : 'border-[var(--k-line)] text-[var(--k-t3)] hover:text-[var(--k-t1)]',
              )}
            >
              {value}
            </button>
          ))}
        </div>
      </div>

      {tab === 'board' ? (
        <div className="space-y-3">
          <div className="grid gap-3 xl:grid-cols-[1.35fr_1fr]">
            <Panel className="p-5">
              <SectionHead
                eyebrow="Corridor"
                title="Kolar → Bhopal, in motion."
                action={<Chip tone="neutral">Schematic map</Chip>}
              />
              <div className="mt-4">
                <DispatchMap
                  height={284}
                  routes={routeTiles}
                  selectedRouteId={selectedRouteId}
                  onSelectRoute={(id) => {
                    setSelectedRouteId(id);
                    setFilterByRoute(true);
                  }}
                  onNavigateRoute={(route) => {
                    if (route.projectId) navigate('projects', { id: route.projectId });
                  }}
                />
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {routeTiles.map((item) => {
                  const isActive = item.id === selectedRouteId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        setSelectedRouteId(item.id);
                        setFilterByRoute(true);
                      }}
                      className={cx(
                        'min-h-11 rounded-xl border p-3 text-left motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]',
                        isActive
                          ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)]'
                          : 'border-[var(--k-line)] bg-[var(--k-inset)] hover:border-[var(--k-line-strong)]',
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="k-label">{item.label}</span>
                        <span className="k-mono text-xs font-semibold" style={{ color: toneVar(item.tone) }}>
                          {item.statusLabel}
                        </span>
                      </div>
                      <div className="mt-1 text-sm font-semibold text-[var(--k-t1)]">{item.distance}</div>
                      <div className="k-caption mt-0.5">{item.units} units · {item.challans} challans{isActive && filterByRoute ? ' · Selected' : ''}</div>
                    </button>
                  );
                })}
              </div>
            </Panel>

            <Panel className="p-5">
              <SectionHead
                eyebrow="Challans"
                title={filterByRoute ? `Queue · ${routeTiles.find((r) => r.id === selectedRouteId)?.label ?? 'Route'}` : 'Loaded dispatch queue'}
                action={
                  <div className="flex items-center gap-2">
                    {filterByRoute ? (
                      <button
                        type="button"
                        onClick={() => setFilterByRoute(false)}
                        className="k-mono text-[10.5px] font-semibold text-[var(--k-cyan)] hover:underline"
                      >
                        Show all
                      </button>
                    ) : null}
                    <Chip tone="amber">{visibleDispatches.filter((dispatch) => dispatch.status === 'hold').length} on hold</Chip>
                  </div>
                }
              />
              <div className="mt-3 space-y-1.5">
                {visibleDispatches.length === 0 ? (
                  <p className="rounded-xl border border-[var(--k-line)] p-3 text-sm text-[var(--k-t2)]">
                    {filterByRoute ? 'No loaded dispatches match this route.' : 'No dispatches are loaded.'}
                  </p>
                ) : null}
                {visibleDispatches.map((dispatch) => (
                  <div
                    key={dispatch.id}
                    className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="k-mono text-[11px] text-[var(--k-t1)]">{dispatch.vehicle}</span>
                          <StatusChip status={dispatch.status} />
                        </div>
                        <div className="mt-1 text-[10px] k-muted">{dispatch.material}</div>
                      </div>
                      <span className="k-mono shrink-0 text-[11px] text-[var(--k-t3)]">{dispatch.eta}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1 text-[11px] k-faint">
                      <MapPin size={9} /> {dispatch.from} → {dispatch.to}
                      <span className="ml-auto k-mono">{dispatch.challan}</span>
                    </div>
                  </div>
                ))}
              </div>
              <Button
                className="mt-3 w-full"
                size="sm"
                onClick={() => {
                  const csv = toCsv(
                    ['Challan', 'Vehicle', 'Material', 'Quantity', 'From', 'To', 'Status', 'ETA'],
                    snapshot.dispatches.map((d) => [d.challan, d.vehicle, d.material, d.quantity, d.from, d.to, d.status, d.eta]),
                  );
                  triggerBrowserDownload('karm-dispatch-challans.csv', csv);
                  notify(`Downloaded ${snapshot.dispatches.length} dispatch challans as CSV.`, 'success');
                }}
              >
                Export all challans <ArrowUpRight size={12} />
              </Button>
            </Panel>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {filtered
              .filter((unit) => unit.status !== 'maintenance')
              .map((unit) => {
                const Icon = KIND_ICON[unit.kind];
                return (
                  <Panel key={unit.id} className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="k-mono text-[11px] font-medium text-[var(--k-t1)]">{unit.plate}</div>
                        <div className="mt-0.5 truncate text-[11px] k-faint">{unit.model}</div>
                      </div>
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                        style={{ background: 'var(--k-cyan-soft)', color: 'var(--k-cyan)' }}
                      >
                        <Icon size={13} />
                      </span>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <Ring value={unit.utilisation} size={54} stroke={4} tone={unit.utilisation > 80 ? 'cyan' : unit.utilisation > 55 ? 'violet' : 'amber'} label={`${unit.utilisation}%`} />
                      <div className="min-w-0 flex-1">
                        <StatusChip status={unit.status} label={STATUS_LABEL[unit.status]} />
                        <div className="mt-2 flex items-center gap-1.5 text-[11px] k-faint">
                          <Fuel size={9} /> {unit.fuel}% fuel
                        </div>
                        <Progress value={unit.fuel} tone={unit.fuel < 30 ? 'rose' : unit.fuel < 55 ? 'amber' : 'cyan'} className="mt-1" />
                      </div>
                    </div>
                    <div className="mt-3 rounded-lg bg-[var(--k-inset)] px-2.5 py-2">
                      <div className="flex items-center gap-1.5 text-[11px] k-faint">
                        <MapPin size={9} /> <span className="truncate">{unit.destination}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between">
                        <span className="text-[11px] text-[var(--k-t2)]">{unit.driver}</span>
                        <span className="k-mono text-[10.5px] text-[var(--k-t3)]">{unit.eta}</span>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between">
                      <span className="flex items-center gap-1 text-[10.5px] k-faint">
                        <CircleGauge size={9} /> {unit.health}% health
                      </span>
                    </div>
                  </Panel>
                );
              })}
          </div>
        </div>
      ) : null}

      {tab === 'vehicles' ? (
        <Panel className="overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--k-line)] p-4">
            <SectionHead eyebrow="Register" title="The fleet, unit by unit." />
            <Button
              size="sm"
              onClick={() => {
                const csv = toCsv(
                  ['Plate', 'Model', 'Kind', 'Driver', 'Status', 'Utilisation %', 'Fuel %', 'Odometer', 'Health %', 'Destination'],
                  filtered.map((u) => [u.plate, u.model, u.kind, u.driver, u.status, u.utilisation, u.fuel, u.odometer, u.health, u.destination]),
                );
                triggerBrowserDownload('karm-fleet-register.csv', csv);
                notify(`Exported ${filtered.length} fleet units to CSV.`, 'success');
              }}
            >
              Export register <ArrowUpRight size={12} />
            </Button>
          </div>
          <div className="k-scroll-x">
            <table className="k-table">
              <thead>
                <tr>
                  <th>Unit</th>
                  <th>Driver</th>
                  <th>Status</th>
                  <th>Utilisation</th>
                  <th>Fuel</th>
                  <th>Odometer</th>
                  <th>Health</th>
                  <th>Last service</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((unit) => (
                  <tr key={unit.id}>
                    <td>
                      <div className="k-mono text-[10px] font-medium text-[var(--k-t1)]">{unit.plate}</div>
                      <div className="mt-0.5 text-[11px] k-faint">{unit.model} · {unit.kind}</div>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Avatar name={unit.driver} size={22} tone="violet" />
                        <span className="text-[10.5px]">{unit.driver}</span>
                      </div>
                    </td>
                    <td><StatusChip status={unit.status} label={STATUS_LABEL[unit.status]} /></td>
                    <td>
                      <div className="flex items-center gap-2">
                        <span className="k-mono w-8 text-[11px]">{unit.utilisation}%</span>
                        <div className="w-20"><Progress value={unit.utilisation} tone={unit.utilisation > 80 ? 'cyan' : 'violet'} /></div>
                      </div>
                    </td>
                    <td>
                      <span className={cx('k-mono text-[11px]', unit.fuel < 30 ? 'text-[var(--k-rose)]' : '')}>{unit.fuel}%</span>
                    </td>
                    <td className="k-mono text-[11px]">{unit.odometer}</td>
                    <td>
                      <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: `color-mix(in srgb, ${toneVar(healthTone(unit.health))} 12%, transparent)`, color: toneVar(healthTone(unit.health)) }}>
                        {unit.health}%
                      </span>
                    </td>
                    <td>{unit.lastService || 'Not recorded'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-[var(--k-line)] px-4 py-3 text-[11px] k-faint">
            <span>{filtered.length} units in this view</span>
            <span className="k-mono">Synced {snapshot.syncedAt}</span>
          </div>
        </Panel>
      ) : null}

      {tab === 'maintenance' ? (
        <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
          <Panel className="p-5">
            <SectionHead
              eyebrow="Workshop"
              title="Down units, and the cost of waiting."
              action={<Chip tone="rose" dot>{workshop.length} down</Chip>}
            />
            <div className="mt-4 space-y-3">
              {!filtered.some((unit) => unit.status === 'maintenance') ? (
                <p className="text-sm text-[var(--k-t2)]">No workshop units match this vehicle filter.</p>
              ) : null}
              {filtered.filter((unit) => unit.status === 'maintenance').map((unit) => (
                <div key={unit.id} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="k-mono text-[10px] font-medium text-[var(--k-t1)]">{unit.plate}</span>
                        <StatusChip status="maintenance" />
                      </div>
                      <div className="mt-1 text-[10px] k-faint">{unit.model} · {unit.cargo}</div>
                    </div>
                    <div className="text-right">
                      <div className="k-eyebrow">expected back</div>
                      <div className="mt-1 text-[11px] font-semibold text-[var(--k-amber)]">{unit.eta}</div>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <div>
                      <div className="k-eyebrow">health</div>
                      <div className="mt-1"><Progress value={unit.health} tone={healthTone(unit.health)} /></div>
                    </div>
                    <div>
                      <div className="k-eyebrow">last service</div>
                      <div className="mt-1 text-[11px] text-[var(--k-t2)]">{unit.lastService}</div>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="ghost" onClick={() => navigate('gates')}>
                      Fitness & permits <ArrowUpRight size={11} />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="p-5">
            <SectionHead eyebrow="Coverage" title="What this board can show" />
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--k-t2)]">
              The loaded fleet records include vehicle health, expected return and last service. Driver messaging, dispatch creation,
              preventive schedules and workshop job orders aren’t connected here.
            </p>
          </Panel>
        </div>
      ) : null}

      <Panel className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <span className="flex items-center gap-2 text-[11px] k-faint">
          <RefreshCw size={11} /> Workspace snapshot · synced {snapshot.syncedAt}
        </span>
        <span className="k-mono text-[10.5px] uppercase tracking-[0.12em] k-faint">
          {snapshot.fleet.length} units · {snapshot.dispatches.length} challans
        </span>
      </Panel>
    </div>
  );
};

export default FleetScreen;
