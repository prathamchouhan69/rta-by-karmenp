import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Copy,
  ExternalLink,
  KeyRound,
  Unplug,
} from 'lucide-react';
import { Button, Chip, Modal } from '../../ui';
import { cx } from '../../format';
import { useAuth, type ZohoKeySignInInput } from '../../auth';
import { useWorkspace } from '../../workspace';
import { ZohoKeySignInForm, type ZohoKeyCompletion } from '../ZohoKeySignInForm';

export interface ZohoCredentialsModalProps {
  open: boolean;
  onClose: () => void;
  notify: (message: string, tone?: 'success' | 'warning' | 'info') => void;
  connected?: boolean;
  runtimeConnected?: boolean;
  organizationName?: string | null;
  currencyCode?: string | null;
  country?: string | null;
  defaultDc?: string;
  onConnected?: () => void | Promise<void>;
  onDisconnected?: () => void | Promise<void>;
}

const ALLOWED_DCS = new Set<ZohoKeySignInInput['dc']>(['in', 'com', 'eu', 'au', 'ca', 'jp', 'uk', 'sa']);

function normalizeDc(dc?: string): ZohoKeySignInInput['dc'] {
  const lower = (dc ?? 'in').toLowerCase() as ZohoKeySignInInput['dc'];
  return ALLOWED_DCS.has(lower) ? lower : 'in';
}

function accountsHostForDc(dc: ZohoKeySignInInput['dc']): string {
  if (dc === 'ca') return 'accounts.zohocloud.ca';
  if (dc === 'au') return 'accounts.zoho.com.au';
  return `accounts.zoho.${dc}`;
}

function consoleUrlForDc(dc: ZohoKeySignInInput['dc']): string {
  if (dc === 'ca') return 'https://api-console.zohocloud.ca/';
  if (dc === 'au') return 'https://api-console.zoho.com.au/';
  return `https://api-console.zoho.${dc}/`;
}

export const ZohoCredentialsModal: React.FC<ZohoCredentialsModalProps> = ({
  open,
  onClose,
  notify,
  connected = false,
  runtimeConnected = false,
  organizationName = null,
  currencyCode = null,
  country = null,
  defaultDc = 'in',
  onConnected,
  onDisconnected,
}) => {
  const { loginWithZohoKeys, disconnectZohoKeys, busy: authBusy } = useAuth();
  const { refresh } = useWorkspace();
  const initialDc = useMemo(() => normalizeDc(defaultDc), [defaultDc]);

  const [selectedDc, setSelectedDc] = useState<ZohoKeySignInInput['dc']>(initialDc);
  const [error, setError] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [completion, setCompletion] = useState<ZohoKeyCompletion>({
    organizationId: false,
    clientId: false,
    clientSecret: false,
    refreshToken: false,
  });

  useEffect(() => {
    if (open) {
      setSelectedDc(initialDc);
      setError(null);
      setCompletion({
        organizationId: false,
        clientId: false,
        clientSecret: false,
        refreshToken: false,
      });
    }
  }, [open, initialDc]);

  const handleCompletionChange = useCallback((next: ZohoKeyCompletion) => {
    setCompletion(next);
  }, []);

  const readyCount =
    Number(completion.organizationId) +
    Number(completion.clientId) +
    Number(completion.clientSecret) +
    Number(completion.refreshToken);

  const exchangeCommand = useMemo(() => {
    const host = accountsHostForDc(selectedDc);
    return [
      `curl -X POST "https://${host}/oauth/v2/token" \\`,
      `  -d "grant_type=authorization_code" \\`,
      `  -d "client_id=<YOUR_ZOHO_CLIENT_ID>" \\`,
      `  -d "client_secret=<YOUR_ZOHO_CLIENT_SECRET>" \\`,
      `  -d "code=<YOUR_10_MIN_SELF_CLIENT_CODE>"`,
    ].join('\n');
  }, [selectedDc]);

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(exchangeCommand);
      notify('Copied Zoho refresh token exchange command (placeholders only).', 'success');
    } catch {
      notify('Clipboard unavailable — copy the command directly from the guide.', 'info');
    }
  };

  const handleSubmit = async (input: ZohoKeySignInInput) => {
    setError(null);
    try {
      const result = await loginWithZohoKeys(input);
      notify(`Connected live to ${result.organizationName} (${result.dc.toUpperCase()}).`, 'success');
      await Promise.all([refresh(), Promise.resolve(onConnected?.())]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify Zoho Books credentials.');
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    setError(null);
    try {
      await disconnectZohoKeys();
      notify('In-app Zoho keys cleared from server memory.', 'info');
      await Promise.resolve(onDisconnected?.());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not clear in-app Zoho keys.');
    } finally {
      setDisconnecting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Zoho Books · Live Credentials"
      title={connected ? 'Update Zoho Books credentials' : 'Configure Zoho Books credentials'}
      subtitle="Verify your 4 API credentials directly against Zoho Books. Values stay in server memory only and are never saved in browser storage."
      width={560}
    >
      <div className="space-y-4">
        {connected ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-3.5 py-3"
            style={{
              borderColor: 'color-mix(in srgb, var(--k-positive) 35%, transparent)',
              background: 'color-mix(in srgb, var(--k-positive) 10%, transparent)',
            }}
          >
            <div className="flex min-w-0 items-start gap-2.5">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[var(--k-positive)]" />
              <div className="min-w-0">
                <div className="truncate text-[12.5px] font-semibold text-[var(--k-t1)]">
                  Connected: {organizationName || 'Zoho Books organization'}
                </div>
                <div className="mt-0.5 k-caption">
                  {currencyCode ? `${currencyCode} · ` : ''}
                  {country ? `${country} · ` : ''}
                  Region {initialDc.toUpperCase()}
                  {runtimeConnected ? ' · In-app session keys' : ' · Server env keys'}
                </div>
              </div>
            </div>
            {runtimeConnected ? (
              <Button
                size="sm"
                onClick={() => void handleDisconnect()}
                disabled={disconnecting || authBusy}
              >
                <Unplug size={12} />
                {disconnecting ? 'Clearing…' : 'Disconnect keys'}
              </Button>
            ) : null}
          </div>
        ) : null}

        <div className="rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--k-t2)]">
              <KeyRound size={12} className="text-[var(--k-cyan)]" />
              Required fields checklist
            </span>
            <Chip tone={readyCount === 4 ? 'sage' : 'neutral'} dot={readyCount === 4}>
              {readyCount} / 4 ready
            </Chip>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {[
              { label: 'Org ID', ok: completion.organizationId },
              { label: 'Client ID', ok: completion.clientId },
              { label: 'Client Secret', ok: completion.clientSecret },
              { label: 'Refresh Token', ok: completion.refreshToken },
            ].map((item) => (
              <div
                key={item.label}
                className={cx(
                  'flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors',
                  item.ok
                    ? 'border-[var(--k-positive)]/35 bg-[var(--k-positive)]/10 text-[var(--k-positive)]'
                    : 'border-[var(--k-line)] bg-[var(--k-panel-solid)] text-[var(--k-t3)]',
                )}
              >
                {item.ok ? <CheckCircle2 size={11} className="shrink-0" /> : <Circle size={11} className="shrink-0 opacity-60" />}
                <span className="truncate">{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <ZohoKeySignInForm
          tone="panel"
          idPrefix="zoho-modal"
          initialDc={initialDc}
          busy={authBusy}
          error={error}
          submitLabel={connected ? 'Verify & update Zoho connection' : 'Verify & connect Zoho Books'}
          onCancel={onClose}
          onDcChange={setSelectedDc}
          onCompletionChange={handleCompletionChange}
          onClearError={() => setError(null)}
          onSubmit={handleSubmit}
        />

        <div className="rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)]">
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-[12px] font-semibold text-[var(--k-t2)] transition-colors hover:text-[var(--k-t1)]"
            aria-expanded={showGuide}
          >
            <span>Need help finding your credentials?</span>
            {showGuide ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          {showGuide ? (
            <div className="space-y-3 border-t border-[var(--k-line)] px-3.5 py-3 text-[11.5px] leading-relaxed text-[var(--k-t2)]">
              <ol className="space-y-1.5">
                <li>
                  <span className="k-mono mr-1.5 font-bold text-[var(--k-cyan)]">1.</span>
                  In Zoho Books, open <strong className="text-[var(--k-t1)]">Settings → Organization Profile</strong> to copy your numeric <span className="k-mono">Organization ID</span>.
                </li>
                <li>
                  <span className="k-mono mr-1.5 font-bold text-[var(--k-cyan)]">2.</span>
                  Open the{' '}
                  <a
                    href={consoleUrlForDc(selectedDc)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 font-semibold text-[var(--k-cyan)] underline-offset-2 hover:underline"
                  >
                    Zoho API Console ({selectedDc.toUpperCase()}) <ExternalLink size={10} />
                  </a>{' '}
                  → <strong className="text-[var(--k-t1)]">Self Client</strong> to get your Client ID, Client Secret, and a 10-minute authorization code (scope <span className="k-mono">ZohoBooks.fullaccess.all</span>).
                </li>
                <li>
                  <span className="k-mono mr-1.5 font-bold text-[var(--k-cyan)]">3.</span>
                  Exchange that code for a permanent <span className="k-mono">refresh_token</span>:
                </li>
              </ol>

              <div className="relative rounded-xl border border-[var(--k-line)] bg-[var(--k-panel-solid)] p-3">
                <pre className="k-mono overflow-x-auto pr-16 text-[10.5px] leading-relaxed text-[var(--k-t2)]">
                  {exchangeCommand}
                </pre>
                <Button
                  size="sm"
                  variant="ghost"
                  className="!absolute right-2 top-2"
                  onClick={() => void copyCommand()}
                >
                  <Copy size={11} /> Copy
                </Button>
              </div>
              <p className="k-caption">
                Tip: Keys entered here stay in server memory only and reset on restart. To persist across restarts, add them in <strong className="text-[var(--k-t1)]">AI Studio → Settings → Secrets</strong>.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </Modal>
  );
};

export default ZohoCredentialsModal;
