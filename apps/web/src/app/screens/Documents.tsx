import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CloudUpload,
  Copy,
  ExternalLink,
  FileText,
  HardHat,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useWorkspace } from '../workspace';
import { useRouter } from '../router';
import {
  Amount,
  Button,
  Chip,
  Modal,
  PageHeader,
  Panel,
  SearchField,
  SectionHead,
  StatusChip,
  Tabs,
} from '../ui';
import { formatAsOfLabel, shortDate } from '../format';
import {
  ZOHO_ACCOUNTING_KINDS,
  ZOHO_ONLY_REPORT_TILES,
  type ZohoDocKindSpec,
} from '../../lib/zoho-documents-catalog';
import {
  cacheZohoDocuments,
  flushOfflineQueue,
  generateIdempotencyKey,
  listOfflineQueue,
  readCachedZohoDocuments,
  removeOfflineQueueItem,
  type OfflineQueueItem,
} from '../../lib/offline-queue';
import { ZohoDocumentEditorModal } from '../components/documents/ZohoDocumentEditorModal';
import { ZohoPdfViewerModal } from '../components/documents/ZohoPdfViewerModal';
import { GlassFolderCard, GlassFolderCards } from '../components/GlassFolderCards';
import { QueueSendLoader, RetryStateBanner, WaitingLoader } from '../../motion/Loaders';

type DocsHubSection = 'zoho' | 'reports' | 'queue' | 'site_ops';

const SITE_OPS_KINDS = new Set(['E-way bill', 'Work order', 'Measurement book']);
const SITE_OPS_FOLDERS = [
  { id: 'E-way bill', name: 'E-way bills', subtitle: 'NIC transit permits & consignments', tone: 'amber' as const },
  { id: 'Work order', name: 'Work orders', subtitle: 'Site execution & layer releases', tone: 'violet' as const },
  { id: 'Measurement book', name: 'Measurement books', subtitle: 'Joint site measurement logs', tone: 'cyan' as const },
];
const ZOHO_GROUP_FOLDERS = [
  { id: 'Sales', name: 'Sales & Receivables', subtitle: 'Invoices, quotes, challans & receipts', tone: 'cyan' as const },
  { id: 'Purchases', name: 'Purchases & Payables', subtitle: 'POs, vendor bills, credits & payouts', tone: 'violet' as const },
  { id: 'Accounting', name: 'Expenses & Journals', subtitle: 'Operating expenses & manual journals', tone: 'amber' as const },
];

export const DocumentsScreen: React.FC = () => {
  const { snapshot, notify, source } = useWorkspace();
  const { route, navigate } = useRouter();

  const initialKind =
    ZOHO_ACCOUNTING_KINDS.find((k) => k.id === route.sub)?.id ?? 'invoices';

  const [section, setSection] = useState<DocsHubSection>('zoho');
  const [activeKindId, setActiveKindId] = useState<string>(initialKind);
  const [records, setRecords] = useState<Array<Record<string, unknown>>>([]);
  const [asOf, setAsOf] = useState<string>(snapshot.syncedAt);
  const [fromCache, setFromCache] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [zohoViewMode, setZohoViewMode] = useState<'table' | 'cards'>('table');
  const [openSiteOpsFolder, setOpenSiteOpsFolder] = useState<string | null>(null);
  const [selectedSiteDocId, setSelectedSiteDocId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [pdfTarget, setPdfTarget] = useState<{ entity: string; id: string; title: string } | null>(null);
  const [queueItems, setQueueItems] = useState<OfflineQueueItem[]>([]);
  const [flushing, setFlushing] = useState(false);
  const [destructiveTarget, setDestructiveTarget] = useState<{
    action: 'void' | 'delete';
    entity: string;
    id: string;
    docNumber: string;
  } | null>(null);
  const [confirmInput, setConfirmInput] = useState('');

  const activeKind: ZohoDocKindSpec = useMemo(
    () => ZOHO_ACCOUNTING_KINDS.find((k) => k.id === activeKindId) ?? ZOHO_ACCOUNTING_KINDS[0],
    [activeKindId],
  );

  useEffect(() => {
    if (route.sub && ZOHO_ACCOUNTING_KINDS.some((k) => k.id === route.sub)) {
      setActiveKindId(route.sub);
      setSection('zoho');
    }
  }, [route.sub]);

  const loadQueue = useCallback(async () => {
    const items = await listOfflineQueue();
    setQueueItems(items);
  }, []);

  const buildDemoRecords = useCallback(
    (kind: ZohoDocKindSpec): Array<Record<string, unknown>> => {
      if (kind.id === 'invoices') {
        return snapshot.invoices.map((inv) => ({
          invoice_id: inv.id,
          invoice_number: inv.number,
          customer_name: inv.customer,
          date: inv.date,
          due_date: inv.dueDate,
          total: inv.amount,
          balance: inv.balance,
          status: inv.status,
        }));
      }
      if (kind.id === 'bills') {
        return snapshot.bills.map((b) => ({
          bill_id: b.id,
          bill_number: b.number,
          vendor_name: b.vendor,
          date: b.date,
          due_date: b.dueDate,
          total: b.amount,
          balance: b.balance,
          status: b.status,
        }));
      }
      return [
        {
          [kind.idField]: `${kind.id}-practice-01`,
          [kind.numberField]: `${kind.shortLabel.slice(0, 3).toUpperCase()}-KE-27001`,
          customer_name: snapshot.clients[0]?.name ?? 'Dilip Buildcon Ltd',
          vendor_name: snapshot.bills[0]?.vendor ?? 'MP Quarry Supplies',
          date: '2026-11-18',
          total: '64944.84',
          status: 'draft',
        },
      ];
    },
    [snapshot],
  );

  const loadKindRecords = useCallback(
    async (kind: ZohoDocKindSpec) => {
      setLoading(true);
      setFetchError(null);
      setFromCache(false);
      if (source === 'demo') {
        const demoRows = buildDemoRecords(kind);
        setRecords(demoRows);
        setAsOf(snapshot.syncedAt);
        setLoading(false);
        return;
      }
      try {
        const res = await fetch(`/api/v1/${kind.entity}?per_page=100`, { credentials: 'include' });
        const json = await res.json().catch(() => null);
        if (res.ok && json?.ok && Array.isArray(json.data)) {
          setRecords(json.data);
          const stamp = typeof json.asOf === 'string' ? json.asOf : new Date().toISOString();
          setAsOf(stamp);
          await cacheZohoDocuments(kind.entity, json.data, stamp);
          return;
        }
        if (res.status === 401) {
          setRecords(buildDemoRecords(kind));
          setAsOf(snapshot.syncedAt);
          return;
        }
        throw new Error(json?.error?.message || `Proxy returned HTTP ${res.status}`);
      } catch (err) {
        const cached = await readCachedZohoDocuments(kind.entity);
        if (cached) {
          setRecords(cached.records);
          setAsOf(cached.asOf);
          setFromCache(true);
          setFetchError(null);
        } else {
          setFetchError(err instanceof Error ? err.message : 'Unable to reach Zoho proxy');
          setRecords([]);
        }
      } finally {
        setLoading(false);
      }
    },
    [source, buildDemoRecords, snapshot.syncedAt],
  );

  useEffect(() => {
    void loadKindRecords(activeKind);
    void loadQueue();
  }, [activeKind, loadKindRecords, loadQueue]);

  // Open PDF viewer directly if route includes /documents/:type/:id
  useEffect(() => {
    if (route.sub !== 'visual' && route.id && records.length > 0) {
      const hit = records.find((r) => String(r[activeKind.idField] ?? '') === route.id);
      if (hit) {
        const title = String(hit[activeKind.numberField] ?? route.id);
        setPdfTarget({ entity: activeKind.entity, id: route.id, title });
      }
    }
  }, [route.sub, route.id, records, activeKind]);

  const handleFlushQueue = async () => {
    setFlushing(true);
    try {
      const result = await flushOfflineQueue(async (item) => {
        const res = await fetch(item.path, {
          method: item.method,
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': item.idempotencyKey,
            ...(item.headers ?? {}),
          },
          body: JSON.stringify(item.payload),
        });
        const json = await res.json().catch(() => null);
        return {
          ok: res.ok && Boolean(json?.ok),
          status: res.status,
          errorMessage: json?.error?.message,
          errorHint: json?.error?.hint,
        };
      });
      await loadQueue();
      if (result.sent > 0) {
        notify(`Sent ${result.sent} queued draft${result.sent === 1 ? '' : 's'} to Zoho Books.`, 'success');
        void loadKindRecords(activeKind);
      } else if (result.failed4xx > 0) {
        notify('One or more queued items returned a Zoho validation error (4xx). Review in Queue.', 'warning');
      }
    } finally {
      setFlushing(false);
    }
  };

  const handleSelectKind = (kindId: string) => {
    setActiveKindId(kindId);
    setSection('zoho');
    navigate('documents', { sub: kindId });
  };

  const runAction = async (
    path: string,
    label: string,
    extraHeaders: Record<string, string> = {},
    method: 'POST' | 'DELETE' = 'POST',
  ) => {
    try {
      const init: RequestInit = {
        method,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': generateIdempotencyKey(),
          ...extraHeaders,
        },
        ...(method === 'POST' ? { body: JSON.stringify({}) } : {}),
      };
      const res = await fetch(path, init);
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        notify(`${label} succeeded in Zoho Books.`, 'success');
        void loadKindRecords(activeKind);
        return;
      }
      notify(json?.error?.message || `${label} failed (${res.status})`, 'warning');
    } catch {
      notify(`Offline: could not complete ${label}.`, 'warning');
    }
  };

  const confirmDestructive = async () => {
    if (!destructiveTarget) return;
    if (confirmInput.trim() !== destructiveTarget.docNumber) {
      notify(`Type exact document number "${destructiveTarget.docNumber}" to confirm.`, 'warning');
      return;
    }
    const { action, entity, id, docNumber } = destructiveTarget;
    setDestructiveTarget(null);
    setConfirmInput('');
    if (action === 'void') {
      await runAction(`/api/v1/invoices/${encodeURIComponent(id)}/status/void`, `Void ${docNumber}`, {
        'X-Confirm-Action': `void-invoice:${id}`,
      });
    } else {
      await runAction(
        `/api/v1/${encodeURIComponent(entity)}/${encodeURIComponent(id)}`,
        `Delete draft ${docNumber}`,
        { 'X-Confirm-Action': `delete-${entity}:${id}` },
        'DELETE',
      );
    }
  };

  const contactOptions = useMemo(() => {
    const base = snapshot.clients.map((c) => ({
      id: c.id,
      name: c.name,
      gstin: c.gstin,
    }));
    return base.length
      ? base
      : [{ id: 'c1', name: 'Dilip Buildcon Ltd', gstin: '23AAACD9812E1Z5' }];
  }, [snapshot.clients]);

  const itemOptions = useMemo(
    () => [
      { id: 'i1', name: '20mm Crushed Stone Aggregate', rateText: '950.00', unit: 'MT' },
      { id: 'i2', name: '10mm Crushed Stone Grit', rateText: '920.00', unit: 'MT' },
      { id: 'i3', name: 'GSB Sub-base Mix', rateText: '740.00', unit: 'MT' },
      { id: 'i4', name: 'Stone Dust (Crusher Sand)', rateText: '680.00', unit: 'MT' },
    ],
    [],
  );

  const filteredRecords = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return records;
    return records.filter((rec) => JSON.stringify(rec).toLowerCase().includes(q));
  }, [records, query]);

  const siteOpsDocs = useMemo(
    () => snapshot.documents.filter((d) => SITE_OPS_KINDS.has(d.kind)),
    [snapshot.documents],
  );

  const visibleSiteOpsDocs = useMemo(
    () => (openSiteOpsFolder ? siteOpsDocs.filter((d) => d.kind === openSiteOpsFolder) : siteOpsDocs),
    [openSiteOpsFolder, siteOpsDocs],
  );

  const selectedSiteDoc = useMemo(
    () => siteOpsDocs.find((d) => d.id === selectedSiteDocId) ?? null,
    [selectedSiteDocId, siteOpsDocs],
  );

  return (
    <div className="space-y-5 xl:space-y-6">
      <PageHeader
        eyebrow="Documents · 13 Zoho accounting kinds + Zoho PDF viewer"
        title={
          <>
            Zoho Books documents, <em>native PDFs</em>.
          </>
        }
        description="Create raw-input drafts across all 13 Zoho accounting kinds, inspect Zoho's own PDFs locally via pdf.js, and queue drafts safely in IndexedDB when offline."
        meta={
          <>
            <Chip tone={source === 'live' ? 'cyan' : 'violet'} dot>
              {source === 'live' ? 'Zoho live' : 'Zoho practice'}
            </Chip>
            <Chip tone={fromCache ? 'amber' : 'neutral'}>
              {fromCache ? `Offline cache · As of ${formatAsOfLabel(asOf)}` : `As of ${formatAsOfLabel(asOf)}`}
            </Chip>
            {queueItems.length > 0 ? (
              <Chip tone="amber" dot>
                {queueItems.length} waiting for Zoho
              </Chip>
            ) : null}
          </>
        }
        actions={
          <>
            <Button onClick={() => void loadKindRecords(activeKind)} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'k-spin' : ''} /> Refresh
            </Button>
            <Button variant="primary" onClick={() => setEditorOpen(true)}>
              <Plus size={14} /> New {activeKind.shortLabel} Draft
            </Button>
          </>
        }
      />

      <Tabs
        active={section}
        onChange={(id) => setSection(id as DocsHubSection)}
        items={[
          { id: 'zoho', label: 'Zoho Accounting (13 kinds)', count: ZOHO_ACCOUNTING_KINDS.length },
          { id: 'reports', label: 'Lives in Zoho Books (7)', count: ZOHO_ONLY_REPORT_TILES.length },
          { id: 'queue', label: 'Offline Queue', count: queueItems.length },
          { id: 'site_ops', label: 'Site Operations (E-way / WO / MB)', count: siteOpsDocs.length },
        ]}
      />

      {section === 'zoho' ? (
        <div className="space-y-4">
          {/* Zoho Document Group Glass Folders */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            {ZOHO_GROUP_FOLDERS.map((group) => {
              const kindsInGroup = ZOHO_ACCOUNTING_KINDS.filter((k) => k.group === group.id);
              const isActiveGroup = activeKind.group === group.id;
              return (
                <GlassFolderCard
                  key={group.id}
                  type="folder"
                  name={group.name}
                  subtitle={group.subtitle}
                  badge={group.id}
                  count={kindsInGroup.length}
                  {...(isActiveGroup ? { date: activeKind.shortLabel } : {})}
                  tone={group.tone}
                  isSelected={isActiveGroup}
                  isOpen={isActiveGroup}
                  onOpen={() => {
                    if (!isActiveGroup && kindsInGroup[0]) {
                      handleSelectKind(kindsInGroup[0].id);
                    }
                  }}
                  onAdd={() => {
                    if (!isActiveGroup && kindsInGroup[0]) {
                      handleSelectKind(kindsInGroup[0].id);
                    }
                    setEditorOpen(true);
                  }}
                />
              );
            })}
          </div>

          {/* 13 Zoho Accounting Kinds Selector */}
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Zoho accounting document kinds">
            {ZOHO_ACCOUNTING_KINDS.map((kind) => {
              const selected = kind.id === activeKind.id;
              return (
                <button
                  key={kind.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => handleSelectKind(kind.id)}
                  className={`rounded-xl border px-3 py-1.5 text-[11.5px] font-medium transition-colors ${
                    selected
                      ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                      : 'border-[var(--k-line)] bg-[var(--k-panel)] text-[var(--k-t2)] hover:text-[var(--k-t1)]'
                  }`}
                >
                  {kind.label}
                </button>
              );
            })}
          </div>

          {loading ? <WaitingLoader label={`Loading ${activeKind.label} list from Zoho proxy…`} /> : null}
          {fetchError ? (
            <RetryStateBanner
              message={`Could not load ${activeKind.label}`}
              hint={fetchError}
              onRetry={() => void loadKindRecords(activeKind)}
            />
          ) : null}

          <Panel className="overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--k-line)] p-4">
              <div>
                <h2 className="text-[14px] font-semibold text-[var(--k-t1)]">{activeKind.label}</h2>
                <p className="text-[11px] text-[var(--k-t3)]">
                  Entity: <span className="k-mono">/api/v1/{activeKind.entity}</span> · Verbatim Zoho text
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-0.5" role="group" aria-label="Zoho records view mode">
                  {(['table', 'cards'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={zohoViewMode === mode}
                      onClick={() => setZohoViewMode(mode)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors ${
                        zohoViewMode === mode
                          ? 'bg-[var(--k-panel-solid)] text-[var(--k-cyan)]'
                          : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]'
                      }`}
                    >
                      {mode === 'table' ? 'Ledger' : 'Glass cards'}
                    </button>
                  ))}
                </div>
                <SearchField value={query} onChange={setQuery} placeholder={`Search ${activeKind.shortLabel}…`} className="w-56" />
                <Button size="sm" variant="primary" onClick={() => setEditorOpen(true)}>
                  <Plus size={12} /> Draft
                </Button>
              </div>
            </div>

            {zohoViewMode === 'cards' ? (
              <div className="p-4">
                <GlassFolderCards
                  folders={[]}
                  files={filteredRecords.map((rec, idx) => {
                    const id = String(rec[activeKind.idField] ?? rec.id ?? `row-${idx}`);
                    const docNo = String(rec[activeKind.numberField] ?? rec.reference_number ?? id);
                    const party = String(rec.customer_name ?? rec.vendor_name ?? rec.notes ?? '—');
                    const dateVal = String(rec.date ?? '');
                    const statusVal = String(rec.status ?? 'draft');
                    return {
                      id,
                      name: docNo,
                      subtitle: party,
                      badge: statusVal,
                      ...(dateVal ? { date: shortDate(dateVal) } : {}),
                      tone: statusVal === 'overdue' ? 'amber' : statusVal === 'paid' ? 'cyan' : 'violet',
                      doc: { id, docNo },
                    };
                  })}
                  onFileOpen={(item) => {
                    const target = item as { id?: string; docNo?: string } | undefined;
                    if (target?.id && activeKind.supportsPdf) {
                      setPdfTarget({ entity: activeKind.entity, id: target.id, title: target.docNo ?? target.id });
                    }
                  }}
                  onFileDownload={(item) => {
                    const target = item as { id?: string; docNo?: string } | undefined;
                    if (target?.id && activeKind.supportsPdf) {
                      setPdfTarget({ entity: activeKind.entity, id: target.id, title: target.docNo ?? target.id });
                    }
                  }}
                />
              </div>
            ) : (
              <div className="k-scroll-x">
                <table className="k-table">
                  <thead>
                    <tr>
                      <th>Document #</th>
                      <th>Party</th>
                      <th>Date</th>
                      <th className="text-right">Zoho Total</th>
                      <th>Status</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRecords.map((rec, idx) => {
                      const id = String(rec[activeKind.idField] ?? rec.id ?? `row-${idx}`);
                      const docNo = String(rec[activeKind.numberField] ?? rec.reference_number ?? id);
                      const party = String(rec.customer_name ?? rec.vendor_name ?? rec.notes ?? '—');
                      const dateVal = String(rec.date ?? '');
                      const totalRaw = String(rec.total_formatted ?? rec.total ?? rec.amount_formatted ?? rec.amount ?? '');
                      const statusVal = String(rec.status ?? 'draft');
                      return (
                        <tr key={id}>
                          <td className="k-mono text-[11px] font-semibold text-[var(--k-t1)]">{docNo}</td>
                          <td className="text-[12px] text-[var(--k-t2)]">{party}</td>
                          <td className="whitespace-nowrap text-[11px] text-[var(--k-t3)]">{dateVal ? shortDate(dateVal) : '—'}</td>
                          <td className="text-right">
                            {totalRaw ? (
                              <Amount value={totalRaw} className="text-[11.5px] font-semibold text-[var(--k-t1)]" />
                            ) : (
                              <span className="text-[11px] text-[var(--k-t3)]">Calculated by Zoho</span>
                            )}
                          </td>
                          <td>
                            <StatusChip status={statusVal} />
                          </td>
                          <td className="text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1">
                              {activeKind.supportsPdf ? (
                                <Button
                                  size="sm"
                                  onClick={() => setPdfTarget({ entity: activeKind.entity, id, title: docNo })}
                                >
                                  <FileText size={11} /> PDF
                                </Button>
                              ) : null}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => void runAction(`/api/v1/${activeKind.entity}/${encodeURIComponent(id)}/clone`, `Clone ${docNo}`)}
                                title="Clone into new Zoho draft"
                              >
                                <Copy size={11} />
                              </Button>
                              {activeKind.supportsConvertToInvoice ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    void runAction(
                                      `/api/v1/${activeKind.entity}/${encodeURIComponent(id)}/convert-to-invoice`,
                                      `Convert ${docNo} to Invoice`,
                                    )
                                  }
                                  title="Convert to Tax Invoice"
                                >
                                  <ArrowRightLeft size={11} /> Invoice
                                </Button>
                              ) : null}
                              {activeKind.entity === 'invoices' && statusVal === 'draft' ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    void runAction(`/api/v1/invoices/${encodeURIComponent(id)}/status/sent`, `Mark ${docNo} sent`)
                                  }
                                  title="Mark as sent"
                                >
                                  <Send size={11} />
                                </Button>
                              ) : null}
                              {activeKind.supportsVoid && statusVal !== 'void' ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setConfirmInput('');
                                    setDestructiveTarget({ action: 'void', entity: activeKind.entity, id, docNumber: docNo });
                                  }}
                                  title="Void invoice"
                                >
                                  <XCircle size={11} className="text-[var(--k-rose)]" />
                                </Button>
                              ) : null}
                              {statusVal === 'draft' ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setConfirmInput('');
                                    setDestructiveTarget({ action: 'delete', entity: activeKind.entity, id, docNumber: docNo });
                                  }}
                                  title="Delete draft"
                                >
                                  <Trash2 size={11} className="text-[var(--k-rose)]" />
                                </Button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredRecords.length === 0 && !loading ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[12px] text-[var(--k-t3)]">
                          No {activeKind.label} records yet. Tap &ldquo;New {activeKind.shortLabel} Draft&rdquo; to create one in Zoho Books.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {section === 'reports' ? (
        <Panel className="p-5">
          <SectionHead
            eyebrow="Authoritative Statutory Reports"
            title="Lives in Zoho Books"
            subtitle="Statutory ledgers, GST filings, and trial balances are never computed on the client. Open them directly in Zoho Books."
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ZOHO_ONLY_REPORT_TILES.map((tile) => (
              <div key={tile.id} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[var(--k-t1)]">{tile.label}</span>
                  <Chip tone="amber">Lives in Zoho Books</Chip>
                </div>
                <p className="mt-1.5 text-[11.5px] text-[var(--k-t3)]">{tile.description}</p>
                <a
                  href={tile.zohoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--k-cyan)] hover:underline"
                >
                  Open in Zoho Books <ExternalLink size={11} />
                </a>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      {section === 'queue' ? (
        <Panel className="p-5">
          <SectionHead
            eyebrow="IndexedDB Offline Queue (rta_zoho_offline_v1)"
            title="Waiting for Zoho"
            subtitle="Queued drafts hold raw inputs only (zero totals). Items send in FIFO order: 4xx errors keep your draft with Zoho's exact message; 5xx retries with growing backoff up to 8 attempts."
            action={
              <Button size="sm" variant="primary" onClick={() => void handleFlushQueue()} disabled={flushing || queueItems.length === 0}>
                <CloudUpload size={13} /> {flushing ? 'Sending…' : 'Send queue now'}
              </Button>
            }
          />
          {flushing ? <QueueSendLoader count={queueItems.length} className="mt-3" /> : null}
          <div className="mt-4 space-y-2.5">
            {queueItems.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
                <div>
                  <div className="flex items-center gap-2">
                    <WifiOff size={13} className="text-[var(--k-amber)]" />
                    <span className="text-[12.5px] font-semibold text-[var(--k-t1)]">{item.label}</span>
                    <Chip tone={item.status === 'error_4xx' ? 'rose' : 'amber'}>
                      {item.status === 'error_4xx' ? 'Zoho 4xx' : 'Waiting for Zoho'}
                    </Chip>
                  </div>
                  <div className="mt-1 k-mono text-[10.5px] text-[var(--k-t3)]">
                    Key: {item.idempotencyKey} · Attempts: {item.attempts}/8 · Total will be calculated by Zoho Books
                  </div>
                  {item.lastError ? (
                    <div className="mt-1 text-[11.5px] text-[var(--k-rose)]">
                      {item.lastError} {item.lastHint ? `— ${item.lastHint}` : ''}
                    </div>
                  ) : null}
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await removeOfflineQueueItem(item.id);
                    await loadQueue();
                  }}
                >
                  <Trash2 size={12} /> Discard
                </Button>
              </div>
            ))}
            {queueItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--k-line)] p-8 text-center text-[12px] text-[var(--k-t3)]">
                Offline queue is empty. Any draft saved while offline or during a Zoho 5xx outage will appear here as &ldquo;Waiting for Zoho&rdquo;.
              </div>
            ) : null}
          </div>
        </Panel>
      ) : null}

      {section === 'site_ops' ? (
        <Panel className="p-5 space-y-5">
          <SectionHead
            eyebrow="Site Operational Records (Non-Accounting)"
            title="E-way bills, Work orders & Measurement books"
            subtitle="Separated from Zoho Books accounting documents so site engineering logs never mix with statutory ledgers. Open any glass folder to inspect contained records."
            action={
              <div className="flex items-center gap-2">
                {openSiteOpsFolder ? (
                  <button
                    type="button"
                    onClick={() => setOpenSiteOpsFolder(null)}
                    className="k-mono text-[11px] font-semibold text-[var(--k-cyan)] hover:underline"
                  >
                    Show all folders
                  </button>
                ) : null}
                <Chip tone="neutral"><HardHat size={11} /> Operational only</Chip>
              </div>
            }
          />
          <GlassFolderCards
            folders={SITE_OPS_FOLDERS.map((folder) => {
              const matching = siteOpsDocs.filter((d) => d.kind === folder.id);
              return {
                id: folder.id,
                name: folder.name,
                subtitle: folder.subtitle,
                badge: folder.id,
                count: matching.length,
                ...(matching[0]?.updated ? { date: matching[0].updated } : {}),
                tone: folder.tone,
                doc: folder.id,
              };
            })}
            files={visibleSiteOpsDocs.map((doc) => ({
              id: doc.id,
              name: doc.title,
              subtitle: `${doc.reference} · ${doc.party}`,
              badge: doc.kind,
              size: doc.size,
              date: doc.updated,
              tone: doc.tone === 'amber' ? 'amber' : doc.tone === 'violet' ? 'violet' : 'cyan',
              doc,
            }))}
            openFolderId={openSiteOpsFolder}
            selectedFileId={selectedSiteDocId}
            onFolderOpen={(_, id) => setOpenSiteOpsFolder((prev) => (prev === id ? null : id))}
            onFileOpen={(_, id) => setSelectedSiteDocId((prev) => (prev === id ? null : id))}
          />
          {selectedSiteDoc ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-cyan)]/30 bg-[var(--k-inset)] px-4 py-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="k-mono text-[11px] font-semibold text-[var(--k-cyan)]">{selectedSiteDoc.reference}</span>
                  <Chip tone="violet">{selectedSiteDoc.kind}</Chip>
                  <StatusChip status={selectedSiteDoc.status} />
                </div>
                <div className="mt-1 text-[12.5px] font-medium text-[var(--k-t1)]">
                  {selectedSiteDoc.title} · {selectedSiteDoc.party}
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--k-t3)]">
                  Owner: {selectedSiteDoc.owner} · {selectedSiteDoc.size} · Updated {selectedSiteDoc.updated}
                </div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setSelectedSiteDocId(null)}>
                Close detail
              </Button>
            </div>
          ) : null}
        </Panel>
      ) : null}

      {/* Raw-input Zoho Draft Editor */}
      <ZohoDocumentEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        kind={activeKind}
        contacts={contactOptions}
        items={itemOptions}
        onSaved={(_, queuedOffline) => {
          void loadQueue();
          if (queuedOffline) {
            notify('Saved to offline queue ("Waiting for Zoho"). Totals will be calculated by Zoho Books on sync.', 'info');
            setSection('queue');
          } else {
            notify(`${activeKind.label} draft saved in Zoho Books.`, 'success');
            void loadKindRecords(activeKind);
          }
        }}
      />

      {/* Local pdf.js Viewer for Zoho PDFs */}
      <ZohoPdfViewerModal
        open={Boolean(pdfTarget)}
        onClose={() => setPdfTarget(null)}
        entity={pdfTarget?.entity ?? activeKind.entity}
        recordId={pdfTarget?.id ?? ''}
        documentTitle={pdfTarget?.title ?? ''}
      />

      {/* Destructive Action Confirmation (requires typing exact document number) */}
      <Modal
        open={Boolean(destructiveTarget)}
        onClose={() => setDestructiveTarget(null)}
        title={destructiveTarget?.action === 'void' ? 'Confirm Void Invoice' : 'Confirm Delete Draft'}
        subtitle="Destructive accounting actions require typing the exact document number to prevent accidental changes."
      >
        {destructiveTarget ? (
          <div className="space-y-4">
            <p className="text-[12.5px] text-[var(--k-t2)]">
              Type <span className="k-mono font-semibold text-[var(--k-rose)]">{destructiveTarget.docNumber}</span> below to confirm{' '}
              {destructiveTarget.action === 'void' ? 'voiding this invoice' : 'deleting this draft'} in Zoho Books.
            </p>
            <input
              type="text"
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
              placeholder={destructiveTarget.docNumber}
              className="w-full rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 k-mono text-[16px] text-[var(--k-t1)] sm:text-[13px]"
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setDestructiveTarget(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={confirmInput.trim() !== destructiveTarget.docNumber}
                onClick={() => void confirmDestructive()}
              >
                Confirm {destructiveTarget.action === 'void' ? 'Void' : 'Delete Draft'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};
