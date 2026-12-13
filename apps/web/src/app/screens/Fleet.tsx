import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CircleGauge,
  Fuel,
  MapPin,
  Navigation,
  Phone,
  Plus,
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
  StatusDot,
  Tabs,
  toneVar,
} from '../ui';
import { DispatchMap, type DispatchRouteTile } from '../charts';
import { cx, inrCompact } from '../format';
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

function healthTone(health: number): Tone {
  if (health >= 85) return 'cyan';
  if (health >= 65) return 'amber';
  return 'rose';
}

export const FleetScreen: React.FC = () => {
  const { snapshot, notify } = useWorkspace();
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
    const matchCount = (needle: string) =>
      snapshot.fleet.filter((u) => `${u.destination} ${u.cargo}`.toLowerCase().includes(needle)).length;
    const challanCount = (needle: string) =>
      snapshot.dispatches.filter((d) => `${d.from} ${d.to}`.toLowerCase().includes(needle)).length;
    return [
      {
        id: 'kolar',
        label: 'KOLAR QUARRY',
        corridor: 'Kolar Quarry → Crusher Gate',
        coords: '23.1640° N, 77.4190° E',
        distance: `${snapshot.materials.reduce((sum, m) => sum + (Number.parseFloat(m.stock.replace(/[^0-9.]/g, '')) || 0), 0).toLocaleString('en-IN')} T stock`,
        units: Math.max(1, matchCount('kolar')),
        challans: Math.max(1, challanCount('kolar')),
        statusLabel: 'Loading active',
        tone: 'cyan',
        cx: 86,
        cy: 164,
        projectId: 'kolar',
      },
      {
        id: 'nh46',
        label: 'NH-46 · PIER 11',
        corridor: 'Kolar → NH-46 Flyover',
        coords: '23.2599° N, 77.4126° E',
        distance: '62% complete · 28 km',
        units: Math.max(1, matchCount('nh-46')),
        challans: Math.max(1, challanCount('nh-46')),
        statusLabel: 'In transit',
        tone: 'violet',
        cx: 284,
        cy: 150,
        projectId: 'nh46',
      },
      {
        id: 'metro',
        label: 'METRO V4',
        corridor: 'NH-46 → Metro V4 Package',
        coords: '23.2312° N, 77.4344° E',
        distance: '78% complete · 41 km',
        units: Math.max(1, matchCount('metro')),
        challans: Math.max(1, challanCount('metro')),
        statusLabel: 'Gate check',
        tone: 'amber',
        cx: 434,
        cy: 170,
        projectId: 'metro',
      },
    ];
  }, [snapshot.dispatches, snapshot.fleet, snapshot.materials]);

  const visibleDispatches = useMemo(() => {
    if (!filterByRoute) return snapshot.dispatches;
    const needle = selectedRouteId === 'nh46' ? 'nh-46' : selectedRouteId;
    const matched = snapshot.dispatches.filter((d) =>
      `${d.from} ${d.to}`.toLowerCase().includes(needle),
    );
    return matched.length > 0 ? matched : snapshot.dispatches;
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
        description="Live dispatch, plant utilisation and workshop health across the tipper fleet and the Kolar crushing plant. Telemetry is stitched from the dispatch app and driver check-ins."
        meta={
          <>
            <Chip tone="cyan" dot>{moving.length} units moving</Chip>
            <Chip tone="amber">{workshop.length} in workshop</Chip>
            <Chip tone="neutral">{snapshot.dispatches.length} challans today</Chip>
          </>
        }
        actions={
          <>
            <Button onClick={() => notify('Driver check-in request sent to all active units.', 'info')}>
              <Phone size={14} /> Ping drivers
            </Button>
            <Button variant="primary" onClick={() => notify('New dispatch form opened.', 'info')}>
              <Plus size={14} /> New dispatch
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          { label: 'Active units', value: `${active.length}/${snapshot.fleet.length}`, hint: `${workshop.length} in workshop`, tone: 'cyan' as const, icon: Truck },
          { label: 'Fleet utilisation', value: `${avgUtilisation}%`, hint: 'Weighted across plant', tone: 'violet' as const, icon: CircleGauge },
          { label: 'Average fuel', value: `${avgFuel}%`, hint: '₹1.86 L diesel this week', tone: 'amber' as const, icon: Fuel },
          { label: 'Open challans', value: String(snapshot.dispatches.filter((dispatch) => dispatch.status !== 'delivered').length), hint: `${inrCompact(148500)} freight exposure`, tone: 'rose' as const, icon: MapPin },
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
            { id: 'board', label: 'Live board', count: moving.length },
            { id: 'vehicles', label: 'Vehicles', count: snapshot.fleet.length },
            { id: 'maintenance', label: 'Maintenance', count: workshop.length },
          ]}
        />
        <div className="flex items-center gap-1.5">
          {(['all', 'tipper', 'excavator', 'loader', 'pickup'] as const).map((value) => (
            <button
              key={value}
              onClick={() => setKind(value)}
              className={cx(
                'rounded-full border px-2.5 py-1.5 text-[11px] font-semibold capitalize transition-colors',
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
                action={<Chip tone="cyan" dot>telemetry live</Chip>}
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
                        'rounded-xl border p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]',
                        isActive
                          ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)]'
                          : 'border-[var(--k-line)] bg-[var(--k-inset)] hover:border-[var(--k-line-strong)]',
                      )}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="k-eyebrow">{item.label}</span>
                        <span className="k-mono text-[10px] font-semibold" style={{ color: toneVar(item.tone) }}>
                          {item.statusLabel}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] font-semibold text-[var(--k-t1)]">{item.distance}</div>
                      <div className="mt-0.5 k-mono text-[10px] k-faint">{item.units} units · {item.challans} challans</div>
                    </button>
                  );
                })}
              </div>
            </Panel>

            <Panel className="p-5">
              <SectionHead
                eyebrow="Challans"
                title={filterByRoute ? `Queue · ${routeTiles.find((r) => r.id === selectedRouteId)?.label ?? 'Route'}` : 'Today’s dispatch queue.'}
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
                      <button
                        onClick={() => notify(`Calling ${unit.driver} on the fleet radio.`, 'info')}
                        className="flex items-center gap-1 text-[11px] font-semibold text-[var(--k-cyan)] hover:underline"
                      >
                        <Phone size={9} /> Call
                      </button>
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
                  <th />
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
                    <td className="text-right">
                      <Button size="sm" onClick={() => notify(`Service history for ${unit.plate} opened.`, 'info')}>
                        Open
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-[var(--k-line)] px-4 py-3 text-[11px] k-faint">
            <span>{filtered.length} units in this view</span>
            <span className="k-mono">last service cycle · November 2026</span>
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
              {workshop.map((unit) => (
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
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <div>
                      <div className="k-eyebrow">health</div>
                      <div className="mt-1"><Progress value={unit.health} tone={healthTone(unit.health)} /></div>
                    </div>
                    <div>
                      <div className="k-eyebrow">last service</div>
                      <div className="mt-1 text-[11px] text-[var(--k-t2)]">{unit.lastService}</div>
                    </div>
                    <div>
                      <div className="k-eyebrow">standby cost</div>
                      <div className="mt-1 text-[11px] text-[var(--k-amber)]">₹9,000 / day</div>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button size="sm" onClick={() => notify(`Workshop job card for ${unit.plate} opened.`, 'info')}>
                      Work order
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => navigate('gates')}>
                      Fitness & permits <ArrowUpRight size={11} />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <div className="space-y-3">
            <Panel className="p-5">
              <SectionHead eyebrow="Preventive" title="Due this fortnight." />
              <div className="mt-4 space-y-2.5">
                {[
                  { plate: 'MP-04-HE-8921', task: 'Rear brake adjustment', due: '28 Nov', severity: 'amber' as const, statusText: 'Due soon' },
                  { plate: 'MP-04-AE-6618', task: 'Tyre rotation · 10,000 km', due: '30 Nov', severity: 'cyan' as const, statusText: 'Scheduled' },
                  { plate: 'MP-04-JD-5520', task: 'Hydraulic oil change', due: '02 Dec', severity: 'amber' as const, statusText: 'Due soon' },
                  { plate: 'MP-09-UC-7781', task: 'Fitness certificate renewal', due: '28 Nov', severity: 'rose' as const, statusText: 'Urgent' },
                ].map((item) => (
                  <div key={item.plate} className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="k-mono text-[11px] text-[var(--k-t1)]">{item.plate}</span>
                        <StatusDot tone={item.severity} label={item.statusText} showLabel />
                      </div>
                      <div className="mt-0.5 text-[10px] k-muted">{item.task}</div>
                    </div>
                    <span className="k-mono shrink-0 text-[10.5px] k-faint">{item.due}</span>
                  </div>
                ))}
              </div>
            </Panel>
            <Panel className="p-5">
              <SectionHead eyebrow="Leak" title="Standby is the silent cost." />
              <p className="mt-2.5 text-[11px] leading-relaxed k-muted">
                The backhoe at 47% utilisation is the clearest working-capital leak this week. Re-deploy it to the
                Mandideep final layer, or demobilise it — either decision is cheaper than standing by.
              </p>
              <div className="mt-3 flex items-center justify-between rounded-xl border border-[var(--k-amber)]/20 bg-[var(--k-amber-soft)] px-3 py-2.5">
                <span className="text-[10px] text-[var(--k-t2)]">Avoidable standby</span>
                <span className="k-num text-[12px] font-semibold text-[var(--k-amber)]">₹18,000</span>
              </div>
              <Button
                className="mt-3 w-full"
                size="sm"
                onClick={() => notify('Re-deployment request sent to Ravi and Imran.', 'success')}
              >
                Re-deploy the backhoe
              </Button>
            </Panel>
          </div>
        </div>
      ) : null}

      <Panel className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <span className="flex items-center gap-2 text-[11px] k-faint">
          <RefreshCw size={11} /> Dispatch telemetry updates every 30 seconds · synced {snapshot.syncedAt}
        </span>
        <span className="k-mono text-[10.5px] uppercase tracking-[0.12em] k-faint">
          {snapshot.fleet.length} units · {snapshot.dispatches.length} challans · ozone-safe routing
        </span>
      </Panel>
    </div>
  );
};

export default FleetScreen;
