import React from 'react';
import {
  BrainCircuit,
  Calculator,
  ClipboardCheck,
  Compass,
  FlaskConical,
  LayoutGrid,
  MapPin,
  MessageSquareText,
  PackageSearch,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { cx } from '../../format';

export interface FluxRailItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: string | number;
}

export interface FluxRailGroup {
  label: string;
  items: FluxRailItem[];
}

export function buildFluxRailGroups(enquiriesCount: number): FluxRailGroup[] {
  return [
    {
      label: 'Assist',
      items: [
        { id: 'copilot', label: 'Daily Copilot', icon: Sparkles },
        { id: 'assistant', label: 'Free Assistant', icon: MessageSquareText },
        { id: 'agentic', label: 'Agentic Hub', icon: ClipboardCheck, badge: 'NEW' },
        { id: 'chat', label: 'Flux Chat', icon: BrainCircuit },
        { id: 'board', label: 'Advisory Board', icon: Users, badge: '12' },
      ],
    },
    {
      label: 'Operations',
      items: [
        { id: 'sourcing', label: 'Sourcing & RFQ', icon: PackageSearch, ...(enquiriesCount > 0 ? { badge: enquiriesCount } : {}) },
        { id: 'ops-tools', label: 'GST & Fuel Tools', icon: Calculator },
        { id: 'maps-search', label: 'Maps & Search', icon: MapPin },
      ],
    },
    {
      label: 'Intelligence',
      items: [
        { id: 'overview', label: 'Command Centre', icon: LayoutGrid },
        { id: 'briefing-audit', label: 'Briefing & Audit', icon: ClipboardCheck },
        { id: 'ai-lab', label: 'AI Research Lab', icon: FlaskConical },
        { id: 'outreach', label: 'Outreach Studio', icon: Compass },
      ],
    },
  ];
}

interface FluxMiniRailProps {
  groups: FluxRailGroup[];
  activeId: string;
  onSelect: (id: string) => void;
}

export const FluxMiniRail: React.FC<FluxMiniRailProps> = ({ groups, activeId, onSelect }) => {
  const flatItems = groups.flatMap((g) => g.items);

  return (
    <>
      {/* Mobile / tablet slim horizontal pill-free tab bar */}
      <nav
        aria-label="Flux workspace tools"
        className="flex gap-1.5 overflow-x-auto pb-1 xl:hidden"
      >
        {flatItems.map((item) => {
          const Icon = item.icon;
          const active = activeId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-[12px] font-medium transition-colors',
                active
                  ? 'border-[var(--k-cyan)]/40 bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
                  : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t3)] hover:text-[var(--k-t1)]',
              )}
            >
              <Icon size={13} className={active ? 'text-[var(--k-cyan)]' : undefined} />
              <span>{item.label}</span>
              {item.badge !== undefined ? (
                <span className="k-mono text-[10px] opacity-75">{item.badge}</span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Desktop grouped mini-rail */}
      <aside
        aria-label="Flux workspace navigation"
        className="hidden xl:block"
      >
        <div className="k-panel sticky top-4 space-y-4 p-3">
          {groups.map((group) => (
            <div key={group.label}>
              <div className="k-mono px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--k-t4)]">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelect(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={cx(
                        'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--k-cyan)]',
                        active
                          ? 'bg-[var(--k-cyan-soft)] font-semibold text-[var(--k-t1)]'
                          : 'font-medium text-[var(--k-t3)] hover:bg-[var(--k-inset)] hover:text-[var(--k-t1)]',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Icon size={14} className={cx('shrink-0', active ? 'text-[var(--k-cyan)]' : 'text-[var(--k-t4)]')} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge !== undefined ? (
                        <span className="k-mono shrink-0 text-[10px] text-[var(--k-t3)]">
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </aside>
    </>
  );
};
