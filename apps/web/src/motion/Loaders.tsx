import React from 'react';
import { RefreshCw, CloudUpload, AlertTriangle, Clock } from 'lucide-react';
import { globalGovernor, type GovernorSnapshot } from './governor';

function useMotionStill(): boolean {
  const [still, setStill] = React.useState(() => globalGovernor.getSnapshot().tier === 'STILL');
  React.useEffect(() => {
    const sync = (snap: GovernorSnapshot) => setStill(snap.tier === 'STILL');
    return globalGovernor.subscribe(sync);
  }, []);
  return still;
}

export const WaitingLoader: React.FC<{ label?: string; className?: string }> = ({
  label = 'Loading from Zoho Books…',
  className = '',
}) => {
  const still = useMotionStill();
  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2 text-[12px] text-[var(--k-t2)] ${className}`}
    >
      <Clock size={14} className={still ? 'text-[var(--k-cyan)]' : 'text-[var(--k-cyan)] animate-pulse'} aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
};

export const ZohoSyncLoader: React.FC<{ label?: string; className?: string }> = ({
  label = 'Syncing with Zoho Books…',
  className = '',
}) => {
  const still = useMotionStill();
  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-2.5 rounded-xl border border-[var(--k-cyan)]/25 bg-[var(--k-cyan-soft)] px-3.5 py-2 text-[12px] font-medium text-[var(--k-cyan)] ${className}`}
    >
      <RefreshCw size={14} className={still ? '' : 'animate-spin'} aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
};

export const QueueSendLoader: React.FC<{ count: number; label?: string; className?: string }> = ({
  count,
  label,
  className = '',
}) => {
  const still = useMotionStill();
  const text = label ?? `Sending ${count} queued draft${count === 1 ? '' : 's'} to Zoho Books…`;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-2.5 rounded-xl border border-[var(--k-amber)]/30 bg-[var(--k-amber-soft)] px-3.5 py-2 text-[12px] font-medium text-[var(--k-amber)] ${className}`}
    >
      <CloudUpload size={14} className={still ? '' : 'animate-bounce'} aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
};

export const RetryStateBanner: React.FC<{
  message: string;
  hint?: string;
  onRetry?: () => void;
  className?: string;
}> = ({ message, hint, onRetry, className = '' }) => (
  <div
    role="status"
    aria-live="assertive"
    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-rose)]/30 bg-[var(--k-rose-soft)] px-4 py-3 text-[12px] ${className}`}
  >
    <div className="flex items-start gap-2.5">
      <AlertTriangle size={15} className="mt-0.5 shrink-0 text-[var(--k-rose)]" aria-hidden="true" />
      <div>
        <div className="font-semibold text-[var(--k-t1)]">{message}</div>
        {hint ? <div className="mt-0.5 text-[11px] text-[var(--k-t3)]">{hint}</div> : null}
      </div>
    </div>
    {onRetry ? (
      <button
        type="button"
        onClick={onRetry}
        className="rounded-lg border border-[var(--k-rose)]/40 bg-[var(--k-bg)] px-3 py-1.5 text-[11px] font-semibold text-[var(--k-t1)] hover:bg-[var(--k-inset)]"
      >
        Retry
      </button>
    ) : null}
  </div>
);
