import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  RefreshCw,
  Server,
  ShieldCheck,
  AlertTriangle,
  Wifi,
} from 'lucide-react';
import { Button, Chip, Panel, SectionHead } from '../../ui';

export interface SecretVarStatus {
  key: string;
  configured: boolean;
  summary: string;
  required: boolean;
  sensitive?: boolean;
  description?: string;
}

export interface SecretsStatusPayload {
  ok?: boolean;
  zohoMode: string;
  zohoDc?: string;
  allRequiredLiveSet: boolean;
  variables: SecretVarStatus[];
  checkedAt: string;
}

interface ZohoTestResult {
  ok: boolean;
  connected: boolean;
  mode: string;
  dc: string;
  missingKeys?: string[];
  message: string;
  testedAt: string;
}

const CREDENTIAL_DESCRIPTIONS: Record<string, string> = {
  ZOHO_CLIENT_ID: 'Zoho Self-Client or Server-based OAuth Client ID',
  ZOHO_CLIENT_SECRET: 'Private OAuth Client Secret (server-only, never exposed to browser)',
  ZOHO_REFRESH_TOKEN: 'Long-lived OAuth Refresh Token for server-side token exchange',
  ZOHO_ORG_ID: 'Zoho Books Organization ID for your company ledger',
  ZOHO_MODE: 'Set to "live" to sync real Zoho Books or "practice" for safe sandbox',
  ZOHO_DC: 'Zoho data center region (in, com, eu, com.au, jp)',
  ZOHO_WRITE_ENABLED: 'Keep "false" for read-only safety or "true" with human approval gates',
};

const PRIMARY_OAUTH_KEYS = ['ZOHO_CLIENT_ID', 'ZOHO_CLIENT_SECRET', 'ZOHO_REFRESH_TOKEN'] as const;

export const SecretsManagementPanel: React.FC<{
  notify: (message: string, tone?: 'success' | 'warning' | 'info') => void;
}> = ({ notify }) => {
  const [status, setStatus] = useState<SecretsStatusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ZohoTestResult | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/business-os/secrets/status');
      if (res.ok) {
        const data = (await res.json()) as SecretsStatusPayload;
        if (data.ok) setStatus(data);
      }
    } catch {
      notify('Could not verify server-side secrets status.', 'warning');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const copyEnvTemplate = async () => {
    const template = [
      'ZOHO_MODE=live',
      'ZOHO_DC=in',
      'ZOHO_ORG_ID=',
      'ZOHO_CLIENT_ID=',
      'ZOHO_CLIENT_SECRET=',
      'ZOHO_REFRESH_TOKEN=',
      'ZOHO_WRITE_ENABLED=false',
    ].join('\n');
    try {
      await navigator.clipboard.writeText(template);
      notify('Copied Zoho env template (empty placeholders). Paste values into AI Studio Settings → Secrets.', 'success');
    } catch {
      notify('Copy the key names below into AI Studio Settings → Secrets.', 'info');
    }
  };

  const copyKeyName = async (keyName: string) => {
    try {
      await navigator.clipboard.writeText(keyName);
      notify(`Copied key name ${keyName}.`, 'info');
    } catch {
      notify(`Use key name: ${keyName}`, 'info');
    }
  };

  const runConnectionTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/business-os/secrets/test-zoho', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = (await res.json()) as ZohoTestResult;
      setTestResult(data);
      notify(data.message, data.connected ? 'success' : 'info');
    } catch {
      notify('Could not reach the server to test Zoho OAuth readiness.', 'warning');
    } finally {
      setTesting(false);
    }
  };

  const primaryVars = (status?.variables ?? []).filter((v) =>
    (PRIMARY_OAUTH_KEYS as readonly string[]).includes(v.key),
  );
  const configVars = (status?.variables ?? []).filter(
    (v) => !(PRIMARY_OAUTH_KEYS as readonly string[]).includes(v.key),
  );

  const oauthConfiguredCount = primaryVars.filter((v) => v.configured).length;

  return (
    <div className="space-y-4">
      {/* Overview & Security Boundary */}
      <Panel className="p-5">
        <SectionHead
          eyebrow="Secrets Management · Server-Side Vault"
          title="Zoho Books OAuth credentials."
          subtitle="Manage server-side OAuth credentials used by the backend proxy to synchronize invoices, bills, contacts, and items with Zoho Books."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => void copyEnvTemplate()}>
                <Copy size={12} /> Copy .env template
              </Button>
              <Button size="sm" onClick={() => void loadStatus()} disabled={loading}>
                <RefreshCw size={12} className={loading ? 'k-spin' : ''} /> Refresh status
              </Button>
            </div>
          }
        />

        <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="k-eyebrow">OAuth Secrets</div>
            <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-t1)]">
              {oauthConfiguredCount} / {PRIMARY_OAUTH_KEYS.length}
            </div>
            <div className="mt-0.5 k-caption">Client ID, Secret &amp; Refresh Token</div>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="k-eyebrow">Active Mode</div>
            <div className="mt-1 k-num text-[18px] font-bold uppercase text-[var(--k-violet)]">
              {status?.zohoMode ?? 'practice'}
            </div>
            <div className="mt-0.5 k-caption">
              {status?.allRequiredLiveSet ? 'Live OAuth ready' : 'Safe practice sandbox active'}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="k-eyebrow">Storage Boundary</div>
            <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-cyan)]">Server Only</div>
            <div className="mt-0.5 k-caption">Isolated in server process.env</div>
          </div>
        </div>

        {/* Masked Primary OAuth Credentials Status */}
        <div className="mt-5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="k-eyebrow">Primary Zoho OAuth Credentials (Masked · Server-Only)</div>
            <Chip tone={oauthConfiguredCount === 3 ? 'sage' : 'amber'} dot>
              {oauthConfiguredCount === 3 ? 'All 3 secrets present' : 'Configure in Server Secrets'}
            </Chip>
          </div>

          <div className="space-y-2.5">
            {(primaryVars.length > 0
              ? primaryVars
              : PRIMARY_OAUTH_KEYS.map((key) => ({
                  key,
                  configured: false,
                  summary: 'Checking…',
                  required: true,
                }))
            ).map((item) => (
              <div
                key={item.key}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <KeyRound size={13} className="shrink-0 text-[var(--k-cyan)]" />
                    <span className="k-mono text-[12.5px] font-semibold text-[var(--k-t1)]">
                      {item.key}
                    </span>
                    <Chip tone={item.configured ? 'sage' : 'amber'} dot>
                      {item.configured ? 'Configured' : 'Missing'}
                    </Chip>
                  </div>
                  <div className="mt-1 k-caption">
                    {CREDENTIAL_DESCRIPTIONS[item.key] ?? item.summary}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div
                    aria-label={`${item.key} masked status`}
                    className="flex items-center gap-1.5 rounded-lg border border-[var(--k-line)] bg-[var(--k-surface)] px-3 py-1.5 k-mono text-[11.5px] text-[var(--k-t2)]"
                  >
                    <Lock size={11} className="text-[var(--k-t3)]" />
                    <span>{item.configured ? '••••••••••••••••••••' : 'Not set in env'}</span>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void copyKeyName(item.key)}
                    aria-label={`Copy ${item.key}`}
                  >
                    <Copy size={12} /> Copy key
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Security Notice explaining why browser inputs are intentionally absent */}
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[var(--k-cyan)]/20 bg-[var(--k-cyan-soft)]/40 px-3.5 py-3">
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-[var(--k-cyan)]" />
          <div className="text-[11.5px] leading-relaxed text-[var(--k-t2)]">
            <span className="font-semibold text-[var(--k-t1)]">Browser input protection:</span>{' '}
            Private OAuth client secrets and refresh tokens are never entered in browser form fields, stored in browser storage, or written to local files. Add these keys directly in{' '}
            <span className="font-semibold text-[var(--k-t1)]">AI Studio → Settings → Secrets</span>{' '}
            (or your server <span className="k-mono">.env</span>) so they stay strictly inside server-side{' '}
            <span className="k-mono">process.env</span>.
          </div>
        </div>
      </Panel>

      {/* Organization & Connector Parameters */}
      <Panel className="p-5">
        <SectionHead
          eyebrow="Connector Parameters"
          title="Organization, region, and write-safety controls."
          subtitle="Non-secret runtime parameters that govern which Zoho Books organization and data center the backend connects to."
        />

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {configVars.map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Server size={12} className="shrink-0 text-[var(--k-violet)]" />
                  <span className="k-mono text-[12px] font-semibold text-[var(--k-t1)] truncate">
                    {item.key}
                  </span>
                </div>
                <div className="mt-0.5 k-caption">{item.summary}</div>
              </div>
              <Chip tone={item.configured ? 'sage' : 'amber'} dot>
                {item.configured ? 'Configured' : 'Missing'}
              </Chip>
            </div>
          ))}
        </div>
      </Panel>

      {/* Live Handshake Verification & Guided Setup */}
      <Panel className="p-5">
        <SectionHead
          eyebrow="Verification & Setup"
          title="Verify server-side Zoho OAuth handshake."
          subtitle="Runs strictly on the backend using your server environment variables. No secrets or access tokens are ever returned to the client."
          action={
            <Button
              size="sm"
              variant="primary"
              onClick={() => void runConnectionTest()}
              disabled={testing}
            >
              <Wifi size={12} className={testing ? 'k-spin' : ''} />{' '}
              {testing ? 'Testing…' : 'Test Zoho connection'}
            </Button>
          }
        />

        {testResult ? (
          <div
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-3"
            role="status"
          >
            {testResult.connected ? (
              <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[var(--k-positive)]" />
            ) : (
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-[var(--k-amber)]" />
            )}
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-semibold text-[var(--k-t1)]">
                {testResult.connected ? 'Zoho OAuth handshake verified' : 'Server environment check complete'}
              </div>
              <div className="mt-0.5 k-caption">{testResult.message}</div>
              {testResult.missingKeys && testResult.missingKeys.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {testResult.missingKeys.map((k) => (
                    <Chip key={k} tone="amber">
                      {k}
                    </Chip>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        <ol className="mt-4 space-y-2 text-[11.5px] leading-relaxed text-[var(--k-t2)]">
          <li className="flex items-start gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5">
            <span className="k-mono mt-0.5 font-bold text-[var(--k-cyan)]">01</span>
            <span>
              Open <strong className="text-[var(--k-t1)]">AI Studio → Settings → Secrets</strong> (or your deployment environment manager) and add <span className="k-mono text-[var(--k-t1)]">ZOHO_CLIENT_ID</span>, <span className="k-mono text-[var(--k-t1)]">ZOHO_CLIENT_SECRET</span>, <span className="k-mono text-[var(--k-t1)]">ZOHO_REFRESH_TOKEN</span>, and <span className="k-mono text-[var(--k-t1)]">ZOHO_ORG_ID</span>.
            </span>
          </li>
          <li className="flex items-start gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5">
            <span className="k-mono mt-0.5 font-bold text-[var(--k-cyan)]">02</span>
            <span>
              Set <span className="k-mono text-[var(--k-t1)]">ZOHO_MODE=live</span> and <span className="k-mono text-[var(--k-t1)]">ZOHO_DC=in</span> (or your Zoho region), keeping <span className="k-mono text-[var(--k-t1)]">ZOHO_WRITE_ENABLED=false</span> until you are ready for human-approved ledger writes.
            </span>
          </li>
          <li className="flex items-start gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5">
            <span className="k-mono mt-0.5 font-bold text-[var(--k-cyan)]">03</span>
            <span>
              Click <strong className="text-[var(--k-t1)]">Test Zoho connection</strong> above to confirm the server can exchange your refresh token cleanly before syncing live books.
            </span>
          </li>
        </ol>
      </Panel>
    </div>
  );
};
