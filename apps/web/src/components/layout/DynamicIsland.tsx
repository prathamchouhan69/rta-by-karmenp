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
              className="k-fade k-island-popover fixed left-1/2 z-[120] w-[min(calc(100vw-max(1.5rem,env(safe-area-inset-left)+env(safe-area-inset-right))),440px)] -translate-x-1/2 rounded-3xl border border-cyan-400/35 bg-[#060911]/95 p-4 text-white shadow-[0_18px_50px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FluxMotionOrb active={animateMotion} intense={isFluxActive} offline={!isOnline} reducedMotion={reducedMotion} size={32} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-display text-[13px] font-bold tracking-tight">
                      <span className="truncate">ṚTA Dynamic Cockpit</span>
                      <span className="shrink-0 rounded-full bg-cyan-500/20 px-1.5 py-0.5 font-numeric text-[10.5px] text-cyan-300">
                        {isStandalone ? 'PWA' : 'WEB'}
                      </span>
                    </div>
                    <div className="truncate font-numeric text-[10px] text-slate-400">
                      {source === 'live' ? 'Zoho Live' : source === 'practice' ? 'Practice Mode' : 'Demo Workspace'} · Last scan: {lastZohoScanTime}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsIslandExpanded(false)}
                  className="shrink-0 rounded-xl border border-white/10 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                  aria-label="Collapse cockpit"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                <div className="flex items-center gap-3 min-w-0">
                  <KarmLogoParticle size={44} onInteraction={!reducedMotion} />
                  <div className="min-w-0 text-[11px]">
                    <div className="flex items-center gap-1.5 font-display font-semibold text-cyan-200">
                      <Sparkles size={12} className="shrink-0" /> Flux Neural Layer
                    </div>
                    <div className="mt-0.5 font-interface text-[10px] text-slate-400">
                      Ask ledger, sourcing, or document questions
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleFluxClick}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1.5 font-interface text-[10.5px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
                >
                  Open Flux <ArrowUpRight size={12} />
                </button>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                <div className="flex items-center gap-3 min-w-0">
                  <LifeScanMotionRadar active={animateMotion} intense={isScanning} offline={!isOnline} reducedMotion={reducedMotion} size={34} />
                  <div className="min-w-0 text-[11px]">
                    <div className="flex items-center gap-1.5 font-display font-semibold text-teal-200">
                      {isOnline ? <Radio size={12} className="shrink-0" /> : <WifiOff size={12} className="shrink-0 text-amber-400" />}
                      Life Scanning Telemetry
                    </div>
                    <div className="mt-0.5 font-interface text-[10px] text-slate-400">
                      {isOnline ? (isScanning ? 'Scanning Zoho Books & site feeds…' : '3-phase heartbeat nominal') : 'Offline cache active'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLifeScanClick}
                  disabled={isScanning}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-teal-400/40 bg-teal-500/15 px-2.5 py-1.5 font-interface text-[10.5px] font-semibold text-teal-200 hover:bg-teal-500/25 disabled:opacity-50"
                >
                  <RefreshCw size={11} className={isScanning ? 'k-spin' : ''} /> Scan
                </button>
              </div>

              <form onSubmit={handleQuickSubmit} className="mt-3 flex items-center gap-2 rounded-2xl border border-white/15 bg-black/50 p-2">
                <Activity size={14} className="ml-1 shrink-0 text-cyan-300" />
                <input
                  value={quickPrompt}
                  onChange={(e) => setQuickPrompt(e.target.value)}
                  placeholder="Ask Flux or run quick sourcing query..."
                  className="w-full min-w-0 bg-transparent font-interface text-[11.5px] text-white outline-none placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-xl bg-cyan-400 px-3 py-1.5 font-interface text-[10.5px] font-bold text-slate-950 hover:bg-cyan-300"
                >
                  Ask
                </button>
              </form>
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
      className="k-island-shell k-landscape-compact relative z-50 border-b border-[var(--k-line)]/60 bg-[var(--k-bg)]/95 backdrop-blur-2xl"
    >
      {/* 3-Column Non-Overlapping Dynamic Island & Side-Notch Safe Grid:
          [FLUX Indicator LEFT] | [Dynamic Island Capsule CENTER] | [LIFE SCANNING Indicator RIGHT] */}
      <div className="mx-auto grid max-w-[1540px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:gap-4">
        {/* LEFT OF DYNAMIC ISLAND — FLUX INDICATOR */}
        <div className="flex min-w-0 justify-end">
          <button
            type="button"
            onClick={handleFluxClick}
            data-testid="dynamic-island-flux-left"
            title="Open Flux AI & Sourcing Intelligence"
            className="k-island-flank group inline-flex max-w-full items-center gap-1 rounded-full border border-cyan-400/25 bg-[#0a0f18]/90 px-2 py-1 text-left shadow-[0_4px_18px_rgba(0,0,0,0.45)] transition-all hover:border-cyan-400/60 hover:bg-[#0e1624] active:scale-[0.98] sm:gap-2.5 sm:px-3"
          >
            <FluxMotionOrb
              active={animateMotion && (isFluxActive || isScanning)}
              intense={isFluxActive || isScanning}
              offline={!isOnline}
              reducedMotion={reducedMotion}
              size={orbSize}
            />
            <span className="min-w-0 leading-none">
              <span className="flex items-center gap-1 font-display text-[10.5px] font-extrabold tracking-[0.06em] text-cyan-300 sm:text-[10.5px] sm:tracking-[0.11em]">
                <span className="truncate">FLUX</span>
                <span
                  className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor: !isOnline ? '#fbbf24' : isFluxActive ? '#a78bfa' : '#22d3ee',
                    boxShadow: !isOnline ? '0 0 8px #fbbf24' : '0 0 8px #22d3ee',
                  }}
                />
              </span>
              {!isLandscapeCompact ? (
                <span className="mt-0.5 hidden truncate font-numeric text-[10px] uppercase tracking-[0.08em] text-slate-300/80 sm:block">
                  {!isOnline ? 'Offline cache' : isFluxActive ? 'Thinking' : 'AI Ready'}
                </span>
              ) : null}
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
          className="k-island-breathe k-island-capsule relative flex h-[32px] w-[92px] shrink-0 items-center justify-center gap-1 rounded-full border border-white/15 bg-[#04060b] px-2 text-white transition-all duration-300 hover:border-cyan-400/50 sm:h-[34px] sm:w-[134px] sm:gap-1.5 sm:px-3"
        >
          <img src="/karm-symbol-white.png" alt="" className="h-3.5 w-3.5 shrink-0 object-contain sm:h-4 sm:w-4" />
          <span className="k-mono truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-100 sm:text-[10.5px] sm:tracking-[0.13em]">
            {!isOnline ? 'OFFLINE' : isScanning ? 'SYNCING' : isStandalone ? 'PWA LIVE' : 'ṚTA OS'}
          </span>
        </button>

        {/* RIGHT OF DYNAMIC ISLAND — LIFE SCANNING INDICATOR */}
        <div className="flex min-w-0 justify-start">
          <button
            type="button"
            onClick={handleLifeScanClick}
            data-testid="dynamic-island-lifescan-right"
            title="Trigger Live Telemetry & Zoho Life Scan"
            className="k-island-flank group inline-flex max-w-full items-center gap-1 rounded-full border border-teal-400/25 bg-[#091316]/90 px-2 py-1 text-left shadow-[0_4px_18px_rgba(0,0,0,0.45)] transition-all hover:border-teal-400/60 hover:bg-[#0d1c20] active:scale-[0.98] sm:gap-2.5 sm:px-3"
          >
            <span className="min-w-0 text-right leading-none">
              <span className="flex items-center justify-end gap-1 font-display text-[10.5px] font-extrabold tracking-[0.03em] text-teal-300 sm:text-[10.5px] sm:tracking-[0.09em]">
                <span className="inline-flex shrink-0 items-center gap-[1.5px] sm:gap-0.5" aria-hidden="true">
                  {[0, 1, 2].map((pole) => (
                    <span
                      key={pole}
                      className="h-1 w-1 rounded-full transition-colors duration-200"
                      style={{
                        backgroundColor: !isOnline
                          ? '#fbbf24'
                          : !isScanning
                            ? 'rgba(45,212,191,0.55)'
                            : activePole === pole
                              ? '#2dd4bf'
                              : 'rgba(148,163,184,0.35)',
                      }}
                    />
                  ))}
                </span>
                <span className="whitespace-nowrap">LIFE SCAN</span>
              </span>
              {!isLandscapeCompact ? (
                <span className="mt-0.5 hidden truncate font-numeric text-[10px] uppercase tracking-[0.08em] text-slate-300/80 sm:block">
                  {!isOnline ? 'Paused' : isScanning ? 'Scanning' : 'Live'}
                </span>
              ) : null}
            </span>
            <LifeScanMotionRadar
              active={animateMotion && isScanning}
              intense={isScanning}
              offline={!isOnline}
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
