import React, { useState } from 'react';
import { Share, PlusSquare, Smartphone, X } from 'lucide-react';
import { Button } from '../ui';

const DISMISS_KEY = 'rta_install_coach_dismissed_v1';

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

export const InstallCoach: React.FC<{ forceVisible?: boolean; className?: string }> = ({
  forceVisible = false,
  className = '',
}) => {
  const [dismissedSession, setDismissedSession] = useState(false);
  const [dismissedForever, setDismissedForever] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (!forceVisible && (isRunningStandalone() || dismissedSession || dismissedForever)) {
    return null;
  }

  const handleDontShowAgain = () => {
    setDismissedForever(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  };

  return (
    <aside
      aria-label="Install ṚTA by KARM on iPhone"
      className={`rounded-2xl border border-[var(--k-cyan)]/25 bg-[var(--k-panel)] p-4 shadow-sm ${forceVisible ? '' : 'md:hidden'} ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]">
            <Smartphone size={18} />
          </span>
          <div>
            <h3 className="text-[13.5px] font-semibold text-[var(--k-t1)]">
              Install ṚTA by KARM on iPhone
            </h3>
            <p className="text-[11.5px] text-[var(--k-t3)]">
              Full-screen standalone console with offline queue &amp; safe-area layout.
            </p>
          </div>
        </div>
        {!forceVisible ? (
          <button
            type="button"
            onClick={() => setDismissedSession(true)}
            aria-label="Dismiss install guide"
            className="rounded-lg p-1 text-[var(--k-t3)] hover:text-[var(--k-t1)]"
          >
            <X size={14} />
          </button>
        ) : null}
      </div>

      <ol className="mt-3 grid gap-2 text-[11.5px] text-[var(--k-t2)] sm:grid-cols-3">
        <li className="flex items-start gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
          <Share size={14} className="mt-0.5 shrink-0 text-[var(--k-cyan)]" />
          <span><strong>1. Tap Share</strong> in Safari&apos;s bottom toolbar.</span>
        </li>
        <li className="flex items-start gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
          <PlusSquare size={14} className="mt-0.5 shrink-0 text-[var(--k-violet)]" />
          <span><strong>2. Add to Home Screen</strong> — keep name &ldquo;ṚTA by KARM&rdquo;.</span>
        </li>
        <li className="flex items-start gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
          <Smartphone size={14} className="mt-0.5 shrink-0 text-[var(--k-amber)]" />
          <span><strong>3. Launch from icon</strong> to open directly in standalone mode.</span>
        </li>
      </ol>

      {!forceVisible ? (
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={handleDontShowAgain}>
            Don&apos;t show again
          </Button>
          <Button size="sm" onClick={() => setDismissedSession(true)}>
            Not now
          </Button>
        </div>
      ) : null}
    </aside>
  );
};
