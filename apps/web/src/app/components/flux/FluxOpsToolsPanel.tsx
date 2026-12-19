import React, { useMemo, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  ExternalLink,
  Fuel,
  Landmark,
  Ruler,
  Search,
  ShieldCheck,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { Chip, Panel, SectionHead } from '../../ui';
import { cx } from '../../format';
import {
  UNIT_FACTORS,
  calculateConcreteMix,
  calculateSteelBarWeight,
  calculateTripFuelEstimate,
  convertConstructionUnit,
  searchSchemesLocal,
  validateGstinLocal,
  type ConcreteGrade,
  type UnitGroup,
} from '../../../lib/flux-ops-tools';

type ToolSection = 'gstin' | 'fuel' | 'civil' | 'units' | 'schemes';

const TOOL_TABS: Array<{ id: ToolSection; label: string; icon: LucideIcon }> = [
  { id: 'gstin', label: 'GSTIN Check', icon: ShieldCheck },
  { id: 'fuel', label: 'Trip & Fuel', icon: Fuel },
  { id: 'civil', label: 'Concrete & Steel', icon: Calculator },
  { id: 'units', label: 'Unit Converter', icon: Ruler },
  { id: 'schemes', label: 'Schemes Directory', icon: Landmark },
];

export interface FluxOpsToolsPanelProps {
  onQueueAudit?: (action: string, summary: string) => void;
}

export const FluxOpsToolsPanel: React.FC<FluxOpsToolsPanelProps> = ({ onQueueAudit }) => {
  const [section, setSection] = useState<ToolSection>('gstin');

  // GSTIN state
  const [gstinInput, setGstinInput] = useState('23AAPFU0939F1Z3');
  const gstinResult = useMemo(() => validateGstinLocal(gstinInput), [gstinInput]);

  // Fuel state (operational estimate, never written to Zoho)
  const [distanceKm, setDistanceKm] = useState('140');
  const [loadedKmpl, setLoadedKmpl] = useState('4');
  const [emptyKmpl, setEmptyKmpl] = useState('6');
  const [dieselPerLitre, setDieselPerLitre] = useState('92');
  const [loadMt, setLoadMt] = useState('18');
  const [otherCharges, setOtherCharges] = useState('800');
  const [returnMode, setReturnMode] = useState<'empty' | 'loaded' | 'oneway'>('empty');
  const [actualLitres, setActualLitres] = useState('');

  const fuelResult = useMemo(
    () =>
      calculateTripFuelEstimate({
        distanceKm: Number(distanceKm),
        loadedKmpl: Number(loadedKmpl),
        emptyKmpl: Number(emptyKmpl),
        dieselPerLitre: Number(dieselPerLitre),
        loadMt: Number(loadMt),
        otherCharges: Number(otherCharges) || 0,
        returnMode,
        ...(actualLitres.trim() ? { actualLitres: Number(actualLitres) } : {}),
      }),
    [distanceKm, loadedKmpl, emptyKmpl, dieselPerLitre, loadMt, otherCharges, returnMode, actualLitres],
  );

  // Civil engineering state
  const [steelDia, setSteelDia] = useState('16');
  const [steelLen, setSteelLen] = useState('12');
  const [steelCount, setSteelCount] = useState('40');
  const [concreteGrade, setConcreteGrade] = useState<ConcreteGrade>('M20');
  const [concreteCum, setConcreteCum] = useState('12');

  const steelResult = useMemo(
    () => calculateSteelBarWeight(Number(steelDia), Number(steelLen), Number(steelCount)),
    [steelDia, steelLen, steelCount],
  );
  const concreteResult = useMemo(
    () => calculateConcreteMix(concreteGrade, Number(concreteCum)),
    [concreteGrade, concreteCum],
  );

  // Unit converter state
  const [unitGroup, setUnitGroup] = useState<UnitGroup>('mass');
  const [unitVal, setUnitVal] = useState('25');
  const [unitFrom, setUnitFrom] = useState('mt');
  const [unitTo, setUnitTo] = useState('kg');

  const handleGroupChange = (nextGroup: UnitGroup) => {
    setUnitGroup(nextGroup);
    const keys = Object.keys(UNIT_FACTORS[nextGroup]);
    setUnitFrom(keys[0] ?? '');
    setUnitTo(keys[1] ?? keys[0] ?? '');
  };

  const convertedValue = useMemo(
    () => convertConstructionUnit(unitGroup, Number(unitVal), unitFrom, unitTo),
    [unitGroup, unitVal, unitFrom, unitTo],
  );

  // Schemes directory
  const [schemeQuery, setSchemeQuery] = useState('');
  const schemes = useMemo(() => searchSchemesLocal(schemeQuery), [schemeQuery]);

  return (
    <div className="space-y-4">
      <Panel className="p-5">
        <SectionHead
          eyebrow="Deterministic Ops Toolkit"
          title="Field calculators, compliance checks & schemes."
          subtitle="Instant offline-ready helpers mirroring Flux backend tools. Operational estimates are never posted to Zoho Books."
        />

        <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Flux ops tools">
          {TOOL_TABS.map((t) => {
            const Icon = t.icon;
            const active = section === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSection(t.id);
                  onQueueAudit?.('tool.opened', `Opened Flux ops tool: ${t.label}`);
                }}
                className={cx(
                  'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]',
                  active
                    ? 'border-[var(--k-cyan)] text-[var(--k-t1)]'
                    : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:text-[var(--k-t1)]',
                )}
                style={active ? { background: 'color-mix(in srgb, var(--k-cyan) 14%, transparent)' } : undefined}
              >
                <Icon size={13} />
                {t.label}
              </button>
            );
          })}
        </div>
      </Panel>

      {section === 'gstin' ? (
        <Panel className="p-5">
          <SectionHead eyebrow="Format & Checksum" title="GSTIN Structure Validator" />
          <div className="mt-4 grid gap-4 md:grid-cols-[1.2fr_1fr]">
            <div>
              <label htmlFor="flux-gstin-input" className="k-eyebrow mb-1.5 block">
                15-character GSTIN
              </label>
              <input
                id="flux-gstin-input"
                type="text"
                maxLength={15}
                value={gstinInput}
                onChange={(e) => setGstinInput(e.target.value.toUpperCase())}
                placeholder="23AAPFU0939F1Z3"
                className="k-input k-mono w-full text-[15px] tracking-[0.08em]"
              />
              <div className="mt-2 flex flex-wrap gap-2 text-[11.5px] k-faint">
                <button
                  type="button"
                  onClick={() => setGstinInput('27AAPFU0939F1ZV')}
                  className="underline hover:text-[var(--k-cyan)]"
                >
                  Try valid sample (27AAPFU0939F1ZV)
                </button>
                <button
                  type="button"
                  onClick={() => setGstinInput('27AAPFU0939F1Z0')}
                  className="underline hover:text-[var(--k-rose)]"
                >
                  Try bad checksum
                </button>
              </div>
              <p className="mt-3 text-[12px] k-faint">{gstinResult.note}</p>
            </div>
            <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
              <div className="flex items-center gap-2">
                {gstinResult.valid ? (
                  <CheckCircle2 size={18} className="text-[var(--k-positive)]" />
                ) : (
                  <XCircle size={18} className="text-[var(--k-rose)]" />
                )}
                <span className="text-[14px] font-bold text-[var(--k-t1)]">
                  {gstinResult.valid ? 'Structure & checksum valid' : 'Needs correction'}
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
                <div>
                  <dt className="k-faint">State</dt>
                  <dd className="mt-0.5 font-semibold text-[var(--k-t1)]">
                    {gstinResult.stateName ? `${gstinResult.stateCode} · ${gstinResult.stateName}` : gstinResult.stateCode || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="k-faint">Embedded PAN</dt>
                  <dd className="mt-0.5 k-mono font-semibold text-[var(--k-t1)]">{gstinResult.pan || '—'}</dd>
                </div>
              </dl>
              {gstinResult.reasons.length > 0 ? (
                <ul className="mt-3 space-y-1 text-[11.5px] text-[var(--k-rose)]">
                  {gstinResult.reasons.map((r) => (
                    <li key={r}>• {r}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        </Panel>
      ) : null}

      {section === 'fuel' ? (
        <Panel className="p-5">
          <SectionHead
            eyebrow="Fleet Estimate · Not Ledger Math"
            title="Trip Diesel & Break-Even Estimator"
            subtitle="Enter actual diesel cost and mileage — Flux never guesses fuel quotes."
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="k-eyebrow mb-1 block">One-way distance (km)</span>
              <input className="k-input k-num w-full" type="number" min="1" value={distanceKm} onChange={(e) => setDistanceKm(e.target.value)} />
            </label>
            <label className="block">
              <span className="k-eyebrow mb-1 block">Loaded km/L</span>
              <input className="k-input k-num w-full" type="number" step="0.1" min="0.5" value={loadedKmpl} onChange={(e) => setLoadedKmpl(e.target.value)} />
            </label>
            <label className="block">
              <span className="k-eyebrow mb-1 block">Empty return km/L</span>
              <input className="k-input k-num w-full" type="number" step="0.1" min="0.5" value={emptyKmpl} onChange={(e) => setEmptyKmpl(e.target.value)} disabled={returnMode !== 'empty'} />
            </label>
            <label className="block">
              <span className="k-eyebrow mb-1 block">Diesel per litre (₹)</span>
              <input className="k-input k-num w-full" type="number" step="0.5" min="1" value={dieselPerLitre} onChange={(e) => setDieselPerLitre(e.target.value)} />
            </label>
            <label className="block">
              <span className="k-eyebrow mb-1 block">Load (MT)</span>
              <input className="k-input k-num w-full" type="number" step="0.5" min="0.5" value={loadMt} onChange={(e) => setLoadMt(e.target.value)} />
            </label>
            <label className="block">
              <span className="k-eyebrow mb-1 block">Tolls &amp; allowances (₹)</span>
              <input className="k-input k-num w-full" type="number" min="0" value={otherCharges} onChange={(e) => setOtherCharges(e.target.value)} />
            </label>
            <label className="block">
              <span className="k-eyebrow mb-1 block">Return leg</span>
              <select className="k-select w-full" value={returnMode} onChange={(e) => setReturnMode(e.target.value as 'empty' | 'loaded' | 'oneway')}>
                <option value="empty">Empty return</option>
                <option value="loaded">Loaded return</option>
                <option value="oneway">One-way only</option>
              </select>
            </label>
            <label className="block">
              <span className="k-eyebrow mb-1 block">Actual litres (optional)</span>
              <input className="k-input k-num w-full" type="number" min="0" placeholder="Flag >10% variance" value={actualLitres} onChange={(e) => setActualLitres(e.target.value)} />
            </label>
          </div>

          {fuelResult.ok ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
                <div className="k-eyebrow">Litres / trip</div>
                <div className="mt-1 k-number-hero text-[22px] text-[var(--k-cyan)]">{fuelResult.litresPerTrip} L</div>
              </div>
              <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
                <div className="k-eyebrow">Fuel estimate</div>
                <div className="mt-1 k-number-hero text-[22px] text-[var(--k-t1)]">₹{fuelResult.fuelOutlay}</div>
              </div>
              <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
                <div className="k-eyebrow">Fuel + tolls</div>
                <div className="mt-1 k-number-hero text-[22px] text-[var(--k-t1)]">₹{fuelResult.fuelPlusOther}</div>
              </div>
              <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
                <div className="k-eyebrow">Break-even / MT</div>
                <div className="mt-1 k-number-hero text-[22px] text-[var(--k-amber)]">₹{fuelResult.breakEvenPerMt}</div>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-[12.5px] text-[var(--k-rose)]">{fuelResult.error}</p>
          )}
          {fuelResult.ok && fuelResult.variance ? (
            <div className="mt-3">
              <Chip tone={fuelResult.variance.flagged ? 'rose' : 'cyan'} dot>
                Variance: {fuelResult.variance.litres > 0 ? '+' : ''}{fuelResult.variance.litres} L ({fuelResult.variance.pct}%)
                {fuelResult.variance.flagged ? ' · exceeds 10% threshold' : ' · within range'}
              </Chip>
            </div>
          ) : null}
        </Panel>
      ) : null}

      {section === 'civil' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="p-5">
            <SectionHead eyebrow="IS Formula: d² / 162" title="TMT Steel Bar Weight" />
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="k-eyebrow mb-1 block">Diameter (mm)</span>
                <select className="k-select w-full" value={steelDia} onChange={(e) => setSteelDia(e.target.value)}>
                  {['8', '10', '12', '16', '20', '25', '32'].map((d) => (
                    <option key={d} value={d}>{d} mm</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="k-eyebrow mb-1 block">Length (m)</span>
                <input className="k-input k-num w-full" type="number" step="0.5" min="0.5" value={steelLen} onChange={(e) => setSteelLen(e.target.value)} />
              </label>
              <label className="block">
                <span className="k-eyebrow mb-1 block">Bar count</span>
                <input className="k-input k-num w-full" type="number" min="1" value={steelCount} onChange={(e) => setSteelCount(e.target.value)} />
              </label>
            </div>
            {steelResult ? (
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                  <div className="k-eyebrow">kg / m</div>
                  <div className="mt-1 k-num text-[17px] font-bold text-[var(--k-t1)]">{steelResult.kgPerMeter}</div>
                </div>
                <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                  <div className="k-eyebrow">Total kg</div>
                  <div className="mt-1 k-num text-[17px] font-bold text-[var(--k-cyan)]">{steelResult.totalKg}</div>
                </div>
                <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                  <div className="k-eyebrow">Total MT</div>
                  <div className="mt-1 k-num text-[17px] font-bold text-[var(--k-violet)]">{steelResult.totalMt}</div>
                </div>
              </div>
            ) : null}
          </Panel>

          <Panel className="p-5">
            <SectionHead eyebrow="Dry Volume Factor 1.54×" title="Concrete Nominal Mix" />
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="k-eyebrow mb-1 block">Mix grade</span>
                <select className="k-select w-full" value={concreteGrade} onChange={(e) => setConcreteGrade(e.target.value as ConcreteGrade)}>
                  <option value="M15">M15 (1 : 2 : 4)</option>
                  <option value="M20">M20 (1 : 1.5 : 3)</option>
                  <option value="M25">M25 (1 : 1 : 2)</option>
                  <option value="M30">M30 (1 : 0.75 : 1.5)</option>
                </select>
              </label>
              <label className="block">
                <span className="k-eyebrow mb-1 block">Wet volume (m³)</span>
                <input className="k-input k-num w-full" type="number" step="0.5" min="0.5" value={concreteCum} onChange={(e) => setConcreteCum(e.target.value)} />
              </label>
            </div>
            {concreteResult ? (
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                  <div className="k-eyebrow">Cement (50kg)</div>
                  <div className="mt-1 k-num text-[17px] font-bold text-[var(--k-cyan)]">{concreteResult.cementBags50kg} bags</div>
                </div>
                <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                  <div className="k-eyebrow">Sand</div>
                  <div className="mt-1 k-num text-[17px] font-bold text-[var(--k-t1)]">{concreteResult.sandCum} m³</div>
                </div>
                <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                  <div className="k-eyebrow">Aggregate</div>
                  <div className="mt-1 k-num text-[17px] font-bold text-[var(--k-violet)]">{concreteResult.aggregateCum} m³</div>
                </div>
              </div>
            ) : null}
          </Panel>
        </div>
      ) : null}

      {section === 'units' ? (
        <Panel className="p-5">
          <SectionHead eyebrow="Site & Procurement" title="Construction Unit Converter" />
          <div className="mt-4 flex flex-wrap gap-1.5">
            {(Object.keys(UNIT_FACTORS) as UnitGroup[]).map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={unitGroup === g}
                onClick={() => handleGroupChange(g)}
                className={cx(
                  'rounded-lg border px-3 py-1.5 text-[12px] font-semibold capitalize transition-colors',
                  unitGroup === g
                    ? 'border-[var(--k-violet)] text-[var(--k-t1)]'
                    : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)]',
                )}
                style={unitGroup === g ? { background: 'color-mix(in srgb, var(--k-violet) 16%, transparent)' } : undefined}
              >
                {g}
              </button>
            ))}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <label className="block">
              <span className="k-eyebrow mb-1 block">Value</span>
              <input className="k-input k-num w-full" type="number" step="any" value={unitVal} onChange={(e) => setUnitVal(e.target.value)} />
            </label>
            <label className="block">
              <span className="k-eyebrow mb-1 block">From</span>
              <select className="k-select w-full" value={unitFrom} onChange={(e) => setUnitFrom(e.target.value)}>
                {Object.entries(UNIT_FACTORS[unitGroup]).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="k-eyebrow mb-1 block">To</span>
              <select className="k-select w-full" value={unitTo} onChange={(e) => setUnitTo(e.target.value)}>
                {Object.entries(UNIT_FACTORS[unitGroup]).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </label>
            <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5 flex flex-col justify-center">
              <div className="k-eyebrow">Result</div>
              <div className="k-number-hero text-[22px] text-[var(--k-cyan)]">
                {convertedValue === null ? '—' : convertedValue}
              </div>
            </div>
          </div>
        </Panel>
      ) : null}

      {section === 'schemes' ? (
        <Panel className="p-5">
          <SectionHead
            eyebrow="Curated Static Directory · Verify Before Applying"
            title="India MSME & Infrastructure Schemes"
            subtitle="Always verify current eligibility, turnover caps, and deadlines directly on the official .gov.in or institutional portal."
          />
          <div className="relative mt-4 max-w-md">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--k-t3)]" />
            <input
              type="search"
              value={schemeQuery}
              onChange={(e) => setSchemeQuery(e.target.value)}
              placeholder="Search schemes (udyam, tender, cash flow, msme)…"
              className="k-input !pl-9 w-full"
              aria-label="Search curated government schemes"
            />
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {schemes.map((s) => (
              <div key={s.id} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Chip tone="violet">{s.category}</Chip>
                    <h3 className="mt-2 text-[14px] font-bold text-[var(--k-t1)]">{s.title}</h3>
                    <div className="mt-0.5 text-[11px] k-faint">{s.authority}</div>
                  </div>
                  <a
                    href={s.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--k-line)] bg-[var(--k-panel-solid)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--k-cyan)] hover:border-[var(--k-cyan)]/45"
                  >
                    Portal <ExternalLink size={11} />
                  </a>
                </div>
                <p className="mt-2 text-[12.5px] leading-[1.55] text-[var(--k-t2)]">{s.summary}</p>
              </div>
            ))}
          </div>
          {schemes.length === 0 ? (
            <p className="mt-4 text-[12.5px] k-faint">No curated schemes matched "{schemeQuery}".</p>
          ) : null}
        </Panel>
      ) : null}
    </div>
  );
};
