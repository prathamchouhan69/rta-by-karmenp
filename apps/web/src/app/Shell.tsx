import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  ChevronRight,
  Command,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Sparkles,
  X,
  Lock,
  Settings,
  UserRound,
  Wallet,
  Truck,
  HardHat,
  Handshake,
  FileText,
  ShieldCheck,
  Boxes,
  Globe,
  LayoutDashboard,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from './auth';
import { useWorkspace } from './workspace';
import { useRouter } from './router';
import { NAV_GROUPS, MOBILE_ITEMS, ROUTE_LABELS, type RouteKey } from './nav';
import { cx, dueLabel, inrCompact, timeStamp } from './format';
import { Avatar, Button, Chip, IconButton, Modal, Ring, StatusDot, Toast } from './ui';
import { useApp } from '../context/AppContext';
import { GlobalQuickAction } from './components/GlobalQuickAction';
import { DynamicIsland } from '../components/layout/DynamicIsland';
import { OfflineIndicator, PWAInstallButton } from '../components/InstallPrompt';
import { SyncStatusBadge } from './components/SyncStatusBadge';
import { LOCALE_OPTIONS, useI18n } from './i18n';
import { clampAppBadgeCount } from '../lib/pwa-helpers';
import { useAnimatedMount, useDialogA11y } from './hooks/useDialogA11y';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { triggerHaptic } from '../lib/haptics';
import { isDevDiagnosticsEnabled } from '../lib/dev-diagnostics';

const PIN_KEY = 'rta_lock_pin_v1';

const ROUTE_ICONS: Record<string, LucideIcon> = {
  today: LayoutDashboard,
  money: Wallet,
  projects: HardHat,
  fleet: Truck,
  materials: Boxes,
  gates: ShieldCheck,
  people: UserRound,
  clients: Handshake,
  documents: FileText,
  workspace: Globe,
  flux: Sparkles,
  settings: Settings,
};

function useIstClock(): string {
  const [time, setTime] = useState(() => timeStamp());
  useEffect(() => {
    const timer = setInterval(() => setTime(timeStamp()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return time;
}

const BrandMark: React.FC<{ collapsed?: boolean }> = ({ collapsed }) => {
  const { navigate } = useRouter();
  const { themeMode } = useApp();
  const isLightTheme = themeMode === 'studio' || themeMode === 'day';
  return (
    <button
      onClick={() => navigate('today')}
      className={cx(
        'group flex items-center gap-3 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-cyan)]',
        collapsed && 'justify-center',
      )}
      aria-label="ṚTA by KARM · Command deck"
    >
      <span
        className={cx(
          'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] border transition-colors',
          isLightTheme
            ? 'border-[#0f172a]/15 bg-[#0f172a] shadow-[0_6px_18px_rgba(22,18,51,0.18)]'
            : 'border-white/10 bg-[#171c2c]/70 shadow-[0_0_22px_rgba(110,76,224,0.18)]',
        )}
      >
        <img src="/karm-symbol-white.png" alt="" className="h-7 w-7 object-contain" />
        <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-[var(--k-cyan)] shadow-[0_0_8px_var(--k-cyan)]" />
      </span>
      {!collapsed ? (
        <span className="min-w-0">
          <span className="k-brand block text-[16px] text-[var(--k-t1)]">
            ṚTA <span className="k-brand-by text-[var(--k-t3)]">by</span> KARM
          </span>
          <span className="mt-1 block k-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--k-cyan)]">
            living business OS
          </span>
        </span>
      ) : null}
    </button>
  );
};

const SourceBadge: React.FC<{ source: string }> = ({ source }) => {
  const tone = source === 'live' ? 'cyan' : source === 'practice' ? 'violet' : 'neutral';
  return (
    <Chip tone={tone} dot>
      {source === 'live' ? 'Zoho live' : source === 'practice' ? 'Practice ledger' : 'Demo workspace'}
    </Chip>
  );
};

const Sidebar: React.FC<{
  collapsed: boolean;
  onToggle: () => void;
  onNavigate?: () => void;
}> = ({ collapsed, onToggle, onNavigate }) => {
  const { route, navigate } = useRouter();
  const { snapshot, live, source, refresh, loading } = useWorkspace();
  const { mode, exitDemo, signOut } = useAuth();
  const { setIsLocked } = useApp();
  const { isOnline } = useNetworkStatus();
  const [signOutOpen, setSignOutOpen] = useState(false);

  const criticalGatesCount = snapshot.gates.filter((gate) => gate.severity === 'critical').length;
  const liveHealthScore = typeof live?.briefing?.health?.score === 'number' ? live.briefing.health.score : null;
  const sidebarStatusTitle = !isOnline
    ? 'Offline cache'
    : source === 'live'
      ? liveHealthScore !== null
        ? 'Live ledger'
        : 'Connected live'
      : source === 'practice'
        ? 'Practice mode'
        : 'Demo workspace';
  const sidebarStatusBadge = !isOnline
    ? 'OFFLINE'
    : source === 'live'
      ? liveHealthScore !== null
        ? `${liveHealthScore}%`
        : 'LIVE'
      : source === 'practice'
        ? 'LOCAL'
        : 'SAMPLE';
  const operatorFullName = snapshot.operator === 'Karmen' ? 'Karmen Parmar' : snapshot.operator;

  return (
    <aside
      className={cx(
        'fixed left-0 top-0 z-50 hidden h-full flex-col border-r border-[var(--k-line)] bg-[var(--k-sidebar)] backdrop-blur-md transition-[width] duration-200 lg:flex',
        collapsed ? 'w-[84px]' : 'w-[266px]',
      )}
    >
      <div className={cx('flex h-[76px] items-center border-b border-[var(--k-line)] px-5', collapsed && 'justify-center px-3')}>
        <BrandMark collapsed={collapsed} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-3.5 k-hide-scroll">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="mb-3.5 last:mb-0">
            {!collapsed ? <div className="k-eyebrow mb-1.5 px-[22px] !text-[10.5px]">{group.label}</div> : null}
            <div className="space-y-0.5 px-3">
              {group.items.map((item) => {
                const active = route.key === item.key;
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    onClick={() => {
                      navigate(item.key);
                      onNavigate?.();
                    }}
                    className={cx('k-nav-item', active && 'k-nav-item-active', collapsed && 'justify-center px-0')}
                    title={collapsed ? item.label : item.hint}
                    aria-current={active ? 'page' : undefined}
                  >
                    <Icon size={17} className={active ? 'text-[var(--k-cyan)]' : 'text-[var(--k-t3)]'} />
                    {!collapsed ? (
                      <>
                        <span className="flex-1 truncate">{item.label}</span>
                        {item.key === 'gates' && criticalGatesCount > 0 ? (
                          <span className="k-chip !min-h-[18px] !border-[var(--k-rose)]/25 !bg-[var(--k-rose-soft)] !px-1.5 !text-[10px] !text-[var(--k-rose)]">{criticalGatesCount}</span>
                        ) : null}
                        {item.key === 'flux' ? (
                          <span className="k-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--k-violet)]">AI</span>
                        ) : null}
                      </>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-[var(--k-line)] p-3">
        {!collapsed ? (
          <div className="mb-3 rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {liveHealthScore !== null && isOnline ? (
                  <Ring value={liveHealthScore} size={34} stroke={3.5} tone="cyan" label="" />
                ) : (
                  <div
                    className={cx(
                      'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border',
                      !isOnline
                        ? 'border-[var(--k-amber)]/35 bg-[var(--k-amber-soft)] text-[var(--k-amber)]'
                        : source === 'live'
                          ? 'border-[var(--k-cyan)]/35 bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                          : 'border-[var(--k-violet)]/35 bg-[var(--k-violet-soft)] text-[var(--k-violet)]',
                    )}
                    aria-hidden="true"
                  >
                    <span className="h-2 w-2 rounded-full bg-current" />
                  </div>
                )}
                <div>
                  <div className="text-[12px] font-bold tracking-[-0.01em] text-[var(--k-t1)]">{sidebarStatusTitle}</div>
                  <div className="mt-0.5 text-[11px] text-[var(--k-t3)]">
                    Flux · {source === 'demo' ? 'sample records' : source === 'practice' ? 'practice ledger' : 'live records'}
                  </div>
                </div>
              </div>
              <button
                onClick={() => void refresh()}
                className="rounded-md p-1.5 text-[var(--k-t3)] hover:bg-[var(--k-raised)] hover:text-[var(--k-cyan)] focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]"
                aria-label="Refresh workspace"
              >
                <RefreshCw size={13} className={loading ? 'k-spin' : ''} />
              </button>
            </div>
            <div className="mt-2.5 flex items-center justify-between text-[10.5px] text-[var(--k-t3)]">
              <span className="k-mono font-medium">SYNC {snapshot.syncedAt}</span>
              <span className={cx('k-mono font-semibold', !isOnline ? 'text-[var(--k-amber)]' : source === 'live' ? 'text-[var(--k-cyan)]' : 'text-[var(--k-t2)]')}>
                {sidebarStatusBadge}
              </span>
            </div>
          </div>
        ) : null}

        <div className={cx('flex items-center', collapsed ? 'justify-center' : 'justify-between')}>
          <button
            onClick={() => {
              navigate('settings');
              onNavigate?.();
            }}
            className={cx('flex min-w-0 items-center gap-2.5 rounded-xl p-1.5 hover:bg-[var(--k-raised)]', collapsed && 'justify-center')}
            title="Workspace settings"
          >
            <Avatar name={snapshot.operator} size={30} tone="violet" />
            {!collapsed ? (
              <span className="min-w-0 text-left">
                <span className="block truncate text-[12.5px] font-bold tracking-[-0.01em] text-[var(--k-t1)]">{operatorFullName}</span>
                <span className="block text-[11px] text-[var(--k-t3)]">Owner · Bhopal</span>
              </span>
            ) : null}
          </button>
          {!collapsed ? (
            <div className="flex items-center gap-0.5">
              <button
                onClick={() => setSignOutOpen(true)}
                className="rounded-md p-1.5 text-[var(--k-t3)] hover:bg-[var(--k-raised)] hover:text-[var(--k-rose)]"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut size={14} />
              </button>
              <button
                onClick={onToggle}
                className="rounded-md p-1.5 text-[var(--k-t3)] hover:bg-[var(--k-raised)] hover:text-[var(--k-t1)]"
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose size={14} />
              </button>
            </div>
          ) : (
            <button
              onClick={onToggle}
              className="mt-1 hidden rounded-md p-1 text-[var(--k-t3)] hover:text-[var(--k-t1)] lg:block"
              aria-label="Expand sidebar"
            >
              <PanelLeftOpen size={14} />
            </button>
          )}
        </div>
      </div>
      <Modal
        open={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        title="Sign out of this workspace?"
        eyebrow="Session"
        width={420}
      >
        <div className="space-y-4">
          <p className="text-[13.5px] leading-relaxed k-muted">
            {mode === 'demo'
              ? 'This leaves the demo workspace and returns to the workspace gate.'
              : 'This clears your local session and returns to the workspace gate.'}
          </p>
          <div className="flex items-center justify-end gap-2">
            <Button variant="ghost" onClick={() => setSignOutOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setSignOutOpen(false);
                setIsLocked(false);
                if (mode === 'demo') {
                  exitDemo();
                  navigate('login');
                } else {
                  void signOut().then(() => navigate('login'));
                }
              }}
            >
              <LogOut size={13} /> Sign out
            </Button>
          </div>
        </div>
      </Modal>
    </aside>
  );
};

interface SearchResult {
  type: 'nav' | 'invoice' | 'project' | 'client' | 'action';
  label: string;
  detail: string;
  onRun: () => void;
}

const CommandPalette: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { navigate } = useRouter();
  const { snapshot, refresh } = useWorkspace();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  const results = useMemo<SearchResult[]>(() => {
    if (!open) return [];
    const lower = query.trim().toLowerCase();
    const items: SearchResult[] = [];

    for (const group of NAV_GROUPS) {
      for (const item of group.items) {
        if (!lower || `${item.label} ${item.hint}`.toLowerCase().includes(lower)) {
          items.push({
            type: 'nav',
            label: item.label,
            detail: item.hint,
            onRun: () => {
              navigate(item.key);
              onClose();
            },
          });
        }
      }
    }

    if (lower) {
      for (const invoice of snapshot.invoices) {
        if (`${invoice.number} ${invoice.customer}`.toLowerCase().includes(lower)) {
          items.push({
            type: 'invoice',
            label: invoice.number,
            detail: `${invoice.customer} · ${inrCompact(invoice.balance)}`,
            onRun: () => {
              navigate('money', { sub: 'invoice', id: invoice.id });
              onClose();
            },
          });
        }
      }
      for (const project of snapshot.projects) {
        if (`${project.name} ${project.client}`.toLowerCase().includes(lower)) {
          items.push({
            type: 'project',
            label: project.name,
            detail: `${project.progress}% complete · ${project.code}`,
            onRun: () => {
              navigate('projects', { id: project.id });
              onClose();
            },
          });
        }
      }
      for (const client of snapshot.clients) {
        if (`${client.name} ${client.contact}`.toLowerCase().includes(lower)) {
          items.push({
            type: 'client',
            label: client.name,
            detail: `${client.city} · ${client.outstanding}`,
            onRun: () => {
              navigate('customers');
              onClose();
            },
          });
        }
      }
    }

    items.push({
      type: 'action',
      label: 'Ask Flux about this workspace',
      detail: 'Open the source-grounded assistant',
      onRun: () => {
        navigate('flux');
        onClose();
      },
    });
    items.push({
      type: 'action',
      label: 'Refresh workspace records',
      detail: 'Re-read the connected ledger',
      onRun: () => {
        void refresh();
        onClose();
      },
    });

    return items.slice(0, 16);
  }, [open, query, snapshot, navigate, onClose, refresh]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (activeIndex >= results.length && results.length > 0) {
      setActiveIndex(results.length - 1);
    }
  }, [activeIndex, results.length]);

  useEffect(() => {
    if (!open) return;
    const activeButton = listRef.current?.querySelector<HTMLButtonElement>(`[data-cmd-index="${activeIndex}"]`);
    activeButton?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const { mounted, closing } = useAnimatedMount(open, 170);
  const dialogRef = useDialogA11y<HTMLDivElement>(open, onClose, {
    lockScroll: true,
    initialFocusRef: inputRef,
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (results.length === 0) return;
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1) % results.length);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
      } else if (event.key === 'Enter') {
        const target = results[activeIndex];
        if (target) {
          event.preventDefault();
          target.onRun();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [open, results, activeIndex]);

  if (!mounted) return null;

  return (
    <div className="fixed inset-0 z-[130]" role="dialog" aria-modal="true" aria-label="Command palette">
      <button
        type="button"
        className={cx('absolute inset-0 bg-black/55 backdrop-blur-[2px]', closing ? 'k-backdrop-out' : 'k-backdrop-in')}
        onClick={onClose}
        aria-label="Close command palette"
        tabIndex={-1}
      />
      <div
        ref={dialogRef}
        className={cx(
          'relative mx-auto mt-[12vh] w-[92vw] max-w-[620px] overflow-hidden rounded-2xl border border-[var(--k-line-strong)] bg-[var(--k-panel-solid)] shadow-2xl',
          closing ? 'k-dialog-out' : 'k-dialog-in',
        )}
      >
        <div className="flex items-center gap-3 border-b border-[var(--k-line)] px-4">
          <Search size={16} className="text-[var(--k-cyan)]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search the workspace, or jump to a module…"
            className="h-[56px] flex-1 bg-transparent text-[14px] outline-none placeholder:text-[var(--k-t3)]"
            aria-label="Search the workspace"
          />
          <span className="k-kbd">ESC</span>
        </div>
        <div ref={listRef} className="max-h-[58vh] overflow-y-auto p-2" role="listbox" aria-label="Command results">
          {results.map((result, index) => {
            const isSelected = index === activeIndex;
            return (
              <button
                key={`${result.type}-${result.label}-${index}`}
                data-cmd-index={index}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={result.onRun}
                className={cx(
                  'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus:outline-none',
                  isSelected
                    ? 'bg-[var(--k-raised)] ring-1 ring-[var(--k-cyan)]/35'
                    : 'hover:bg-[var(--k-raised)]',
                )}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t3)]">
                  {result.type === 'nav' ? <Command size={13} /> : result.type === 'action' ? <Sparkles size={13} /> : <FileText size={13} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold tracking-[-0.01em] text-[var(--k-t1)]">{result.label}</span>
                  <span className="mt-0.5 block truncate text-[11.5px] text-[var(--k-t3)]">{result.detail}</span>
                </span>
                <ArrowRight size={13} className={isSelected ? 'text-[var(--k-cyan)]' : 'text-[var(--k-t3)]'} />
              </button>
            );
          })}
          {results.length === 0 ? (
            <div className="px-4 py-8 text-center k-state-title text-[16px] text-[var(--k-t3)]">No records match “{query}”.</div>
          ) : null}
        </div>
        <div className="flex items-center justify-between border-t border-[var(--k-line)] px-4 py-2.5 text-[10.5px] text-[var(--k-t3)]">
          <span className="k-mono">KARM COMMAND · {snapshot.invoices.length} invoices · {snapshot.projects.length} sites</span>
          <span className="k-mono">↑↓ to navigate · ↵ to open</span>
        </div>
      </div>
    </div>
  );
};

const NotificationsPanel: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { snapshot } = useWorkspace();
  const { navigate } = useRouter();
  const { mounted, closing } = useAnimatedMount(open, 150);
  const panelRef = useDialogA11y<HTMLDivElement>(open, onClose);

  if (!mounted) return null;

  const urgentGates = snapshot.gates.filter((gate) => gate.severity === 'critical');
  const overdue = snapshot.invoices.filter((invoice) => invoice.status === 'overdue');

  return (
    <>
      <button type="button" className="fixed inset-0 z-[90] cursor-default" onClick={onClose} aria-label="Close notifications" tabIndex={-1} />
      <div
        ref={panelRef}
        role="dialog"
        aria-label="Notifications"
        className={cx(
          'absolute right-0 top-[calc(100%+10px)] z-[100] w-[360px] max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-[var(--k-line-strong)] bg-[var(--k-panel-solid)] shadow-2xl',
          closing ? 'k-dialog-out' : 'k-dialog-in',
        )}
      >
        <div className="flex items-center justify-between border-b border-[var(--k-line)] px-4 py-3">
          <div>
            <div className="k-title text-[14.5px]">Attention signal</div>
            <div className="k-mono mt-0.5 text-[11px] text-[var(--k-t3)]">{urgentGates.length + overdue.length} live items</div>
          </div>
          <Chip tone="rose" dot>live</Chip>
        </div>
        <div className="max-h-[360px] overflow-y-auto p-2">
          {urgentGates.map((gate) => (
            <button
              key={gate.id}
              onClick={() => {
                navigate('gates');
                onClose();
              }}
              className="flex w-full items-start gap-2.5 rounded-xl p-2.5 text-left hover:bg-[var(--k-raised)]"
            >
              <StatusDot tone="rose" label="Critical" className="mt-1.5 shrink-0" />
              <span>
                <span className="block text-[12.5px] font-semibold tracking-[-0.006em]">{gate.title}</span>
                <span className="mt-0.5 block text-[11px] text-[var(--k-t3)]">Critical · {gate.due} · {gate.owner}</span>
              </span>
            </button>
          ))}
          {overdue.map((invoice) => (
            <button
              key={invoice.id}
              onClick={() => {
                navigate('money', { sub: 'invoice', id: invoice.id });
                onClose();
              }}
              className="flex w-full items-start gap-2.5 rounded-xl p-2.5 text-left hover:bg-[var(--k-raised)]"
            >
              <StatusDot tone="amber" label="Overdue" className="mt-1.5 shrink-0" />
              <span>
                <span className="block text-[12.5px] font-semibold tracking-[-0.006em]">{invoice.customer} · {inrCompact(invoice.balance)}</span>
                <span className="mt-0.5 block text-[11px] text-[var(--k-t3)]">Overdue · {dueLabel(invoice.dueDate)} · {invoice.number}</span>
              </span>
            </button>
          ))}
          {urgentGates.length + overdue.length === 0 ? (
            <div className="px-3 py-6 text-center text-[12.5px] k-faint">
              All clear — no critical gates or overdue invoices.
            </div>
          ) : null}
        </div>
        <button
          onClick={() => {
            navigate('flux');
            onClose();
          }}
          className="flex w-full items-center justify-between border-t border-[var(--k-line)] px-4 py-3 text-[12px] font-semibold tracking-[-0.008em] text-[var(--k-violet)] hover:bg-[var(--k-raised)]"
        >
          Ask Flux what matters most
          <Sparkles size={13} />
        </button>
      </div>
    </>
  );
};

const LiveTicker: React.FC = () => {
  const { snapshot, source } = useWorkspace();
  const [cashKpi, receivablesKpi, revenueKpi, gstKpi] = snapshot.kpis;
  const items = [
    cashKpi ? `${cashKpi.label.toUpperCase()} ${cashKpi.value}` : 'CASH —',
    receivablesKpi ? `${receivablesKpi.label.toUpperCase()} ${receivablesKpi.value}` : 'RECEIVABLES —',
    revenueKpi ? `${revenueKpi.label.toUpperCase()} ${revenueKpi.value}` : 'SALES —',
    gstKpi ? `${gstKpi.label.toUpperCase()} ${gstKpi.value} · ${gstKpi.delta.toUpperCase()}` : 'GST —',
    `${snapshot.dispatches.filter((dispatch) => dispatch.status === 'in_transit').length} CONSIGNMENTS IN TRANSIT`,
    `${snapshot.projects.length} LIVE SITES`,
    `${snapshot.gates.filter((gate) => gate.severity === 'critical').length} CRITICAL GATES`,
    source === 'demo' ? 'DEMO RECORDS · LABELLED' : 'ZOHO LEDGER · SOURCE OF TRUTH',
  ];
  return (
    <div className="k-ticker-wrap flex h-8 items-center overflow-hidden border-b border-[var(--k-line)] bg-[var(--k-bg-2)]/70">
      <div className="flex h-full shrink-0 items-center gap-2 border-r border-[var(--k-line)] px-4">
        <span className="k-dot text-[var(--k-cyan)]" />
        <span className="k-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--k-t3)]">live signal</span>
      </div>
      <div className="relative flex-1 overflow-hidden">
        <div className="k-marquee flex w-max items-center gap-8 whitespace-nowrap px-5">
          {[...items, ...items].map((item, index) => (
            <span key={`${item}-${index}`} className="flex items-center gap-2 k-mono text-[10.5px] font-medium uppercase tracking-[0.09em] text-[var(--k-t3)]">
              <span className="h-1 w-1 rounded-full bg-[var(--k-t3)]/50" />
              {item}
            </span>
          ))}
        </div>
      </div>
      <div className="hidden shrink-0 items-center gap-2 border-l border-[var(--k-line)] px-4 h-full md:flex">
        <Sparkles size={11} className="text-[var(--k-violet)]" />
        <span className="k-mono text-[10px] font-semibold uppercase tracking-[0.13em] text-[var(--k-violet)]">flux ready</span>
      </div>
    </div>
  );
};

const Topbar: React.FC<{
  onMenu: () => void;
  onSearch: () => void;
  onToggleSidebar: () => void;
  sidebarCollapsed: boolean;
}> = ({ onMenu, onSearch, onToggleSidebar, sidebarCollapsed }) => {
  const { route, navigate } = useRouter();
  const { snapshot, source, loading, refresh } = useWorkspace();
  const { organization } = useAuth();
  const { setIsLocked, themeMode } = useApp();
  const { locale, setLocale } = useI18n();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const clock = useIstClock();
  const isLightTheme = themeMode === 'studio' || themeMode === 'day';
  const alerts = snapshot.gates.filter((gate) => gate.severity === 'critical').length + snapshot.invoices.filter((invoice) => invoice.status === 'overdue').length;
  const operatorFullName = snapshot.operator === 'Karmen' ? 'Karmen Parmar' : snapshot.operator;

  const { mounted: profileMounted, closing: profileClosing } = useAnimatedMount(profileOpen, 150);
  const profileMenuRef = useDialogA11y<HTMLDivElement>(profileOpen, () => setProfileOpen(false));

  useEffect(() => {
    const navWithBadge = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    const count = clampAppBadgeCount(alerts);
    if (count > 0 && typeof navWithBadge.setAppBadge === 'function') {
      void navWithBadge.setAppBadge(count).catch(() => {});
    } else if (count === 0 && typeof navWithBadge.clearAppBadge === 'function') {
      void navWithBadge.clearAppBadge().catch(() => {});
    }
  }, [alerts]);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--k-line)] bg-[var(--k-bg)]/90 backdrop-blur-md">
      <DynamicIsland />
      <div className="k-landscape-header flex h-[58px] items-center gap-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] md:pl-[max(1.5rem,env(safe-area-inset-left))] md:pr-[max(1.5rem,env(safe-area-inset-right))]">
        <button
          onClick={onMenu}
          className="k-icon-btn lg:!hidden"
          aria-label="Open navigation"
        >
          <Menu size={17} />
        </button>
        <button
          onClick={onToggleSidebar}
          className="k-icon-btn !hidden lg:!inline-flex"
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>

        <div className="hidden min-w-0 items-center gap-2 sm:flex">
          <span className="k-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--k-t3)]">ṚTA</span>
          <ChevronRight size={11} className="text-[var(--k-t4)]" />
          <span className="k-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--k-t3)]">{organization?.name ?? 'Karm Enterprises'}</span>
          <ChevronRight size={11} className="text-[var(--k-t4)]" />
          <span className="font-display truncate text-[13px] font-bold tracking-[-0.018em] text-[var(--k-t1)]">{ROUTE_LABELS[route.key]}</span>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <div
            role="group"
            aria-label="Language"
            className="hidden sm:flex items-center rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-0.5"
          >
            {LOCALE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLocale(opt.id)}
                title={opt.label}
                className={cx(
                  'rounded-lg px-2 py-1 text-[10.5px] font-semibold transition-colors',
                  locale === opt.id
                    ? 'bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                    : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]',
                )}
              >
                {opt.short}
              </button>
            ))}
          </div>
          <SyncStatusBadge />

          <button
            onClick={onSearch}
            className="group flex h-9 items-center gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 text-[var(--k-t3)] transition-colors hover:border-[var(--k-line-strong)] hover:text-[var(--k-t2)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--k-cyan)]"
            aria-label="Search the workspace, Command K"
          >
            <Search size={14} />
            <span className="hidden text-[12px] font-medium md:inline">Search the workspace</span>
            <span className="k-kbd ml-2 !hidden md:!inline-flex">⌘K</span>
          </button>

          <div className="hidden items-center gap-2 xl:flex">
            <SourceBadge source={source} />
            <span className="k-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-[var(--k-t3)]">{clock} IST</span>
          </div>

          <Button
            variant="ghost"
            onClick={() => void refresh()}
            disabled={loading}
            aria-label="Sync workspace"
            className="hidden !min-h-[40px] !min-w-[40px] !px-2.5 !text-[12px] !rounded-[10px] justify-center sm:inline-flex !border-[var(--k-line)]"
          >
            <RefreshCw size={14} className={loading ? 'k-spin' : ''} />
            <span className="hidden md:inline">Sync</span>
          </Button>

          <div className="relative">
            <IconButton
              onClick={() => {
                setNotificationsOpen((value) => !value);
                setProfileOpen(false);
              }}
              aria-label={`Notifications, ${alerts} attention items`}
              aria-expanded={notificationsOpen}
              className="relative"
            >
              <Bell size={16} />
              {alerts > 0 ? (
                <span
                  className={cx(
                    'absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--k-rose)] px-1 text-[10px] font-bold',
                    isLightTheme ? 'text-white' : 'text-[#140510]',
                  )}
                >
                  {alerts}
                </span>
              ) : null}
            </IconButton>
            <NotificationsPanel open={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
          </div>

          <div className="relative">
            <button
              onClick={() => {
                setProfileOpen((value) => !value);
                setNotificationsOpen(false);
              }}
              className="flex items-center gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-1 pr-2 transition-colors hover:border-[var(--k-line-strong)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--k-cyan)]"
              aria-label="Open account menu"
              aria-expanded={profileOpen}
            >
              <Avatar name={snapshot.operator} size={28} tone="violet" />
              <span className="hidden text-[12px] font-semibold tracking-[-0.008em] text-[var(--k-t2)] md:block">{snapshot.operator}</span>
              <ChevronRight size={11} className={cx('hidden text-[var(--k-t3)] transition-transform md:block', profileOpen && 'rotate-90')} />
            </button>
            {profileMounted ? (
              <>
                <button type="button" className="fixed inset-0 z-[90] cursor-default" onClick={() => setProfileOpen(false)} aria-label="Close account menu" tabIndex={-1} />
                <div
                  ref={profileMenuRef}
                  role="dialog"
                  aria-label="Account menu"
                  className={cx(
                    'absolute right-0 top-[calc(100%+10px)] z-[100] w-[260px] overflow-hidden rounded-2xl border border-[var(--k-line-strong)] bg-[var(--k-panel-solid)] p-2 shadow-2xl',
                    profileClosing ? 'k-dialog-out' : 'k-dialog-in',
                  )}
                >
                  <div className="mb-1 rounded-xl bg-[var(--k-inset)] px-3 py-2.5">
                    <div className="text-[13px] font-bold tracking-[-0.01em]">{operatorFullName}</div>
                    <div className="mt-0.5 text-[11px] text-[var(--k-t3)]">Owner · {organization?.name ?? 'Karm Enterprises'}</div>
                    <div className="mt-2 flex items-center gap-1.5">
                      <SourceBadge source={source} />
                    </div>
                  </div>
                  <button onClick={() => { navigate('settings'); setProfileOpen(false); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-[12.5px] font-medium text-[var(--k-t2)] hover:bg-[var(--k-raised)] hover:text-[var(--k-t1)]">
                    <Settings size={14} /> Workspace settings
                  </button>
                  <button onClick={() => { setIsLocked(true); setProfileOpen(false); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-[12.5px] font-medium text-[var(--k-t2)] hover:bg-[var(--k-raised)] hover:text-[var(--k-t1)]">
                    <Lock size={14} /> Lock this session
                  </button>
                  <button onClick={() => { navigate('flux'); setProfileOpen(false); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-[12.5px] font-medium text-[var(--k-t2)] hover:bg-[var(--k-raised)] hover:text-[var(--k-t1)]">
                    <Sparkles size={14} /> Ask Flux
                  </button>
                  <div className="mt-1 border-t border-[var(--k-line)] pt-1.5 px-1">
                    <PWAInstallButton compact className="w-full justify-start" />
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
      <OfflineIndicator />
    </header>
  );
};

const SessionLock: React.FC = () => {
  const { setIsLocked } = useApp();
  const { snapshot } = useWorkspace();
  const [code, setCode] = useState('');
  const [error, setError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const savedPin = useMemo(
    () => (typeof window !== 'undefined' ? window.localStorage.getItem(PIN_KEY) || '' : ''),
    [],
  );
  const dialogRef = useDialogA11y<HTMLDivElement>(true, () => {}, {
    lockScroll: true,
    initialFocusRef: savedPin ? inputRef : undefined,
  });

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Session locked">
      <div ref={dialogRef} className="k-panel k-dialog-in w-full max-w-[380px] p-7 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--k-cyan)]/25 bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]">
          <Lock size={22} />
        </div>
        <div className="k-eyebrow mb-2">Session locked</div>
        <h2 className="k-title text-[26px]">Welcome back, {snapshot.operator}.</h2>
        <p className="mt-2 text-[13px] k-muted">
          {savedPin
            ? 'Enter your local device PIN saved in Operator Lock to reopen the deck.'
            : 'No local device PIN is set yet. Unlock to resume, or set a PIN in Operator Lock.'}
        </p>
        <form
          className="mt-5 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!savedPin || code.trim() === savedPin) {
              setIsLocked(false);
              setCode('');
              setError(false);
            } else {
              setError(true);
              setCode('');
            }
          }}
        >
          {savedPin ? (
            <input
              ref={inputRef}
              type="password"
              inputMode="numeric"
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                setError(false);
              }}
              maxLength={8}
              placeholder="••••"
              aria-label="Local device PIN"
              className="k-input !h-[52px] text-center !text-[22px] !tracking-[0.5em]"
            />
          ) : null}
          {error ? <div className="k-state-error">PIN did not match the privacy PIN saved on this device.</div> : null}
          <Button type="submit" variant="primary" className="w-full !h-[44px]">Unlock workspace</Button>
        </form>
      </div>
    </div>
  );
};

const MobileNav: React.FC<{ onMore: () => void; moreOpen: boolean }> = ({ onMore, moreOpen }) => {
  const { route, navigate } = useRouter();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-[var(--k-line)] bg-[var(--k-bg)]/95 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden" aria-label="Primary navigation">
      <div className="flex h-[62px] items-center justify-around">
        {MOBILE_ITEMS.map((item) => {
          const active = route.key === item.key;
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              onClick={() => {
                triggerHaptic('select');
                navigate(item.key);
              }}
              className={cx(
                'flex min-w-[52px] flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[10.5px] font-semibold tracking-[-0.01em] transition-[color,transform] active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]',
                active ? 'text-[var(--k-cyan)]' : 'text-[var(--k-t3)]',
              )}
              aria-current={active ? 'page' : undefined}
            >
              <Icon size={18} />
              {item.short}
            </button>
          );
        })}
        <button
          onClick={() => {
            triggerHaptic('tap');
            onMore();
          }}
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          className="flex min-w-[52px] flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[10.5px] font-semibold tracking-[-0.01em] text-[var(--k-t3)] transition-transform active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]"
        >
          <Menu size={18} />
          More
        </button>
      </div>
    </nav>
  );
};

const MobileSheet: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { navigate } = useRouter();
  const { mounted, closing } = useAnimatedMount(open, 180);
  const sheetRef = useDialogA11y<HTMLDivElement>(open, onClose, { lockScroll: true });

  if (!mounted) return null;
  return (
    <div className="fixed inset-0 z-[110] lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
      <button
        type="button"
        className={cx('absolute inset-0 bg-black/55 backdrop-blur-[2px]', closing ? 'k-backdrop-out' : 'k-backdrop-in')}
        onClick={onClose}
        aria-label="Close navigation"
        tabIndex={-1}
      />
      <div
        ref={sheetRef}
        className={cx(
          'absolute inset-x-0 bottom-0 max-h-[82vh] overflow-y-auto rounded-t-3xl border-t border-[var(--k-line-strong)] bg-[var(--k-panel-solid)] p-4 pb-[calc(80px+env(safe-area-inset-bottom))]',
          closing ? 'k-sheet-out' : 'k-sheet-in',
        )}
      >
        <div className="mb-4 flex items-center justify-between">
          <BrandMark />
          <IconButton onClick={onClose} aria-label="Close navigation">
            <X size={17} />
          </IconButton>
        </div>
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="mb-4">
            <div className="k-eyebrow mb-2 px-1">{group.label}</div>
            <div className="grid grid-cols-2 gap-1.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    onClick={() => {
                      navigate(item.key);
                      onClose();
                    }}
                    className="flex items-center gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5 text-left text-[12.5px] font-semibold tracking-[-0.008em] text-[var(--k-t2)]"
                  >
                    <Icon size={15} className="text-[var(--k-cyan)]" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const Shell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSheet, setMobileSheet] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const { isLocked } = useApp();
  const { toast } = useWorkspace();
  const { route, navigate } = useRouter();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'v') {
        if (!isDevDiagnosticsEnabled()) return;
        event.preventDefault();
        navigate('vitals');
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  useEffect(() => {
    setMobileSheet(false);
  }, [route.key]);

  return (
    <div className="relative z-10 min-h-screen">
      <a
        href="#main-content"
        className="skip-link"
      >
        Skip to main content
      </a>
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((value) => !value)}
      />
      <div className={cx('min-h-screen min-w-0 overflow-x-clip transition-[padding] duration-200', sidebarCollapsed ? 'lg:pl-[84px]' : 'lg:pl-[266px]')}>
        <Topbar
          onMenu={() => setMobileSheet(true)}
          onSearch={() => setSearchOpen(true)}
          onToggleSidebar={() => setSidebarCollapsed((value) => !value)}
          sidebarCollapsed={sidebarCollapsed}
        />
        <LiveTicker />
        <main id="main-content" className="k-safe-bottom px-4 py-5 md:px-6 md:py-6 xl:px-8">
          <div className="mx-auto w-full max-w-[1540px]">{children}</div>
          <footer className="mx-auto mt-10 flex w-full max-w-[1540px] flex-wrap items-center justify-between gap-2 border-t border-[var(--k-line)] pt-4 text-[10.5px] text-[var(--k-t3)]">
            <span className="k-mono tracking-[0.11em]">ṚTA by KARM <span className="uppercase">· Operator console 2.4</span></span>
            <span className="k-mono uppercase tracking-[0.11em]">Ṛta · living order · Bhopal · IST</span>
          </footer>
        </main>
      </div>
      <MobileNav onMore={() => setMobileSheet(true)} moreOpen={mobileSheet} />
      <MobileSheet open={mobileSheet} onClose={() => setMobileSheet(false)} />
      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
      <GlobalQuickAction />
      {isLocked ? <SessionLock /> : null}
      {toast ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </div>
  );
};

export const RouteIcon: React.FC<{ route: RouteKey; size?: number }> = ({ route, size = 16 }) => {
  const Icon = ROUTE_ICONS[route] ?? LayoutDashboard;
  return <Icon size={size} />;
};
