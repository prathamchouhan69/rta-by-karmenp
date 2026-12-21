import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Activity, ArrowUpRight, Radio, RefreshCw, Sparkles, WifiOff, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useWorkspace } from '../../app/workspace';
import { useRouter } from '../../app/router';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { KarmLogoParticle } from '../../app/components/KarmLogoParticle';
import { FluxMotionOrb, LifeScanMotionRadar } from './DynamicIslandMotion';

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

export const DynamicIsland: React.FC = () => {
  const {
    zohoScanState,
    lastZohoScanTime,
    triggerZohoLiveScan,
    isIslandExpanded,
    setIsIslandExpanded,
    reducedMotion,
    isForeground,
    isStandalone: ctxStandalone,
  } = useApp();
  const { asking, loading, refresh, source, askFlux } = useWorkspace();
  const { navigate } = useRouter();
  const { isOnline } = useNetworkStatus();

  const [quickPrompt, setQuickPrompt] = useState('');
  const [activePole, setActivePole] = useState(0);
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

  const isScanning = zohoScanState === 'scanning' || zohoScanState === 'syncing' || loading;
  const isFluxActive = asking;
  const isStandalone = ctxStandalone || isPwaRuntime;
  const animateMotion = isForeground && !reducedMotion;

  const fluxState: 'thinking' | 'syncing' | 'paused' | 'active' | 'idle' =
    !isOnline || !isForeground ? 'paused' : isFluxActive ? 'thinking' : loading ? 'syncing' : 'active';
  const fluxStateLabel =
    fluxState === 'thinking'
      ? 'Thinking'
      : fluxState === 'syncing'
        ? 'Syncing'
        : fluxState === 'paused'
          ? 'Paused'
          : 'Active';
  const fluxAccent =
    fluxState === 'paused'
      ? '#dda256'
      : fluxState === 'thinking'
        ? '#9d86f5'
        : '#38ccdc';

  const lifeScanState: 'scanning' | 'complete' | 'paused' | 'idle' =
    !isOnline || !isForeground
      ? 'paused'
      : isScanning
        ? 'scanning'
        : zohoScanState === 'completed'
          ? 'complete'
          : 'idle';
  const lifeScanLabel =
    lifeScanState === 'scanning'
      ? 'Scanning'
      : lifeScanState === 'complete'
        ? 'Complete'
        : lifeScanState === 'paused'
          ? 'Paused'
          : 'Idle';
  const lifeScanAccent =
    lifeScanState === 'paused'
      ? '#dda256'
      : lifeScanState === 'complete'
        ? '#38ccdc'
        : lifeScanState === 'scanning'
          ? '#9d86f5'
          : '#6ea8e5';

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
    if (!animateMotion || !isOnline) return;
    const interval = setInterval(() => {
      setActivePole((prev) => (prev + 1) % 3);
    }, isScanning ? 220 : 480);
    return () => clearInterval(interval);
  }, [animateMotion, isOnline, isScanning]);

  useEffect(() => {
    if (!isIslandExpanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsIslandExpanded(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isIslandExpanded, setIsIslandExpanded]);

  const handleFluxClick = () => {
    setIsIslandExpanded(false);
    navigate('flux');
  };

  const handleLifeScanClick = () => {
    void triggerZohoLiveScan();
    void refresh();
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

  const orbSize = isLandscapeCompact ? 20 : 24;

  const cockpitPortal =
    isIslandExpanded && typeof document !== 'undefined'
      ? createPortal(
          <>
            <button
              type="button"
              className="fixed inset-0 z-[115] bg-black/50 backdrop-blur-[2px]"
              onClick={() => setIsIslandExpanded(false)}
              aria-label="Close Dynamic Island Cockpit"
              tabIndex={-1}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Dynamic Island Cockpit"
              data-testid="dynamic-island-cockpit"
              className="k-fade k-island-popover fixed left-1/2 z-[120] w-[min(calc(100vw-max(1.5rem,env(safe-area-inset-left)+env(safe-area-inset-right))),440px)] -translate-x-1/2 rounded-3xl border border-[#9d86f5]/35 bg-[#090a0f]/96 p-4 text-[#eef3fc] shadow-[0_18px_50px_rgba(3,2,12,0.82)] backdrop-blur-2xl"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FluxMotionOrb active={animateMotion} intense={isFluxActive} offline={!isOnline} reducedMotion={reducedMotion} size={32} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-display text-[13px] font-bold tracking-tight">
                      <span className="truncate">ṚTA by KARM Cockpit</span>
                      <span className="shrink-0 rounded-full bg-[#6e4ce0]/28 px-1.5 py-0.5 font-numeric text-[10.5px] text-[#c7b8ff]">
                        {isStandalone ? 'PWA' : 'WEB'}
                      </span>
                    </div>
                    <div className="truncate font-numeric text-[10px] text-[#7e8ca6]">
                      {source === 'live' ? 'Zoho Live' : source === 'practice' ? 'Practice Mode' : 'Demo Workspace'} · Last scan: {lastZohoScanTime}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsIslandExpanded(false)}
                  className="shrink-0 rounded-xl border border-white/10 p-1.5 text-[#b8c4d9] hover:bg-white/10 hover:text-white"
                  aria-label="Collapse cockpit"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#171c2c]/50 p-3">
                <div className="flex items-center gap-3 min-w-0">
                  <KarmLogoParticle size={44} onInteraction={!reducedMotion} />
                  <div className="min-w-0 text-[11px]">
                    <div className="flex items-center gap-1.5 font-display font-semibold text-[#c7b8ff]">
                      <Sparkles size={12} className="shrink-0" /> Flux · {fluxStateLabel}
                    </div>
                    <div className="mt-0.5 font-interface text-[10px] text-[#7e8ca6]">
                      Ask ledger, sourcing, or document questions
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleFluxClick}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#9d86f5]/40 bg-[#6e4ce0]/24 px-2.5 py-1.5 font-interface text-[10.5px] font-semibold text-[#eef3fc] hover:bg-[#6e4ce0]/38"
                >
                  Open Flux <ArrowUpRight size={12} />
                </button>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#171c2c]/50 p-3">
                <div className="flex items-center gap-3 min-w-0">
                  <LifeScanMotionRadar active={animateMotion} intense={isScanning} offline={!isOnline} reducedMotion={reducedMotion} size={34} />
                  <div className="min-w-0 text-[11px]">
                    <div className="flex items-center gap-1.5 font-display font-semibold text-[#9fc3ff]">
                      {isOnline ? <Radio size={12} className="shrink-0" /> : <WifiOff size={12} className="shrink-0 text-amber-400" />}
                      Life Scanning · {lifeScanLabel}
                    </div>
                    <div className="mt-0.5 font-interface text-[10px] text-[#7e8ca6]">
                      {isOnline ? (isScanning ? 'Scanning Zoho Books & site feeds…' : lifeScanState === 'complete' ? 'Latest telemetry cycle complete' : '3-phase heartbeat nominal') : 'Offline cache active'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLifeScanClick}
                  disabled={isScanning}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#38ccdc]/40 bg-[#1f9bb0]/28 px-2.5 py-1.5 font-interface text-[10.5px] font-semibold text-[#eef3fc] hover:bg-[#1f9bb0]/42 disabled:opacity-50"
                >
                  <RefreshCw size={11} className={isScanning ? 'k-spin' : ''} /> Scan
                </button>
              </div>

              <form onSubmit={handleQuickSubmit} className="mt-3 flex items-center gap-2 rounded-2xl border border-white/15 bg-[#0c1018]/85 p-2">
                <Activity size={14} className="ml-1 shrink-0 text-[#38ccdc]" />
                <input
                  value={quickPrompt}
                  onChange={(e) => setQuickPrompt(e.target.value)}
                  placeholder="Ask Flux or run quick sourcing query..."
                  className="w-full min-w-0 bg-transparent font-interface text-[11.5px] text-[#eef3fc] outline-none placeholder:text-[#5f6d87]"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-xl bg-gradient-to-r from-[#1f9bb0] to-[#6e4ce0] px-3 py-1.5 font-interface text-[10.5px] font-bold text-[#eef3fc] hover:from-[#38ccdc] hover:to-[#9d86f5]"
                >
                  Ask
                </button>
              </form>
              <p className="mt-2.5 text-center font-numeric text-[10px] leading-snug text-[#5f6d87]">
                In-app indicators align to the safe-area top. Native Dynamic Island Live Activities require a custom native build.
              </p>
            </div>
          </>,
          document.body,
        )
      : null;

  return (
    <div
      data-testid="dynamic-island-hud"
      data-landscape={isLandscapeCompact ? 'compact' : 'standard'}
      data-runtime={isStandalone ? 'pwa' : 'web'}
      data-bg-paused={!isForeground ? 'true' : 'false'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="k-island-shell k-landscape-compact relative z-50 border-b border-[var(--k-line)]/70 bg-[var(--k-bg)]/95 backdrop-blur-2xl"
    >
      {/* 3-Column Non-Overlapping Dynamic Island & Safe-Area Grid:
          [FLUX Indicator LEFT] | [Dynamic Island Capsule CENTER] | [LIFE SCANNING Indicator RIGHT] */}
      <div className="mx-auto grid max-w-[1540px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:gap-4">
        {/* LEFT OF DYNAMIC ISLAND — FLUX INDICATOR (typography + color + motion) */}
        <div className="flex min-w-0 justify-end">
          <button
            type="button"
            role="status"
            aria-live="polite"
            aria-label={`Flux status: ${fluxStateLabel}`}
            onClick={handleFluxClick}
            data-testid="dynamic-island-flux-left"
            data-state={fluxState}
            title="Open Flux AI & Sourcing Intelligence"
            className="k-island-flank group inline-flex max-w-full items-center gap-1 rounded-full border border-[#9d86f5]/28 bg-[#121622]/92 px-2 py-1 text-left shadow-[0_4px_18px_rgba(3,5,12,0.52)] transition-all hover:border-[#9d86f5]/60 hover:bg-[#171c2c] active:scale-[0.98] sm:gap-2.5 sm:px-3"
          >
            <FluxMotionOrb
              active={animateMotion && (fluxState === 'thinking' || fluxState === 'syncing')}
              intense={fluxState === 'thinking' || fluxState === 'syncing'}
              offline={fluxState === 'paused'}
              reducedMotion={reducedMotion}
              size={orbSize}
            />
            <span className="min-w-0 leading-none">
              <span
                className="k-indicator-flux flex items-center gap-1"
                data-state={fluxState}
                style={{ color: fluxAccent }}
              >
                <span className="truncate">FLUX</span>
                <span
                  className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                  aria-hidden="true"
                  style={{
                    backgroundColor: fluxAccent,
                    boxShadow: reducedMotion ? 'none' : `0 0 8px ${fluxAccent}`,
                  }}
                />
              </span>
              {!isLandscapeCompact ? (
                <span className="mt-0.5 hidden truncate font-numeric text-[10px] uppercase tracking-[0.08em] text-[#b8c4d9]/85 sm:block">
                  {fluxStateLabel}
                </span>
              ) : null}
              <span
                className="k-indicator-signal-line mt-0.5 w-full sm:hidden"
                data-animated={animateMotion && (fluxState === 'thinking' || fluxState === 'syncing') ? 'true' : 'false'}
                style={{ backgroundColor: fluxAccent, opacity: 0.7 }}
                aria-hidden="true"
              />
            </span>
          </button>
        </div>

        {/* CENTER — DYNAMIC ISLAND CAPSULE (proportional to hardware Dynamic Island, clear of flanks) */}
        <button
          type="button"
          onClick={() => setIsIslandExpanded(!isIslandExpanded)}
          data-testid="dynamic-island-capsule"
          aria-expanded={isIslandExpanded}
          aria-label="Toggle Dynamic Island Cockpit"
          className="k-island-breathe k-island-capsule relative flex h-[32px] w-[92px] shrink-0 items-center justify-center gap-1 rounded-full border border-[#38ccdc]/24 bg-[#070a12] px-2 text-[#eef3fc] transition-all duration-300 hover:border-[#38ccdc]/55 sm:h-[34px] sm:w-[134px] sm:gap-1.5 sm:px-3"
        >
          <img src="/karm-symbol-white.png" alt="" className="h-3.5 w-3.5 shrink-0 object-contain sm:h-4 sm:w-4" />
          <span className="k-mono truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-[#eef3fc] sm:text-[10.5px] sm:tracking-[0.13em]">
            {!isOnline ? 'OFFLINE' : isScanning ? 'SYNCING' : isStandalone ? 'PWA LIVE' : 'ṚTA OS'}
          </span>
        </button>

        {/* RIGHT OF DYNAMIC ISLAND — LIFE SCANNING INDICATOR (typography + color + motion) */}
        <div className="flex min-w-0 justify-start">
          <button
            type="button"
            role="status"
            aria-live="polite"
            aria-label={`Life Scanning status: ${lifeScanLabel}`}
            onClick={handleLifeScanClick}
            data-testid="dynamic-island-lifescan-right"
            data-state={lifeScanState}
            title="Trigger Live Telemetry & Zoho Life Scan"
            className="k-island-flank group inline-flex max-w-full items-center gap-1 rounded-full border border-[#38ccdc]/28 bg-[#121622]/92 px-2 py-1 text-left shadow-[0_4px_18px_rgba(3,5,12,0.52)] transition-all hover:border-[#38ccdc]/60 hover:bg-[#171c2c] active:scale-[0.98] sm:gap-2.5 sm:px-3"
          >
            <span className="min-w-0 text-right leading-none">
              <span
                className="k-indicator-life flex items-center justify-end gap-1"
                data-state={lifeScanState}
                style={{ color: lifeScanAccent }}
              >
                <span className="inline-flex shrink-0 items-center gap-[1.5px] sm:gap-0.5" aria-hidden="true">
                  {[0, 1, 2].map((pole) => (
                    <span
                      key={pole}
                      className="h-1 w-1 rounded-full transition-colors duration-200"
                      style={{
                        backgroundColor:
                          lifeScanState === 'paused'
                            ? '#dda256'
                            : lifeScanState === 'complete'
                              ? '#38ccdc'
                              : lifeScanState === 'idle'
                                ? 'rgba(110,168,229,0.55)'
                                : activePole === pole
                                  ? '#9d86f5'
                                  : 'rgba(126,140,166,0.35)',
                      }}
                    />
                  ))}
                </span>
                <span className="whitespace-nowrap">LIFE SCAN</span>
              </span>
              {!isLandscapeCompact ? (
                <span className="mt-0.5 hidden truncate font-numeric text-[10px] uppercase tracking-[0.08em] text-[#b8c4d9]/85 sm:block">
                  {lifeScanLabel}
                </span>
              ) : null}
              <span
                className="k-indicator-signal-line mt-0.5 w-full sm:hidden"
                data-animated={animateMotion && lifeScanState === 'scanning' ? 'true' : 'false'}
                style={{ backgroundColor: lifeScanAccent, opacity: 0.7 }}
                aria-hidden="true"
              />
            </span>
            <LifeScanMotionRadar
              active={animateMotion && lifeScanState === 'scanning'}
              intense={lifeScanState === 'scanning'}
              offline={lifeScanState === 'paused'}
              reducedMotion={reducedMotion}
              size={orbSize}
            />
          </button>
        </div>
      </div>

      {cockpitPortal}
    </div>
  );
};

export default DynamicIsland;
