import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Wifi,
  type LucideIcon,
} from 'lucide-react';
import { Button, Chip, Panel, SectionHead } from '../../ui';
import { cx } from '../../format';
import { useAuth } from '../../auth';
import { ZohoCredentialsModal } from './ZohoCredentialsModal';

export interface SecretVarStatus {
  key: string;
  configured: boolean;
  summary: string;
  required: boolean;
  sensitive?: boolean;
  description?: string;
}

export interface SecretSectionStatus {
  id: string;
  title: string;
  eyebrow: string;
  description: string;
  variables: SecretVarStatus[];
}

export interface AutoManagedDefault {
  label: string;
  value: string;
}

export interface SecretsTotals {
  totalKeys: number;
  configuredKeys: number;
  requiredMissing: number;
  sensitiveKeys: number;
  sensitiveConfigured: number;
  aiProvidersConfigured: number;
  zohoOauthConfigured: number;
  zohoRequiredTotal?: number;
  dbConfigured: boolean;
}

export interface ZohoTestResult {
  ok: boolean;
  connected: boolean;
  mode: string;
  dc: string;
  missingKeys?: string[];
  errorCode?: string | null;
  organizationMatched?: boolean;
  organizationName?: string | null;
  currencyCode?: string | null;
  country?: string | null;
  timeZone?: string | null;
  message: string;
  testedAt: string;
}

export interface SecretsStatusPayload {
  ok?: boolean;
  zohoMode: string;
  zohoDc?: string;
  runtimeZohoConnected?: boolean;
  allRequiredLiveSet: boolean;
  zohoConnection?: ZohoTestResult;
  variables: SecretVarStatus[];
  sections?: SecretSectionStatus[];
  autoManaged?: AutoManagedDefault[];
  totals?: SecretsTotals;
  checkedAt: string;
}

const SECTION_ICONS: Record<string, LucideIcon> = {
  zoho: KeyRound,
  'ai-providers': Sparkles,
};

export const SecretsManagementPanel: React.FC<{
  notify: (message: string, tone?: 'success' | 'warning' | 'info') => void;
}> = ({ notify }) => {
  const { disconnectZohoKeys } = useAuth();
  const [status, setStatus] = useState<SecretsStatusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ZohoTestResult | null>(null);
  const [testingAi, setTestingAi] = useState(false);
  const [zohoModalOpen, setZohoModalOpen] = useState(false);
  const [disconnectingZoho, setDisconnectingZoho] = useState(false);
  const [pingingIds, setPingingIds] = useState<Record<string, boolean>>({});
  const [providerHealthById, setProviderHealthById] = useState<
    Record<
      string,
      {
        id?: string;
        key: string;
        name: string;
        status: 'ok' | 'rejected' | 'limited' | 'error' | 'unreachable' | 'missing';
        httpStatus: number;
        latencyMs?: number;
        message: string;
      }
    >
  >({});
  const [aiProbeResults, setAiProbeResults] = useState<
    Array<{
      id?: string;
      key: string;
      name: string;
      status: 'ok' | 'rejected' | 'limited' | 'error' | 'unreachable' | 'missing';
      httpStatus: number;
      latencyMs?: number;
      message: string;
    }> | null
  >(null);
  const [routing, setRouting] = useState<{
    preferFreeFirst: boolean;
    configuredCount: number;
    enabledLiveCount: number;
    providers: Array<{
      id: string;
      name: string;
      envKey: string;
      configured: boolean;
      enabled: boolean;
      priorityRank: number;
      costTier: 'free' | 'credits' | 'paid';
      strengths: string;
      defaultModel: string;
      consoleUrl: string;
    }>;
  } | null>(null);
  const [savingRouting, setSavingRouting] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string>('all');
  const [query, setQuery] = useState('');

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const [res, routeRes] = await Promise.all([
        fetch('/api/business-os/secrets/status'),
        fetch('/api/business-os/ai/routing').catch(() => null),
      ]);
      if (res.ok) {
        const data = (await res.json()) as SecretsStatusPayload;
        if (data.ok) setStatus(data);
      }
      if (routeRes && routeRes.ok) {
        const rData = await routeRes.json();
        if (rData?.ok) setRouting(rData);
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

  const sections = useMemo<SecretSectionStatus[]>(() => {
    if (status?.sections && status.sections.length > 0) return status.sections;
    if (status?.variables && status.variables.length > 0) {
      return [
        {
          id: 'zoho',
          title: 'Zoho Books API Codes',
          eyebrow: 'Required Only · 4 Codes',
          description: 'Paste only these 4 Zoho Books codes in Secrets. Live read-only mode turns on automatically.',
          variables: status.variables,
        },
      ];
    }
    return [];
  }, [status]);

  const totals = useMemo<SecretsTotals>(() => {
    if (status?.totals) return status.totals;
    const allVars = sections.flatMap((s) => s.variables);
    const zohoKeys = ['ZOHO_ORG_ID', 'ZOHO_CLIENT_ID', 'ZOHO_CLIENT_SECRET', 'ZOHO_REFRESH_TOKEN'];
    return {
      totalKeys: allVars.length,
      configuredKeys: allVars.filter((v) => v.configured).length,
      requiredMissing: allVars.filter((v) => v.required && !v.configured).length,
      sensitiveKeys: allVars.filter((v) => v.sensitive).length,
      sensitiveConfigured: allVars.filter((v) => v.sensitive && v.configured).length,
      aiProvidersConfigured: 0,
      zohoOauthConfigured: zohoKeys.filter((k) => allVars.some((v) => v.key === k && v.configured)).length,
      zohoRequiredTotal: zohoKeys.length,
      dbConfigured: false,
    };
  }, [status, sections]);

  const autoManaged = useMemo<AutoManagedDefault[]>(() => {
    if (status?.autoManaged && status.autoManaged.length > 0) return status.autoManaged;
    return [
      { label: 'Zoho Mode', value: status?.zohoMode === 'live' ? 'Auto-live (read-only safe)' : 'Practice until 4 codes set' },
      { label: 'Zoho Region', value: `${status?.zohoDc ?? 'in'} (default: India)` },
      { label: 'Auth & Signing Keys', value: 'Auto-generated on server' },
      { label: 'Local Data Storage', value: 'Ready without external DB' },
    ];
  }, [status]);

  const visibleSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sections
      .filter((s) => activeSectionId === 'all' || s.id === activeSectionId)
      .map((s) => {
        if (!q) return s;
        return {
          ...s,
          variables: s.variables.filter(
            (v) =>
              v.key.toLowerCase().includes(q) ||
              (v.description ?? '').toLowerCase().includes(q) ||
              s.title.toLowerCase().includes(q),
          ),
        };
      })
      .filter((s) => s.variables.length > 0);
  }, [sections, activeSectionId, query]);

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify(label, 'success');
    } catch {
      notify('Clipboard unavailable — copy the key names directly from the list.', 'info');
    }
  };

  const copyMinimalTemplate = () => {
    const lines: string[] = [
      '# ṚTA by KARM — Minimal Setup (4 Zoho codes + optional AI agent keys)',
      '# Add values in AI Studio -> Settings -> Secrets or your server .env',
      '',
    ];
    for (const sec of sections) {
      lines.push(`# --- ${sec.title} ---`);
      for (const v of sec.variables) {
        lines.push(`${v.key}=`);
      }
      lines.push('');
    }
    void copyText(lines.join('\n'), `Copied minimal .env template (${totals.totalKeys} keys, empty placeholders).`);
  };

  const copySectionTemplate = (sec: SecretSectionStatus) => {
    const text = [`# ${sec.title}`, ...sec.variables.map((v) => `${v.key}=`)].join('\n');
    void copyText(text, `Copied ${sec.title} template (${sec.variables.length} keys).`);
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
      setStatus((prev) => (prev ? { ...prev, zohoConnection: data } : prev));
      notify(data.message, data.connected ? 'success' : 'warning');
    } catch {
      notify('Could not reach the server to test Zoho OAuth readiness.', 'warning');
    } finally {
      setTesting(false);
    }
  };

  const handleDisconnectZohoKeys = async () => {
    setDisconnectingZoho(true);
    try {
      await disconnectZohoKeys();
      setTestResult(null);
      notify('In-app Zoho keys cleared from server memory.', 'info');
      await loadStatus();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not clear in-app Zoho keys.', 'warning');
    } finally {
      setDisconnectingZoho(false);
    }
  };

  const runAiProbeTest = async () => {
    setTestingAi(true);
    try {
      const res = await fetch('/api/business-os/secrets/test-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        testedCount?: number;
        workingCount?: number;
        results?: Array<{
          id?: string;
          key: string;
          name: string;
          status: 'ok' | 'rejected' | 'limited' | 'error' | 'unreachable' | 'missing';
          httpStatus: number;
          latencyMs?: number;
          message: string;
        }>;
      };
      if (data.ok && Array.isArray(data.results)) {
        setAiProbeResults(data.results);
        setProviderHealthById((prev) => {
          const next = { ...prev };
          for (const r of data.results!) {
            next[r.id || r.key] = r;
            next[r.key] = r;
          }
          return next;
        });
        notify(
          `AI key check finished: ${data.workingCount ?? 0} of ${data.testedCount ?? 0} verified live.`,
          (data.workingCount ?? 0) === (data.testedCount ?? 0) ? 'success' : 'warning',
        );
      } else {
        notify('Could not run AI provider verification right now.', 'warning');
      }
    } catch {
      notify('Could not reach the server to test AI provider keys.', 'warning');
    } finally {
      setTestingAi(false);
    }
  };

  const pingSingleProvider = async (providerId: string, providerLabel: string) => {
    setPingingIds((prev) => ({ ...prev, [providerId]: true }));
    try {
      const res = await fetch(`/api/business-os/secrets/test-ai/${encodeURIComponent(providerId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        result?: {
          id?: string;
          key: string;
          name: string;
          status: 'ok' | 'rejected' | 'limited' | 'error' | 'unreachable' | 'missing';
          httpStatus: number;
          latencyMs?: number;
          message: string;
        };
      };
      if (data.ok && data.result) {
        const result = data.result;
        setProviderHealthById((prev) => ({
          ...prev,
          [providerId]: result,
          ...(result.id ? { [result.id]: result } : {}),
          [result.key]: result,
        }));
        setAiProbeResults((prev) => {
          if (!prev) return [result];
          const exists = prev.some((x) => (x.id && x.id === result.id) || x.key === result.key);
          return exists
            ? prev.map((x) => ((x.id && x.id === result.id) || x.key === result.key ? result : x))
            : [...prev, result];
        });
        notify(
          `${providerLabel}: ${result.message}`,
          result.status === 'ok' ? 'success' : 'warning',
        );
      } else {
        notify(`Could not ping ${providerLabel}.`, 'warning');
      }
    } catch {
      notify(`Could not reach server to ping ${providerLabel}.`, 'warning');
    } finally {
      setPingingIds((prev) => ({ ...prev, [providerId]: false }));
    }
  };

  const updateRouting = async (patch: {
    priorityOrder?: string[];
    disabledProviders?: string[];
    preferFreeFirst?: boolean;
  }) => {
    setSavingRouting(true);
    try {
      const res = await fetch('/api/business-os/ai/routing', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok) {
          setRouting(data);
          notify('AI failover routing updated.', 'success');
        }
      }
    } catch {
      notify('Could not save AI routing preferences.', 'warning');
    } finally {
      setSavingRouting(false);
    }
  };

  const moveProvider = (id: string, delta: -1 | 1) => {
    if (!routing) return;
    const order = routing.providers.map((p) => p.id);
    const idx = order.indexOf(id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= order.length) return;
    const next = [...order];
    const tmp = next[idx]!;
    next[idx] = next[target]!;
    next[target] = tmp;
    void updateRouting({ priorityOrder: next });
  };

  const toggleProviderEnabled = (id: string, currentlyEnabled: boolean) => {
    if (!routing) return;
    const currentDisabled = routing.providers.filter((p) => !p.enabled).map((p) => p.id);
    const nextDisabled = currentlyEnabled
      ? [...new Set([...currentDisabled, id])]
      : currentDisabled.filter((x) => x !== id);
    void updateRouting({ disabledProviders: nextDisabled });
  };

  const activeZoho = testResult ?? status?.zohoConnection ?? null;
  const activeDc = activeZoho?.dc ?? status?.zohoDc ?? 'in';
  const zohoRequiredTotal = totals.zohoRequiredTotal ?? 4;

  const copyZohoExchangeCommand = () => {
    const accountsHost = activeDc === 'ca' ? 'accounts.zohocloud.ca' : `accounts.zoho.${activeDc === 'au' ? 'com.au' : activeDc}`;
    const cmd = [
      `curl -X POST "https://${accountsHost}/oauth/v2/token" \\`,
      `  -d "grant_type=authorization_code" \\`,
      `  -d "client_id=<YOUR_ZOHO_CLIENT_ID>" \\`,
      `  -d "client_secret=<YOUR_ZOHO_CLIENT_SECRET>" \\`,
      `  -d "code=<YOUR_10_MIN_SELF_CLIENT_CODE>"`,
    ].join('\n');
    void copyText(cmd, 'Copied Zoho refresh_token exchange command (placeholders only).');
  };

  return (
    <div className="space-y-4">
      <Panel className="p-5">
        <SectionHead
          eyebrow="Secrets Management · Minimal Setup"
          title="Only Zoho codes & optional AI keys."
          subtitle="You only need your 4 Zoho Books API codes to connect live books — plus any AI agent API keys you want to use. All other backend keys are handled automatically."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={copyMinimalTemplate} disabled={sections.length === 0}>
                <Copy size={12} /> Copy minimal .env
              </Button>
              <Button size="sm" onClick={() => void loadStatus()} disabled={loading}>
                <RefreshCw size={12} className={loading ? 'k-spin' : ''} /> Refresh status
              </Button>
            </div>
          }
        />

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="k-eyebrow">Zoho Codes</div>
            <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-cyan)]">
              {totals.zohoOauthConfigured} / {zohoRequiredTotal}
            </div>
            <div className="mt-0.5 k-caption">Only keys required for live</div>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="k-eyebrow">Missing Required</div>
            <div
              className={cx(
                'mt-1 k-num text-[18px] font-bold',
                totals.requiredMissing > 0 ? 'text-[var(--k-amber)]' : 'text-[var(--k-positive)]',
              )}
            >
              {totals.requiredMissing}
            </div>
            <div className="mt-0.5 k-caption">
              {totals.requiredMissing === 0 ? 'Zoho ready for live' : 'Add in Settings → Secrets'}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="k-eyebrow">AI Agent Keys</div>
            <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-violet)]">
              {totals.aiProvidersConfigured}
            </div>
            <div className="mt-0.5 k-caption">Optional · add any you have</div>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="k-eyebrow">Everything Else</div>
            <div className="mt-1 k-num text-[18px] font-bold text-[var(--k-positive)]">Auto</div>
            <div className="mt-0.5 k-caption">Mode: {status?.zohoMode ?? 'practice'} · DC: {status?.zohoDc ?? 'in'}</div>
          </div>
        </div>

        {activeZoho?.connected ? (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-xl border px-3.5 py-3"
            style={{
              borderColor: 'color-mix(in srgb, var(--k-positive) 35%, transparent)',
              background: 'color-mix(in srgb, var(--k-positive) 10%, transparent)',
            }}
          >
            <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[var(--k-positive)]" />
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-semibold text-[var(--k-t1)]">
                Connected live to {activeZoho.organizationName || 'your Zoho Books account'}
              </div>
              <div className="mt-0.5 k-caption">
                {activeZoho.currencyCode ? `${activeZoho.currencyCode} · ` : ''}
                {activeZoho.country ? `${activeZoho.country} · ` : ''}
                Region: {activeDc.toUpperCase()} · Read-only safe mode active.
              </div>
            </div>
          </div>
        ) : activeZoho && activeZoho.errorCode && activeZoho.errorCode !== 'missing_keys' ? (
          <div
            role="status"
            className="mt-4 flex flex-col gap-2.5 rounded-xl border px-3.5 py-3 sm:flex-row sm:items-start sm:justify-between"
            style={{
              borderColor: 'color-mix(in srgb, var(--k-amber) 40%, transparent)',
              background: 'color-mix(in srgb, var(--k-amber) 10%, transparent)',
            }}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-[var(--k-amber)]" />
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-semibold text-[var(--k-t1)]">
                  Zoho Books rejected credentials ({activeZoho.errorCode})
                </div>
                <div className="mt-0.5 k-caption">{activeZoho.message}</div>
              </div>
            </div>
            {activeZoho.errorCode === 'invalid_code' ? (
              <Button size="sm" onClick={copyZohoExchangeCommand} className="shrink-0">
                <Copy size={12} /> Copy exchange command
              </Button>
            ) : null}
          </div>
        ) : null}

        <div className="mt-4 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-start gap-2.5">
              <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[var(--k-cyan)]" />
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-[var(--k-t1)]">
                  Connect Zoho Books inside the app
                </div>
                <div className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--k-t3)]">
                  Paste your 4 Zoho Books codes below to sign in live without editing server env files. Held in server memory only—never saved in browser storage or returned back.
                </div>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {status?.runtimeZohoConnected ? (
                <Button
                  size="sm"
                  onClick={() => void handleDisconnectZohoKeys()}
                  disabled={disconnectingZoho}
                >
                  {disconnectingZoho ? 'Clearing…' : 'Disconnect keys'}
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="primary"
                data-testid="open-zoho-credentials-modal"
                onClick={() => setZohoModalOpen(true)}
              >
                <KeyRound size={12} />
                {activeZoho?.connected ? 'Update Zoho keys' : 'Configure Zoho keys'}
              </Button>
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-3 border-t border-[var(--k-line)] pt-4">
          <div className="relative max-w-md">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--k-t3)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter key name (e.g. ZOHO, GEMINI, XAI, PERPLEXITY, SARVAM)…"
              aria-label="Search secret key names"
              className="k-input w-full !pl-9"
            />
          </div>

          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Secret key sections">
            <button
              type="button"
              role="tab"
              aria-selected={activeSectionId === 'all'}
              onClick={() => setActiveSectionId('all')}
              className={cx(
                'rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]',
                activeSectionId === 'all'
                  ? 'border-[var(--k-cyan)] text-[var(--k-t1)]'
                  : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:text-[var(--k-t1)]',
              )}
              style={activeSectionId === 'all' ? { background: 'color-mix(in srgb, var(--k-cyan) 14%, transparent)' } : undefined}
            >
              All ({totals.configuredKeys}/{totals.totalKeys})
            </button>
            {sections.map((sec) => {
              const Icon = SECTION_ICONS[sec.id] ?? KeyRound;
              const active = activeSectionId === sec.id;
              const setCount = sec.variables.filter((v) => v.configured).length;
              return (
                <button
                  key={sec.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveSectionId(sec.id)}
                  className={cx(
                    'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]',
                    active
                      ? 'border-[var(--k-cyan)] text-[var(--k-t1)]'
                      : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:text-[var(--k-t1)]',
                  )}
                  style={active ? { background: 'color-mix(in srgb, var(--k-cyan) 14%, transparent)' } : undefined}
                >
                  <Icon size={12} />
                  <span>{sec.title}</span>
                  <span className="k-mono text-[10.5px] opacity-75">
                    {setCount}/{sec.variables.length}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </Panel>

      {visibleSections.map((sec) => {
        const Icon = SECTION_ICONS[sec.id] ?? KeyRound;
        const setCount = sec.variables.filter((v) => v.configured).length;
        const reqMissing = sec.variables.filter((v) => v.required && !v.configured).length;
        return (
          <Panel key={sec.id} className="p-5">
            <SectionHead
              eyebrow={`${sec.eyebrow} · ${setCount}/${sec.variables.length} configured`}
              title={sec.title}
              subtitle={sec.description}
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <Chip tone={reqMissing > 0 ? 'amber' : setCount > 0 ? 'sage' : 'neutral'} dot>
                    {reqMissing > 0 ? `${reqMissing} missing` : setCount > 0 ? 'Active' : 'Optional'}
                  </Chip>
                  <Button size="sm" onClick={() => copySectionTemplate(sec)}>
                    <Copy size={12} /> Copy section
                  </Button>
                </div>
              }
            />

            <div className="mt-4 space-y-2">
              {sec.variables.map((item) => (
                <div
                  key={item.key}
                  className="flex flex-col gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Icon size={13} className="shrink-0 text-[var(--k-cyan)]" />
                      <span className="k-mono break-all text-[12.5px] font-semibold text-[var(--k-t1)]">
                        {item.key}
                      </span>
                      <Chip tone={item.configured ? 'sage' : item.required ? 'amber' : 'neutral'} dot>
                        {item.configured ? 'Configured' : item.required ? 'Needed' : 'Optional'}
                      </Chip>
                      {item.required ? <Chip tone="violet">Zoho Required</Chip> : null}
                    </div>
                    <div className="mt-1 k-caption">{item.description ?? item.summary}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <div
                      aria-label={`${item.key} masked status`}
                      className="flex items-center gap-1.5 rounded-lg border border-[var(--k-line)] bg-[var(--k-surface)] px-2.5 py-1.5 k-mono text-[11px] text-[var(--k-t2)]"
                    >
                      <Lock size={11} className="shrink-0 text-[var(--k-t3)]" />
                      <span>
                        {item.configured
                          ? item.sensitive === false
                            ? item.summary
                            : '••••••••••••••••'
                          : 'Not set in env'}
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void copyText(item.key, `Copied key name ${item.key}.`)}
                      aria-label={`Copy ${item.key}`}
                    >
                      <Copy size={12} /> Copy key
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        );
      })}

      {!loading && visibleSections.length === 0 ? (
        <Panel className="p-6 text-center">
          <p className="text-[13px] k-muted">No secret keys matched &ldquo;{query}&rdquo;.</p>
        </Panel>
      ) : null}

      <Panel className="p-5">
        <SectionHead
          eyebrow="No Extra Keys Needed"
          title="Handled automatically on the server."
          subtitle="You do not need to configure databases, signing keys, vaults, or Zoho mode flags — safe defaults are applied automatically."
        />
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {autoManaged.map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5"
            >
              <div className="k-eyebrow">{item.label}</div>
              <div className="mt-0.5 text-[12px] font-semibold text-[var(--k-t1)]">{item.value}</div>
            </div>
          ))}
        </div>
      </Panel>

      {routing ? (
        <Panel className="p-5">
          <SectionHead
            eyebrow="Multi-Provider Auto-Failover"
            title="Live AI Routing & Key Rotation"
            subtitle="Reorder priority or pause any provider used across the app and Flux. Key values are always rotated in each provider's console and pasted into AI Studio → Settings → Secrets (never in browser forms)."
            action={
              <Button
                size="sm"
                variant={routing.preferFreeFirst ? 'primary' : 'default'}
                disabled={savingRouting}
                onClick={() => void updateRouting({ preferFreeFirst: !routing.preferFreeFirst })}
              >
                {routing.preferFreeFirst ? 'Free-tier first: ON' : 'Free-tier first: OFF'}
              </Button>
            }
          />
          <div className="mt-4 space-y-2">
            {routing.providers
              .filter((p) => p.configured)
              .map((p, idx, arr) => {
                const health = providerHealthById[p.id] ?? providerHealthById[p.envKey];
                const isPinging = Boolean(pingingIds[p.id]);
                return (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="k-mono text-[10.5px] text-[var(--k-t3)]">#{idx + 1}</span>
                        <span className="text-[12.5px] font-semibold text-[var(--k-t1)]">{p.name}</span>
                        <Chip tone={p.costTier === 'free' ? 'cyan' : p.costTier === 'credits' ? 'violet' : 'neutral'}>
                          {p.costTier}
                        </Chip>
                        {health ? (
                          <Chip
                            tone={
                              health.status === 'ok'
                                ? 'cyan'
                                : health.status === 'limited'
                                  ? 'amber'
                                  : 'rose'
                            }
                          >
                            {health.status === 'ok'
                              ? `LIVE${health.latencyMs ? ` · ${health.latencyMs} ms` : ''}`
                              : health.status === 'limited'
                                ? `LIMITED · HTTP ${health.httpStatus}`
                                : health.status === 'rejected'
                                  ? `REJECTED · HTTP ${health.httpStatus}`
                                  : health.status === 'missing'
                                    ? 'NOT SET'
                                    : `HTTP ${health.httpStatus || 'ERR'}`}
                          </Chip>
                        ) : null}
                        <span className="k-mono text-[10px] text-[var(--k-t3)]">{p.defaultModel}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--k-t3)]">
                        {health ? health.message : p.strengths}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        size="sm"
                        aria-label={`Ping ${p.name}`}
                        disabled={isPinging}
                        onClick={() => void pingSingleProvider(p.id, p.name)}
                      >
                        <Wifi size={12} className={isPinging ? 'k-spin' : ''} />{' '}
                        {isPinging ? 'Pinging…' : 'Ping'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Move ${p.name} up`}
                        disabled={savingRouting || idx === 0}
                        onClick={() => moveProvider(p.id, -1)}
                      >
                        <ArrowUp size={12} />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Move ${p.name} down`}
                        disabled={savingRouting || idx === arr.length - 1}
                        onClick={() => moveProvider(p.id, 1)}
                      >
                        <ArrowDown size={12} />
                      </Button>
                      <Button
                        size="sm"
                        variant={p.enabled ? 'default' : 'ghost'}
                        disabled={savingRouting}
                        onClick={() => toggleProviderEnabled(p.id, p.enabled)}
                      >
                        {p.enabled ? 'Enabled' : 'Paused'}
                      </Button>
                      <a
                        href={p.consoleUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--k-line)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--k-cyan)] hover:bg-[var(--k-panel)]"
                      >
                        Rotate key <ExternalLink size={11} />
                      </a>
                    </div>
                  </div>
                );
              })}
          </div>
        </Panel>
      ) : null}

      <Panel className="p-5">
        <SectionHead
          eyebrow="Verification & Handshake"
          title="Test your 4 Zoho codes."
          subtitle="Runs strictly on the backend using your server environment variables. No secrets or access tokens are ever returned to the client."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                onClick={() => void runAiProbeTest()}
                disabled={testingAi || totals.aiProvidersConfigured === 0}
              >
                <Sparkles size={12} className={testingAi ? 'k-spin' : ''} />{' '}
                {testingAi ? 'Testing AI…' : 'Test AI keys'}
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => void runConnectionTest()}
                disabled={testing}
              >
                <Wifi size={12} className={testing ? 'k-spin' : ''} />{' '}
                {testing ? 'Testing…' : 'Test Zoho connection'}
              </Button>
            </div>
          }
        />

        {aiProbeResults ? (
          <div className="mt-4 space-y-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5" role="status">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[12px] font-semibold text-[var(--k-t1)]">
                AI Provider Verification ({aiProbeResults.filter((r) => r.status === 'ok').length}/{aiProbeResults.length} verified live)
              </div>
              <Chip tone={aiProbeResults.every((r) => r.status === 'ok') ? 'cyan' : 'amber'}>
                Zero-cost auth check
              </Chip>
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {aiProbeResults.map((r) => {
                const targetId = r.id || r.key;
                const isPinging = Boolean(pingingIds[targetId]);
                return (
                  <div
                    key={r.key}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--k-line)] bg-[var(--k-panel)] px-2.5 py-1.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[11.5px] font-semibold text-[var(--k-t1)]">{r.name}</div>
                      <div className="truncate k-mono text-[10px] text-[var(--k-t3)]">
                        {r.key}
                        {r.latencyMs ? ` · ${r.latencyMs} ms` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Chip tone={r.status === 'ok' ? 'cyan' : r.status === 'limited' ? 'amber' : 'rose'}>
                        {r.status === 'ok' ? 'Live' : r.status === 'limited' ? 'Limited' : `HTTP ${r.httpStatus || 'err'}`}
                      </Chip>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Re-ping ${r.name}`}
                        disabled={isPinging}
                        onClick={() => void pingSingleProvider(targetId, r.name)}
                      >
                        <RefreshCw size={11} className={isPinging ? 'k-spin' : ''} />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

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
              Copy the 4 Zoho key names above (<span className="k-mono">ZOHO_ORG_ID</span>, <span className="k-mono">ZOHO_CLIENT_ID</span>, <span className="k-mono">ZOHO_CLIENT_SECRET</span>, <span className="k-mono">ZOHO_REFRESH_TOKEN</span>) and optionally any AI agent API key you have.
            </span>
          </li>
          <li className="flex items-start gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5">
            <span className="k-mono mt-0.5 font-bold text-[var(--k-cyan)]">02</span>
            <span>
              Paste the values inside <strong className="text-[var(--k-t1)]">AI Studio → Settings → Secrets</strong> (or your server <span className="k-mono">.env</span>). Live read-only mode turns on automatically — no other keys needed.
            </span>
          </li>
          <li className="flex items-start gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5">
            <span className="k-mono mt-0.5 font-bold text-[var(--k-cyan)]">03</span>
            <span>
              Return here and click <strong className="text-[var(--k-t1)]">Refresh status</strong> and <strong className="text-[var(--k-t1)]">Test Zoho connection</strong> to verify live OAuth.
            </span>
          </li>
        </ol>
      </Panel>

      <ZohoCredentialsModal
        open={zohoModalOpen}
        onClose={() => setZohoModalOpen(false)}
        notify={notify}
        connected={Boolean(activeZoho?.connected)}
        runtimeConnected={Boolean(status?.runtimeZohoConnected)}
        organizationName={activeZoho?.organizationName ?? null}
        currencyCode={activeZoho?.currencyCode ?? null}
        country={activeZoho?.country ?? null}
        defaultDc={activeDc}
        onConnected={async () => {
          setTestResult(null);
          await loadStatus();
        }}
        onDisconnected={async () => {
          setTestResult(null);
          await loadStatus();
        }}
      />
    </div>
  );
};
