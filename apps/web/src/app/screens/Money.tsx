import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowUp,
  ArrowUpRight,
  Ban,
  Banknote,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Landmark,
  Layers,
  Mail,
  Package,
  PencilLine,
  Plus,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Send,
  Truck,
} from 'lucide-react';
import { api } from '../api';
import { useRouter } from '../router';
import { useWorkspace } from '../workspace';
import { ZohoWriteModal, type ZohoWriteMode } from '../components/money/ZohoWriteModal';
import { ZohoActionsModal, type ZohoActionModalMode } from '../components/money/ZohoActionsModal';
import {
  Amount,
  Button,
  Chip,
  DrawerRow,
  Modal,
  PageHeader,
  Panel,
  SearchField,
  SectionHead,
  StatusChip,
  Tabs,
  toneVar,
} from '../ui';
import { cx, dueLabel, inr, longDate, shortDate } from '../format';
import type { LedgerInvoice } from '../types';
import { hasOpenBalance } from '../../lib/workspace-helpers';
import {
  sanitizeDownloadName,
  toCsv,
  triggerBrowserDownload,
} from '../../lib/export-helpers';
import { ChartFrame, type ChartDatumRow } from '../../components/charts/ChartFrame';
import {
  computeTreemapRects,
  scaleBarHeights,
  scaleLineCoordinates,
} from '../../components/charts/displayGeometry';
import { WaitingLoader, RetryStateBanner } from '../../motion/Loaders';

type MoneyTab = 'overview' | 'invoices' | 'bills' | 'banking' | 'reports';
type InvoiceFilter = 'all' | 'overdue' | 'sent' | 'draft' | 'paid';

type MoneyCardId =
  | 'receivables'
  | 'attention'
  | 'gst'
  | 'revenue'
  | 'banking'
  | 'concentration'
  | 'materials'
  | 'transport'
  | 'counts';

const DEFAULT_CARD_ORDER: readonly MoneyCardId[] = [
  'receivables',
  'attention',
  'gst',
  'revenue',
  'banking',
  'concentration',
  'materials',
  'transport',
  'counts',
];

const CARD_ORDER_STORAGE_KEY = 'rta_money_card_order_v1';

const TAB_FROM_SUB: Record<string, MoneyTab> = {
  overview: 'overview',
  invoices: 'invoices',
  bills: 'bills',
  banking: 'banking',
  reports: 'reports',
};

const PALETTE = [
  'var(--k-cyan)',
  'var(--k-violet)',
  'var(--k-amber)',
  'var(--k-rose)',
  '#38bdf8',
  '#dda256',
  '#a78bfa',
  '#818cf8',
];

const ACCOUNT_TONES = ['cyan', 'violet', 'amber', 'sage'] as const;

function readSavedCardOrder(): MoneyCardId[] {
  if (typeof window === 'undefined') return [...DEFAULT_CARD_ORDER];
  try {
    const raw = window.localStorage.getItem(CARD_ORDER_STORAGE_KEY);
    if (!raw) return [...DEFAULT_CARD_ORDER];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length === DEFAULT_CARD_ORDER.length) {
      const valid = parsed.every((id) => (DEFAULT_CARD_ORDER as readonly string[]).includes(id));
      if (valid) return parsed as MoneyCardId[];
    }
  } catch {
    // ignore
  }
  return [...DEFAULT_CARD_ORDER];
}

export const MoneyScreen: React.FC = () => {
  const { snapshot, markInvoicePaid, notify, refresh, loading, source, live } = useWorkspace();
  const { route, navigate, setSub, closeDetail } = useRouter();
  const [tab, setTab] = useState<MoneyTab>('overview');
  const [filter, setFilter] = useState<InvoiceFilter>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<LedgerInvoice | null>(null);
  const [cardOrder, setCardOrder] = useState<MoneyCardId[]>(readSavedCardOrder);
  const [showAllCustomers, setShowAllCustomers] = useState(false);
  const [activeRecIdx, setActiveRecIdx] = useState<number | null>(null);
  const [activeRevIdx, setActiveRevIdx] = useState<number | null>(null);
  const [activeConcIdx, setActiveConcIdx] = useState<number | null>(null);
  const [activeMatIdx, setActiveMatIdx] = useState<number | null>(null);
  const [activeTripIdx, setActiveTripIdx] = useState<number | null>(null);
  const [offlineQueueCount, setOfflineQueueCount] = useState(0);
  const [syncError, setSyncError] = useState<string | null>(null);

  const summary = live?.summary?.available ? live.summary : null;
  const [writeModalOpen, setWriteModalOpen] = useState(false);
  const [writeMode, setWriteMode] = useState<ZohoWriteMode>('create-invoice');
  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [actionMode, setActionMode] = useState<ZohoActionModalMode>('customer-payment');
  const [statusBusy, setStatusBusy] = useState(false);

  useEffect(() => {
    const requested = route.sub && TAB_FROM_SUB[route.sub] ? TAB_FROM_SUB[route.sub] : null;
    if (requested) setTab(requested);
    if (route.sub === 'invoice' && route.id) {
      const invoice = snapshot.invoices.find((item) => item.id === route.id);
      if (invoice) setSelected(invoice);
    } else if (route.sub !== 'invoice') {
      setSelected(null);
    }
  }, [route.sub, route.id, snapshot.invoices]);

  useEffect(() => {
    if (!selected) return;
    const latest = snapshot.invoices.find((item) => item.id === selected.id);
    if (latest && latest !== selected) setSelected(latest);
  }, [snapshot.invoices, selected]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CARD_ORDER_STORAGE_KEY, JSON.stringify(cardOrder));
    } catch {
      // ignore
    }
  }, [cardOrder]);

  useEffect(() => {
    const readQueueCount = () => {
      try {
        const raw = window.localStorage.getItem('rta_offline_queue_count_v1');
        setOfflineQueueCount(raw ? Math.max(0, Number.parseInt(raw, 10) || 0) : 0);
      } catch {
        setOfflineQueueCount(0);
      }
    };
    readQueueCount();
    window.addEventListener('rta-offline-queue-changed', readQueueCount);
    return () => window.removeEventListener('rta-offline-queue-changed', readQueueCount);
  }, []);

  const moveCard = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= cardOrder.length) return;
    setCardOrder((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const resetCardOrder = () => {
    setCardOrder([...DEFAULT_CARD_ORDER]);
    notify('Money dashboard card order reset to default.', 'info');
  };

  const openTab = (next: MoneyTab) => {
    setTab(next);
    setSub(next === 'overview' ? null : next);
  };

  const openInvoice = (invoice: LedgerInvoice) => {
    setSelected(invoice);
    navigate('money', { sub: 'invoice', id: invoice.id });
  };

  const closeInvoice = () => {
    setSelected(null);
    closeDetail();
  };

  // Status counts (integer counts only — zero money math)
  const overdueInvoices = useMemo(
    () => snapshot.invoices.filter((inv) => inv.status === 'overdue'),
    [snapshot.invoices],
  );
  const sentInvoices = useMemo(
    () => snapshot.invoices.filter((inv) => inv.status === 'sent'),
    [snapshot.invoices],
  );
  const draftInvoices = useMemo(
    () => snapshot.invoices.filter((inv) => inv.status === 'draft'),
    [snapshot.invoices],
  );
  const paidInvoices = useMemo(
    () => snapshot.invoices.filter((inv) => inv.status === 'paid'),
    [snapshot.invoices],
  );
  const openBills = useMemo(
    () => snapshot.bills.filter((bill) => bill.status !== 'paid'),
    [snapshot.bills],
  );

  // Golden invoice always surfaced for quick inspection
  const goldenInvoice = useMemo(
    () => snapshot.invoices.find((inv) => inv.number === 'INV-KE-270031') ?? snapshot.invoices[0] ?? null,
    [snapshot.invoices],
  );

  // Card 1: Outstanding receivables per customer in Zoho order (top 8 + see all)
  const receivableRows = useMemo<ChartDatumRow[]>(() => {
    const openInvs = snapshot.invoices.filter((inv) => hasOpenBalance(inv.balance));
    const list = openInvs.length > 0 ? openInvs : snapshot.invoices;
    const visible = showAllCustomers ? list : list.slice(0, 8);
    return visible.map((inv, idx) => ({
      id: inv.id,
      label: inv.customer,
      displayText: inr(inv.balance || inv.amount, 2),
      rawText: inv.balance || inv.amount,
      category: inv.status,
      note: `${inv.number} · ${dueLabel(inv.dueDate)}`,
      color: PALETTE[idx % PALETTE.length],
    }));
  }, [snapshot.invoices, showAllCustomers]);

  const receivableHeights = useMemo(
    () => scaleBarHeights(receivableRows.map((r) => r.rawText ?? '0'), 140),
    [receivableRows],
  );

  // Card 4: Revenue over time — ONE point per Zoho invoice (strictly NO monthly sums)
  const revenueRows = useMemo<ChartDatumRow[]>(() => {
    const ordered = [...snapshot.invoices].sort((a, b) => a.date.localeCompare(b.date));
    return ordered.map((inv, idx) => ({
      id: inv.id,
      label: `${inv.number} (${shortDate(inv.date)})`,
      displayText: inr(inv.amount, 2),
      rawText: inv.amount,
      category: inv.customer,
      note: `${inv.customer} · ${inv.status}`,
      color: PALETTE[idx % PALETTE.length],
    }));
  }, [snapshot.invoices]);

  const revenueCoords = useMemo(
    () => scaleLineCoordinates(revenueRows.map((r) => r.rawText ?? '0'), 520, 150, 18, 16),
    [revenueRows],
  );

  // Card 5: Cash & bank balances verbatim as text (no synthetic demo accounts)
  const bankAccounts = useMemo(() => {
    if (source === 'live' && summary?.bankAccounts?.length) {
      return summary.bankAccounts.map((acc, idx) => ({
        id: acc.id || `bank-${idx}`,
        name: acc.name,
        number: acc.number ? `•••• ${acc.number.slice(-4)}` : acc.type || 'Zoho Books',
        balanceText: acc.balance || '0.00',
        tone: ACCOUNT_TONES[idx % ACCOUNT_TONES.length],
      }));
    }
    return [];
  }, [source, summary]);

  // Card 6: Customer concentration treemap blocks (displayGeometry coordinates only)
  const concentrationRects = useMemo(
    () => computeTreemapRects(receivableRows.map((r) => r.rawText ?? '0'), 420, 140),
    [receivableRows],
  );

  // Card 7: Material mix (non-money item / stock category counts)
  const materialRows = useMemo<ChartDatumRow[]>(() => {
    const counts = new Map<string, number>();
    for (const item of snapshot.materials) {
      const key = item.grade || item.name || 'Aggregate';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries()).slice(0, 8).map(([name, count], idx) => ({
      id: `mat-${idx}`,
      label: name,
      displayText: `${count} stock lot${count === 1 ? '' : 's'}`,
      rawText: String(count),
      category: 'Quarry & site stock',
      note: 'Operational lot count',
      color: PALETTE[idx % PALETTE.length],
    }));
  }, [snapshot.materials]);

  const materialHeights = useMemo(
    () => scaleBarHeights(materialRows.map((r) => r.rawText ?? '0'), 110),
    [materialRows],
  );

  // Card 8: Transport & trips (non-money fleet trips count)
  const transportRows = useMemo<ChartDatumRow[]>(() => {
    return snapshot.fleet.slice(0, 8).map((v, idx) => ({
      id: v.id,
      label: v.plate,
      displayText: `${v.utilisation}% util`,
      rawText: String(v.utilisation),
      category: v.status,
      note: `${v.driver} · ${v.origin} -> ${v.destination}`,
      color: PALETTE[idx % PALETTE.length],
    }));
  }, [snapshot.fleet]);

  const transportHeights = useMemo(
    () => scaleBarHeights(transportRows.map((r) => r.rawText ?? '0'), 110),
    [transportRows],
  );

  const filteredInvoices = useMemo(() => {
    const lower = query.trim().toLowerCase();
    const order: Record<string, number> = { overdue: 0, sent: 1, draft: 2, paid: 3, void: 4 };
    return snapshot.invoices
      .filter((invoice) => filter === 'all' || invoice.status === filter)
      .filter(
        (invoice) =>
          !lower ||
          `${invoice.number} ${invoice.customer} ${invoice.project} ${invoice.amount}`
            .toLowerCase()
            .includes(lower),
      )
      .sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));
  }, [filter, query, snapshot.invoices]);

  const handleSync = async () => {
    setSyncError(null);
    try {
      await refresh();
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Unable to reach Zoho proxy');
    }
  };

  const exportZohoListCsv = (title: string, headers: string[], rows: Array<Array<string>>) => {
    triggerBrowserDownload(sanitizeDownloadName(`rta-${title}`, 'csv'), toCsv(headers, rows));
    notify(`${title} exported as verbatim Zoho CSV.`, 'success');
  };

  const renderReorderBar = (idx: number, label: string) => (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => moveCard(idx, -1)}
        disabled={idx === 0}
        aria-label={`Move ${label} up`}
        className="rounded border border-[var(--k-line)] p-1 text-[var(--k-t3)] hover:text-[var(--k-t1)] disabled:opacity-30"
      >
        <ArrowUp size={11} />
      </button>
      <button
        type="button"
        onClick={() => moveCard(idx, 1)}
        disabled={idx === cardOrder.length - 1}
        aria-label={`Move ${label} down`}
        className="rounded border border-[var(--k-line)] p-1 text-[var(--k-t3)] hover:text-[var(--k-t1)] disabled:opacity-30"
      >
        <ArrowDown size={11} />
      </button>
    </div>
  );

  const renderCard = (cardId: MoneyCardId, idx: number) => {
    switch (cardId) {
      case 'receivables':
        return (
          <ChartFrame
            key={cardId}
            title="Outstanding receivables per customer"
            description="Exact Zoho invoice balances in Zoho order. Top 8 shown by default; zero local totals."
            sourceLabel={source === 'live' ? 'Zoho Books live' : 'Zoho practice ledger'}
            tierLabel="Tier A"
            rows={receivableRows}
            activeIndex={activeRecIdx}
            onActiveChange={setActiveRecIdx}
            headerRight={
              <div className="flex items-center gap-1.5">
                {snapshot.invoices.length > 8 ? (
                  <Button size="sm" variant="ghost" onClick={() => setShowAllCustomers((s) => !s)}>
                    {showAllCustomers ? 'Top 8' : `See all (${snapshot.invoices.length})`}
                  </Button>
                ) : null}
                {renderReorderBar(idx, 'Outstanding receivables')}
              </div>
            }
          >
            <svg viewBox="0 0 520 165" className="h-[165px] w-full" role="img" aria-label="Customer receivables bars">
              <defs>
                {receivableRows.map((row, i) => (
                  <linearGradient key={row.id} id={`money-rec-grad-${i}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={row.color} stopOpacity="0.96" />
                    <stop offset="100%" stopColor={row.color} stopOpacity="0.36" />
                  </linearGradient>
                ))}
              </defs>
              {receivableRows.map((row, i) => {
                const count = Math.max(1, receivableRows.length);
                const slot = 500 / count;
                const barW = Math.max(14, slot * 0.62);
                const h = Math.max(4, receivableHeights[i] ?? 4);
                const x = 10 + i * slot + (slot - barW) / 2;
                const y = 148 - h;
                const active = activeRecIdx === i;
                return (
                  <g
                    key={row.id}
                    tabIndex={0}
                    className="cursor-pointer outline-none"
                    onMouseEnter={() => setActiveRecIdx(i)}
                    onMouseLeave={() => setActiveRecIdx(null)}
                    onFocus={() => setActiveRecIdx(i)}
                    onBlur={() => setActiveRecIdx(null)}
                    onClick={() => setActiveRecIdx(active ? null : i)}
                  >
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={h}
                      rx={5}
                      fill={`url(#money-rec-grad-${i})`}
                      opacity={activeRecIdx === null || active ? 0.95 : 0.35}
                    />
                    <text
                      x={x + barW / 2}
                      y={161}
                      textAnchor="middle"
                      fill="var(--k-t3)"
                      fontSize="9"
                    >
                      {row.label.slice(0, 8)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </ChartFrame>
        );

      case 'attention':
        return (
          <Panel key={cardId} className="p-4">
            <SectionHead
              eyebrow="Invoices needing attention"
              title={`${overdueInvoices.length} overdue · ${draftInvoices.length} draft`}
              action={renderReorderBar(idx, 'Invoices needing attention')}
            />
            <div className="mt-3 space-y-2">
              {[...overdueInvoices, ...draftInvoices].slice(0, 6).map((inv) => (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => openInvoice(inv)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5 text-left hover:border-[var(--k-cyan)]/40"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="k-mono text-[11px] font-semibold text-[var(--k-t1)]">{inv.number}</span>
                      <StatusChip status={inv.status} />
                    </div>
                    <div className="mt-0.5 truncate text-[12px] text-[var(--k-t2)]">{inv.customer}</div>
                    <div className="text-[10.5px] text-[var(--k-t3)]">{dueLabel(inv.dueDate)}</div>
                  </div>
                  <div className="text-right">
                    <Amount value={inv.balance || inv.amount} className="text-[12.5px] font-semibold text-[var(--k-t1)]" />
                    <div className="text-[10px] text-[var(--k-t4)]">Zoho verbatim</div>
                  </div>
                </button>
              ))}
              {overdueInvoices.length === 0 && draftInvoices.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--k-line)] p-6 text-center text-[12px] text-[var(--k-t3)]">
                  No overdue or draft invoices right now.
                </div>
              ) : null}
            </div>
          </Panel>
        );

      case 'gst':
        return (
          <Panel key={cardId} className="p-4">
            <SectionHead
              eyebrow="GST Compliance"
              title="GST lives in Zoho Books"
              action={renderReorderBar(idx, 'GST position')}
            />
            {summary?.gst?.lines?.length ? (
              <div className="mt-3 space-y-2">
                {summary.gst.lines.map((line) => (
                  <div
                    key={line.name}
                    className="flex items-center justify-between rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[12px]"
                  >
                    <span className="text-[var(--k-t2)]">{line.name}</span>
                    <Amount value={line.total} className="font-semibold text-[var(--k-t1)]" />
                  </div>
                ))}
                <div className="flex items-center justify-between rounded-lg border border-[var(--k-amber)]/30 bg-[var(--k-amber-soft)] px-3 py-2 text-[12px]">
                  <span className="font-semibold text-[var(--k-amber)]">{summary.gst.label}</span>
                  <Amount value={summary.gst.net} className="font-semibold text-[var(--k-t1)]" />
                </div>
              </div>
            ) : (
              <div className="mt-3 rounded-xl border border-[var(--k-amber)]/25 bg-[var(--k-amber-soft)] p-4">
                <p className="text-[12.5px] font-semibold text-[var(--k-t1)]">
                  GST lives in Zoho Books
                </p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--k-t2)]">
                  GSTR-1, GSTR-3B, ITC, and CGST/SGST/IGST ledgers are never calculated on this device. Open Zoho Books to review or file GST returns directly.
                </p>
                <a
                  href="https://books.zoho.in/"
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[var(--k-amber)]/40 bg-[var(--k-bg)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--k-amber)] hover:bg-[var(--k-inset)]"
                >
                  Open in Zoho Books <ExternalLink size={12} />
                </a>
              </div>
            )}
          </Panel>
        );

      case 'revenue':
        return (
          <ChartFrame
            key={cardId}
            title="Revenue over time (per Zoho invoice)"
            description="One plotted point per Zoho invoice in chronological order — zero local monthly sums."
            sourceLabel={source === 'live' ? 'Zoho Books live' : 'Zoho practice ledger'}
            tierLabel="Tier A"
            rows={revenueRows}
            activeIndex={activeRevIdx}
            onActiveChange={setActiveRevIdx}
            headerRight={renderReorderBar(idx, 'Revenue over time')}
          >
            <svg viewBox="0 0 520 155" className="h-[155px] w-full" role="img" aria-label="Per-invoice revenue points">
              {revenueCoords.length > 1 ? (
                <polyline
                  fill="none"
                  stroke="var(--k-cyan)"
                  strokeWidth="2"
                  opacity="0.7"
                  points={revenueCoords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                />
              ) : null}
              {revenueCoords.map((pt, i) => {
                const row = revenueRows[i];
                const active = activeRevIdx === i;
                return (
                  <circle
                    key={row.id}
                    cx={pt.x}
                    cy={pt.y}
                    r={active ? 6.5 : 4.2}
                    fill={row.color}
                    stroke="var(--k-bg)"
                    strokeWidth="1.5"
                    tabIndex={0}
                    className="cursor-pointer outline-none"
                    onMouseEnter={() => setActiveRevIdx(i)}
                    onMouseLeave={() => setActiveRevIdx(null)}
                    onFocus={() => setActiveRevIdx(i)}
                    onBlur={() => setActiveRevIdx(null)}
                    onClick={() => setActiveRevIdx(active ? null : i)}
                  />
                );
              })}
            </svg>
          </ChartFrame>
        );

      case 'banking':
        return (
          <Panel key={cardId} className="p-4">
            <SectionHead
              eyebrow="Cash & bank balances"
              title="Verbatim Zoho account balances"
              action={renderReorderBar(idx, 'Cash and bank balances')}
            />
            <div className="mt-3 space-y-2.5">
              {bankAccounts.length > 0 ? (
                bankAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-8 w-8 items-center justify-center rounded-lg"
                        style={{
                          background: `color-mix(in srgb, ${toneVar(acc.tone)} 14%, transparent)`,
                          color: toneVar(acc.tone),
                        }}
                      >
                        <Landmark size={14} />
                      </span>
                      <div>
                        <div className="text-[12px] font-semibold text-[var(--k-t1)]">{acc.name}</div>
                        <div className="k-mono text-[10.5px] text-[var(--k-t3)]">{acc.number}</div>
                      </div>
                    </div>
                    <Amount value={acc.balanceText} className="text-[13px] font-semibold text-[var(--k-t1)]" />
                  </div>
                ))
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-4 py-4">
                  <div className="space-y-0.5">
                    <div className="text-[12px] font-semibold text-[var(--k-t1)]">No live bank accounts loaded</div>
                    <p className="text-[11px] text-[var(--k-t3)]">
                      Connect Zoho Books to display real account balances verbatim — sample accounts are disabled.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      try {
                        window.sessionStorage.setItem('karm:settings-tab', 'secrets');
                      } catch {
                        /* ignore */
                      }
                      navigate('settings');
                    }}
                  >
                    <KeyRound size={12} /> Configure Zoho
                  </Button>
                </div>
              )}
            </div>
            <p className="mt-2.5 text-[10.5px] text-[var(--k-t4)]">
              Each account balance is shown verbatim as returned by Zoho Books — never summed locally.
            </p>
          </Panel>
        );

      case 'concentration':
        return (
          <ChartFrame
            key={cardId}
            title="Customer concentration blocks"
            description="Visual area proportional to Zoho balance via displayGeometry.ts; exact text on inspection."
            sourceLabel="Zoho Books (verbatim)"
            tierLabel="Tier A"
            rows={receivableRows}
            activeIndex={activeConcIdx}
            onActiveChange={setActiveConcIdx}
            headerRight={renderReorderBar(idx, 'Customer concentration')}
          >
            <svg viewBox="0 0 420 140" className="h-[140px] w-full" role="img" aria-label="Customer concentration treemap">
              {concentrationRects.map((rect, i) => {
                const row = receivableRows[i];
                if (!row) return null;
                const active = activeConcIdx === i;
                return (
                  <g
                    key={row.id}
                    tabIndex={0}
                    className="cursor-pointer outline-none"
                    onMouseEnter={() => setActiveConcIdx(i)}
                    onMouseLeave={() => setActiveConcIdx(null)}
                    onFocus={() => setActiveConcIdx(i)}
                    onBlur={() => setActiveConcIdx(null)}
                    onClick={() => setActiveConcIdx(active ? null : i)}
                  >
                    <rect
                      x={rect.x + 1.5}
                      y={rect.y + 1.5}
                      width={Math.max(1, rect.w - 3)}
                      height={Math.max(1, rect.h - 3)}
                      rx={6}
                      fill={row.color}
                      opacity={activeConcIdx === null || active ? 0.85 : 0.35}
                    />
                    {rect.w > 56 && rect.h > 28 ? (
                      <text x={rect.x + 8} y={rect.y + 20} fill="#0b0f17" fontSize="10" fontWeight="700">
                        {row.label.slice(0, 12)}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </svg>
          </ChartFrame>
        );

      case 'materials':
        return (
          <ChartFrame
            key={cardId}
            title="Material mix"
            description="Quarry and site stock lot counts by material grade (non-money operational counts)."
            sourceLabel="KARM site materials"
            tierLabel="Tier B"
            valueColumnLabel="Stock lots"
            rows={materialRows}
            activeIndex={activeMatIdx}
            onActiveChange={setActiveMatIdx}
            headerRight={
              <div className="flex items-center gap-1.5">
                <Package size={13} className="text-[var(--k-t3)]" />
                {renderReorderBar(idx, 'Material mix')}
              </div>
            }
          >
            <svg viewBox="0 0 420 125" className="h-[125px] w-full" role="img" aria-label="Material mix bars">
              <defs>
                {materialRows.map((row, i) => (
                  <linearGradient key={row.id} id={`money-mat-grad-${i}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={row.color} stopOpacity="0.96" />
                    <stop offset="100%" stopColor={row.color} stopOpacity="0.36" />
                  </linearGradient>
                ))}
              </defs>
              {materialRows.map((row, i) => {
                const slot = 400 / Math.max(1, materialRows.length);
                const w = Math.max(14, slot * 0.6);
                const h = Math.max(6, materialHeights[i] ?? 6);
                const x = 10 + i * slot + (slot - w) / 2;
                const y = 112 - h;
                return (
                  <rect
                    key={row.id}
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    rx={5}
                    fill={`url(#money-mat-grad-${i})`}
                    opacity={activeMatIdx === null || activeMatIdx === i ? 0.95 : 0.35}
                    className="cursor-pointer"
                    onMouseEnter={() => setActiveMatIdx(i)}
                    onMouseLeave={() => setActiveMatIdx(null)}
                  />
                );
              })}
            </svg>
          </ChartFrame>
        );

      case 'transport':
        return (
          <ChartFrame
            key={cardId}
            title="Transport & trips"
            description="Active tipper & transit-mixer trips logged today across quarry-to-site corridors."
            sourceLabel="KARM fleet ledger"
            tierLabel="Tier B"
            valueColumnLabel="Trips today"
            rows={transportRows}
            activeIndex={activeTripIdx}
            onActiveChange={setActiveTripIdx}
            headerRight={
              <div className="flex items-center gap-1.5">
                <Truck size={13} className="text-[var(--k-t3)]" />
                {renderReorderBar(idx, 'Transport and trips')}
              </div>
            }
          >
            <svg viewBox="0 0 420 125" className="h-[125px] w-full" role="img" aria-label="Fleet trips bars">
              <defs>
                {transportRows.map((row, i) => (
                  <linearGradient key={row.id} id={`money-trip-grad-${i}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={row.color} stopOpacity="0.96" />
                    <stop offset="100%" stopColor={row.color} stopOpacity="0.36" />
                  </linearGradient>
                ))}
              </defs>
              {transportRows.map((row, i) => {
                const slot = 400 / Math.max(1, transportRows.length);
                const w = Math.max(14, slot * 0.6);
                const h = Math.max(6, transportHeights[i] ?? 6);
                const x = 10 + i * slot + (slot - w) / 2;
                const y = 112 - h;
                return (
                  <rect
                    key={row.id}
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    rx={5}
                    fill={`url(#money-trip-grad-${i})`}
                    opacity={activeTripIdx === null || activeTripIdx === i ? 0.95 : 0.35}
                    className="cursor-pointer"
                    onMouseEnter={() => setActiveTripIdx(i)}
                    onMouseLeave={() => setActiveTripIdx(null)}
                  />
                );
              })}
            </svg>
          </ChartFrame>
        );

      case 'counts':
        return (
          <Panel key={cardId} className="p-4">
            <SectionHead
              eyebrow="Document & queue counts"
              title="Status distribution & offline queue"
              action={renderReorderBar(idx, 'Document counts')}
            />
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {[
                { label: 'Overdue', count: overdueInvoices.length, tone: 'rose' as const },
                { label: 'Sent', count: sentInvoices.length, tone: 'cyan' as const },
                { label: 'Drafts', count: draftInvoices.length, tone: 'amber' as const },
                { label: 'Paid', count: paidInvoices.length, tone: 'sage' as const },
                { label: 'Open bills', count: openBills.length, tone: 'violet' as const },
                { label: 'Offline queue', count: offlineQueueCount, tone: offlineQueueCount > 0 ? ('amber' as const) : ('neutral' as const) },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3"
                >
                  <div className="text-[10.5px] uppercase tracking-wider text-[var(--k-t3)]">{stat.label}</div>
                  <div className="mt-1 k-mono text-[20px] font-semibold" style={{ color: toneVar(stat.tone) }}>
                    {stat.count}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        );
    }
  };

  return (
    <div className="space-y-5 xl:space-y-6">
      <PageHeader
        eyebrow="Money · Zoho Books verbatim ledger"
        title={
          <>
            The ledger, <em>verbatim from Zoho</em>.
          </>
        }
        description="Zero local money arithmetic. Every rupee figure is read verbatim from Zoho Books and grouped by string slicing only. Reorder cards below to suit your daily desk."
        meta={
          <>
            <Chip tone={source === 'live' ? 'cyan' : source === 'practice' ? 'violet' : 'neutral'} dot>
              {source === 'live' ? 'Zoho live' : source === 'practice' ? 'Zoho practice' : 'Practice ledger'}
            </Chip>
            <Chip tone="neutral">As of {snapshot.syncedAt}</Chip>
            {goldenInvoice ? (
              <Chip tone="cyan">
                Golden {goldenInvoice.number}: <Amount value={goldenInvoice.amount} className="ml-1 font-semibold" />
              </Chip>
            ) : null}
          </>
        }
        actions={
          <>
            <Button onClick={() => void handleSync()} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'k-spin' : ''} /> Sync Zoho
            </Button>
            <Button
              onClick={() => {
                setWriteMode('create-bill');
                setWriteModalOpen(true);
              }}
            >
              <ReceiptText size={14} /> New Bill
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setWriteMode('create-invoice');
                setWriteModalOpen(true);
              }}
            >
              <Plus size={14} /> New Invoice
            </Button>
          </>
        }
      />

      {loading ? <WaitingLoader label="Syncing verbatim figures from Zoho Books…" /> : null}
      {syncError ? (
        <RetryStateBanner
          message={syncError}
          hint="Cached Zoho figures remain readable below."
          onRetry={() => void handleSync()}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          active={tab}
          onChange={(id) => openTab(id as MoneyTab)}
          items={[
            { id: 'overview', label: 'Overview (9 cards)' },
            { id: 'invoices', label: 'Invoices', count: snapshot.invoices.length },
            { id: 'bills', label: 'Bills', count: snapshot.bills.length },
            { id: 'banking', label: 'Banking', count: snapshot.bank.length },
            { id: 'reports', label: 'Zoho Reports' },
          ]}
          className="w-full sm:w-auto"
        />
        {tab === 'overview' ? (
          <Button size="sm" variant="ghost" onClick={resetCardOrder}>
            <RotateCcw size={12} /> Reset card order
          </Button>
        ) : null}
      </div>

      {tab === 'overview' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {cardOrder.map((cardId, idx) => renderCard(cardId, idx))}
        </div>
      ) : null}

      {tab === 'invoices' ? (
        <Panel className="overflow-hidden p-0">
          <div className="flex flex-col gap-3 border-b border-[var(--k-line)] p-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', 'All', snapshot.invoices.length],
                  ['overdue', 'Overdue', overdueInvoices.length],
                  ['sent', 'Sent', sentInvoices.length],
                  ['draft', 'Draft', draftInvoices.length],
                  ['paid', 'Paid', paidInvoices.length],
                ] as Array<[InvoiceFilter, string, number]>
              ).map(([id, label, count]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className={cx(
                    'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10.5px] font-semibold transition-colors',
                    filter === id
                      ? 'border-[var(--k-cyan)]/30 bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                      : 'border-[var(--k-line)] text-[var(--k-t3)] hover:text-[var(--k-t1)]',
                  )}
                >
                  {label}
                  <span className="k-mono text-[10.5px] opacity-70">{count}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <SearchField value={query} onChange={setQuery} placeholder="Search invoice, client…" className="w-full md:w-[260px]" />
              <Button
                size="sm"
                onClick={() =>
                  exportZohoListCsv(
                    'zoho-invoices',
                    ['Invoice', 'Customer', 'Date', 'Due', 'Total (Zoho)', 'Balance (Zoho)', 'Status'],
                    filteredInvoices.map((inv) => [
                      inv.number,
                      inv.customer,
                      inv.date,
                      inv.dueDate,
                      inv.amount,
                      inv.balance,
                      inv.status,
                    ]),
                  )
                }
              >
                <Download size={12} /> CSV
              </Button>
            </div>
          </div>

          <div className="k-scroll-x">
            <table className="k-table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Client / project</th>
                  <th>Issued</th>
                  <th>Due</th>
                  <th className="text-right">Zoho Total</th>
                  <th className="text-right">Zoho Balance</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filteredInvoices.map((invoice) => (
                  <tr key={invoice.id} className="k-row-clickable" onClick={() => openInvoice(invoice)}>
                    <td>
                      <div className="k-mono text-[10.5px] font-medium text-[var(--k-t1)]">{invoice.number}</div>
                      <div className="mt-0.5 k-mono text-[10px] uppercase tracking-[0.1em] k-faint">{invoice.gstin}</div>
                    </td>
                    <td>
                      <div className="text-[11.5px] font-semibold text-[var(--k-t1)]">{invoice.customer}</div>
                      <div className="mt-0.5 k-caption">{invoice.project}</div>
                    </td>
                    <td className="whitespace-nowrap text-[10.5px]">{shortDate(invoice.date)}</td>
                    <td className="whitespace-nowrap">
                      <span className={invoice.status === 'overdue' ? 'text-[var(--k-rose)]' : ''}>
                        {shortDate(invoice.dueDate)}
                      </span>
                      <div className="mt-0.5 text-[10.5px] k-faint">{dueLabel(invoice.dueDate)}</div>
                    </td>
                    <td className="text-right">
                      <Amount value={invoice.amount} className="text-[10.5px]" />
                    </td>
                    <td className="text-right">
                      <Amount
                        value={invoice.balance}
                        className={cx(
                          'text-[10.5px] font-semibold',
                          !hasOpenBalance(invoice.balance) ? 'text-[var(--k-t3)]' : 'text-[var(--k-t1)]',
                        )}
                      />
                    </td>
                    <td>
                      <StatusChip status={invoice.status} />
                    </td>
                    <td className="text-right">
                      <ArrowUpRight size={13} className="inline text-[var(--k-t4)]" />
                    </td>
                  </tr>
                ))}
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-[11px] k-faint">
                      No invoices match this view.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--k-line)] px-4 py-3 text-[10.5px] k-faint">
            <span>
              {filteredInvoices.length} of {snapshot.invoices.length} Zoho invoices · amounts displayed verbatim
            </span>
            <span>Totals are calculated only in Zoho Books</span>
          </div>
        </Panel>
      ) : null}

      {tab === 'bills' ? (
        <Panel className="overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--k-line)] p-4">
            <SectionHead
              eyebrow="Purchases"
              title="Vendor bills"
              subtitle="Read verbatim from Zoho Books; create or record payments via Documents."
            />
            <Button size="sm" onClick={() => navigate('documents', { sub: 'bills' })}>
              <Plus size={12} /> Open in Documents
            </Button>
          </div>
          <div className="k-scroll-x">
            <table className="k-table">
              <thead>
                <tr>
                  <th>Bill</th>
                  <th>Vendor</th>
                  <th>Category</th>
                  <th>Due</th>
                  <th className="text-right">Zoho Amount</th>
                  <th className="text-right">Zoho Balance</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.bills.map((bill) => (
                  <tr key={bill.id}>
                    <td className="k-mono text-[10.5px] text-[var(--k-t1)]">{bill.number}</td>
                    <td className="text-[11.5px] font-semibold text-[var(--k-t1)]">{bill.vendor}</td>
                    <td className="text-[10.5px]">{bill.category}</td>
                    <td className="whitespace-nowrap text-[10.5px]">
                      {shortDate(bill.dueDate)}
                      <div className="mt-0.5 text-[10px] k-faint">{dueLabel(bill.dueDate)}</div>
                    </td>
                    <td className="text-right">
                      <Amount value={bill.amount} className="text-[10.5px]" />
                    </td>
                    <td className="text-right">
                      <Amount value={bill.balance} className="text-[10.5px] font-semibold" />
                    </td>
                    <td>
                      <StatusChip status={bill.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}

      {tab === 'banking' ? (
        <div className="space-y-3">
          {bankAccounts.length > 0 ? (
            <div className="grid gap-3 md:grid-cols-3">
              {bankAccounts.map((account) => (
                <Panel key={account.id} className="p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-[var(--k-t1)]">{account.name}</span>
                    <Chip tone="cyan">Zoho feed</Chip>
                  </div>
                  <div className="mt-1 k-mono text-[10.5px] text-[var(--k-t3)]">{account.number}</div>
                  <div className="mt-3 text-[18px] font-semibold text-[var(--k-t1)]">
                    <Amount value={account.balanceText} />
                  </div>
                </Panel>
              ))}
            </div>
          ) : (
            <Panel className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-[13px] font-semibold text-[var(--k-t1)]">
                    Connect Zoho Books to view live bank balances
                  </div>
                  <p className="text-[11.5px] text-[var(--k-t3)]">
                    Placeholder bank accounts have been removed so only real balances returned by Zoho Books appear here.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    try {
                      window.sessionStorage.setItem('karm:settings-tab', 'secrets');
                    } catch {
                      /* ignore */
                    }
                    navigate('settings');
                  }}
                >
                  <KeyRound size={12} /> Open Secrets
                </Button>
              </div>
            </Panel>
          )}

          <Panel className="overflow-hidden p-0">
            <div className="border-b border-[var(--k-line)] p-4">
              <SectionHead
                eyebrow="Reconciliation"
                title="Bank feed against the ledger"
                subtitle="Read-only view. Reconciliation belongs to Zoho Books."
              />
            </div>
            <div className="k-scroll-x">
              <table className="k-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Account</th>
                    <th>Party / reference</th>
                    <th>Direction</th>
                    <th className="text-right">Zoho Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.bank.slice(0, 30).map((line) => (
                    <tr key={line.id}>
                      <td className="whitespace-nowrap text-[10.5px]">{shortDate(line.date)}</td>
                      <td className="text-[10.5px]">{line.account}</td>
                      <td>
                        <div className="text-[11.5px] font-semibold text-[var(--k-t1)]">{line.party}</div>
                        <div className="k-mono text-[10px] k-faint">{line.reference}</div>
                      </td>
                      <td>
                        <span className={cx('inline-flex items-center gap-1 text-[11px]', line.direction === 'credit' ? 'text-[var(--k-cyan)]' : 'text-[var(--k-violet)]')}>
                          {line.direction === 'credit' ? <ArrowDownLeft size={11} /> : <ArrowUpRight size={11} />}
                          {line.direction}
                        </span>
                      </td>
                      <td className="text-right">
                        <Amount value={line.amount} className="text-[10.5px] font-semibold" />
                      </td>
                      <td>
                        {line.status === 'reconciled' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--k-cyan)]">
                            <CheckCircle2 size={12} /> Reconciled
                          </span>
                        ) : (
                          <StatusChip status={line.status} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      ) : null}

      {tab === 'reports' ? (
        <Panel className="p-5">
          <SectionHead
            eyebrow="Authoritative statements"
            title="Financial reports live in Zoho Books"
            subtitle="Statutory reports are never computed on the client. Open any report directly in Zoho Books or inspect verbatim proxy lines when connected."
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { name: 'Profit & Loss', desc: 'Revenue, COGS, operating margin — owned by Zoho Books.' },
              { name: 'Balance Sheet', desc: 'Assets, liabilities, and capital — owned by Zoho Books.' },
              { name: 'Trial Balance', desc: 'Debit and credit ledger verification — owned by Zoho Books.' },
              { name: 'GST Ledger & Returns', desc: 'GSTR-1, GSTR-3B, ITC — owned by Zoho Books.' },
              { name: 'Audit Trail', desc: 'Immutable bookkeeper activity log — owned by Zoho Books.' },
              { name: 'Customer & Vendor Statements', desc: 'Running balance statements — owned by Zoho Books.' },
            ].map((rep) => (
              <div key={rep.name} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[var(--k-t1)]">{rep.name}</span>
                  <Layers size={13} className="text-[var(--k-amber)]" />
                </div>
                <p className="mt-1 text-[11.5px] text-[var(--k-t3)]">{rep.desc}</p>
                <a
                  href="https://books.zoho.in/"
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

      {/* Invoice detail modal — strictly verbatim Zoho fields */}
      <Modal
        open={Boolean(selected)}
        onClose={closeInvoice}
        title={selected ? `${selected.number} · ${selected.customer}` : ''}
        subtitle={selected ? `Issued ${longDate(selected.date)} · Due ${longDate(selected.dueDate)}` : ''}
      >
        {selected ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusChip status={selected.status} />
              <Chip tone="neutral">Verbatim Zoho Books figures</Chip>
            </div>
            <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-4 py-2">
              <DrawerRow label="Subtotal (Zoho)">
                {selected.subTotal ? <Amount value={selected.subTotal} /> : 'Calculated by Zoho Books'}
              </DrawerRow>
              <DrawerRow label="Tax (Zoho)">
                {selected.taxTotal ? <Amount value={selected.taxTotal} /> : 'Calculated by Zoho Books'}
              </DrawerRow>
              <DrawerRow label="Total (Zoho)">
                <Amount value={selected.amount} className="font-semibold text-[var(--k-t1)]" />
              </DrawerRow>
              <DrawerRow label="Balance due (Zoho)">
                <Amount value={selected.balance} className="font-semibold text-[var(--k-cyan)]" />
              </DrawerRow>
            </div>
            {selected.lines?.length ? (
              <div className="rounded-xl border border-[var(--k-line)] overflow-hidden">
                <table className="k-table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th className="text-right">Qty</th>
                      <th className="text-right">Rate (Zoho)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.lines.map((line, i) => (
                      <tr key={i}>
                        <td className="text-[11.5px] text-[var(--k-t1)]">{line.name}</td>
                        <td className="text-right k-mono text-[11px]">{line.qty} {line.unit}</td>
                        <td className="text-right"><Amount value={line.rate} className="text-[11px]" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button onClick={() => navigate('documents', { sub: 'invoices', id: selected.id })}>
                <ReceiptText size={13} /> PDF & Docs
              </Button>
              {selected.status !== 'void' ? (
                <Button
                  onClick={() => {
                    setWriteMode('edit-invoice');
                    setWriteModalOpen(true);
                  }}
                >
                  <PencilLine size={13} /> Edit
                </Button>
              ) : null}
              <Button
                disabled={statusBusy}
                onClick={() => {
                  if (!api.readToken()) {
                    notify('Connect live Zoho Books (or setup code) to clone invoices.', 'warning');
                    return;
                  }
                  setStatusBusy(true);
                  void api
                    .cloneZohoRecord('invoices', selected.id)
                    .then(() => {
                      notify(`Cloned ${selected.number} as a new draft in Zoho Books.`, 'success');
                      void refresh();
                    })
                    .catch((err) => {
                      notify(err instanceof Error ? err.message : 'Could not clone invoice.', 'warning');
                    })
                    .finally(() => setStatusBusy(false));
                }}
              >
                <Copy size={13} /> Clone
              </Button>
              <Button
                onClick={() => {
                  setActionMode('email-invoice');
                  setActionModalOpen(true);
                }}
              >
                <Mail size={13} /> Email PDF
              </Button>
              {selected.status !== 'paid' && selected.status !== 'void' ? (
                <Button
                  onClick={() => {
                    setActionMode('customer-payment');
                    setActionModalOpen(true);
                  }}
                >
                  <Banknote size={13} /> Record Payment
                </Button>
              ) : null}
              {selected.status === 'draft' && api.readToken() ? (
                <Button
                  disabled={statusBusy}
                  onClick={() => {
                    setStatusBusy(true);
                    void api
                      .setInvoiceStatus(selected.id, 'sent')
                      .then(() => {
                        notify(`${selected.number} marked sent in Zoho Books.`, 'success');
                        void refresh();
                      })
                      .catch((err) => {
                        notify(err instanceof Error ? err.message : 'Could not update invoice status.', 'warning');
                      })
                      .finally(() => setStatusBusy(false));
                  }}
                >
                  <Send size={13} /> {statusBusy ? 'Sending…' : 'Mark Sent'}
                </Button>
              ) : null}
              {selected.status !== 'void' && selected.status !== 'paid' && api.readToken() ? (
                <Button
                  disabled={statusBusy}
                  onClick={() => {
                    setStatusBusy(true);
                    void api
                      .setInvoiceStatus(selected.id, 'void')
                      .then(() => {
                        notify(`${selected.number} voided in Zoho Books.`, 'info');
                        void refresh();
                      })
                      .catch((err) => {
                        notify(err instanceof Error ? err.message : 'Could not void invoice.', 'warning');
                      })
                      .finally(() => setStatusBusy(false));
                  }}
                >
                  <Ban size={13} /> Void
                </Button>
              ) : null}
              {selected.status !== 'paid' && selected.status !== 'void' ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    markInvoicePaid(selected.id);
                    notify(`${selected.number} marked settled in workspace view.`, 'success');
                  }}
                >
                  Mark settled
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>

      <ZohoWriteModal
        open={writeModalOpen}
        mode={writeMode}
        onClose={() => setWriteModalOpen(false)}
        invoice={writeMode === 'edit-invoice' ? selected : null}
        contacts={live?.contacts ?? []}
        isLiveConnected={source === 'live'}
        onCompleted={(message) => {
          notify(message, 'success');
          void refresh();
        }}
      />

      <ZohoActionsModal
        open={actionModalOpen}
        mode={actionMode}
        onClose={() => setActionModalOpen(false)}
        invoice={selected}
        defaultEmail={
          live?.contacts.find((c) => c.contact_id === selected?.clientId)?.email || ''
        }
        isLiveConnected={source === 'live'}
        onCompleted={(message) => {
          notify(message, 'success');
          void refresh();
        }}
      />
    </div>
  );
};
