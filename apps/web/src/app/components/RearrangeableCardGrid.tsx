import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, GripHorizontal, RotateCcw } from 'lucide-react';
import { cx } from '../format';

export interface RearrangeableItem {
  id: string;
  label: string;
}

export interface RearrangeableCardGridProps<T extends RearrangeableItem> {
  storageKey: string;
  items: T[];
  renderCard: (item: T, index: number) => React.ReactNode;
  gridClassName?: string;
  heading?: string;
  timeContext?: string;
}

function readStoredOrder(storageKey: string, defaultIds: string[]): string[] {
  if (typeof window === 'undefined') return defaultIds;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return defaultIds;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaultIds;
    const valid = parsed.filter((id): id is string => typeof id === 'string' && defaultIds.includes(id));
    const missing = defaultIds.filter((id) => !valid.includes(id));
    return [...valid, ...missing];
  } catch {
    return defaultIds;
  }
}

export function RearrangeableCardGrid<T extends RearrangeableItem>({
  storageKey,
  items,
  renderCard,
  gridClassName = 'grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4',
  heading,
  timeContext,
}: RearrangeableCardGridProps<T>) {
  const defaultIds = useMemo(() => items.map((item) => item.id), [items]);
  const [order, setOrder] = useState<string[]>(() => readStoredOrder(storageKey, defaultIds));
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    setOrder((prev) => {
      const valid = prev.filter((id) => defaultIds.includes(id));
      const missing = defaultIds.filter((id) => !valid.includes(id));
      const next = [...valid, ...missing];
      if (next.length === prev.length && next.every((v, i) => v === prev[i])) return prev;
      return next;
    });
  }, [defaultIds]);

  const persist = useCallback(
    (next: string[]) => {
      setOrder(next);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          /* ignore storage quota */
        }
      }
    },
    [storageKey],
  );

  const orderedItems = useMemo(() => {
    const map = new Map(items.map((item) => [item.id, item]));
    return order.map((id) => map.get(id)).filter((item): item is T => Boolean(item));
  }, [items, order]);

  const moveBy = useCallback(
    (index: number, delta: -1 | 1) => {
      const target = index + delta;
      if (target < 0 || target >= orderedItems.length) return;
      const next = orderedItems.map((i) => i.id);
      const currentId = next[index];
      const targetId = next[target];
      if (!currentId || !targetId) return;
      next[index] = targetId;
      next[target] = currentId;
      persist(next);
      setAnnouncement(`Moved ${orderedItems[index]?.label ?? 'card'} to position ${target + 1} of ${orderedItems.length}.`);
    },
    [orderedItems, persist],
  );

  const moveToId = useCallback(
    (sourceId: string, destinationId: string) => {
      if (sourceId === destinationId) return;
      const next = orderedItems.map((i) => i.id);
      const fromIdx = next.indexOf(sourceId);
      const toIdx = next.indexOf(destinationId);
      if (fromIdx === -1 || toIdx === -1) return;
      const [moved] = next.splice(fromIdx, 1);
      if (!moved) return;
      next.splice(toIdx, 0, moved);
      persist(next);
    },
    [orderedItems, persist],
  );

  const isCustomized =
    order.length === defaultIds.length && order.some((id, idx) => id !== defaultIds[idx]);

  const resetOrder = () => {
    persist(defaultIds);
  };

  return (
    <div className="space-y-2.5">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex flex-wrap items-center gap-2">
          {heading ? <span className="k-eyebrow">{heading}</span> : null}
          {timeContext ? (
            <span className="k-mono text-[10.5px] text-[var(--k-t3)]">{timeContext}</span>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1 k-mono text-[10px] text-[var(--k-t3)] sm:inline-flex">
            <GripHorizontal size={11} aria-hidden="true" /> Drag or focus arrows to reorder · saved locally
          </span>
          {isCustomized ? (
            <button
              type="button"
              onClick={resetOrder}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2 py-1 k-mono text-[10px] font-semibold text-[var(--k-t2)] transition-colors hover:border-[var(--k-cyan)]/40 hover:text-[var(--k-cyan)] focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]"
            >
              <RotateCcw size={10} /> Reset order
            </button>
          ) : null}
        </div>
      </div>

      <div className={gridClassName}>
        {orderedItems.map((item, index) => {
          const isDragging = draggedId === item.id;
          const isDragOver = dragOverId === item.id && draggedId !== item.id;
          return (
            <div
              key={item.id}
              draggable
              onDragStart={(e) => {
                setDraggedId(item.id);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', item.id);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverId !== item.id) setDragOverId(item.id);
              }}
              onDragLeave={() => {
                if (dragOverId === item.id) setDragOverId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const src = draggedId || e.dataTransfer.getData('text/plain');
                if (src) moveToId(src, item.id);
                setDraggedId(null);
                setDragOverId(null);
              }}
              onDragEnd={() => {
                setDraggedId(null);
                setDragOverId(null);
              }}
              className={cx(
                'group/reorder relative rounded-[20px] transition-[transform,opacity,background-color,border-color,color,box-shadow] cursor-grab active:cursor-grabbing',
                isDragging && 'opacity-55 scale-[0.98]',
                isDragOver && 'ring-2 ring-[var(--k-cyan)] ring-offset-2 ring-offset-transparent',
              )}
            >
              {renderCard(item, index)}
              <div
                className="
                  absolute right-2.5 top-2.5 z-20 flex items-center gap-0.5 rounded-lg border border-[var(--k-line)]
                  bg-[var(--k-panel-solid)]/92 px-1 py-0.5 shadow-sm backdrop-blur-sm
                  opacity-95 transition-opacity duration-150 sm:opacity-0 sm:group-hover/reorder:opacity-100 sm:group-focus-within/reorder:opacity-100
                "
              >
                <span className="k-mono px-1 text-[9.5px] text-[var(--k-t3)]" aria-hidden="true">
                  {index + 1}
                </span>
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    moveBy(index, -1);
                  }}
                  aria-label={`Move ${item.label} earlier`}
                  title={`Move ${item.label} earlier`}
                  className="flex h-7 w-7 items-center justify-center rounded text-[var(--k-t3)] transition-colors hover:bg-[var(--k-inset)] hover:text-[var(--k-t1)] disabled:opacity-30 sm:h-5 sm:w-5"
                >
                  <ArrowLeft size={10} />
                </button>
                <button
                  type="button"
                  disabled={index === orderedItems.length - 1}
                  onClick={(e) => {
                    e.stopPropagation();
                    moveBy(index, 1);
                  }}
                  aria-label={`Move ${item.label} later`}
                  title={`Move ${item.label} later`}
                  className="flex h-7 w-7 items-center justify-center rounded text-[var(--k-t3)] transition-colors hover:bg-[var(--k-inset)] hover:text-[var(--k-t1)] disabled:opacity-30 sm:h-5 sm:w-5"
                >
                  <ArrowRight size={10} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default RearrangeableCardGrid;
