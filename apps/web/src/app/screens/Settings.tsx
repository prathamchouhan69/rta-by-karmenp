import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowUpRight,
  Check,
  Database,
  Palette,
  RefreshCw,
  ShieldCheck,
  Signal,
  Smartphone,
  Sparkles,
  LogOut,
  Lock,
  Building2,
  CircleHelp,
  SlidersHorizontal,
  MoonStar,
  Hash,
  Users,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../auth';
import { SHOWCASE_NAV_ITEMS } from '../nav';
import { useRouter } from '../router';
import { useWorkspace } from '../workspace';
import { useApp } from '../../context/AppContext';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { NumberingAndTemplateSettingsPanel } from '../components/documents/NumberingAndTemplateSettingsPanel';
import { TeamAndReadinessPanel } from '../components/settings/TeamAndReadinessPanel';
import { LaunchControlsPanel } from '../components/settings/LaunchControlsPanel';
import { SecretsManagementPanel } from '../components/settings/SecretsManagementPanel';
import { ZohoCredentialsModal } from '../components/settings/ZohoCredentialsModal';
import { SemanticColourLegend } from '../components/parity/ParityWidgets';
import { LOCALE_OPTIONS, useI18n } from '../i18n';
import { useDocumentSystem } from '../../lib/useDocumentSystem';
import { PWAInstallButton } from '../../components/InstallPrompt';
import { getAccessToken, getFirebaseUser, googleSignIn, googleSignOut, initGoogleAuth } from '../../lib/firebase';
import {
  DEV_UNLOCK_TAPS,
  isDevDiagnosticsEnabled,
  setDevDiagnosticsEnabled,
  subscribeDevDiagnostics,
} from '../../lib/dev-diagnostics';
import { isHapticsEnabled, setHapticsEnabled, triggerHaptic } from '../../lib/haptics';
import {
  Button,
  Chip,
  Modal,
  PageHeader,
  Panel,
  SectionHead,
  Switch,
} from '../ui';
import { cx } from '../format';
import type { Tone } from '../types';

type SettingsTab = 'appearance' | 'numbering' | 'workspace' | 'team' | 'launch' | 'secrets' | 'security' | 'data' | 'about';

export const SettingsScreen: React.FC = () => {
  const {
    themeMode,
    setThemeMode,
    isLocked,
    setIsLocked,
    reducedMotion,
    setReducedMotion,
    isStandalone,
    notificationPermission,
    requestNotificationPermission,
    sendLocalNotification,
  } = useApp();
  const { mode, authMethod, organization, signOut, exitDemo } = useAuth();
  const { locale, setLocale } = useI18n();
  const { source, refresh, loading, ledgerConnected, live, snapshot, notify } = useWorkspace();
  const docSystem = useDocumentSystem();
  const { navigate } = useRouter();
  const [tab, setTab] = useState<SettingsTab>(() => {
    if (typeof window === 'undefined') return 'appearance';
    const presetTab = window.sessionStorage.getItem('karm:settings-tab');
    if (presetTab && ['appearance', 'numbering', 'workspace', 'team', 'launch', 'secrets', 'security', 'data', 'about'].includes(presetTab)) {
      return presetTab as SettingsTab;
    }
    return 'appearance';
  });
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleConnected, setGoogleConnected] = useState<boolean>(() => Boolean(getAccessToken()));
  const [googleUser, setGoogleUser] = useState<User | null>(() => getFirebaseUser());
  const [signOutModalOpen, setSignOutModalOpen] = useState(false);
  const [zohoModalOpen, setZohoModalOpen] = useState(false);
  const [versionTaps, setVersionTaps] = useState(0);
  const [devDiagnosticsEnabled, setDevDiagnosticsState] = useState<boolean>(() => isDevDiagnosticsEnabled());
  const [hapticsOn, setHapticsOn] = useState<boolean>(() => isHapticsEnabled());
  useEffect(() => subscribeDevDiagnostics(setDevDiagnosticsState), []);
  const [pwaChecks, setPwaChecks] = useState<{ swActive: boolean; fontCacheReady: boolean; manifestLinked: boolean }>({
    swActive: false,
    fontCacheReady: false,
    manifestLinked: false,
  });
  const studio = themeMode === 'studio' || themeMode === 'day';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const manifestLinked = Boolean(document.querySelector('link[rel="manifest"]'));
    let active = true;
    const check = async () => {
      let swActive = false;
      let fontCacheReady = false;
      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          swActive = Boolean(reg?.active);
        }
        if ('caches' in window) {
          fontCacheReady = Boolean(await window.caches.match('/fonts/type.css', { ignoreSearch: true }));
        }
      } catch {
        // ignore unsupported browser storage APIs
      }
      if (active) setPwaChecks({ swActive, fontCacheReady, manifestLinked });
    };
    void check();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const presetTab = window.sessionStorage.getItem('karm:settings-tab');
    if (presetTab && ['appearance', 'numbering', 'workspace', 'team', 'secrets', 'security', 'data', 'about'].includes(presetTab)) {
      setTab(presetTab as SettingsTab);
      window.sessionStorage.removeItem('karm:settings-tab');
    }
  }, []);

  useEffect(() => {
    const syncGoogle = () => {
      setGoogleConnected(Boolean(getAccessToken()));
      setGoogleUser(getFirebaseUser());
    };
    const unsubscribe = initGoogleAuth(
      (user, token) => {
        setGoogleUser(user);
        setGoogleConnected(Boolean(token));
      },
      (user) => {
        setGoogleUser(user);
        setGoogleConnected(Boolean(getAccessToken()));
      },
    );
    window.addEventListener('karm:google-auth', syncGoogle);
    return () => {
      unsubscribe();
      window.removeEventListener('karm:google-auth', syncGoogle);
    };
  }, []);

  const operatorFullName = snapshot.operator === 'Karmen' ? 'Karmen Parmar' : snapshot.operator;
  const operatorInitials =
    operatorFullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'KM';
  const browserLabel =
    typeof navigator === 'undefined'
      ? 'Browser'
      : navigator.userAgent.includes('Firefox')
        ? 'Firefox'
        : navigator.userAgent.includes('Safari') && !navigator.userAgent.includes('Chrome')
          ? 'Safari'
          : 'Chrome';

  const themeOptions = [
    {
      id: 'signal' as const,
      name: 'Signal',
      tagline: 'Midnight navy · aqua cyan & soft violet',
      detail: 'Hero dark mode built on layered midnight navy surfaces with faint indigo-purple haze, periwinkle actions, violet highlights, and cool sky-blue confirmation states.',
      icon: Signal,
      swatches: ['#0c1018', '#38ccdc', '#9d86f5', '#eef3fc'],
    },
    {
      id: 'studio' as const,
      name: 'Studio',
      tagline: 'Cool alabaster navy · oceanic cyan & indigo',
      detail: 'Matching light mode keeping the same navy, cyan, and violet character with crisp ink and high contrast.',
      icon: Palette,
      swatches: ['#f2f5fa', '#0d7c8f', '#5a42c4', '#0f172a'],
    },
  ];

  return (
    <div className="space-y-5 xl:space-y-6">
      <PageHeader
        eyebrow="Settings · workspace"
        title={
          <>
            The workspace, <em>tuned.</em>
          </>
        }
        description="Appearance, session security, the Zoho connection and the honest limits of this console. Changes to appearance apply immediately and persist on this device."
        meta={
          <>
            <Chip tone={source === 'live' ? 'cyan' : source === 'practice' ? 'violet' : 'neutral'} dot>
              {source === 'live' ? 'Zoho live' : source === 'practice' ? 'Practice mode' : 'Demo workspace'}
            </Chip>
            <Chip tone="neutral">ṚTA OS 2.4</Chip>
            <Chip tone="violet">{studio ? 'Studio theme' : 'Signal theme'}</Chip>
          </>
        }
        actions={
          <Button onClick={() => void refresh()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'k-spin' : ''} /> Sync now
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <div className="flex flex-col gap-2">
          <Panel className="p-2">
            {[
              { id: 'appearance' as const, label: 'Appearance', icon: Palette },
              { id: 'numbering' as const, label: 'Numbering & templates', icon: Hash },
              { id: 'workspace' as const, label: 'Workspace', icon: Building2 },
              { id: 'team' as const, label: 'Team & Go-Live', icon: Users },
              { id: 'launch' as const, label: 'Launch Controls', icon: ShieldCheck },
              { id: 'secrets' as const, label: 'Secrets Management', icon: KeyRound },
              { id: 'security' as const, label: 'Security & session', icon: ShieldCheck },
              { id: 'data' as const, label: 'Data & sync', icon: Database },
              { id: 'about' as const, label: 'About ṚTA', icon: CircleHelp },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={cx(
                  'flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-[11px] font-semibold transition-colors',
                  tab === item.id
                    ? 'border-[var(--k-selected-line)] bg-[var(--k-selected)] text-[var(--k-cyan)]'
                    : 'border-transparent text-[var(--k-t2)] hover:bg-[var(--k-inset)] hover:text-[var(--k-t1)]',
                )}
              >
                <item.icon size={14} />
                {item.label}
              </button>
            ))}
          </Panel>

          <Panel className="p-4">
            <div className="k-eyebrow">active theme</div>
            <div className="mt-1.5 flex items-center gap-2">
              {studio ? <Palette size={14} className="text-[var(--k-violet)]" /> : <MoonStar size={14} className="text-[var(--k-cyan)]" />}
              <span className="text-[12px] font-semibold text-[var(--k-t1)]">{studio ? 'Studio' : 'Signal'}</span>
            </div>
            <p className="mt-1.5 k-caption">
              {studio ? 'Built for reading, thinking and client-facing work.' : 'Built for operations, dispatch and the night shift.'}
            </p>
          </Panel>
        </div>

        <div className="space-y-3">
          {tab === 'appearance' ? (
            <>
              <Panel className="p-5">
                <SectionHead
                  eyebrow="Theme"
                  title="Choose the room you work in."
                  subtitle="Both themes use the same information architecture. Only the light, type and tempo change."
                />
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {themeOptions.map((option) => {
                    const active = themeMode === option.id || (option.id === 'studio' && themeMode === 'day') || (option.id === 'signal' && themeMode === 'night');
                    return (
                      <button
                        key={option.id}
                        onClick={() => setThemeMode(option.id)}
                        className={cx(
                          'relative overflow-hidden rounded-2xl border p-4 text-left transition-[transform,opacity,background-color,border-color,color,box-shadow]',
                          active
                            ? 'border-[var(--k-cyan)]/40 shadow-[0_0_0_1px_color-mix(in_srgb,var(--k-cyan)_30%,transparent)]'
                            : 'border-[var(--k-line)] hover:border-[var(--k-line-strong)]',
                        )}
                      >
                        <div
                          className="relative mb-3 h-[74px] overflow-hidden rounded-xl border"
                          style={{
                            background: option.id === 'signal' ? '#0c1018' : '#f2f5fa',
                            borderColor: option.id === 'signal' ? 'rgba(214,224,245,0.12)' : 'rgba(15,23,42,0.10)',
                          }}
                        >
                          <div
                            className="absolute inset-y-0 left-0 w-[26%] border-r"
                            style={{
                              background: option.id === 'signal' ? '#090a0f' : '#eaf0f8',
                              borderColor: option.id === 'signal' ? 'rgba(214,224,245,0.09)' : 'rgba(15,23,42,0.08)',
                            }}
                          />
                          <div className="absolute left-[33%] top-3 h-2 w-[30%] rounded-full" style={{ background: option.id === 'signal' ? 'rgba(238,243,252,0.24)' : 'rgba(15,23,42,0.18)' }} />
                          <div className="absolute left-[33%] top-7 h-1.5 w-[22%] rounded-full" style={{ background: option.id === 'signal' ? 'rgba(184,196,217,0.28)' : 'rgba(15,23,42,0.10)' }} />
                          <div
                            className="absolute bottom-3 left-[33%] right-3 top-[46px] rounded-md"
                            style={{ background: option.id === 'signal' ? 'rgba(110,76,224,0.16)' : 'rgba(90,66,196,0.10)' }}
                          />
                          <div className="absolute bottom-3 left-[33%] right-3 flex items-center gap-1">
                            {[38, 58, 44, 70, 52, 82].map((value, index) => (
                              <span
                                key={index}
                                className="flex-1 rounded-sm"
                                style={{
                                  height: `${value * 0.25}px`,
                                  background: option.id === 'signal' ? (index === 5 ? '#38ccdc' : 'rgba(157,134,245,0.62)') : (index === 5 ? '#0d7c8f' : 'rgba(90,66,196,0.45)'),
                                }}
                              />
                            ))}
                          </div>
                          <div
                            className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full"
                            style={{ background: option.swatches[1], color: option.id === 'signal' ? '#05141a' : '#ffffff', fontSize: 9 }}
                          >
                            <option.icon size={11} />
                          </div>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[12px] font-bold text-[var(--k-t1)]">{option.name}</span>
                          {active ? <Chip tone="cyan" dot>active</Chip> : null}
                        </div>
                        <div className="mt-0.5 k-caption">{option.tagline}</div>
                        <p className="mt-2 text-[10px] leading-relaxed k-muted">{option.detail}</p>
                        <div className="mt-3 flex items-center gap-1.5">
                          {option.swatches.map((swatch) => (
                            <span key={swatch} className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ background: swatch }} />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Panel>

              <Panel className="p-5">
                <SectionHead eyebrow="Comfort" title="Motion and density." />
                <div className="mt-4 divide-y divide-[var(--k-line)]">
                  <div className="flex items-center justify-between gap-4 py-3 first:pt-0">
                    <div>
                      <div className="text-[11px] font-semibold text-[var(--k-t1)]">Reduced motion</div>
                      <div className="mt-0.5 k-caption">Calm the marquee and decorative transitions.</div>
                    </div>
                    <Switch checked={reducedMotion} onChange={setReducedMotion} label="Reduced motion" />
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <div>
                      <div className="text-[11px] font-semibold text-[var(--k-t1)]">Interface density</div>
                      <div className="mt-0.5 k-caption">Comfortable spacing is used across the console.</div>
                    </div>
                    <Chip tone="neutral">comfortable</Chip>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <div>
                      <div className="text-[11px] font-semibold text-[var(--k-t1)]">Numeric style</div>
                      <div className="mt-0.5 k-caption">Indian grouping and lakh/crore compaction.</div>
                    </div>
                    <Chip tone="cyan">en-IN</Chip>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <div>
                      <div className="text-[11px] font-semibold text-[var(--k-t1)]">Language (UK English / Hinglish / हिन्दी)</div>
                      <div className="mt-0.5 k-caption">Applies across Books Hub, explainers, and guides with Indian formats (₹, DD-MM-YYYY, IST).</div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {LOCALE_OPTIONS.map((opt) => (
                        <Button
                          key={opt.id}
                          size="sm"
                          variant={locale === opt.id ? 'primary' : 'default'}
                          onClick={() => setLocale(opt.id)}
                        >
                          {opt.native}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3 last:pb-0">
                    <div>
                      <div className="text-[11px] font-semibold text-[var(--k-t1)]">Desktop &amp; mobile app</div>
                      <div className="mt-0.5 k-caption">Install ṚTA by KARM for full-screen standalone access.</div>
                    </div>
                    <PWAInstallButton compact />
                  </div>
                </div>
              </Panel>

              <Panel className="p-5">
                <SectionHead
                  eyebrow="Semantic Colour Legend"
                  title="One colour, one meaning."
                  action={
                    <Button size="sm" variant="primary" onClick={() => navigate('parity')}>
                      Open Books Hub (19 modules) <ArrowUpRight size={12} />
                    </Button>
                  }
                />
                <div className="mt-4">
                  <SemanticColourLegend />
                </div>
              </Panel>
            </>
          ) : null}

          {tab === 'workspace' ? (
            <>
              <Panel className="p-5">
                <SectionHead
                  eyebrow="Organisation"
                  title={organization?.name ?? 'Karm Enterprises'}
                  subtitle="The legal and operating identity used across documents, invoices and reports."
                  action={<Button size="sm" onClick={() => navigate('documents')}>Document identity <ArrowUpRight size={11} /></Button>}
                />
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {[
                    ['Legal name', organization?.name ?? 'Karm Enterprises'],
                    ['GSTIN', '23AAGCK9921D1Z4'],
                    ['State / place of supply', 'Madhya Pradesh (23)'],
                    ['Financial year', 'April 2026 – March 2027'],
                    ['Registered address', 'Kolar Quarry, Sehore district, MP 466001'],
                    ['Books platform', mode === 'demo' ? 'Demo adapter · Zoho series' : 'Zoho Books India'],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                      <div className="k-eyebrow">{label}</div>
                      <div className="mt-1 text-[11px] font-medium text-[var(--k-t1)]">{value}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5">
                  <Building2 size={13} className="text-[var(--k-t3)]" />
                  <span className="k-caption text-[var(--k-t2)]">Changes to legal identity require a fresh Zoho Books sync and a document series review.</span>
                </div>
              </Panel>

              <Panel className="p-5">
                <SectionHead eyebrow="Operator" title="Who is holding the console." />
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--k-violet)]/25 bg-[var(--k-violet-soft)] text-[13px] font-bold text-[var(--k-violet)]">
                      {operatorInitials}
                    </span>
                    <div>
                      <div className="text-[12px] font-bold text-[var(--k-t1)]">{operatorFullName}</div>
                      <div className="mt-0.5 k-caption">Owner · full operating authority</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Chip tone="cyan" dot>session active</Chip>
                    <Button size="sm" onClick={() => notify('Profile editing is managed by the workspace owner account.', 'info')}>
                      Edit profile
                    </Button>
                  </div>
                </div>
              </Panel>
            </>
          ) : null}

          {tab === 'security' ? (
            <>
              <Panel className="p-5">
                <SectionHead
                  eyebrow="Session"
                  title="Lock it before you walk away."
                  subtitle="This console holds commercial and personal data. Locking is instant and local."
                />
                <div className="mt-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
                    <div>
                      <div className="text-[11px] font-semibold text-[var(--k-t1)]">Lock this session</div>
                      <div className="mt-0.5 k-caption">Uses your local device PIN saved in Operator Lock · overlay stays until unlocked.</div>
                    </div>
                    <Button onClick={() => setIsLocked(true)} disabled={isLocked}>
                      <Lock size={13} /> Lock now
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
                    <div>
                      <div className="text-[11px] font-semibold text-[var(--k-t1)]">Sign out</div>
                      <div className="mt-0.5 k-caption">
                        Returns to the workspace gate. {mode === 'demo' ? 'Leaves the demo workspace.' : 'Clears the local session token.'}
                      </div>
                    </div>
                    <Button onClick={() => setSignOutModalOpen(true)}>
                      <LogOut size={13} /> Sign out
                    </Button>
                  </div>
                  {mode === 'demo' ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-amber)]/20 bg-[var(--k-amber-soft)] p-3.5">
                      <div>
                        <div className="text-[11px] font-semibold text-[var(--k-amber)]">You are in the demo workspace</div>
                        <div className="mt-0.5 k-caption">All records are sample data. Sign in with a setup code for the practice ledger.</div>
                      </div>
                      <Button size="sm" onClick={() => { exitDemo(); navigate('login'); }}>
                        Leave demo
                      </Button>
                    </div>
                  ) : null}
                </div>
              </Panel>

              <Panel className="p-5">
                <SectionHead eyebrow="Safeguards" title="What protects the workspace." />
                <div className="mt-3 space-y-2.5">
                  {[
                    'Owner setup code exchanged for a short-lived bearer session.',
                    'Local token cleared on sign-out and rejected on boot if expired.',
                    'Automatic session lock after five minutes of inactivity.',
                    'Live accounting writes require a human approval inside Zoho Books.',
                    'No setup code, token or secret is ever rendered in the interface.',
                  ].map((line) => (
                    <div key={line} className="flex items-start gap-1.5 text-[10px] k-muted">
                      <Check size={11} className="mt-0.5 shrink-0 text-[var(--k-cyan)]" />
                      {line}
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5">
                  <Smartphone size={13} className="text-[var(--k-t3)]" />
                  <span className="k-caption">
                    This session · {browserLabel} · {isStandalone ? 'Installed PWA standalone' : 'Web browser'} · Bhopal · synced {snapshot.syncedAt}
                  </span>
                </div>
              </Panel>

              <Panel className="p-5">
                <SectionHead
                  eyebrow="Notifications & PWA"
                  title="System alerts & standalone display."
                  subtitle="On iPhone, web notifications require iOS 16.4+ and adding ṚTA by KARM to the Home Screen."
                />
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
                  <div>
                    <div className="text-[11px] font-semibold text-[var(--k-t1)]">
                      Notification permission:{' '}
                      <span className="k-mono text-[var(--k-cyan)]">{notificationPermission}</span>
                    </div>
                    <div className="mt-0.5 k-caption">
                      {notificationPermission === 'unsupported'
                        ? 'Notifications require an installed Home Screen PWA on iPhone or a desktop browser.'
                        : notificationPermission === 'granted'
                          ? 'Active — overdue invoices, expiry alerts and scan updates can notify this device.'
                          : 'Grant permission to receive local/PWA status notifications.'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {notificationPermission === 'granted' ? (
                      <Button
                        size="sm"
                        onClick={() => {
                          void sendLocalNotification('ṚTA by KARM', 'Live telemetry & Zoho Books alerts are active.');
                        }}
                      >
                        Send test alert
                      </Button>
                    ) : notificationPermission !== 'unsupported' ? (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          void requestNotificationPermission().then((res) => {
                            notify(`Notification permission: ${res}`, res === 'granted' ? 'success' : 'info');
                          });
                        }}
                      >
                        Enable alerts
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--k-t3)]">
                    iPhone 16 Pro &amp; Offline Readiness Checklist
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {[
                      {
                        label: 'Home Screen install',
                        value: isStandalone ? 'Installed (standalone)' : 'In browser — Share → Add to Home Screen',
                        ok: isStandalone,
                      },
                      {
                        label: 'Offline service worker',
                        value: pwaChecks.swActive ? 'Active & ready' : 'Not active yet',
                        ok: pwaChecks.swActive,
                      },
                      {
                        label: 'Web app manifest',
                        value: pwaChecks.manifestLinked ? 'Linked (ṚTA by KARM)' : 'Missing link',
                        ok: pwaChecks.manifestLinked,
                      },
                      {
                        label: 'Offline font cache',
                        value: pwaChecks.fontCacheReady ? 'Cached locally' : 'Will cache on reload',
                        ok: pwaChecks.fontCacheReady,
                      },
                      {
                        label: 'Notification opt-in',
                        value:
                          notificationPermission === 'granted'
                            ? 'Allowed by user'
                            : notificationPermission === 'denied'
                              ? 'Blocked in browser settings'
                              : notificationPermission === 'unsupported'
                                ? 'Requires installed iOS PWA / desktop'
                                : 'Not requested yet (manual opt-in)',
                        ok: notificationPermission === 'granted',
                      },
                      {
                        label: 'Reduced motion',
                        value: reducedMotion ? 'Enabled (calm UI)' : 'Standard motion active',
                        ok: true,
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="flex items-start justify-between gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5"
                      >
                        <div>
                          <div className="text-[11.5px] font-semibold text-[var(--k-t1)]">{item.label}</div>
                          <div className="mt-0.5 text-[10.5px] text-[var(--k-t3)]">{item.value}</div>
                        </div>
                        <span
                          className="mt-1 h-2 w-2 shrink-0 rounded-full"
                          style={{
                            background: item.ok ? 'var(--k-cyan)' : 'var(--k-amber)',
                          }}
                          aria-hidden="true"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </Panel>
            </>
          ) : null}

          {tab === 'data' ? (
            <>
              <Panel className="p-5">
                <SectionHead
                  eyebrow="Sources"
                  title="What this console is reading."
                  subtitle="Demo records are labelled here and throughout. A live Zoho ledger takes precedence when it returns substantive invoices."
                />
                <div className="mt-4 space-y-2">
                  {([
                    { name: 'Zoho Books', role: 'Invoices, bills, contacts, items', status: ledgerConnected ? 'connected' : mode === 'demo' ? 'not connected' : 'setup required', tone: ledgerConnected ? 'cyan' : 'amber' },
                    { name: 'Google Workspace', role: 'Drive, Sheets, Docs, Gmail, Calendar, Tasks, Forms, Chat, Contacts & Picker', status: googleConnected ? 'connected' : 'sign-in needed', tone: googleConnected ? 'cyan' : 'amber' },
                    { name: 'Flux operating layer', role: 'Briefing, health, source-grounded answers (full access)', status: 'available', tone: 'violet' },
                    { name: 'Dispatch telemetry', role: 'Fleet position and challan state', status: 'not configured', tone: 'amber' },
                    { name: 'Gates register', role: 'Statutory permissions and evidence', status: 'workspace', tone: 'cyan' },
                  ] as Array<{ name: string; role: string; status: string; tone: Tone }>).map((row) => (
                    <div key={row.name} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                      <div>
                        <div className="text-[11px] font-semibold text-[var(--k-t1)]">{row.name}</div>
                        <div className="mt-0.5 k-caption">{row.role}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Chip tone={row.tone}>{row.status}</Chip>
                        {row.name === 'Zoho Books' ? (
                          <Button
                            size="sm"
                            variant={ledgerConnected ? 'default' : 'primary'}
                            onClick={() => setZohoModalOpen(true)}
                          >
                            <KeyRound size={12} /> {ledgerConnected ? 'Update keys' : 'Configure'}
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
                  <div>
                    <div className="text-[11.5px] font-semibold text-[var(--k-t1)]">
                      {googleConnected ? `Google connected (${googleUser?.email ?? 'active session'})` : 'Google Workspace account'}
                    </div>
                    <div className="mt-0.5 k-caption">
                      Connect your Google account to open Drive, Sheets, Docs, Gmail, Calendar, Tasks, Forms, Chat, and Contacts.
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {googleConnected ? (
                      <>
                        <Button size="sm" variant="primary" onClick={() => navigate('workspace')}>
                          Open Google Workspace <ArrowUpRight size={12} />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            void googleSignOut().then(() => {
                              setGoogleConnected(false);
                              notify('Disconnected Google Workspace.', 'info');
                            });
                          }}
                        >
                          Disconnect
                        </Button>
                      </>
                    ) : (
                      <GoogleSignInButton
                        busy={googleBusy}
                        onClick={() => {
                          setGoogleBusy(true);
                          void googleSignIn()
                            .then(() => {
                              setGoogleConnected(true);
                              notify('Connected Google Workspace.', 'success');
                            })
                            .catch((err) => {
                              notify(err instanceof Error ? err.message : 'Google sign-in failed.', 'warning');
                            })
                            .finally(() => setGoogleBusy(false));
                        }}
                      />
                    )}
                  </div>
                </div>
              </Panel>

              <div className="grid gap-3 md:grid-cols-2">
                <Panel className="p-5">
                  <SectionHead eyebrow="Sync" title="The state of the ledger." />
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="k-faint">Mode</span>
                      <span className="font-semibold capitalize text-[var(--k-t1)]">{mode === 'demo' ? 'Demo workspace' : organization?.mode ?? mode}</span>
                    </div>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="k-faint">Last sync</span>
                      <span className="font-semibold text-[var(--k-t1)]">{snapshot.syncedAt}</span>
                    </div>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="k-faint">Invoice rows</span>
                      <span className="font-semibold text-[var(--k-t1)]">{snapshot.invoices.length}</span>
                    </div>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="k-faint">Live payload</span>
                      <span className="font-semibold text-[var(--k-t1)]">{live ? `${live.invoices.length} invoices` : 'not loaded'}</span>
                    </div>
                  </div>
                  <Button className="mt-3 w-full" size="sm" onClick={() => void refresh()} disabled={loading}>
                    <RefreshCw size={11} className={loading ? 'k-spin' : ''} /> Refresh from source
                  </Button>
                </Panel>

                <Panel className="p-5">
                  <SectionHead eyebrow="Boundary" title="What this console will not do." />
                  <ul className="mt-3 space-y-2 k-fineprint text-[var(--k-t2)]">
                    <li className="flex gap-2"><span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-[var(--k-rose)]" />It does not file GST returns or sign documents.</li>
                    <li className="flex gap-2"><span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-[var(--k-amber)]" />It does not move money or approve payments.</li>
                    <li className="flex gap-2"><span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-[var(--k-cyan)]" />It does not train on your data or share it with a third party.</li>
                  </ul>
                  <div className="mt-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5 k-fineprint">
                    Tax positions are management views only until the chartered accountant files them. Always verify live
                    figures against Zoho Books before a statutory submission.
                  </div>
                </Panel>
              </div>
            </>
          ) : null}

          {tab === 'about' ? (
            <div className="grid gap-3 md:grid-cols-2">
              <Panel className="p-5 md:col-span-2">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)]">
                        <img src="/karm-symbol-white.png" alt="" className="h-7 w-7 object-contain" />
                      </span>
                      <div>
                        <div className="k-brand text-[16px] text-[var(--k-t1)]">ṚTA <span className="k-brand-by text-[var(--k-t3)]">by</span> KARM</div>
                        <div className="k-mono text-[10.5px] uppercase tracking-[0.2em] text-[var(--k-cyan)]">living business operating system</div>
                      </div>
                    </div>
                    <p className="mt-3 max-w-[560px] text-[11.5px] leading-relaxed k-muted">
                      A calm operator console for Indian industrial businesses: Zoho Books finance, living project delivery,
                      dispatch, statutory gates and a source-grounded intelligence layer. Designed to be read, not merely
                      watched.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (devDiagnosticsEnabled) {
                        triggerHaptic('tap');
                        return;
                      }
                      const next = versionTaps + 1;
                      if (next >= DEV_UNLOCK_TAPS) {
                        setVersionTaps(0);
                        setDevDiagnosticsEnabled(true);
                        triggerHaptic('success');
                        notify('Developer diagnostics unlocked below.', 'success');
                      } else {
                        setVersionTaps(next);
                        if (next >= 4) {
                          triggerHaptic('tap');
                          notify(`${DEV_UNLOCK_TAPS - next} more taps to unlock developer diagnostics.`, 'info');
                        }
                      }
                    }}
                    className="text-right rounded-lg p-1 transition-colors hover:bg-[var(--k-inset)] active:scale-[0.97]"
                    aria-label="Application version 2.4.0"
                  >
                    <div className="k-mono text-[10.5px] uppercase tracking-[0.12em] k-faint">version</div>
                    <div className="mt-1 k-num text-[18px] font-semibold text-[var(--k-t1)]">2.4.0</div>
                    <div className="mt-0.5 text-[11px] k-faint">
                      {devDiagnosticsEnabled ? 'Diagnostics unlocked' : 'Bhopal · 2026'}
                    </div>
                  </button>
                </div>
              </Panel>

              <Panel className="p-5">
                <SectionHead eyebrow="Stack" title="Built plainly." />
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {[
                    ['Interface', 'React 18 + TypeScript'],
                    ['Styling', 'Tailwind + semantic CSS'],
                    ['Charts', 'Recharts'],
                    ['Icons', 'Proprietary KARM SVG'],
                    ['Ledger', 'Zoho Books API'],
                    ['Intelligence', 'Flux layer'],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
                      <div className="k-eyebrow">{label}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--k-t1)]">{value}</div>
                    </div>
                  ))}
                </div>
              </Panel>

              <Panel className="p-5">
                <SectionHead eyebrow="Credits" title="References & intent." />
                <div className="mt-3 space-y-2 text-[12px] leading-relaxed k-muted">
                  <div className="flex items-start gap-2">
                    <Sparkles size={11} className="mt-0.5 shrink-0 text-[var(--k-violet)]" />
                    <span>Merged from the KARM Studio and Signal interface directions.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Palette size={11} className="mt-0.5 shrink-0 text-[var(--k-cyan)]" />
                    <span>Types: Space Grotesk, Inter, JetBrains Mono, plus Noto Sans Devanagari for Hindi script and the KARM Brand Glyph for Ṛ.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <SlidersHorizontal size={11} className="mt-0.5 shrink-0 text-[var(--k-amber)]" />
                    <span>
                      {mode === 'demo'
                        ? 'Data: explicitly chosen demonstration workspace shaped on central-Indian aggregates operations.'
                        : 'Data: verbatim Zoho Books records from the connected organisation.'}
                    </span>
                  </div>
                </div>
                <div className="mt-3 border-t border-[var(--k-line)] pt-2.5 k-fineprint">
                  {mode === 'demo'
                    ? 'All company names, invoice numbers and amounts in the demo workspace are illustrative. Live data comes only from the connected Zoho organisation.'
                    : 'No sample or cached records replace a failed live sync. Figures come only from the connected Zoho organisation.'}
                </div>
              </Panel>

              {devDiagnosticsEnabled ? (
                <Panel className="p-5 sm:col-span-2" data-testid="dev-diagnostics-panel">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <SectionHead
                      eyebrow="Developer mode · hidden by default"
                      title="Tools & Diagnostics"
                      subtitle="Optional showcase and diagnostic screens kept out of your daily business sidebar."
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setDevDiagnosticsEnabled(false);
                        triggerHaptic('tap');
                        notify('Developer diagnostics hidden.', 'info');
                      }}
                    >
                      Hide diagnostics
                    </Button>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    {SHOWCASE_NAV_ITEMS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => {
                            triggerHaptic('select');
                            navigate(item.key);
                          }}
                          className="flex items-center gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-left transition-colors hover:border-[var(--k-cyan)]/40"
                        >
                          <Icon size={15} className="shrink-0 text-[var(--k-cyan)]" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[12.5px] font-semibold text-[var(--k-t1)]">{item.label}</span>
                            <span className="block truncate text-[11px] text-[var(--k-t3)]">{item.hint}</span>
                          </span>
                          <ArrowUpRight size={13} className="shrink-0 text-[var(--k-t3)]" />
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('select');
                        navigate('vitals');
                      }}
                      className="flex items-center gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-left transition-colors hover:border-[var(--k-cyan)]/40"
                    >
                      <Signal size={15} className="shrink-0 text-[var(--k-amber)]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-semibold text-[var(--k-t1)]">Web Vitals</span>
                        <span className="block truncate text-[11px] text-[var(--k-t3)]">Performance & frame metrics</span>
                      </span>
                      <ArrowUpRight size={13} className="shrink-0 text-[var(--k-t3)]" />
                    </button>
                  </div>
                </Panel>
              ) : null}
              <Panel className="p-5 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="k-eyebrow">Mobile touch feel</div>
                    <div className="mt-0.5 text-[13.5px] font-semibold text-[var(--k-t1)]">Tactile haptics</div>
                    <div className="mt-0.5 k-caption">
                      Subtle feedback on navigation, sync, and approval actions (automatically disabled when Reduced Motion is on).
                    </div>
                  </div>
                  <Switch
                    checked={hapticsOn}
                    onChange={(next) => {
                      setHapticsOn(next);
                      setHapticsEnabled(next);
                      if (next) triggerHaptic('select');
                      notify(next ? 'Tactile haptics enabled.' : 'Tactile haptics muted.', 'info');
                    }}
                    label="Tactile haptics"
                  />
                </div>
              </Panel>
            </div>
          ) : tab === 'team' ? (
            <TeamAndReadinessPanel
              operatorName={operatorFullName}
              notify={notify}
              onOpenSecrets={() => setTab('secrets')}
            />
          ) : tab === 'launch' ? (
            <LaunchControlsPanel notify={notify} />
          ) : tab === 'secrets' ? (
            <SecretsManagementPanel notify={notify} />
          ) : tab === 'numbering' ? (
            <NumberingAndTemplateSettingsPanel
              template={docSystem.state.template}
              company={docSystem.state.company}
              seriesList={docSystem.state.series}
              audit={docSystem.state.audit}
              onUpdateSeries={docSystem.updateSeries}
              onCreateSeries={docSystem.createSeries}
              onUpdateCompany={docSystem.updateCompany}
              onResetTemplate={docSystem.resetTemplate}
              onZohoSyncPreview={docSystem.zohoSyncPreview}
              onZohoSyncApply={docSystem.zohoSyncApply}
            />
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 k-caption">
        <span className="flex items-center gap-1.5"><ShieldCheck size={10} /> Settings apply to this session and device.</span>
        <span className="k-mono uppercase tracking-[0.12em]">ṚTA OS 2.4 · Bhopal · IST</span>
      </div>

      <Modal
        open={signOutModalOpen}
        onClose={() => setSignOutModalOpen(false)}
        title="Sign out of the workspace?"
        eyebrow="Session security"
        width={420}
      >
        <div className="space-y-4">
          <p className="text-[12px] leading-relaxed k-muted">
            {mode === 'demo'
              ? 'This exits the demo workspace and returns you to the workspace gate.'
              : 'This clears your local session and returns you to the workspace gate.'}
          </p>
          <div className="flex items-center justify-end gap-2">
            <Button variant="ghost" onClick={() => setSignOutModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setSignOutModalOpen(false);
                setIsLocked(false);
                if (mode === 'demo') {
                  exitDemo();
                  navigate('login');
                } else {
                  void signOut().then(() => navigate('login'));
                }
              }}
            >
              <LogOut size={13} /> Sign out
            </Button>
          </div>
        </div>
      </Modal>

      <ZohoCredentialsModal
        open={zohoModalOpen}
        onClose={() => setZohoModalOpen(false)}
        notify={notify}
        connected={ledgerConnected}
        runtimeConnected={authMethod === 'zoho_keys'}
        organizationName={organization?.name ?? null}
      />
    </div>
  );
};

export default SettingsScreen;
