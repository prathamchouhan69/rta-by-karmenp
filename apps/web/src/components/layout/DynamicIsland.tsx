import React, { useEffect, useState } from 'react';
import { Activity, ArrowUpRight, Radio, RefreshCw, Sparkles, WifiOff, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useWorkspace } from '../../app/workspace';
import { useRouter } from '../../app/router';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { KarmLogoParticle } from '../../app/components/KarmLogoParticle';
import { FluxMotionOrb, LifeScanMotionRadar } from './DynamicIslandMotion';

export const DynamicIsland: React.FC = () => {
  const {
    zohoScanState,
    lastZohoScanTime,
    triggerZohoLiveScan,
    isIslandExpanded,
    setIsIslandExpanded,
    reducedMotion,
    isForeground,
    isStandalone,
  } = useApp();
  const { asking, loading, refresh, source, askFlux } = useWorkspace();
  const { navigate } = useRouter();
  const { isOnline } = useNetworkStatus();

  const [quickPrompt, setQuickPrompt] = useState('');
  const [activePole, setActivePole] = useState(0);

  const isScanning = zohoScanState === 'scanning' || zohoScanState === 'syncing' || loading;
  const isFluxActive = asking;
  const animateMotion = isForeground && !reducedMotion;

  useEffect(() => {
    if (!animateMotion || !isOnline) return;
    const interval = setInterval(() => {
      setActivePole((prev) => (prev + 1) % 3);
    }, isScanning ? 220 : 480);
    return () => clearInterval(interval);
  }, [animateMotion, isOnline, isScanning]);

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

  return (
    <div
      data-testid="dynamic-island-hud"
      className="k-safe-top k-landscape-compact relative z-50 border-b border-[var(--k-line)]/60 bg-[var(--k-bg)]/95 px-2.5 py-1.5 backdrop-blur-2xl"
    >
      {/* 3-Column Non-Overlapping Dynamic Island Geometry:
          [FLUX 2D/3D Orb on LEFT] | [Dynamic Island Capsule CENTER] | [LIFE SCANNING 2D/3D Radar on RIGHT] */}
      <div className="mx-auto grid max-w-[1540px] grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
        {/* LEFT OF DYNAMIC ISLAND — FLUX 2D/3D INDICATOR */}
        <div className="flex justify-end min-w-0">
          <button
            type="button"
            onClick={handleFluxClick}
            data-testid="dynamic-island-flux-left"
            title="Open Flux AI & Sourcing Intelligence"
            className="group inline-flex max-w-full items-center gap-1.5 rounded-full border border-cyan-400/25 bg-[#0a0f18]/90 px-2 py-1 text-left shadow-[0_4px_18px_rgba(0,0,0,0.45)] transition-all hover:border-cyan-400/60 hover:bg-[#0e1624] active:scale-[0.98] sm:gap-2 sm:px-2.5"
          >
            <FluxMotionOrb
              active={animateMotion}
              intense={isFluxActive || isScanning}
              offline={!isOnline}
              reducedMotion={reducedMotion}
              size={24}
            />
            <span className="min-w-0 leading-none">
              <span className="flex items-center gap-1 text-[9px] font-extrabold tracking-[0.1em] text-cyan-300 sm:text-[10px] sm:tracking-[0.12em]">
                FLUX
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: !isOnline ? '#fbbf24' : isFluxActive ? '#a78bfa' : '#22d3ee',
                    boxShadow: !isOnline ? '0 0 8px #fbbf24' : '0 0 8px #22d3ee',
                  }}
                />
              </span>
              <span className="mt-0.5 hidden text-[8px] font-mono uppercase tracking-[0.08em] text-slate-300/80 sm:block">
                {!isOnline ? 'Offline cache' : isFluxActive ? 'Thinking' : 'AI Ready'}
              </span>
            </span>
          </button>
        </div>

        {/* CENTER — DYNAMIC ISLAND CAPSULE (iPhone 16 Pro width proportions, never overlaps flanks) */}
        <button
          type="button"
          onClick={() => setIsIslandExpanded(!isIslandExpanded)}
          data-testid="dynamic-island-capsule"
          aria-expanded={isIslandExpanded}
          aria-label="Toggle Dynamic Island Cockpit"
          className="k-island-breathe relative flex h-[34px] w-[104px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-[#04060b] px-2.5 text-white transition-all duration-300 hover:border-cyan-400/50 sm:w-[132px] sm:px-3"
        >
          <img src="/karm-symbol-white.png" alt="" className="h-3.5 w-3.5 shrink-0 object-contain sm:h-4 sm:w-4" />
          <span className="k-mono truncate text-[8px] font-semibold uppercase tracking-[0.12em] text-slate-100 sm:text-[8.5px] sm:tracking-[0.14em]">
            {!isOnline ? 'OFFLINE' : isScanning ? 'SYNCING' : isStandalone ? 'PWA LIVE' : 'ṚTA OS'}
          </span>
        </button>

        {/* RIGHT OF DYNAMIC ISLAND — LIFE SCANNING 2D/3D INDICATOR */}
        <div className="flex justify-start min-w-0">
          <button
            type="button"
            onClick={handleLifeScanClick}
            data-testid="dynamic-island-lifescan-right"
            title="Trigger Live Telemetry & Zoho Life Scan"
            className="group inline-flex max-w-full items-center gap-1.5 rounded-full border border-teal-400/25 bg-[#091316]/90 px-2 py-1 text-left shadow-[0_4px_18px_rgba(0,0,0,0.45)] transition-all hover:border-teal-400/60 hover:bg-[#0d1c20] active:scale-[0.98] sm:gap-2 sm:px-2.5"
          >
            <span className="min-w-0 leading-none text-right">
              <span className="flex items-center justify-end gap-1 text-[9px] font-extrabold tracking-[0.08em] text-teal-300 sm:text-[10px] sm:tracking-[0.1em]">
                <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                  {[0, 1, 2].map((pole) => (
                    <span
                      key={pole}
                      className="h-1 w-1 rounded-full transition-colors duration-200"
                      style={{
                        backgroundColor: !isOnline
                          ? '#fbbf24'
                          : activePole === pole
                            ? '#2dd4bf'
                            : 'rgba(148,163,184,0.35)',
                      }}
                    />
                  ))}
                </span>
                <span className="truncate">LIFE SCAN</span>
              </span>
              <span className="mt-0.5 hidden text-[8px] font-mono uppercase tracking-[0.08em] text-slate-300/80 sm:block">
                {!isOnline ? 'Paused' : isScanning ? 'Scanning' : 'Live'}
              </span>
            </span>
            <LifeScanMotionRadar
              active={animateMotion}
              intense={isScanning}
              offline={!isOnline}
              reducedMotion={reducedMotion}
              size={24}
            />
          </button>
        </div>
      </div>

      {/* EXPANDED DYNAMIC ISLAND COCKPIT POPOVER (anchored below strip, never hides header nav) */}
      {isIslandExpanded ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-[2px]"
            onClick={() => setIsIslandExpanded(false)}
            aria-label="Close Dynamic Island Cockpit"
            tabIndex={-1}
          />
          <div
            role="dialog"
            aria-label="Dynamic Island Cockpit"
            className="k-fade fixed left-1/2 top-[calc(env(safe-area-inset-top)+52px)] z-[80] w-[min(94vw,440px)] -translate-x-1/2 rounded-3xl border border-cyan-400/35 bg-[#060911]/95 p-4 text-white shadow-[0_18px_50px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <FluxMotionOrb active={animateMotion} intense={isFluxActive} offline={!isOnline} reducedMotion={reducedMotion} size={32} />
                <div>
                  <div className="flex items-center gap-1.5 text-[12px] font-bold tracking-tight">
                    <span>ṚTA Dynamic Cockpit</span>
                    <span className="rounded-full bg-cyan-500/20 px-1.5 py-0.5 text-[8.5px] font-mono text-cyan-300">
                      {isStandalone ? 'PWA' : 'WEB'}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    {source === 'live' ? 'Zoho Live' : source === 'practice' ? 'Practice Mode' : 'Demo Workspace'} · Last scan: {lastZohoScanTime}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsIslandExpanded(false)}
                className="rounded-xl border border-white/10 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Collapse cockpit"
              >
                <X size={14} />
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center gap-3">
                <KarmLogoParticle size={48} onInteraction={!reducedMotion} />
                <div className="text-[11px]">
                  <div className="font-semibold text-cyan-200 flex items-center gap-1.5">
                    <Sparkles size={12} /> Flux Neural Layer
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400">
                    Ask ledger, sourcing, or document questions
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleFluxClick}
                className="inline-flex items-center gap-1 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1.5 text-[10.5px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
              >
                Open Flux <ArrowUpRight size={12} />
              </button>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center gap-3">
                <LifeScanMotionRadar active={animateMotion} intense={isScanning} offline={!isOnline} reducedMotion={reducedMotion} size={36} />
                <div className="text-[11px]">
                  <div className="font-semibold text-teal-200 flex items-center gap-1.5">
                    {isOnline ? <Radio size={12} /> : <WifiOff size={12} className="text-amber-400" />}
                    Life Scanning Telemetry
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400">
                    {isOnline ? (isScanning ? 'Scanning Zoho Books & site feeds…' : '3-phase heartbeat nominal') : 'Offline cache active'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLifeScanClick}
                disabled={isScanning}
                className="inline-flex items-center gap-1 rounded-xl border border-teal-400/40 bg-teal-500/15 px-2.5 py-1.5 text-[10.5px] font-semibold text-teal-200 hover:bg-teal-500/25 disabled:opacity-50"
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
                className="w-full bg-transparent text-[11.5px] text-white outline-none placeholder:text-slate-500"
              />
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-cyan-400 px-3 py-1.5 text-[10.5px] font-bold text-slate-950 hover:bg-cyan-300"
              >
                Ask
              </button>
            </form>
          </div>
        </>
      ) : null}
    </div>
  );
};

export default DynamicIsland;
