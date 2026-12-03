import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, PlusSquare, Share, Wifi, WifiOff, X } from 'lucide-react';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import {
  computeInstallButtonMode,
  isIosSafariUserAgent,
  isStandaloneDisplayMode,
} from '../lib/pwa-helpers';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const mql = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
    const navStandalone = (window.navigator as NavigatorWithStandalone).standalone;
    return isStandaloneDisplayMode(mql, navStandalone);
  });
  const [isIos, setIsIos] = useState<boolean>(() => {
    if (typeof navigator === 'undefined') return false;
    return isIosSafariUserAgent(navigator.userAgent, navigator.maxTouchPoints ?? 0);
  });

  useEffect(() => {
    setIsIos(isIosSafariUserAgent(navigator.userAgent, navigator.maxTouchPoints ?? 0));
    const mediaQuery = window.matchMedia?.('(display-mode: standalone)');

    const syncStandalone = () => {
      const mql = mediaQuery?.matches ?? false;
      const navStandalone = (window.navigator as NavigatorWithStandalone).standalone;
      setIsStandalone(isStandaloneDisplayMode(mql, navStandalone));
    };

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    syncStandalone();
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    mediaQuery?.addEventListener?.('change', syncStandalone);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery?.removeEventListener?.('change', syncStandalone);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    if (outcome === 'accepted') {
      setIsStandalone(true);
    }
    return outcome;
  }, [deferredPrompt]);

  const mode = computeInstallButtonMode({
    isStandalone,
    hasDeferredPrompt: Boolean(deferredPrompt),
    isIos,
  });

  return {
    isStandalone,
    isIos,
    canPrompt: Boolean(deferredPrompt),
    mode,
    promptInstall,
  };
}

export const PWAInstallButton: React.FC<{
  className?: string;
  compact?: boolean;
}> = ({ className = '', compact = false }) => {
  const { mode, isStandalone, promptInstall } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (!guideOpen) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setGuideOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [guideOpen]);

  if (isStandalone || mode === 'hidden') return null;

  const handleClick = async () => {
    if (mode === 'prompt') {
      const outcome = await promptInstall();
      if (outcome === 'unavailable') setGuideOpen(true);
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        data-testid="pwa-install-button"
        className={`k-btn ${compact ? '!min-h-[34px] !px-3 !text-[11px]' : ''} ${className}`}
        aria-label="Install RTA by KARM app"
      >
        <Download size={compact ? 13 : 15} className="text-[var(--k-cyan)]" />
        <span>{compact ? 'Install app' : 'Install RTA KARM'}</span>
      </button>

      {guideOpen ? (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install RTA by KARM"
        >
          <button
            type="button"
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setGuideOpen(false)}
            aria-label="Close install guide"
            tabIndex={-1}
          />
          <div className="k-panel k-fade relative w-full max-w-[420px] p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="k-eyebrow">Install app</div>
                <h2 className="k-title mt-1 text-[18px]">Add RTA by KARM to your device</h2>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="k-icon-btn !h-9 !w-9"
                aria-label="Close install instructions"
              >
                <X size={15} />
              </button>
            </div>

            {mode === 'ios-guide' ? (
              <ol className="mt-4 space-y-3 text-[12.5px] leading-relaxed text-[var(--k-t2)]">
                <li className="flex items-start gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                  <Share size={16} className="mt-0.5 shrink-0 text-[var(--k-cyan)]" />
                  <span>Tap the Safari Share button in the browser toolbar.</span>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                  <PlusSquare size={16} className="mt-0.5 shrink-0 text-[var(--k-cyan)]" />
                  <span>Select &ldquo;Add to Home Screen&rdquo; and tap Add to launch full-screen.</span>
                </li>
              </ol>
            ) : (
              <div className="mt-4 space-y-3 text-[12.5px] leading-relaxed text-[var(--k-t2)]">
                <p>
                  Open your browser menu (or address bar install icon) and choose &ldquo;Install RTA by KARM&rdquo; to run in standalone app mode with offline fallback.
                </p>
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="k-btn k-btn-primary !min-h-[40px]"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const { isOnline, wasOffline, offlineDurationLabel } = useNetworkStatus();

  if (isOnline && !wasOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="network-status-banner"
      className="sticky top-[64px] z-[39] border-b border-[var(--k-line)] px-4 py-2 text-[11px] font-medium backdrop-blur-xl md:px-6"
      style={{
        background: isOnline ? 'var(--k-cyan-soft)' : 'var(--k-amber-soft)',
        color: isOnline ? 'var(--k-cyan)' : 'var(--k-amber)',
      }}
    >
      <div className="mx-auto flex max-w-[1540px] items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
          <span>
            {isOnline
              ? 'Connection restored. Syncing latest workspace records.'
              : `Offline mode active (${offlineDurationLabel}). Cached workspace views remain available.`}
          </span>
        </div>
        {isOnline ? <CheckCircle2 size={14} /> : null}
      </div>
    </div>
  );
};

export const InstallPrompt: React.FC = () => <PWAInstallButton compact />;

export default InstallPrompt;
