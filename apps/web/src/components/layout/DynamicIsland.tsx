import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Activity, ArrowUpRight, Sparkles, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useWorkspace } from '../../app/workspace';
import { useRouter } from '../../app/router';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { KarmLogoParticle } from '../../app/components/KarmLogoParticle';
import { useAnimatedMount, useDialogA11y } from '../../app/hooks/useDialogA11y';
import { FluxMotionOrb } from './DynamicIslandMotion';

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

/**
 * In-app Flux capsule & cockpit toggle.
 * Intentionally NOT a connection/live-status indicator — the single app-wide
 * LiveStatus indicator lives exclusively in the shared header (SyncStatusBadge).
 */
export const DynamicIsland: React.FC<{ inline?: boolean }> = ({ inline = false }) => {
  const {
    isIslandExpanded,
    setIsIslandExpanded,
    reducedMotion,
    isForeground,
    isStandalone: ctxStandalone,
    themeMode,
  } = useApp();
  const { asking, loading, source, askFlux } = useWorkspace();
  const { navigate } = useRouter();
  const { isOnline } = useNetworkStatus();

  const [quickPrompt, setQuickPrompt] = useState('');
  const [ladderBadge, setLadderBadge] = useState<{ level: number; shortLabel: string }>({
    level: 0,
    shortLabel: 'L0 Normal',
  });
  const [scanSummary, setScanSummary] = useState<{
    lastEventId: number;
    enabledAgents: number;
    totalAgents: number;
    killSwitchActive: boolean;
  } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const [isLandscapeCompact, setIsLandscapeCompact] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth > window.innerHeight && window.innerHeight <= 520;
  });
  const [isPwaRuntime, setIsPwaRuntime] = useState(() => {
    if (typeof window === 'undefined') return ctxStandalone;
    const mqlStandalone = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
    const mqlWco = window.matchMedia?.('(display-mode: window-controls-overlay)').matches ?? false;
    const navStandalone = Boolean((window.navigator as NavigatorWithStandalone).standalone);
    return ctxStandalone || mqlStandalone || mqlWco || navStandalone;
  });

  const isLightTheme = themeMode === 'studio' || themeMode === 'day';
  const isFluxActive = asking;
  const isStandalone = ctxStandalone || isPwaRuntime;
  const animateMotion = isForeground && !reducedMotion;

  const { mounted: cockpitMounted, closing: cockpitClosing } = useAnimatedMount(isIslandExpanded, 180);
  const cockpitRef = useDialogA11y<HTMLDivElement>(isIslandExpanded, () => setIsIslandExpanded(false), {
    lockScroll: true,
  });

  const fluxState: 'thinking' | 'working' | 'paused' | 'ready' =
    !isOnline || !isForeground ? 'paused' : isFluxActive ? 'thinking' : loading ? 'working' : 'ready';
  const fluxStateLabel =
    fluxState === 'thinking'
      ? 'Thinking'
      : fluxState === 'working'
        ? 'Busy'
        : fluxState === 'paused'
          ? 'Paused'
          : 'Ready';
  const fluxAccent =
    fluxState === 'paused'
      ? 'var(--k-amber)'
      : fluxState === 'thinking'
        ? 'var(--k-violet)'
        : 'var(--k-cyan)';

  const isFluxLooping = animateMotion && (fluxState === 'thinking' || fluxState === 'working');

  useEffect(() => {
    const syncViewportAndMode = () => {
      setIsLandscapeCompact(window.innerWidth > window.innerHeight && window.innerHeight <= 520);
      const mqlStandalone = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
      const mqlWco = window.matchMedia?.('(display-mode: window-controls-overlay)').matches ?? false;
      const navStandalone = Boolean((window.navigator as NavigatorWithStandalone).standalone);
      setIsPwaRuntime(mqlStandalone || mqlWco || navStandalone);
    };
    syncViewportAndMode();
    window.addEventListener('resize', syncViewportAndMode);
    window.addEventListener('orientationchange', syncViewportAndMode);
    return () => {
      window.removeEventListener('resize', syncViewportAndMode);
      window.removeEventListener('orientationchange', syncViewportAndMode);
    };
  }, []);

  useEffect(() => {
    const syncLadder = async () => {
      try {
        const res = await fetch('/v1/reliability/ladder');
        if (res.ok) {
          const data = (await res.json()) as { level?: number; meta?: { shortLabel?: string } };
          if (typeof data.level === 'number' && data.meta?.shortLabel) {
            setLadderBadge({ level: data.level, shortLabel: data.meta.shortLabel });
          }
        }
      } catch {
        // ignore network errors cleanly
      }
    };
    void syncLadder();
    const onChanged = () => void syncLadder();
    window.addEventListener('rta:ladder-changed', onChanged);
    return () => window.removeEventListener('rta:ladder-changed', onChanged);
  }, []);

  const loadScanSummary = useCallback(async () => {
    try {
      const [evRes, agRes] = await Promise.all([
        fetch('/v1/events/status').then((r) => (r.ok ? r.json() : null)),
        fetch('/v1/agents').then((r) => (r.ok ? r.json() : null)),
      ]);
      setScanSummary({
        lastEventId: Number(evRes?.lastEventId ?? 0),
        enabledAgents: Number(agRes?.enabledCount ?? 0),
        totalAgents: Number(agRes?.totalCount ?? 12),
        killSwitchActive: Boolean(agRes?.killSwitchActive),
      });
    } catch {
      // keep previous summary silently
    }
  }, []);

  useEffect(() => {
    if (isIslandExpanded) void loadScanSummary();
  }, [isIslandExpanded, loadScanSummary]);

  const cancelLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleLongPressStart = () => {
    cancelLongPress();
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      setIsIslandExpanded(true);
    }, 450);
  };

  const handleFluxClick = () => {
    setIsIslandExpanded(false);
    navigate('flux');
  };

  const handleQuickSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const q = quickPrompt.trim();
    if (!q) return;
    setQuickPrompt('');
    setIsIslandExpanded(false);
    navigate('flux');
    void askFlux(q);
  };

  const orbSize = inline ? 22 : isLandscapeCompact ? 20 : 24;

  const cockpitPortal =
    cockpitMounted && typeof document !== 'undefined'
      ? createPortal(
          <>
            <button
              type="button"
              className={`fixed inset-0 z-[115] bg-black/45 backdrop-blur-[2px] ${
                cockpitClosing ? 'k-backdrop-out' : 'k-backdrop-in'
              }`}
              onClick={() => setIsIslandExpanded(false)}
              aria-label="Close Flux Cockpit"
              tabIndex={-1}
            />
            <div
              ref={cockpitRef}
              role="dialog"
              aria-modal="true"
              aria-label="Flux Cockpit"
              data-testid="dynamic-island-cockpit"
              className={`k-island-popover fixed left-1/2 top-[68px] z-[120] w-[min(calc(100vw-max(1.5rem,env(safe-area-inset-left)+env(safe-area-inset-right))),440px)] -translate-x-1/2 rounded-3xl border border-[var(--k-line-strong)] bg-[var(--k-panel-solid)] p-4 text-[var(--k-t1)] shadow-[var(--k-shadow)] ${
                cockpitClosing ? 'k-popover-out' : 'k-popover-in'
              }`}
            >
              <div className="flex items-center justify-between border-b border-[var(--k-line)] pb-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <FluxMotionOrb
                    active={isFluxLooping}
                    intense={isFluxActive}
                    offline={!isOnline}
                    reducedMotion={reducedMotion}
                    lightTheme={isLightTheme}
                    size={32}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-display text-[13px] font-bold tracking-tight">
                      <span className="truncate">ṚTA by KARM Cockpit</span>
                      <span className="shrink-0 rounded-full bg-[var(--k-violet-soft)] px-1.5 py-0.5 font-numeric text-[10.5px] text-[var(--k-violet)]">
                        {isStandalone ? 'PWA' : 'WEB'}
                      </span>
                    </div>
                    <div className="truncate font-numeric text-[10px] text-[var(--k-t3)]">
                      {source === 'live' ? 'Zoho workspace' : source === 'practice' ? 'Practice ledger' : 'Demo workspace'} · {ladderBadge.shortLabel}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsIslandExpanded(false)}
                  className="shrink-0 rounded-xl border border-[var(--k-line)] p-1.5 text-[var(--k-t2)] transition-colors hover:bg-[var(--k-raised)] hover:text-[var(--k-t1)] focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]"
                  aria-label="Collapse cockpit"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <KarmLogoParticle size={44} onInteraction={!reducedMotion} />
                  <div className="min-w-0 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5 font-display font-semibold text-[var(--k-violet)]">
                      <Sparkles size={12} className="shrink-0" /> Flux · {fluxStateLabel}
                    </div>
                    <div className="mt-0.5 font-interface text-[10px] text-[var(--k-t3)]">
                      Briefings, missions, approvals &amp; document Q&amp;A
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleFluxClick}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[var(--k-violet)]/35 bg-[var(--k-violet-soft)] px-2.5 py-1.5 font-interface text-[10.5px] font-semibold text-[var(--k-t1)] transition-colors hover:bg-[var(--k-raised)] focus-visible:outline-2 focus-visible:outline-[var(--k-violet)]"
                >
                  Open Flux <ArrowUpRight size={12} />
                </button>
              </div>

              <div className="mt-2.5 rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="k-eyebrow !text-[9.5px]">What Flux is scanning now</span>
                  <span className="k-mono text-[10px] font-semibold text-[var(--k-cyan)]">
                    {scanSummary ? `#${scanSummary.lastEventId} · ${ladderBadge.shortLabel}` : ladderBadge.shortLabel}
                  </span>
                </div>
                <div className="mt-1.5 text-[11.5px] text-[var(--k-t2)]">
                  {loading || asking
                    ? 'Actively refreshing ledger & workspace signals.'
                    : !isOnline
                      ? 'Paused offline — monitoring resumes on reconnect.'
                      : scanSummary?.killSwitchActive
                        ? 'A1–A12 agents paused by global kill switch.'
                        : `${source === 'live' ? 'Zoho Books live' : source === 'practice' ? 'Practice ledger' : 'Demo workspace'} · ${scanSummary?.enabledAgents ?? 0}/${scanSummary?.totalAgents ?? 12} A1–A12 agents active.`}
                </div>
                <div className="mt-1 font-numeric text-[10px] text-[var(--k-t3)]">
                  Hardware iPhone 16 Pro Dynamic Island requires the native Xcode build in apps/mobile/ios-live-activity.
                </div>
              </div>

              <form onSubmit={handleQuickSubmit} className="mt-3 flex items-center gap-2 rounded-2xl border border-[var(--k-line-strong)] bg-[var(--k-inset)] p-2">
                <Activity size={14} className="ml-1 shrink-0 text-[var(--k-cyan)]" />
                <input
                  value={quickPrompt}
                  onChange={(e) => setQuickPrompt(e.target.value)}
                  placeholder="Ask Flux or run quick sourcing query..."
                  className="w-full min-w-0 bg-transparent font-interface text-[11.5px] text-[var(--k-t1)] outline-none placeholder:text-[var(--k-t4)]"
                />
                <button
                  type="submit"
                  className="k-btn-primary shrink-0 rounded-xl px-3 py-1.5 font-interface text-[10.5px] font-bold"
                >
                  Ask
                </button>
              </form>
              <p className="mt-2.5 text-center font-numeric text-[10px] leading-snug text-[var(--k-t3)]">
                Connection status &amp; data freshness live in the single LiveStatus pill in the header.
              </p>
            </div>
          </>,
          document.body,
        )
      : null;

  if (inline) {
    return (
      <>
        <button
          type="button"
          onClick={() => setIsIslandExpanded(!isIslandExpanded)}
          onPointerDown={handleLongPressStart}
          onPointerUp={cancelLongPress}
          onPointerLeave={cancelLongPress}
          onPointerCancel={cancelLongPress}
          onContextMenu={(e) => {
            e.preventDefault();
            setIsIslandExpanded(true);
          }}
          data-testid="flux-capsule-pill"
          data-state={fluxState}
          aria-expanded={isIslandExpanded}
          aria-label={`Flux assistant (${fluxStateLabel}) — tap or long-press to see what Flux is scanning`}
          title={`Flux · ${fluxStateLabel} (tap or hold to inspect live scan)`}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--k-violet)]/35 bg-[var(--k-violet-soft)]/55 px-2 text-left shadow-[var(--k-shadow-soft)] backdrop-blur-xl transition-[border-color,background-color,transform] duration-200 hover:-translate-y-px hover:border-[var(--k-violet)]/60 hover:bg-[var(--k-violet-soft)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--k-violet)] active:scale-[0.98] sm:px-2.5"
        >
          <FluxMotionOrb
            active={isFluxLooping}
            intense={isFluxLooping}
            offline={fluxState === 'paused'}
            reducedMotion={reducedMotion}
            lightTheme={isLightTheme}
            size={orbSize}
          />
          <span className="k-mono hidden text-[10.5px] font-bold uppercase tracking-[0.1em] sm:inline" style={{ color: fluxAccent }}>
            Flux
          </span>
        </button>
        {cockpitPortal}
      </>
    );
  }

  return (
    <div
      data-testid="dynamic-island-hud"
      data-landscape={isLandscapeCompact ? 'compact' : 'standard'}
      data-runtime={isStandalone ? 'pwa' : 'web'}
      data-bg-paused={!isForeground ? 'true' : 'false'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="k-island-shell k-landscape-compact relative z-50 border-b border-[var(--k-line)]/70 bg-[var(--k-bg)]/95"
    >
      <div className="mx-auto flex max-w-[1540px] items-center justify-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={handleFluxClick}
          data-testid="flux-capsule-pill"
          data-state={fluxState}
          aria-label={`Open Flux assistant (${fluxStateLabel})`}
          title="Open Flux AI & Mission Capsule"
          className="k-island-flank group inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--k-violet)]/28 bg-[var(--k-panel-solid)] px-2.5 py-1 text-left shadow-[var(--k-shadow-soft)] transition-[border-color,background-color,transform] duration-200 hover:border-[var(--k-violet)]/55 hover:bg-[var(--k-raised)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-violet)] active:scale-[0.98] sm:gap-2 sm:px-3"
        >
          <FluxMotionOrb
            active={isFluxLooping}
            intense={isFluxLooping}
            offline={fluxState === 'paused'}
            reducedMotion={reducedMotion}
            lightTheme={isLightTheme}
            size={orbSize}
          />
          <span className="min-w-0 leading-none">
            <span className="k-indicator-flux flex items-center gap-1" style={{ color: fluxAccent }}>
              <span className="truncate">FLUX</span>
            </span>
            {!isLandscapeCompact ? (
              <span className="mt-0.5 hidden truncate font-numeric text-[10px] uppercase tracking-[0.08em] text-[var(--k-t2)] sm:block">
                {fluxStateLabel}
              </span>
            ) : null}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setIsIslandExpanded(!isIslandExpanded)}
          data-testid="dynamic-island-capsule"
          aria-expanded={isIslandExpanded}
          aria-label="Toggle Flux Cockpit"
          className={`k-island-capsule relative flex h-[32px] w-[108px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[var(--k-line-strong)] bg-[var(--k-panel-solid)] px-2.5 text-[var(--k-t1)] shadow-[var(--k-shadow-soft)] transition-[border-color,background-color,transform] duration-200 hover:border-[var(--k-cyan)]/55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-cyan)] sm:h-[34px] sm:w-[138px] sm:px-3 ${
            isFluxActive ? 'k-island-breathe' : ''
          }`}
        >
          <img
            src="/karm-symbol-white.png"
            alt=""
            className={`h-3.5 w-3.5 shrink-0 object-contain sm:h-4 sm:w-4 ${isLightTheme ? 'invert opacity-85' : ''}`}
          />
          <span className="k-mono truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--k-t1)] sm:text-[10.5px] sm:tracking-[0.13em]">
            {isStandalone ? 'ṚTA PWA' : 'ṚTA OS'}
          </span>
        </button>
      </div>

      {cockpitPortal}
    </div>
  );
};

export default DynamicIsland;
