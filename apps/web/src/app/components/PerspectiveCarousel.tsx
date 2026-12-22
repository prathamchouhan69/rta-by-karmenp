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
  variant?: 'orbit' | 'perspective';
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

const control = 'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--k-line-strong)] bg-[var(--k-panel-solid)] px-3 text-sm font-semibold text-[var(--k-t2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-cyan)] hover:text-[var(--k-cyan)] disabled:cursor-default';

export function PerspectiveCarousel<T extends CarouselItem>({
  items,
  renderCard,
  renderGrid,
  onSelectActive,
  eyebrow = 'Selectable deck',
  defaultMode = 'carousel',
  variant = 'perspective',
  height = 352,
  className,
}: PerspectiveCarouselProps<T>) {
  const { reducedMotion } = useApp();
  const [still, setStill] = useState(() => globalGovernor.getSnapshot().tier === 'STILL');
  const [viewMode, setViewMode] = useState<'carousel' | 'grid'>(() =>
    reducedMotion ? 'grid' : defaultMode,
  );
  const [selectedId, setSelectedId] = useState(items[0]?.id);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);

  useEffect(() => {
    const sync = (snap: GovernorSnapshot) => setStill(snap.tier === 'STILL');
    return globalGovernor.subscribe(sync);
  }, []);

  const flatMotion = reducedMotion || still;
  const orbit = variant === 'orbit';
  const count = items.length;
  const activeIndex = Math.max(0, items.findIndex((item) => item.id === selectedId));
  const activeItem = items[activeIndex];

  const step = useCallback(
    (delta: number) => {
      if (count <= 1) return;
      setSelectedId((prev) => {
        const current = Math.max(0, items.findIndex((item) => item.id === prev));
        return items[(current + delta + count) % count]?.id;
      });
    },
    [count, items],
  );

  if (count === 0) return null;

  return (
    <div className={cx('space-y-3', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="k-eyebrow">{eyebrow}</span>
          {activeItem ? (
            <span className="k-mono text-sm font-semibold text-[var(--k-brass)]">
              {String(activeIndex + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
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
              control, 'border-transparent bg-transparent',
              viewMode === 'carousel'
                ? 'bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]',
            )}
          >
            <Layers size={14} aria-hidden="true" /> {flatMotion ? 'Deck' : orbit ? 'Orbit' : '3D Deck'}
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'grid'}
            onClick={() => setViewMode('grid')}
            className={cx(
              control, 'border-transparent bg-transparent',
              viewMode === 'grid'
                ? 'bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]',
            )}
          >
            <LayoutGrid size={14} aria-hidden="true" /> Grid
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
            if (e.target !== e.currentTarget || e.altKey || e.ctrlKey || e.metaKey) return;
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              step(-1);
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              step(1);
            } else if (e.key === 'Home' || e.key === 'End') {
              e.preventDefault();
              setSelectedId(items[e.key === 'Home' ? 0 : count - 1]?.id);
            } else if (e.key === 'Enter' && activeItem && onSelectActive) {
              e.preventDefault();
              onSelectActive(activeItem);
            }
          }}
          onTouchStart={(e) => {
            swiped.current = false;
            const touch = e.touches.length === 1 ? e.touches[0] : undefined;
            touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
          }}
          onTouchEnd={(e) => {
            const start = touchStart.current;
            touchStart.current = null;
            const end = e.changedTouches[0];
            if (!start || !end) return;
            const delta = end.clientX - start.x;
            if (Math.abs(delta) > 44 && Math.abs(delta) > Math.abs(end.clientY - start.y) * 1.5) {
              swiped.current = true;
              step(delta < 0 ? 1 : -1);
            }
          }}
          onTouchCancel={() => { touchStart.current = null; }}
          onClickCapture={(e) => {
            if (swiped.current && e.detail > 0 && e.nativeEvent instanceof MouseEvent &&
                (e.nativeEvent as PointerEvent).pointerType === 'touch') {
              e.preventDefault();
              e.stopPropagation();
            }
            swiped.current = false;
          }}
          data-testid={orbit ? 'pattern-orbit' : 'project-perspective'}
          className="relative isolate min-w-0 overflow-hidden rounded-2xl border border-[var(--k-line-strong)] bg-[var(--k-depth-stage)] p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-cyan)] sm:p-5"
        >
          <div className="relative mx-auto grid w-full max-w-[900px] place-items-center [container-type:inline-size] sm:min-h-[var(--deck-height)]"
            style={{ '--deck-height': `${height}px`, perspective: flatMotion ? undefined : '1080px' } as React.CSSProperties}>
            {!flatMotion && (
              <div aria-hidden="true" className={cx(
                'pointer-events-none absolute hidden border border-[var(--k-depth-line)] sm:block',
                orbit
                  ? 'inset-x-[5%] inset-y-[12%] rounded-[50%] shadow-[0_0_0_12px_var(--k-depth-halo),0_0_0_25px_var(--k-depth-halo)]'
                  : 'inset-x-[6%] bottom-5 h-20 rounded-[50%] [transform:rotateX(50deg)]',
              )} />
            )}
            {!flatMotion && items.map((item, idx) => {
              const offset = signedCircularOffset(idx, activeIndex, count);
              const distance = Math.abs(offset);
              if (!distance || distance > 2) return null;
              const theta = offset * 0.74;
              const x = orbit ? Math.sin(theta) * 42 : offset * 20;
              const y = orbit ? (Math.cos(theta) - 1) * 90 : distance * 20;
              const rotation = orbit ? offset * 7 : offset * -22;
              return (
                <div key={item.id} aria-hidden="true"
                  className="pointer-events-none absolute hidden w-[34%] max-w-[240px] rounded-2xl border border-[var(--k-depth-line)] bg-[var(--k-raised)] p-4 shadow-[var(--k-shadow-soft)] transition-transform duration-300 motion-reduce:transition-none lg:block"
                  style={{
                    left: '50%', top: '50%', zIndex: 3 - distance,
                    transform: `translate(-50%, -50%) translate3d(${x}cqw, ${y}px, ${-distance * 89}px) rotateY(${rotation}deg)`,
                  }}>
                  <span className="k-num text-sm text-[var(--k-brass)]">{String(idx + 1).padStart(2, '0')}</span>
                  <span className="mt-3 block text-balance break-words text-sm font-semibold text-[var(--k-t2)]">{item.label}</span>
                </div>
              );
            })}
            {activeItem && (
              <div className="relative z-10 my-2 w-full max-w-[28rem] min-w-0 rounded-2xl bg-[var(--k-panel-solid)] ring-1 ring-[var(--k-depth-highlight)] shadow-[var(--k-shadow)]"
                role="group" aria-roledescription="slide" aria-label={`${activeIndex + 1} of ${count}: ${activeItem.label}`}>
                {renderCard(activeItem, true, activeIndex)}
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-col items-center gap-3 border-t border-[var(--k-line-strong)] pt-4">
            <div className="min-w-0 text-center" aria-live="polite" aria-atomic="true">
              <p className="k-title break-words text-base">{activeItem?.label}</p>
              <p className="k-mono mt-1 text-sm text-[var(--k-t3)]">{activeIndex + 1} of {count}</p>
            </div>

            <div className="flex w-full flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label="Previous item"
                className={control}
                disabled={count < 2}
              >
                <ChevronLeft size={15} />
              </button>

              <select aria-label={`${eyebrow}: jump to item`} value={activeItem?.id}
                onChange={(e) => setSelectedId(e.target.value)}
                className={cx(control, 'max-w-full sm:max-w-[18rem]')}>
                {items.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>

              <button
                type="button"
                onClick={() => step(1)}
                aria-label="Next item"
                className={control}
                disabled={count < 2}
              >
                <ChevronRight size={15} />
              </button>

              {activeItem && onSelectActive ? (
                <button
                  type="button"
                  onClick={() => onSelectActive(activeItem)}
                  className={cx(control, 'max-w-full break-words text-center text-[var(--k-cyan)]')}
                >
                  <span className="sr-only">{activeItem.label}: </span>{orbit ? 'Open pattern' : 'Open project'}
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
