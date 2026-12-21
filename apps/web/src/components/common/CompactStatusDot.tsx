import React from 'react';

interface CompactStatusDotProps {
  status: 'optimal' | 'warning' | 'critical' | 'idle' | 'active' | 'pending' | 'success' | 'error';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  label?: string | undefined;
  showPulse?: boolean;
  className?: string;
  tooltip?: string | undefined;
}

const SIZE_CLASSES = {
  xs: 'w-1.5 h-1.5',
  sm: 'w-2 h-2',
  md: 'w-3 h-3',
  lg: 'w-4 h-4',
};

const STATUS_STYLES = {
  optimal: 'bg-[#38ccdc] shadow-[0_0_8px_rgba(56,204,220,0.55)]',
  warning: 'bg-[#dda256] shadow-[0_0_8px_rgba(221,162,86,0.55)]',
  critical: 'bg-[#d9637c] shadow-[0_0_8px_rgba(217,99,124,0.55)]',
  idle: 'bg-[#7e8ca6]',
  active: 'bg-[#38ccdc] shadow-[0_0_8px_rgba(56,204,220,0.55)]',
  pending: 'bg-[#9d86f5] shadow-[0_0_8px_rgba(157,134,245,0.55)]',
  success: 'bg-[#38ccdc] shadow-[0_0_8px_rgba(56,204,220,0.55)]',
  error: 'bg-[#d9637c] shadow-[0_0_8px_rgba(217,99,124,0.55)]',
};

const STATUS_LABELS: Record<string, string> = {
  optimal: 'Optimal',
  warning: 'Warning',
  critical: 'Critical',
  idle: 'Idle',
  active: 'Active',
  pending: 'Pending',
  success: 'Success',
  error: 'Error',
};

export const CompactStatusDot: React.FC<CompactStatusDotProps> = ({
  status,
  size = 'sm',
  label,
  showPulse = false,
  className = '',
  tooltip,
}) => {
  const isInteractive = ['active', 'pending', 'optimal'].includes(status);

  return (
    <div
      className={`inline-flex items-center gap-1.5 ${className}`}
      role="status"
      aria-label={tooltip || label || STATUS_LABELS[status]}
      title={tooltip}
    >
      <div className="relative flex items-center justify-center">
        <span
          className={`
            rounded-full ${SIZE_CLASSES[size]} ${STATUS_STYLES[status]}
            transition-all duration-200
            ${showPulse && isInteractive ? 'animate-ping' : ''}
          `}
          aria-hidden="true"
        />
        {showPulse && isInteractive && (
          <span
            className={`
              absolute inset-0 rounded-full ${STATUS_STYLES[status].replace('bg-', 'bg-').replace('shadow-', 'shadow-')} opacity-75 animate-ping
            `}
            aria-hidden="true"
          />
        )}
      </div>
      {label && (
        <span className="text-xs font-medium text-slate-300 whitespace-nowrap">
          {label}
        </span>
      )}
    </div>
  );
};

export const CompactStatusDots: React.FC<{
  items: { status: CompactStatusDotProps['status']; label?: string; tooltip?: string }[];
  size?: CompactStatusDotProps['size'];
  className?: string;
}> = ({ items, size = 'sm', className = '' }) => (
  <div className={`flex items-center gap-2 flex-wrap ${className}`} role="group" aria-label="Status indicators">
    {items.map((item, index) => (
      <CompactStatusDot
        key={index}
        status={item.status}
        size={size}
        label={item.label}
        tooltip={item.tooltip}
        showPulse={['active', 'pending'].includes(item.status)}
      />
    ))}
  </div>
);

export default CompactStatusDot;