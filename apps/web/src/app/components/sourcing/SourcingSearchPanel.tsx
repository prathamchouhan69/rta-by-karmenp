import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  BellPlus,
  Camera,
  CheckCircle2,
  ExternalLink,
  FilePlus2,
  Globe,
  History,
  ImageOff,
  Loader2,
  MapPin,
  Package,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  Button,
  Chip,
  EmptyState,
  Panel,
  SectionHead,
  StatusChip,
} from '../../ui';
import {
  compressImageFile,
  formatInr,
  generateMarketplaceLinks,
  sanitizeExternalUrl,
  type RepeatOrderMemory,
  type SourcingSearchResult,
  type SourcingSupplierListing,
} from '../../../lib/sourcing-helpers';

export interface SearchFormInput {
  productName: string;
  brand: string;
  model: string;
  specification: string;
  quantity: string;
  unit: string;
  budget: string;
  deliveryCity: string;
  deliveryDate: string;
  language: 'english' | 'hinglish' | 'hindi';
  scope: 'both' | 'india' | 'global';
  imageBase64?: string;
  imageMimeType?: string;
  previewUrl?: string;
}

interface Props {
  searching: boolean;
  result: SourcingSearchResult | null;
  memory: RepeatOrderMemory[];
  onSearch: (form: SearchFormInput) => Promise<void>;
  onCreateEnquiryFromSearch: (
    form: SearchFormInput,
    selectedSuppliers: SourcingSupplierListing[],
    draftMessage?: string,
  ) => Promise<void>;
  onCreatePriceAlert: (itemName: string, targetPrice: number | null, city: string) => Promise<void>;
  initialQuery?: Partial<SearchFormInput> | undefined;
}

const ProductPlaceholderSvg: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t3)]">
    <ImageOff size={16} />
    <span className="mt-1 max-w-[54px] truncate text-[7px] uppercase tracking-wider">{label}</span>
  </div>
);

export const SourcingSearchPanel: React.FC<Props> = ({
  searching,
  result,
  memory,
  onSearch,
  onCreateEnquiryFromSearch,
  onCreatePriceAlert,
  initialQuery,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<SearchFormInput>({
    productName: initialQuery?.productName ?? '',
    brand: initialQuery?.brand ?? '',
    model: initialQuery?.model ?? '',
    specification: initialQuery?.specification ?? '',
    quantity: initialQuery?.quantity ?? '10',
    unit: initialQuery?.unit ?? 'MT',
    budget: initialQuery?.budget ?? '',
    deliveryCity: initialQuery?.deliveryCity ?? 'Bhopal',
    deliveryDate: initialQuery?.deliveryDate ?? '',
    language: 'english',
    scope: 'both',
  });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [imgError, setImgError] = useState<string | null>(null);
  const [creatingEnq, setCreatingEnq] = useState(false);

  const handleImagePick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImgError(null);
    try {
      const compressed = await compressImageFile(file);
      setForm((prev) => ({
        ...prev,
        imageBase64: compressed.imageBase64,
        imageMimeType: compressed.imageMimeType,
        previewUrl: compressed.previewUrl,
      }));
    } catch (err) {
      setImgError(err instanceof Error ? err.message : 'Could not process the selected photo.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSelectedIds([]);
    await onSearch(form);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCreateEnquiry = async () => {
    const itemName = form.productName.trim() || result?.identifiedProduct?.name || [form.brand, form.model].filter(Boolean).join(' ').trim();
    if (!itemName) return;
    setCreatingEnq(true);
    try {
      const chosen = (result?.suppliers ?? []).filter((s) => selectedIds.includes(s.id));
      const shortlist = chosen.length ? chosen : (result?.suppliers ?? []).slice(0, 3);
      await onCreateEnquiryFromSearch(
        { ...form, productName: itemName },
        shortlist,
        result?.brief?.sections?.draftEnquiryMessage,
      );
    } finally {
      setCreatingEnq(false);
    }
  };

  const matchingMemory = (result?.memoryMatches?.length
    ? result.memoryMatches
    : memory.filter((m) =>
        form.productName.trim().length >= 2 &&
        `${m.itemName} ${m.brand ?? ''}`.toLowerCase().includes(form.productName.trim().toLowerCase()),
      )
  );

  const liveLinks = result?.marketplaceLinks?.length
    ? result.marketplaceLinks
    : (form.productName.trim() || form.brand.trim()
        ? generateMarketplaceLinks({
            query: form.productName,
            brand: form.brand,
            model: form.model,
            deliveryCity: form.deliveryCity,
          })
        : []);

  const renderSupplierCard = (sup: SourcingSupplierListing) => {
    const safeUrl = sanitizeExternalUrl(sup.sourceUrl);
    const selected = selectedIds.includes(sup.id);
    const highRisk = sup.risk?.riskLevel === 'high';

    return (
      <div
        key={sup.id}
        className="rounded-2xl border border-[var(--k-line)] bg-[var(--k-panel-solid)] p-4 transition-colors hover:border-[var(--k-cyan)]/35"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            {sup.imageUrl ? (
              <img
                src={sup.imageUrl}
                alt={sup.productName}
                className="h-16 w-16 shrink-0 rounded-xl border border-[var(--k-line)] object-cover"
              />
            ) : (
              <ProductPlaceholderSvg label={sup.marketplace} />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[13.5px] font-bold text-[var(--k-t1)]">{sup.supplierName}</span>
                <Chip tone={sup.isIndia ? 'cyan' : 'violet'}>
                  {sup.isIndia ? 'India Priority' : 'Global'}
                </Chip>
                <Chip tone={sup.verified ? 'cyan' : 'amber'}>
                  {sup.verified ? 'Verified' : 'Unverified'}
                </Chip>
              </div>
              <div className="mt-0.5 text-[11.5px] font-medium text-[var(--k-t2)]">{sup.productName}</div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] k-faint">
                <span className="inline-flex items-center gap-1">
                  <MapPin size={10} /> {[sup.city, sup.state, sup.country].filter(Boolean).join(', ') || 'Location unavailable'}
                </span>
                <span>Source: {sup.marketplace}</span>
                {sup.rating ? <span>Rating: {sup.rating.toFixed(1)} / 5</span> : null}
              </div>
            </div>
          </div>

          <div className="text-right">
            <div className="k-num text-[17px] font-bold text-[var(--k-t1)]">{sup.priceDisplay}</div>
            <div className="mt-1 flex items-center justify-end gap-1.5">
              <StatusChip
                status={sup.priceStatus === 'Confirmed' ? 'approved' : sup.priceStatus === 'Estimated' ? 'awaiting_reply' : 'watch'}
                label={sup.priceStatus}
              />
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--k-line)] pt-3 text-[10.5px] sm:grid-cols-4">
          <div>
            <div className="k-eyebrow !text-[7.5px]">GST Status</div>
            <div className="mt-0.5 font-medium text-[var(--k-t1)]">{sup.gstApplicable}</div>
          </div>
          <div>
            <div className="k-eyebrow !text-[7.5px]">MOQ</div>
            <div className="mt-0.5 k-num font-medium text-[var(--k-t1)]">{sup.moqDisplay}</div>
          </div>
          <div>
            <div className="k-eyebrow !text-[7.5px]">Delivery / Lead Time</div>
            <div className="mt-0.5 font-medium text-[var(--k-t1)]">{sup.deliveryTime}</div>
          </div>
          <div>
            <div className="k-eyebrow !text-[7.5px]">Freight & Warranty</div>
            <div className="mt-0.5 truncate font-medium text-[var(--k-t1)]">
              {sup.freightDisplay} · {sup.warrantyCert}
            </div>
          </div>
        </div>

        {sup.risk && sup.risk.flags.length > 0 ? (
          <div
            className="mt-3 rounded-xl border px-3 py-2 text-[10.5px]"
            style={{
              borderColor: highRisk ? 'color-mix(in srgb, var(--k-rose) 35%, transparent)' : 'color-mix(in srgb, var(--k-amber) 35%, transparent)',
              background: highRisk ? 'var(--k-rose-soft)' : 'var(--k-amber-soft)',
              color: highRisk ? 'var(--k-rose)' : 'var(--k-amber)',
            }}
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <ShieldAlert size={12} /> Risk & Fake Listing Check ({sup.risk.riskLevel.toUpperCase()})
            </div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[10px]">
              {sup.risk.flags.map((flag, i) => (
                <li key={i}>{flag}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--k-line)] pt-3">
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[var(--k-t2)]">
              <input
                type="checkbox"
                checked={selected}
                onChange={() => toggleSelect(sup.id)}
                className="h-3.5 w-3.5 accent-[var(--k-cyan)]"
              />
              Shortlist for RFQ
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {safeUrl ? (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="k-btn !min-h-[30px] !px-2.5 !text-[10.5px]"
              >
                <ExternalLink size={11} /> Verify Listing
              </a>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <Panel className="p-5">
        <SectionHead
          eyebrow="Global & India Product Search · English / Hindi / Hinglish"
          title="Find products, compare GST prices, or identify from a photo."
          subtitle="Prioritizes verified Indian suppliers (IndiaMART, Justdial / JD Mart, TradeIndia, ExportersIndia, Amazon Business India) alongside Alibaba & Made-in-China global benchmarks."
        />

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className="k-eyebrow mb-1 block">Product Name (English / Hindi / Hinglish)</label>
              <input
                value={form.productName}
                onChange={(e) => setForm({ ...form, productName: e.target.value })}
                placeholder="e.g. TMT Steel 16mm, Submersible Pump, Cement…"
                className="k-input"
              />
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Brand</label>
              <input
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                placeholder="e.g. Jindal, Kirloskar, UltraTech"
                className="k-input"
              />
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Model Number / Grade</label>
              <input
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                placeholder="e.g. Fe500D, KDS-530, IS:1786"
                className="k-input"
              />
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-5">
            <div className="md:col-span-2">
              <label className="k-eyebrow mb-1 block">Technical Specification</label>
              <input
                value={form.specification}
                onChange={(e) => setForm({ ...form, specification: e.target.value })}
                placeholder="e.g. 5HP 3-Phase Copper Winding, BIS Certified"
                className="k-input"
              />
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Quantity & Unit</label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                  className="k-input"
                  aria-label="Quantity"
                />
                <input
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  className="k-input"
                  placeholder="MT/Nos"
                  aria-label="Unit"
                />
              </div>
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Target Budget (INR)</label>
              <input
                type="number"
                min="0"
                value={form.budget}
                onChange={(e) => setForm({ ...form, budget: e.target.value })}
                placeholder="e.g. 250000"
                className="k-input"
              />
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Delivery City</label>
              <input
                value={form.deliveryCity}
                onChange={(e) => setForm({ ...form, deliveryCity: e.target.value })}
                placeholder="e.g. Bhopal"
                className="k-input"
              />
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-4">
            <div>
              <label className="k-eyebrow mb-1 block">Required Delivery Date</label>
              <input
                type="date"
                value={form.deliveryDate}
                onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })}
                className="k-input"
              />
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Search Scope</label>
              <select
                value={form.scope}
                onChange={(e) => setForm({ ...form, scope: e.target.value as SearchFormInput['scope'] })}
                className="k-input"
              >
                <option value="both">India Priority + Global</option>
                <option value="india">India Suppliers Only</option>
                <option value="global">Global Import Benchmark</option>
              </select>
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Draft Enquiry Language</label>
              <select
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value as SearchFormInput['language'] })}
                className="k-input"
              >
                <option value="english">English</option>
                <option value="hinglish">Hinglish / Hindi</option>
              </select>
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Product Photo (Image Search)</label>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImagePick}
                className="hidden"
              />
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-full justify-center"
                >
                  <Camera size={14} /> {form.previewUrl ? 'Replace Photo' : 'Upload Photo'}
                </Button>
                {form.previewUrl ? (
                  <button
                    type="button"
                    onClick={() => setForm((p) => {
                      const next = { ...p };
                      delete next.imageBase64;
                      delete next.imageMimeType;
                      delete next.previewUrl;
                      return next;
                    })}
                    className="k-btn !px-2 text-[10px]"
                  >
                    Clear
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          {form.previewUrl ? (
            <div className="flex items-center gap-3 rounded-xl border border-[var(--k-cyan)]/30 bg-[var(--k-cyan-soft)] p-2.5">
              <img src={form.previewUrl} alt="Uploaded product preview" className="h-14 w-14 rounded-lg object-cover" />
              <div className="text-[11px] text-[var(--k-t1)]">
                <div className="font-semibold">Product image attached for identification & supplier matching</div>
                <div className="text-[10px] k-muted">Click Search Suppliers to run visual identification + marketplace comparison.</div>
              </div>
            </div>
          ) : null}

          {imgError ? (
            <div className="rounded-xl border border-[var(--k-rose)]/40 bg-[var(--k-rose-soft)] px-3 py-2 text-[11px] text-[var(--k-rose)]">
              {imgError}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" variant="primary" disabled={searching}>
                {searching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                {searching ? 'Searching India & Global Suppliers…' : 'Search Suppliers & Prices'}
              </Button>
              <Button
                type="button"
                disabled={creatingEnq || (!form.productName.trim() && !result?.identifiedProduct?.name)}
                onClick={handleCreateEnquiry}
              >
                <FilePlus2 size={14} /> {selectedIds.length ? `Create Enquiry (${selectedIds.length} shortlisted)` : 'Create Draft Enquiry'}
              </Button>
              <Button
                type="button"
                disabled={!form.productName.trim()}
                onClick={() => onCreatePriceAlert(form.productName.trim(), form.budget ? Number(form.budget) : null, form.deliveryCity || 'Bhopal')}
              >
                <BellPlus size={14} /> Watch Price Alert
              </Button>
            </div>
          </div>
        </form>
      </Panel>

      {matchingMemory.length > 0 ? (
        <Panel className="border-[var(--k-cyan)]/35 bg-[var(--k-cyan-soft)]/50 p-4">
          <div className="flex items-center gap-2 text-[12px] font-bold text-[var(--k-t1)]">
            <History size={14} className="text-[var(--k-cyan)]" /> Repeat-Order Memory Match Found
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {matchingMemory.map((m) => (
              <div key={m.memory_id} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-panel-solid)] p-3 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--k-t1)]">{m.itemName}</span>
                  <span className="k-num font-bold text-[var(--k-cyan)]">{m.lastPriceFormatted} / {m.unit}</span>
                </div>
                <div className="mt-1 text-[10.5px] k-muted">
                  Preferred Supplier: <strong className="text-[var(--k-t1)]">{m.preferredSupplier}</strong> · {m.orderCount} past order(s) · {m.deliveryCity}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      {result ? (
        <div className="space-y-4">
          {result.notice ? (
            <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--k-amber)]/35 bg-[var(--k-amber-soft)] px-4 py-3 text-[11.5px] text-[var(--k-amber)]">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <div>{result.notice}</div>
            </div>
          ) : null}

          {result.identifiedProduct ? (
            <Panel className="p-4">
              <div className="flex items-center gap-2">
                <Sparkles size={14} className="text-[var(--k-violet)]" />
                <span className="text-[12.5px] font-bold text-[var(--k-t1)]">
                  Identified Product: {result.identifiedProduct.name}
                </span>
                {result.identifiedProduct.likelyBrandOrModel ? (
                  <Chip tone="violet">{result.identifiedProduct.likelyBrandOrModel}</Chip>
                ) : null}
              </div>
              {result.identifiedProduct.keySpecs?.length ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {result.identifiedProduct.keySpecs.map((spec, idx) => (
                    <span key={idx} className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-1 text-[10.5px] text-[var(--k-t2)]">
                      {spec}
                    </span>
                  ))}
                </div>
              ) : null}
            </Panel>
          ) : null}

          {result.suppliers.length > 0 ? (
            <>
              <Panel className="p-4">
                <SectionHead eyebrow="Comparison Matrix" title="Best supplier options across criteria" />
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead className="border-b border-[var(--k-line)] text-[9.5px] uppercase tracking-wider k-faint">
                      <tr>
                        <th className="py-2 pr-3">Criterion</th>
                        <th className="py-2 pr-3">Supplier</th>
                        <th className="py-2 pr-3">Location</th>
                        <th className="py-2 pr-3">Price</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--k-line)]">
                      {[
                        ['Lowest Price', result.comparison.highlights.lowestPrice],
                        ['Best Spec Match', result.comparison.highlights.bestSpecMatch],
                        ['Fastest Delivery', result.comparison.highlights.fastestDelivery],
                        ['Best Local Supplier (India)', result.comparison.highlights.bestLocalSupplier],
                        ['Best Bulk-Order Price', result.comparison.highlights.bestBulkOrder],
                        ['Most Trusted Supplier', result.comparison.highlights.mostTrustedSupplier],
                      ].map(([label, item]) => {
                        const row = item as SourcingSupplierListing | null;
                        return (
                          <tr key={String(label)}>
                            <td className="py-2 pr-3 font-semibold text-[var(--k-t1)]">{String(label)}</td>
                            <td className="py-2 pr-3 text-[var(--k-t2)]">{row ? row.supplierName : 'Not available'}</td>
                            <td className="py-2 pr-3 k-muted">{row ? `${row.city || row.country}` : '—'}</td>
                            <td className="py-2 pr-3 k-num font-semibold text-[var(--k-t1)]">{row ? row.priceDisplay : 'Not available'}</td>
                            <td className="py-2">{row ? row.priceStatus : 'Not available'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Panel>

              {result.comparison.groups.confirmed.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-[12px] font-bold text-[var(--k-cyan)]">
                    <CheckCircle2 size={14} /> Confirmed Live Prices ({result.comparison.groups.confirmed.length})
                  </div>
                  <div className="grid gap-3 lg:grid-cols-2">
                    {result.comparison.groups.confirmed.map(renderSupplierCard)}
                  </div>
                </div>
              ) : null}

              {result.comparison.groups.estimatedOrOutdated.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-[12px] font-bold text-[var(--k-amber)]">
                    <AlertTriangle size={14} /> Estimated or Outdated Prices ({result.comparison.groups.estimatedOrOutdated.length})
                  </div>
                  <div className="grid gap-3 lg:grid-cols-2">
                    {result.comparison.groups.estimatedOrOutdated.map(renderSupplierCard)}
                  </div>
                </div>
              ) : null}

              {result.comparison.groups.unavailable.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-[12px] font-bold k-muted">
                    <Package size={14} /> Quote Required / Price Not Listed ({result.comparison.groups.unavailable.length})
                  </div>
                  <div className="grid gap-3 lg:grid-cols-2">
                    {result.comparison.groups.unavailable.map(renderSupplierCard)}
                  </div>
                </div>
              ) : null}

              {result.bulkOptimization.available ? (
                <Panel className="p-4">
                  <SectionHead
                    eyebrow="Bulk Order Optimizer"
                    title="Lowest landed cost allocation"
                    {...(result.bulkOptimization.summary ? { subtitle: result.bulkOptimization.summary } : {})}
                  />
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    {result.bulkOptimization.allocations.map((alloc, idx) => (
                      <div key={idx} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[11px]">
                        <div className="font-bold text-[var(--k-t1)]">{alloc.supplierName}</div>
                        <div className="mt-1 k-num text-[13px] font-semibold text-[var(--k-cyan)]">
                          {alloc.allocatedQty} units @ {formatInr(alloc.unitPrice)}
                        </div>
                        <div className="mt-0.5 text-[10px] k-muted">
                          Landed Total: {formatInr(alloc.totalCost)} · {alloc.note}
                        </div>
                      </div>
                    ))}
                  </div>
                </Panel>
              ) : null}

              {result.alternatives.length > 0 ? (
                <Panel className="p-4">
                  <SectionHead eyebrow="Alternative Product Suggestions" title="Equivalent specs when cost or lead time is tight" />
                  <div className="mt-3 grid gap-2.5 md:grid-cols-2">
                    {result.alternatives.map((alt, i) => (
                      <div key={i} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[var(--k-t1)]">{alt.name}</span>
                          <span className="k-num text-[10.5px] font-semibold text-[var(--k-cyan)]">{alt.priceComparison}</span>
                        </div>
                        <p className="mt-1 text-[10.5px] k-muted">{alt.reason}</p>
                        {alt.specNote ? <div className="mt-1 text-[10px] k-faint">{alt.specNote}</div> : null}
                      </div>
                    ))}
                  </div>
                </Panel>
              ) : null}
            </>
          ) : (
            <EmptyState
              icon={<Globe size={22} />}
              title="Verify live supplier quotes via marketplace portals"
              detail="No synthetic suppliers or prices are fabricated when live web grounding returns zero confirmed listings. Open the direct search links below or create a draft enquiry."
            />
          )}
        </div>
      ) : null}

      {liveLinks.length > 0 ? (
        <Panel className="p-4">
          <SectionHead
            eyebrow="Direct B2B Marketplace Launchpad"
            title="Verified India & Global Search Links"
            subtitle="IndiaMART, Justdial / JD Mart, TradeIndia, ExportersIndia, Amazon Business India, Google & Global B2B"
          />
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {liveLinks.map((link) => (
              <a
                key={link.marketplace}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col justify-between rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 transition-colors hover:border-[var(--k-cyan)]/40"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-bold text-[var(--k-t1)]">{link.marketplace}</span>
                    <ExternalLink size={12} className="text-[var(--k-cyan)]" />
                  </div>
                  <div className="mt-0.5 text-[9.5px] font-semibold text-[var(--k-violet)]">{link.region}</div>
                </div>
                <div className="mt-1.5 text-[10px] k-muted">{link.note}</div>
              </a>
            ))}
          </div>
        </Panel>
      ) : null}
    </div>
  );
};
