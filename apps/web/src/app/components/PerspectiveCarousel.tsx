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

              const translateX = offset * 188;
              const translateY = Math.pow(abs, 1.35) * 14;
              const translateZ = -abs * 125;
              const rotateY = flatMotion ? 0 : Math.max(-24, Math.min(24, offset * -14));
              const scale = isActive ? 1 : Math.max(0.72, 1 - abs * 0.14);
              const opacity = isActive ? 1 : abs === 1 ? 0.44 : 0.2;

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
                    cursor: 'pointer',
                    filter: !isActive && !flatMotion ? 'blur(0.5px)' : undefined,
                    transform: flatMotion
                      ? 'translate(-50%, -50%)'
                      : `translate3d(-50%, -50%, 0) translateX(${translateX}px) translateY(${translateY}px) translateZ(${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                    transition: flatMotion
                      ? 'none'
                      : 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease',
                  }}
                >
                  <div
                    className={cx(
                      'overflow-hidden rounded-[22px] transition-shadow',
                      isActive
                        ? 'ring-2 ring-[var(--k-cyan)]/75 shadow-[0_24px_60px_rgba(0,0,0,0.65)]'
                        : 'pointer-events-none shadow-[0_12px_30px_rgba(0,0,0,0.45)]',
                    )}
                    style={{
                      background: 'var(--k-panel-solid)',
                    }}
                  >
                    {renderCard(item, isActive, idx)}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Centered index readout + capsule pagination matching Videos 08 & 14 */}
          <div className="mt-2 flex flex-col items-center gap-3 border-t border-[var(--k-line)] pt-4">
            <div className="text-center leading-none" aria-live="polite" aria-atomic="true">
              <div className="k-number-hero text-[30px] text-[var(--k-t1)]">
                {String(activeIndex + 1).padStart(2, '0')}
              </div>
              <div className="mt-1 k-mono text-[10.5px] tracking-[0.12em] text-[var(--k-t3)]">
                of {String(count).padStart(2, '0')}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label="Previous item"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] transition-colors hover:border-[var(--k-cyan)]/45 hover:text-[var(--k-t1)] focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]"
              >
                <ChevronLeft size={15} />
              </button>

              <div className="flex items-center gap-1.5 px-1" role="tablist" aria-label="Carousel pagination">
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
                        'h-2.5 rounded-full transition-[transform,opacity,background-color,border-color,color,box-shadow]',
                        selected
                          ? 'w-7 bg-[var(--k-cyan)] shadow-[0_0_10px_rgba(56,204,220,0.45)]'
                          : 'w-2.5 bg-[var(--k-line-strong)] hover:bg-[var(--k-t3)]',
                      )}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => step(1)}
                aria-label="Next item"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] transition-colors hover:border-[var(--k-cyan)]/45 hover:text-[var(--k-t1)] focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]"
              >
                <ChevronRight size={15} />
              </button>

              {activeItem && onSelectActive ? (
                <button
                  type="button"
                  onClick={() => onSelectActive(activeItem)}
                  className="ml-1 rounded-full border border-[var(--k-cyan)]/35 bg-[var(--k-cyan-soft)] px-3.5 py-1.5 k-mono text-[10.5px] font-semibold text-[var(--k-cyan)] transition-[transform,opacity,background-color,border-color,color,box-shadow] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]"
                >
                  Open {activeItem.label}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PerspectiveCarousel;