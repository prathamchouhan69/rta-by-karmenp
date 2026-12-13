import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Layers, LayoutGrid } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { globalGovernor, type GovernorSnapshot } from '../../motion/governor';
import { cx } from '../format';

export interface CarouselItem {
  id: string;
  label: string;
}

export interface PerspectiveCarouselProps<T extends CarouselItem> {
  items: T[];
  renderCard: (item: T, isActive: boolean, index: number) => React.ReactNode;
  renderGrid?: () => React.ReactNode;
  onSelectActive?: (item: T) => void;
  eyebrow?: string;
  defaultMode?: 'carousel' | 'grid';
  height?: number;
  className?: string;
}

function signedCircularOffset(index: number, activeIndex: number, length: number): number {
  if (length <= 1) return 0;
  let diff = index - activeIndex;
  const half = length / 2;
  if (diff > half) diff -= length;
  if (diff < -half) diff += length;
  return diff;
}

export function PerspectiveCarousel<T extends CarouselItem>({
  items,
  renderCard,
  renderGrid,
  onSelectActive,
  eyebrow = 'Selectable deck',
  defaultMode = 'carousel',
  height = 352,
  className,
}: PerspectiveCarouselProps<T>) {
  const { reducedMotion } = useApp();
  const [still, setStill] = useState(() => globalGovernor.getSnapshot().tier === 'STILL');
  const [viewMode, setViewMode] = useState<'carousel' | 'grid'>(() =>
    reducedMotion ? 'grid' : defaultMode,
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    const sync = (snap: GovernorSnapshot) => setStill(snap.tier === 'STILL');
    return globalGovernor.subscribe(sync);
  }, []);

  useEffect(() => {
    if (activeIndex >= items.length && items.length > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, items.length]);

  const flatMotion = reducedMotion || still;
  const count = items.length;
  const activeItem = items[activeIndex];

  const step = useCallback(
    (delta: number) => {
      if (count <= 1) return;
      setActiveIndex((prev) => (prev + delta + count) % count);
    },
    [count],
  );

  if (count === 0) return null;

  return (
    <div className={cx('space-y-3', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="k-eyebrow">{eyebrow}</span>
          {activeItem ? (
            <span className="k-mono text-[11px] font-semibold text-[var(--k-cyan)]">
              {String(activeIndex + 1).padStart(2, '0')} / {String(count).padStart(2, '0')} · {activeItem.label}
            </span>
          ) : null}
        </div>

        <div
          role="group"
          aria-label="View layout switcher"
          className="inline-flex items-center rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-0.5"
        >
          <button
            type="button"
            aria-pressed={viewMode === 'carousel'}
            onClick={() => setViewMode('carousel')}
            className={cx(
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 k-mono text-[10.5px] font-semibold transition-colors',
              viewMode === 'carousel'
                ? 'bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]',
            )}
          >
            <Layers size={12} /> {flatMotion ? 'Deck' : '3D Deck'}
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'grid'}
            onClick={() => setViewMode('grid')}
            className={cx(
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 k-mono text-[10.5px] font-semibold transition-colors',
              viewMode === 'grid'
                ? 'bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]',
            )}
          >
            <LayoutGrid size={12} /> Grid
          </button>
        </div>
      </div>

      {viewMode === 'grid' ? (
        renderGrid ? (
          <>{renderGrid()}</>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item, idx) => (
              <div key={item.id}>{renderCard(item, idx === activeIndex, idx)}</div>
            ))}
          </div>
        )
      ) : (
        <div
          role="region"
          aria-roledescription="carousel"
          aria-label={eyebrow}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              step(-1);
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              step(1);
            } else if (e.key === 'Enter' && activeItem && onSelectActive) {
              e.preventDefault();
              onSelectActive(activeItem);
            }
          }}
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
            const delta = endX - touchStartX.current;
            touchStartX.current = null;
            if (Math.abs(delta) > 36) {
              step(delta < 0 ? 1 : -1);
            }
          }}
          className="k-panel relative overflow-hidden p-4 focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)] md:p-5"
        >
          <div
            className="relative mx-auto w-full max-w-[920px] select-none"
            style={{
              height,
              perspective: flatMotion ? undefined : '1150px',
              transformStyle: flatMotion ? undefined : 'preserve-3d',
            }}
          >
            {items.map((item, idx) => {
              const offset = signedCircularOffset(idx, activeIndex, count);
              const abs = Math.abs(offset);
              const isActive = offset === 0;
              const visible = flatMotion ? isActive : abs <= 2;

              if (!visible) return null;

              const translateX = offset * 175;
              const translateZ = -abs * 115;
              const rotateY = flatMotion ? 0 : Math.max(-18, Math.min(18, offset * -11));
              const scale = isActive ? 1 : Math.max(0.76, 1 - abs * 0.12);
              const opacity = isActive ? 1 : abs === 1 ? 0.72 : 0.38;

              return (
                <div
                  key={item.id}
                  aria-hidden={!isActive}
                  onClick={() => {
                    if (!isActive) setActiveIndex(idx);
                    else onSelectActive?.(item);
                  }}
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: '50%',
                    width: 'min(100%, 420px)',
                    zIndex: 20 - Math.round(abs),
                    opacity,
                    cursor: isActive ? 'pointer' : 'pointer',
                    transform: flatMotion
                      ? 'translate(-50%, -50%)'
                      : `translate3d(-50%, -50%, 0) translateX(${translateX}px) translateZ(${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                    transition: flatMotion
                      ? 'none'
                      : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease',
                  }}
                >
                  <div
                    className={cx(
                      'rounded-[22px] transition-shadow',
                      isActive
                        ? 'ring-2 ring-[var(--k-cyan)]/75 shadow-[0_18px_46px_rgba(34,211,238,0.14)]'
                        : 'pointer-events-none opacity-95',
                    )}
                  >
                    {renderCard(item, isActive, idx)}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--k-line)] pt-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label="Previous item"
                className="k-icon-btn !h-9 !w-9"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                aria-label="Next item"
                className="k-icon-btn !h-9 !w-9"
              >
                <ChevronRight size={16} />
              </button>
              {activeItem && onSelectActive ? (
                <button
                  type="button"
                  onClick={() => onSelectActive(activeItem)}
                  className="ml-1 rounded-xl border border-[var(--k-cyan)]/35 bg-[var(--k-cyan-soft)] px-3 py-1.5 k-mono text-[11px] font-semibold text-[var(--k-cyan)] hover:brightness-110"
                >
                  Open {activeItem.label}
                </button>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5" role="tablist" aria-label="Carousel pagination">
              {items.map((item, idx) => {
                const selected = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-label={`Select ${item.label}`}
                    onClick={() => setActiveIndex(idx)}
                    className={cx(
                      'h-2 rounded-full transition-all',
                      selected
                        ? 'w-6 bg-[var(--k-cyan)]'
                        : 'w-2 bg-[var(--k-line-strong)] hover:bg-[var(--k-t3)]',
                    )}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PerspectiveCarousel;