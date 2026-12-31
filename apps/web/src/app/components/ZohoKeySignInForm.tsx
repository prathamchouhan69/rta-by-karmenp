import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import type { ZohoKeySignInInput } from '../auth';
import { cx } from '../format';

const ZOHO_DC_OPTIONS: Array<{ value: ZohoKeySignInInput['dc']; label: string }> = [
  { value: 'in', label: 'India (.in)' },
  { value: 'com', label: 'Global (.com)' },
  { value: 'eu', label: 'Europe (.eu)' },
  { value: 'au', label: 'Australia (.com.au)' },
  { value: 'ca', label: 'Canada (.ca)' },
  { value: 'jp', label: 'Japan (.jp)' },
  { value: 'uk', label: 'UK (.uk)' },
  { value: 'sa', label: 'Saudi (.sa)' },
];

export interface ZohoKeyCompletion {
  organizationId: boolean;
  clientId: boolean;
  clientSecret: boolean;
  refreshToken: boolean;
}

export const ZohoKeySignInForm: React.FC<{
  tone: 'login-studio' | 'login-signal' | 'panel';
  busy?: boolean;
  error?: string | null;
  submitLabel?: string;
  idPrefix?: string;
  initialDc?: ZohoKeySignInInput['dc'];
  onCancel?: () => void;
  onDcChange?: (dc: ZohoKeySignInInput['dc']) => void;
  onCompletionChange?: (completion: ZohoKeyCompletion) => void;
  onClearError?: () => void;
  onSubmit: (input: ZohoKeySignInInput) => Promise<unknown>;
}> = ({
  tone,
  busy = false,
  error = null,
  submitLabel = 'Verify & sign in with Zoho',
  idPrefix,
  initialDc = 'in',
  onCancel,
  onDcChange,
  onCompletionChange,
  onClearError,
  onSubmit,
}) => {
  const [organizationId, setOrganizationId] = useState('');
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [refreshToken, setRefreshToken] = useState('');
  const [dc, setDc] = useState<ZohoKeySignInInput['dc']>(initialDc);
  const [enableWrites, setEnableWrites] = useState(false);

  const [showClientId, setShowClientId] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [showToken, setShowToken] = useState(false);

  const fieldId = (name: string) => `${idPrefix ?? tone}-${name}`;

  const orgValid = organizationId.trim().length >= 3;
  const clientIdValid = clientId.trim().length >= 8;
  const clientSecretValid = clientSecret.trim().length >= 8;
  const refreshTokenValid = refreshToken.trim().length >= 12;
  const isComplete = orgValid && clientIdValid && clientSecretValid && refreshTokenValid;

  React.useEffect(() => {
    onCompletionChange?.({
      organizationId: orgValid,
      clientId: clientIdValid,
      clientSecret: clientSecretValid,
      refreshToken: refreshTokenValid,
    });
  }, [orgValid, clientIdValid, clientSecretValid, refreshTokenValid, onCompletionChange]);

  const isStudio = tone === 'login-studio';
  const isPanel = tone === 'panel';

  const labelClass = isPanel
    ? 'mb-1.5 block text-[12px] font-semibold text-[var(--k-t2)]'
    : cx('mb-1.5 block text-[12px] font-semibold tracking-[-0.005em]', isStudio ? 'text-[#334155]' : 'text-[#b8c4d9]');

  const inputClass = isPanel
    ? 'k-input !min-h-[42px] !py-2 k-mono !text-[12.5px]'
    : cx(
        'h-[44px] w-full rounded-[12px] border bg-transparent px-3.5 text-[13px] k-mono outline-none transition-[transform,opacity,background-color,border-color,color,box-shadow]',
        isStudio
          ? 'border-[#0f172a]/16 bg-[#ffffff] text-[#0f172a] placeholder:text-[#7b76a1] focus:border-[#5a42c4]/65 focus:ring-4 focus:ring-[#5a42c4]/12'
          : 'border-white/15 bg-[#0c1018]/78 text-[#eef3fc] placeholder:text-[#5f6d87] focus:border-[#38ccdc]/70 focus:ring-4 focus:ring-[#6e4ce0]/18',
      );

  const toggleBtnClass = isPanel
    ? 'absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--k-t3)] hover:text-[var(--k-t1)]'
    : cx(
        'absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1',
        isStudio ? 'text-[#526079] hover:text-[#0f172a]' : 'text-[#7e8ca6] hover:text-[#eef3fc]',
      );

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isComplete || busy) return;
    await onSubmit({
      organizationId: organizationId.trim(),
      clientId: clientId.trim(),
      clientSecret: clientSecret.trim(),
      refreshToken: refreshToken.trim(),
      dc,
      enableWrites,
    });
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" autoComplete="off">
      <div className="grid gap-3 sm:grid-cols-[1.25fr_0.95fr]">
        <div>
          <label htmlFor={fieldId('zoho-org')} className={labelClass}>
            Organization ID
          </label>
          <input
            id={fieldId('zoho-org')}
            type="text"
            inputMode="numeric"
            value={organizationId}
            onChange={(e) => {
              setOrganizationId(e.target.value);
              if (error) onClearError?.();
            }}
            placeholder="e.g. 60012345678"
            autoComplete="off"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor={fieldId('zoho-dc')} className={labelClass}>
            Region (DC)
          </label>
          <select
            id={fieldId('zoho-dc')}
            value={dc}
            onChange={(e) => {
              const nextDc = e.target.value as ZohoKeySignInInput['dc'];
              setDc(nextDc);
              onDcChange?.(nextDc);
              if (error) onClearError?.();
            }}
            className={cx(inputClass, 'font-sans')}
          >
            {ZOHO_DC_OPTIONS.map((opt) => (
              <option
                key={opt.value}
                value={opt.value}
                className={isPanel ? 'bg-[var(--k-panel-solid)] text-[var(--k-t1)]' : 'bg-[#0e0f18] text-[#f2f2f7]'}
              >
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor={fieldId('zoho-client-id')} className={labelClass}>
          Client ID
        </label>
        <div className="relative">
          <input
            id={fieldId('zoho-client-id')}
            type={showClientId ? 'text' : 'password'}
            value={clientId}
            onChange={(e) => {
              setClientId(e.target.value);
              if (error) onClearError?.();
            }}
            placeholder="1000.XXXX…"
            autoComplete="off"
            className={cx(inputClass, 'pr-10')}
          />
          <button
            type="button"
            onClick={() => setShowClientId((v) => !v)}
            className={toggleBtnClass}
            aria-label={showClientId ? 'Hide Client ID' : 'Show Client ID'}
          >
            {showClientId ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        </div>
      </div>

      <div>
        <label htmlFor={fieldId('zoho-client-secret')} className={labelClass}>
          Client Secret
        </label>
        <div className="relative">
          <input
            id={fieldId('zoho-client-secret')}
            type={showSecret ? 'text' : 'password'}
            value={clientSecret}
            onChange={(e) => {
              setClientSecret(e.target.value);
              if (error) onClearError?.();
            }}
            placeholder="Enter Zoho Client Secret"
            autoComplete="new-password"
            className={cx(inputClass, 'pr-10')}
          />
          <button
            type="button"
            onClick={() => setShowSecret((v) => !v)}
            className={toggleBtnClass}
            aria-label={showSecret ? 'Hide Client Secret' : 'Show Client Secret'}
          >
            {showSecret ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        </div>
      </div>

      <div>
        <label htmlFor={fieldId('zoho-refresh-token')} className={labelClass}>
          Refresh Token
        </label>
        <div className="relative">
          <input
            id={fieldId('zoho-refresh-token')}
            type={showToken ? 'text' : 'password'}
            value={refreshToken}
            onChange={(e) => {
              setRefreshToken(e.target.value);
              if (error) onClearError?.();
            }}
            placeholder="1000.XXXX… (permanent refresh token)"
            autoComplete="new-password"
            className={cx(inputClass, 'pr-10')}
          />
          <button
            type="button"
            onClick={() => setShowToken((v) => !v)}
            className={toggleBtnClass}
            aria-label={showToken ? 'Hide Refresh Token' : 'Show Refresh Token'}
          >
            {showToken ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        </div>
      </div>

      <label
        className={cx(
          'flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-[11.5px] leading-snug',
          isPanel
            ? 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)]'
            : isStudio
              ? 'border-[#0f172a]/12 bg-[#ffffff]/78 text-[#334155]'
              : 'border-white/10 bg-[#090a0f]/65 text-[#b8c4d9]',
        )}
      >
        <input
          type="checkbox"
          checked={enableWrites}
          onChange={(e) => setEnableWrites(e.target.checked)}
          className="h-3.5 w-3.5 accent-[#6e4ce0]"
        />
        <span>Request draft-write capability (server requires separate owner-authorised write credentials; otherwise read-only mode remains active)</span>
      </label>

      {error ? (
        <div
          role="alert"
          className={cx(
            'rounded-xl border px-3.5 py-2.5 text-[12px] font-medium leading-[1.5]',
            isPanel
              ? 'border-[var(--k-rose)]/30 bg-[var(--k-rose-soft)] text-[var(--k-rose)]'
              : isStudio
                ? 'border-[#be123c]/22 bg-[#be123c]/5 text-[#be123c]'
                : 'border-[#ff5d73]/28 bg-[#ff5d73]/10 text-[#ff5d73]',
          )}
        >
          {error}
        </div>
      ) : null}

      <div className={cx('flex items-center gap-2', onCancel && 'flex-col-reverse sm:flex-row')}>
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className={cx(
              isPanel
                ? 'k-btn k-btn-ghost w-full !min-h-[44px] sm:w-auto sm:px-5'
                : 'flex h-[48px] w-full items-center justify-center rounded-[13px] border border-white/15 px-5 text-[13px] font-semibold sm:w-auto',
            )}
          >
            Cancel
          </button>
        ) : null}
        <button
          type="submit"
          disabled={busy || !isComplete}
          className={cx(
            isPanel
              ? 'k-btn k-btn-primary w-full !min-h-[44px] flex-1 justify-between !px-4'
              : 'flex h-[48px] w-full flex-1 items-center justify-between rounded-[13px] px-5 text-[13.5px] font-bold tracking-[-0.012em] transition-[transform,opacity,background-color,border-color,color,box-shadow] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40',
            !isPanel &&
              (isStudio
                ? 'bg-gradient-to-r from-[#0d7c8f] to-[#5a42c4] text-[#ffffff] shadow-[0_10px_28px_rgba(40,69,184,0.24)] hover:from-[#1d338f] hover:to-[#461fb0]'
                : 'bg-gradient-to-r from-[#42d4e2] to-[#25b0c2] text-[#05141a] shadow-[0_10px_28px_rgba(47,204,209,0.28)] hover:from-[#5ce0ec] hover:to-[#32c0d2]'),
          )}
        >
          <span className="flex items-center gap-2">
            <KeyRound size={14} />
            {busy ? 'Verifying with Zoho Books…' : submitLabel}
          </span>
          <ArrowRight size={15} />
        </button>
      </div>

      <div
        className={cx(
          'flex items-start gap-2 text-[11px] leading-relaxed',
          isPanel ? 'text-[var(--k-t3)]' : isStudio ? 'text-[#6a6078]' : 'text-[#7c7a8f]',
        )}
      >
        <ShieldCheck size={13} className="mt-0.5 shrink-0" />
        <span>
          Keys are verified directly against Zoho Books on the server and held in server memory only—never stored in your browser.
        </span>
      </div>
    </form>
  );
};

export default ZohoKeySignInForm;
