import React from 'react';
import { BarChart3, LayoutDashboard, ListChecks, type LucideIcon } from 'lucide-react';
import { cx } from '../../format';
import type { RouteKey } from '../../nav';

export type HomeViewTab = 'overview' | 'today' | 'bi';

interface HomeHeaderTabsProps {
  active: HomeViewTab;
  onSelect: (tab: HomeViewTab) => void;
  actionCount?: number;
}

const HOME_TABS: Array<{ id: HomeViewTab; label: string; icon: LucideIcon }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'today', label: "Today's Actions", icon: ListChecks },
  { id: 'bi', label: 'Executive BI', icon: BarChart3 },
];

export function homeTabToRoute(tab: HomeViewTab): { key: RouteKey; sub?: string } {
  if (tab === 'today') return { key: 'today' };
  if (tab === 'bi') return { key: 'dashboard', sub: 'bi' };
  return { key: 'dashboard' };
}

export const HomeHeaderTabs: React.FC<HomeHeaderTabsProps> = ({ active, onSelect, actionCount = 0 }) => (
  <div
    role="tablist"
    aria-label="Home workspace views"
    className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-1"
  >
    {HOME_TABS.map((tab) => {
      const Icon = tab.icon;
      const isActive = active === tab.id;
      return (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={isActive}
          onClick={() => onSelect(tab.id)}
          className={cx(
            'inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--k-cyan)] sm:min-h-[34px]',
            isActive
              ? 'bg-[var(--k-panel-solid)] text-[var(--k-t1)] shadow-sm'
              : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]',
          )}
        >
          <Icon size={13} className={isActive ? 'text-[var(--k-cyan)]' : ''} />
          <span>{tab.label}</span>
          {tab.id === 'today' && actionCount > 0 ? (
            <span className="k-mono rounded-md bg-[var(--k-amber)]/15 px-1.5 py-0.5 text-[10px] font-bold text-[var(--k-amber)]">
              {actionCount}
            </span>
          ) : null}
        </button>
      );
    })}
  </div>
);
