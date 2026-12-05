import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ExternalLink,
  FileArchive,
  Plus,
  Search,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  Button,
  Chip,
  EmptyState,
  Panel,
  Progress,
  SectionHead,
  StatusChip,
} from '../../ui';
import {
  DOCUMENT_CATEGORIES,
  formatInr,
  sanitizeExternalUrl,
  type DocumentCategory,
  type SourcingDoc,
  type SourcingEnquiry,
  type SourcingOverview,
  type SourcingSupplier,
  type SupplierScorecardMetrics,
} from '../../../lib/sourcing-helpers';

interface Props {
  mode: 'suppliers_docs' | 'dashboard';
  overview: SourcingOverview;
  onSaveSupplier: (payload: {
    supplier_id?: string;
    supplierName: string;
    city?: string;
    state?: string;
    country?: string;
    marketplace?: string;
    verified?: boolean;
    gstin?: string;
    contactPhone?: string;
    contactEmail?: string;
    sourceUrl?: string | null;
    specialties?: string[];
    scorecard?: SupplierScorecardMetrics;
  }) => Promise<void>;
  onSaveDoc: (payload: {
    category: DocumentCategory;
    title: string;
    supplierName?: string;
    enquiryId?: string;
    referenceNumber?: string;
    fileUrl?: string | null;
    notes?: string;
  }) => Promise<void>;
  onUpdateConfig: (thresholdInr: number, defaultDeliveryCity?: string) => Promise<void>;
  onOpenEnquiry: (enquiryId: string) => void;
  onRerunSearch: (query: string, city: string) => void;
}

export const SuppliersDocsDashboardPanel: React.FC<Props> = ({
  mode,
  overview,
  onSaveSupplier,
  onSaveDoc,
  onUpdateConfig,
  onOpenEnquiry,
  onRerunSearch,
}) => {
  const [thresholdInput, setThresholdInput] = useState(String(overview.thresholdInr || 100000));
  const [docCategoryFilter, setDocCategoryFilter] = useState<'All' | DocumentCategory>('All');

  const [supplierForm, setSupplierForm] = useState({
    supplier_id: '',
    supplierName: '',
    city: '',
    state: '',
    country: 'India',
    marketplace: 'IndiaMART',
    verified: true,
    gstin: '',
    contactPhone: '',
    contactEmail: '',
    sourceUrl: '',
    specialties: '',
    priceCompetitiveness: '85',
    productQuality: '88',
    responseTime: '82',
    deliveryReliability: '85',
    complaintHistory: '90',
    repeatOrderExperience: '85',
  });

  const [docForm, setDocForm] = useState({
    category: 'Quotation' as DocumentCategory,
    title: '',
    supplierName: '',
    enquiryId: '',
    referenceNumber: '',
    fileUrl: '',
    notes: '',
  });

  const rankedSuppliers = useMemo(
    () =>
      [...overview.suppliers].sort(
        (a, b) => (b.score?.overallScore ?? -1) - (a.score?.overallScore ?? -1),
      ),
    [overview.suppliers],
  );

  const visibleDocs = useMemo(
    () =>
      docCategoryFilter === 'All'
        ? overview.docs
        : overview.docs.filter((d) => d.category === docCategoryFilter),
    [overview.docs, docCategoryFilter],
  );

  const followUpQueue = useMemo(() => {
    const terminal = new Set(['Closed', 'Rejected', 'Ordered']);
    return overview.enquiries
      .filter((e: SourcingEnquiry) => !terminal.has(e.status))
      .slice(0, 8);
  }, [overview.enquiries]);

  const handleSupplierSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (supplierForm.supplierName.trim().length < 2) return;
    await onSaveSupplier({
      ...(supplierForm.supplier_id ? { supplier_id: supplierForm.supplier_id } : {}),
      supplierName: supplierForm.supplierName.trim(),
      city: supplierForm.city.trim(),
      state: supplierForm.state.trim(),
      country: supplierForm.country.trim() || 'India',
      marketplace: supplierForm.marketplace.trim() || 'Direct Supplier',
      verified: supplierForm.verified,
      gstin: supplierForm.gstin.trim(),
      contactPhone: supplierForm.contactPhone.trim(),
      contactEmail: supplierForm.contactEmail.trim(),
      sourceUrl: supplierForm.sourceUrl.trim() || null,
      specialties: supplierForm.specialties
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      scorecard: {
        priceCompetitiveness: Number(supplierForm.priceCompetitiveness) || 0,
        productQuality: Number(supplierForm.productQuality) || 0,
        responseTime: Number(supplierForm.responseTime) || 0,
        deliveryReliability: Number(supplierForm.deliveryReliability) || 0,
        complaintHistory: Number(supplierForm.complaintHistory) || 0,
        repeatOrderExperience: Number(supplierForm.repeatOrderExperience) || 0,
      },
    });
    setSupplierForm((prev) => ({
      ...prev,
      supplier_id: '',
      supplierName: '',
      city: '',
      state: '',
      gstin: '',
      contactPhone: '',
      contactEmail: '',
      sourceUrl: '',
      specialties: '',
    }));
  };

  const handleEditSupplier = (s: SourcingSupplier) => {
    setSupplierForm({
      supplier_id: s.supplier_id,
      supplierName: s.supplierName,
      city: s.city || '',
      state: s.state || '',
      country: s.country || 'India',
      marketplace: s.marketplace || 'Direct Supplier',
      verified: Boolean(s.verified),
      gstin: s.gstin || '',
      contactPhone: s.contactPhone || '',
      contactEmail: s.contactEmail || '',
      sourceUrl: s.sourceUrl || '',
      specialties: (s.specialties ?? []).join(', '),
      priceCompetitiveness: String(s.scorecard?.priceCompetitiveness ?? 80),
      productQuality: String(s.scorecard?.productQuality ?? 80),
      responseTime: String(s.scorecard?.responseTime ?? 80),
      deliveryReliability: String(s.scorecard?.deliveryReliability ?? 80),
      complaintHistory: String(s.scorecard?.complaintHistory ?? 85),
      repeatOrderExperience: String(s.scorecard?.repeatOrderExperience ?? 80),
    });
  };

  const handleDocSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (docForm.title.trim().length < 2) return;
    await onSaveDoc({
      category: docForm.category,
      title: docForm.title.trim(),
      supplierName: docForm.supplierName.trim(),
      enquiryId: docForm.enquiryId.trim(),
      referenceNumber: docForm.referenceNumber.trim(),
      fileUrl: docForm.fileUrl.trim() || null,
      notes: docForm.notes.trim(),
    });
    setDocForm({
      category: docForm.category,
      title: '',
      supplierName: '',
      enquiryId: '',
      referenceNumber: '',
      fileUrl: '',
      notes: '',
    });
  };

  if (mode === 'dashboard') {
    const m = overview.metrics;
    const kpiCards = [
      { label: 'Pending Enquiries', value: String(m.pendingEnquiries), note: 'New to Negotiating', tone: 'violet' as const },
      { label: 'Recent Searches', value: String(m.recentSearches), note: 'Product & image queries', tone: 'cyan' as const },
      { label: 'Best Prices Found', value: String(m.bestPricesFound), note: 'Enquiries with quotes', tone: 'cyan' as const },
      { label: 'Quotations Received', value: String(m.quotationsReceived), note: 'Landed quotes logged', tone: 'amber' as const },
      { label: 'Approved Purchases', value: String(m.approvedPurchases), note: 'Owner cleared', tone: 'cyan' as const },
      { label: 'Avg Supplier Score', value: m.avgSupplierScore !== null ? `${m.avgSupplierScore}/100` : 'Not rated', note: `${overview.suppliers.length} suppliers tracked`, tone: 'violet' as const },
      { label: 'Estimated Savings', value: formatInr(m.totalEstimatedSavings), note: 'Vs high quote / budget', tone: 'cyan' as const },
      { label: 'Follow-Ups Due', value: String(m.followUpsDue), note: 'Due within 3 days', tone: m.followUpsDue > 0 ? 'rose' as const : 'neutral' as const },
    ];

    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {kpiCards.map((card) => (
            <Panel key={card.label} className="p-4">
              <div className="k-eyebrow !text-[8.5px]">{card.label}</div>
              <div className="mt-2 k-num text-[24px] font-bold text-[var(--k-t1)]">{card.value}</div>
              <div className="mt-1 text-[10.5px] k-muted">{card.note}</div>
            </Panel>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="p-5">
            <SectionHead
              eyebrow="Recent Searches"
              title="Latest supplier & photo lookups"
              subtitle="Click any past query to run a fresh comparison."
            />
            <div className="mt-3 space-y-2">
              {overview.searches.length === 0 ? (
                <EmptyState icon={<Search size={20} />} title="No searches logged yet" detail="Run a product or photo search to see history here." />
              ) : (
                overview.searches.slice(0, 8).map((s) => (
                  <div key={s.search_id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5 text-[11px]">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-bold text-[var(--k-t1)]">
                        <span className="truncate">{s.query}</span>
                        {s.imageSearch ? <Chip tone="violet">Photo</Chip> : null}
                      </div>
                      <div className="text-[10px] k-faint">
                        {s.deliveryCity} · {s.scope} · {s.resultCount} listings · {s.searchedAt.slice(0, 10)}
                      </div>
                    </div>
                    <Button size="sm" onClick={() => onRerunSearch(s.query, s.deliveryCity)}>
                      <Search size={11} /> Search
                    </Button>
                  </div>
                ))
              )}
            </div>
          </Panel>

          <Panel className="p-5">
            <SectionHead
              eyebrow="Follow-Ups Due & Approval Queue"
              title="Active procurement actions"
              subtitle="Review pending supplier follow-ups and high-value approval gates."
            />
            <div className="mt-3 space-y-2">
              {followUpQueue.length === 0 ? (
                <EmptyState icon={<CheckCircle2 size={20} />} title="No open follow-ups" detail="All current enquiries are ordered or closed." />
              ) : (
                followUpQueue.map((e) => (
                  <button
                    key={e.enquiry_id}
                    type="button"
                    onClick={() => onOpenEnquiry(e.enquiry_id)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5 text-left text-[11px] transition-colors hover:border-[var(--k-cyan)]/40"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="k-mono font-bold text-[var(--k-cyan)]">{e.enquiryNumber}</span>
                        <span className="truncate font-semibold text-[var(--k-t1)]">{e.itemName}</span>
                      </div>
                      <div className="text-[10px] k-faint">
                        Follow-up: {e.followUpDate || 'Unscheduled'} · {e.selectedSupplier || 'No supplier selected'}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {e.requiresApproval && e.approvalStatus === 'pending_approval' ? (
                        <Chip tone="amber">Approval Due</Chip>
                      ) : null}
                      <StatusChip status={e.status.toLowerCase().replace(/\s+/g, '_')} label={e.status} />
                    </div>
                  </button>
                ))
              )}
            </div>
          </Panel>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
          <Panel className="p-5">
            <SectionHead eyebrow="Supplier Performance Overview" title="Top scored suppliers across 6 weighted criteria" />
            <div className="mt-3 space-y-3">
              {rankedSuppliers.slice(0, 6).map((sup) => (
                <div key={sup.supplier_id} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[var(--k-t1)]">
                      {sup.supplierName} <span className="k-faint">({sup.city || sup.country})</span>
                    </span>
                    <span className="k-num font-bold text-[var(--k-cyan)]">
                      {sup.score?.overallScore !== null ? `${sup.score.overallScore}/100 · ${sup.score.tier}` : 'Unrated'}
                    </span>
                  </div>
                  <Progress value={sup.score?.overallScore ?? 0} tone={(sup.score?.overallScore ?? 0) >= 80 ? 'cyan' : 'amber'} />
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="p-5">
            <SectionHead
              eyebrow="Governance & Approval Threshold"
              title="Owner Approval Policy"
              subtitle="Purchases at or above this landed total require explicit Owner / Manager approval before ordering."
            />
            <form
              className="mt-4 space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                const val = Number(thresholdInput);
                if (Number.isFinite(val) && val >= 1000) {
                  await onUpdateConfig(val);
                }
              }}
            >
              <div>
                <label className="k-eyebrow mb-1 block">Approval Threshold (INR)</label>
                <input
                  type="number"
                  min="1000"
                  step="1000"
                  value={thresholdInput}
                  onChange={(e) => setThresholdInput(e.target.value)}
                  className="k-input k-num"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] k-muted">
                <span>Current threshold: <strong className="text-[var(--k-t1)]">{formatInr(overview.thresholdInr)}</strong></span>
                <Button type="submit" variant="primary" size="sm">
                  <ShieldCheck size={13} /> Save Policy
                </Button>
              </div>
            </form>
          </Panel>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Panel className="p-5">
        <SectionHead
          eyebrow="Supplier Scorecard (6 Weighted Metrics)"
          title={`Vendor Directory & Reliability Index (${rankedSuppliers.length})`}
          subtitle="Rates price competitiveness (25%), product quality (22%), delivery reliability (18%), response time (15%), complaint history (10%), and repeat-order experience (10%)."
        />

        {rankedSuppliers.length > 0 ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-[11px]">
              <thead className="border-b border-[var(--k-line)] text-[9.5px] uppercase tracking-wider k-faint">
                <tr>
                  <th className="py-2 pr-3">Supplier</th>
                  <th className="py-2 pr-3">Location</th>
                  <th className="py-2 pr-3">Verification / GSTIN</th>
                  <th className="py-2 pr-3">Overall</th>
                  <th className="py-2 pr-3">Price</th>
                  <th className="py-2 pr-3">Quality</th>
                  <th className="py-2 pr-3">Resp.</th>
                  <th className="py-2 pr-3">Delivery</th>
                  <th className="py-2 pr-3">Complaints</th>
                  <th className="py-2 pr-3">Repeat</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--k-line)]">
                {rankedSuppliers.map((sup) => {
                  const url = sanitizeExternalUrl(sup.sourceUrl);
                  return (
                    <tr key={sup.supplier_id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-[var(--k-t1)]">{sup.supplierName}</div>
                        <div className="text-[10px] k-faint">{sup.marketplace}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div>{[sup.city, sup.state].filter(Boolean).join(', ') || sup.country}</div>
                        <div className="text-[9.5px] k-faint">{sup.isIndia ? 'India Priority' : sup.country}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Chip tone={sup.verified ? 'cyan' : 'amber'}>{sup.verificationStatus}</Chip>
                        {sup.gstin ? <div className="k-mono mt-1 text-[9.5px] k-faint">{sup.gstin}</div> : null}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="k-num font-bold text-[var(--k-cyan)]">
                          {sup.score?.overallScore !== null ? `${sup.score.overallScore}` : '—'}
                        </div>
                        <div className="text-[9.5px] k-faint">{sup.score?.tier}</div>
                      </td>
                      <td className="py-2.5 pr-3 k-num">{sup.score?.breakdown?.priceCompetitiveness ?? '—'}</td>
                      <td className="py-2.5 pr-3 k-num">{sup.score?.breakdown?.productQuality ?? '—'}</td>
                      <td className="py-2.5 pr-3 k-num">{sup.score?.breakdown?.responseTime ?? '—'}</td>
                      <td className="py-2.5 pr-3 k-num">{sup.score?.breakdown?.deliveryReliability ?? '—'}</td>
                      <td className="py-2.5 pr-3 k-num">{sup.score?.breakdown?.complaintHistory ?? '—'}</td>
                      <td className="py-2.5 pr-3 k-num">{sup.score?.breakdown?.repeatOrderExperience ?? '—'}</td>
                      <td className="py-2.5">
                        <div className="flex items-center gap-1.5">
                          <Button size="sm" onClick={() => handleEditSupplier(sup)}>
                            <TrendingUp size={11} /> Rate
                          </Button>
                          {url ? (
                            <a href={url} target="_blank" rel="noopener noreferrer" className="k-btn !min-h-[30px] !px-2 !text-[10px]">
                              <ExternalLink size={11} />
                            </a>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={<Award size={22} />} title="No suppliers scored yet" detail="Add a verified Indian or global supplier below." />
        )}

        <form onSubmit={handleSupplierSubmit} className="mt-5 border-t border-[var(--k-line)] pt-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-[12px] font-bold text-[var(--k-t1)]">
              {supplierForm.supplier_id ? 'Update Supplier Scorecard' : 'Add Supplier & 6-Metric Scorecard'}
            </div>
            {supplierForm.supplier_id ? (
              <Button
                type="button"
                size="sm"
                onClick={() => setSupplierForm((p) => ({ ...p, supplier_id: '', supplierName: '' }))}
              >
                Clear Selection
              </Button>
            ) : null}
          </div>
          <div className="grid gap-2.5 sm:grid-cols-4">
            <input required value={supplierForm.supplierName} onChange={(e) => setSupplierForm({ ...supplierForm, supplierName: e.target.value })} placeholder="Supplier Name *" className="k-input" />
            <input value={supplierForm.city} onChange={(e) => setSupplierForm({ ...supplierForm, city: e.target.value })} placeholder="City (e.g. Bhopal)" className="k-input" />
            <input value={supplierForm.state} onChange={(e) => setSupplierForm({ ...supplierForm, state: e.target.value })} placeholder="State (e.g. MP)" className="k-input" />
            <input value={supplierForm.country} onChange={(e) => setSupplierForm({ ...supplierForm, country: e.target.value })} placeholder="Country" className="k-input" />
          </div>
          <div className="grid gap-2.5 sm:grid-cols-4">
            <input value={supplierForm.gstin} onChange={(e) => setSupplierForm({ ...supplierForm, gstin: e.target.value })} placeholder="GSTIN (optional)" className="k-input" />
            <input value={supplierForm.contactPhone} onChange={(e) => setSupplierForm({ ...supplierForm, contactPhone: e.target.value })} placeholder="Phone / WhatsApp" className="k-input" />
            <input value={supplierForm.contactEmail} onChange={(e) => setSupplierForm({ ...supplierForm, contactEmail: e.target.value })} placeholder="Email" className="k-input" />
            <input value={supplierForm.sourceUrl} onChange={(e) => setSupplierForm({ ...supplierForm, sourceUrl: e.target.value })} placeholder="Website / Marketplace URL" className="k-input" />
          </div>
          <div className="grid gap-2.5 grid-cols-2 sm:grid-cols-6">
            <div>
              <label className="k-eyebrow mb-1 block">Price (0-100)</label>
              <input type="number" min="0" max="100" value={supplierForm.priceCompetitiveness} onChange={(e) => setSupplierForm({ ...supplierForm, priceCompetitiveness: e.target.value })} className="k-input" />
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Quality</label>
              <input type="number" min="0" max="100" value={supplierForm.productQuality} onChange={(e) => setSupplierForm({ ...supplierForm, productQuality: e.target.value })} className="k-input" />
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Response</label>
              <input type="number" min="0" max="100" value={supplierForm.responseTime} onChange={(e) => setSupplierForm({ ...supplierForm, responseTime: e.target.value })} className="k-input" />
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Delivery</label>
              <input type="number" min="0" max="100" value={supplierForm.deliveryReliability} onChange={(e) => setSupplierForm({ ...supplierForm, deliveryReliability: e.target.value })} className="k-input" />
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Complaints</label>
              <input type="number" min="0" max="100" value={supplierForm.complaintHistory} onChange={(e) => setSupplierForm({ ...supplierForm, complaintHistory: e.target.value })} className="k-input" />
            </div>
            <div>
              <label className="k-eyebrow mb-1 block">Repeat Exp.</label>
              <input type="number" min="0" max="100" value={supplierForm.repeatOrderExperience} onChange={(e) => setSupplierForm({ ...supplierForm, repeatOrderExperience: e.target.value })} className="k-input" />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-medium text-[var(--k-t2)]">
              <input type="checkbox" checked={supplierForm.verified} onChange={(e) => setSupplierForm({ ...supplierForm, verified: e.target.checked })} className="h-3.5 w-3.5 accent-[var(--k-cyan)]" />
              Verified Supplier (GST / KYC checked)
            </label>
            <Button type="submit" variant="primary" size="sm" disabled={supplierForm.supplierName.trim().length < 2}>
              <Plus size={13} /> {supplierForm.supplier_id ? 'Update Scorecard' : 'Save Supplier'}
            </Button>
          </div>
        </form>
      </Panel>

      <Panel className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionHead
            eyebrow="Sourcing Document Storage"
            title={`Quotations, Invoices, Specs & POs (${visibleDocs.length})`}
            subtitle="Store quotations, GST invoices, product images, technical specifications, supplier contacts, and purchase orders."
          />
          <div className="flex flex-wrap gap-1.5">
            {(['All', ...DOCUMENT_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setDocCategoryFilter(cat)}
                className={`k-btn !min-h-[28px] !px-2.5 !text-[10px] ${docCategoryFilter === cat ? 'k-btn-primary' : ''}`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid gap-2.5 md:grid-cols-2">
          {visibleDocs.length === 0 ? (
            <div className="md:col-span-2">
              <EmptyState icon={<FileArchive size={20} />} title="No documents in this category" detail="Add a quotation, specification sheet, invoice, or supplier contact below." />
            </div>
          ) : (
            visibleDocs.map((doc: SourcingDoc) => {
              const safeFile = sanitizeExternalUrl(doc.fileUrl);
              return (
                <div key={doc.doc_id} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5 text-[11px]">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Chip tone="violet">{doc.category}</Chip>
                      <div className="mt-1.5 font-bold text-[var(--k-t1)]">{doc.title}</div>
                    </div>
                    {safeFile ? (
                      <a href={safeFile} target="_blank" rel="noopener noreferrer" className="k-btn !min-h-[28px] !px-2 !text-[10px]">
                        <ExternalLink size={11} /> Open
                      </a>
                    ) : null}
                  </div>
                  <div className="mt-1 text-[10px] k-faint">
                    {[doc.supplierName, doc.enquiryId, doc.referenceNumber, doc.uploadedAt.slice(0, 10)].filter(Boolean).join(' · ')}
                  </div>
                  {doc.notes ? <p className="mt-1.5 text-[10.5px] k-muted">{doc.notes}</p> : null}
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={handleDocSubmit} className="mt-5 border-t border-[var(--k-line)] pt-4 space-y-2.5">
          <div className="text-[12px] font-bold text-[var(--k-t1)]">Store Sourcing Document</div>
          <div className="grid gap-2.5 sm:grid-cols-4">
            <select value={docForm.category} onChange={(e) => setDocForm({ ...docForm, category: e.target.value as DocumentCategory })} className="k-input">
              {DOCUMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
            <input required value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} placeholder="Document Title *" className="k-input sm:col-span-2" />
            <input value={docForm.referenceNumber} onChange={(e) => setDocForm({ ...docForm, referenceNumber: e.target.value })} placeholder="Ref / PO / Quote #" className="k-input" />
          </div>
          <div className="grid gap-2.5 sm:grid-cols-4">
            <input value={docForm.supplierName} onChange={(e) => setDocForm({ ...docForm, supplierName: e.target.value })} placeholder="Supplier Name" className="k-input" />
            <input value={docForm.enquiryId} onChange={(e) => setDocForm({ ...docForm, enquiryId: e.target.value })} placeholder="Enquiry ID (e.g. ENQ-2026-0001)" className="k-input" />
            <input value={docForm.fileUrl} onChange={(e) => setDocForm({ ...docForm, fileUrl: e.target.value })} placeholder="Document / Image URL (https://…)" className="k-input" />
            <div className="flex gap-2">
              <input value={docForm.notes} onChange={(e) => setDocForm({ ...docForm, notes: e.target.value })} placeholder="Notes" className="k-input flex-1" />
              <Button type="submit" variant="primary" size="sm" disabled={docForm.title.trim().length < 2}>Save</Button>
            </div>
          </div>
        </form>
      </Panel>
    </div>
  );
};
