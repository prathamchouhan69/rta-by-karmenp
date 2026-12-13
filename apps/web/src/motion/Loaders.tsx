import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { KarmParticleLoader } from './KarmParticleLoader';

export const WaitingLoader: React.FC<{ label?: string; active?: boolean; className?: string }> = ({
  label = 'Loading from Zoho Books…',
  active = true,
  className = '',
}) => (
  <div
    role="status"
    aria-live="polite"
    className={`inline-flex items-center gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2 text-[12px] text-[var(--k-t2)] ${className}`}
  >
    <KarmParticleLoader active={active} size={20} tone="cyan" />
    <span>{label}</span>
  </div>
);

export const ZohoSyncLoader: React.FC<{ label?: string; active?: boolean; className?: string }> = ({
  label = 'Syncing with Zoho Books…',
  active = true,
  className = '',
}) => (
  <div
    role="status"
    aria-live="polite"
    className={`inline-flex items-center gap-2.5 rounded-xl border border-[var(--k-cyan)]/25 bg-[var(--k-cyan-soft)] px-3.5 py-2 text-[12px] font-medium text-[var(--k-cyan)] ${className}`}
  >
    <KarmParticleLoader active={active} size={20} tone="cyan" />
    <span>{label}</span>
  </div>
);

export const QueueSendLoader: React.FC<{ count: number; label?: string; active?: boolean; className?: string }> = ({
  count,
  label,
  active = true,
  className = '',
}) => {
  const text = label ?? `Sending ${count} queued draft${count === 1 ? '' : 's'} to Zoho Books…`;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-2.5 rounded-xl border border-[var(--k-amber)]/30 bg-[var(--k-amber-soft)] px-3.5 py-2 text-[12px] font-medium text-[var(--k-amber)] ${className}`}
    >
      <KarmParticleLoader active={active} size={20} tone="amber" />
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
