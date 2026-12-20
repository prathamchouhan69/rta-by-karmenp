import React, { Suspense, lazy, useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthProvider, useAuth } from './app/auth';
import { RouterProvider, useRouter } from './app/router';
import { WorkspaceProvider } from './app/workspace';
import { I18nProvider } from './app/i18n';
import { Shell } from './app/Shell';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { startWebVitalsMonitor } from './lib/web-vitals';
import { CommandDeckScreen } from './app/screens/CommandDeck';
import { AmbientCanvas } from './world/AmbientCanvas';
import { InstallCoach } from './app/components/InstallCoach';
import { SwUpdateToast } from './app/components/SwUpdateToast';
import { KarmParticleLoader } from './motion/KarmParticleLoader';

const CHUNK_RELOAD_KEY = 'karm_chunk_reload_ts';

function isDynamicImportError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /dynamically imported module|failed to fetch|importing a module script failed|outdated optimize dep/i.test(msg);
}

function lazyWithRetry<T extends React.ComponentType<Record<string, never>>>(
  importer: () => Promise<{ default: T }>,
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await importer();
    } catch (firstErr) {
      if (isDynamicImportError(firstErr)) {
        await new Promise((r) => setTimeout(r, 250));
        try {
          return await importer();
        } catch (secondErr) {
          try {
            const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
            if (Date.now() - lastReload > 15_000) {
              sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
              window.location.reload();
              return await new Promise<{ default: T }>(() => {});
            }
          } catch {
            /* ignore storage restrictions */
          }
          throw secondErr;
        }
      }
      throw firstErr;
    }
  });
}

const LoginScreen = lazyWithRetry(() => import('./app/screens/Login').then((mod) => ({ default: mod.LoginScreen })));
const DashboardScreen = lazyWithRetry(() => import('./app/screens/Dashboard').then((mod) => ({ default: mod.DashboardScreen })));
const MoneyScreen = lazyWithRetry(() => import('./app/screens/Money').then((mod) => ({ default: mod.MoneyScreen })));
const ZohoParityScreen = lazyWithRetry(() => import('./app/screens/ZohoParity').then((mod) => ({ default: mod.ZohoParityScreen })));
const ProjectsScreen = lazyWithRetry(() => import('./app/screens/Projects').then((mod) => ({ default: mod.ProjectsScreen })));
const FleetScreen = lazyWithRetry(() => import('./app/screens/Fleet').then((mod) => ({ default: mod.FleetScreen })));
const MaterialsScreen = lazyWithRetry(() => import('./app/screens/Materials').then((mod) => ({ default: mod.MaterialsScreen })));
const GatesScreen = lazyWithRetry(() => import('./app/screens/Gates').then((mod) => ({ default: mod.GatesScreen })));
const PeopleScreen = lazyWithRetry(() => import('./app/screens/People').then((mod) => ({ default: mod.PeopleScreen })));
const ClientsScreen = lazyWithRetry(() => import('./app/screens/Clients').then((mod) => ({ default: mod.ClientsScreen })));
const CustomersScreen = lazyWithRetry(() => import('./app/screens/Customers').then((mod) => ({ default: mod.CustomersScreen })));
const VendorsScreen = lazyWithRetry(() => import('./app/screens/Vendors').then((mod) => ({ default: mod.VendorsScreen })));
const DocumentsScreen = lazyWithRetry(() => import('./app/screens/Documents').then((mod) => ({ default: mod.DocumentsScreen })));
const ChartsScreen = lazyWithRetry(() => import('./app/screens/Charts').then((mod) => ({ default: mod.ChartsScreen })));
const AtlasScreen = lazyWithRetry(() => import('./app/screens/Atlas').then((mod) => ({ default: mod.AtlasScreen })));
const WorkspaceScreen = lazyWithRetry(() => import('./app/screens/Workspace').then((mod) => ({ default: mod.WorkspaceScreen })));
const FluxScreen = lazyWithRetry(() => import('./app/screens/Flux').then((mod) => ({ default: mod.FluxScreen })));
const GalleryScreen = lazyWithRetry(() => import('./app/screens/Gallery').then((mod) => ({ default: mod.GalleryScreen })));
const MotionLabScreen = lazyWithRetry(() => import('./app/screens/MotionLab').then((mod) => ({ default: mod.MotionLabScreen })));
const SelfTestScreen = lazyWithRetry(() => import('./app/screens/SelfTest').then((mod) => ({ default: mod.SelfTestScreen })));
const LockScreen = lazyWithRetry(() => import('./app/screens/Lock').then((mod) => ({ default: mod.LockScreen })));
const SettingsScreen = lazyWithRetry(() => import('./app/screens/Settings').then((mod) => ({ default: mod.SettingsScreen })));
const WebVitalsScreen = lazyWithRetry(() => import('./app/screens/WebVitals').then((mod) => ({ default: mod.WebVitalsScreen })));

const BootSplash: React.FC = () => {
  const { themeMode } = useApp();
  const studio = themeMode === 'studio' || themeMode === 'day';
  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden px-6"
      style={{ background: studio ? '#eee8f5' : '#050508', color: studio ? '#1a1424' : '#f2f2f7' }}
      role="status"
      aria-live="polite"
      aria-label="Opening the ṚTA by KARM workspace"
    >
      <div className="relative flex flex-col items-center text-center">
        <div className="k-brand mt-4 text-[22px]">
          ṚTA <span className="k-brand-by opacity-65">by</span> KARM
        </div>
        <p className="font-interface mt-3 text-[12.5px] font-medium opacity-65">Opening the operating deck…</p>
      </div>
    </div>
  );
};

const ModuleFallback: React.FC = () => (
  <div className="k-panel flex min-h-[320px] items-center justify-center p-8" role="status" aria-live="polite">
    <div className="flex flex-col items-center gap-3 text-center">
      <KarmParticleLoader active size={34} tone="cyan" />
      <span className="k-mono text-[11px] font-semibold uppercase tracking-[0.15em] text-[var(--k-t3)]">
        Loading module
      </span>
    </div>
  </div>
);

const ScreenSwitch: React.FC = () => {
  const { route } = useRouter();

  switch (route.key) {
    case 'dashboard':
      return <DashboardScreen />;
    case 'money':
      return <MoneyScreen />;
    case 'parity':
      return <ZohoParityScreen />;
    case 'projects':
      return <ProjectsScreen />;
    case 'fleet':
      return <FleetScreen />;
    case 'materials':
      return <MaterialsScreen />;
    case 'gates':
      return <GatesScreen />;
    case 'people':
      return <PeopleScreen />;
    case 'clients':
      return <ClientsScreen />;
    case 'customers':
      return <CustomersScreen />;
    case 'vendors':
      return <VendorsScreen />;
    case 'documents':
      return <DocumentsScreen />;
    case 'charts':
      return <ChartsScreen />;
    case 'atlas':
      return <AtlasScreen />;
    case 'workspace':
      return <WorkspaceScreen />;
    case 'flux':
    case 'agent':
      return <FluxScreen />;
    case 'gallery':
      return <GalleryScreen />;
    case 'motion-lab':
      return <MotionLabScreen />;
    case 'selftest':
      return <SelfTestScreen />;
    case 'lock':
      return <LockScreen />;
    case 'settings':
      return (
        <div className="space-y-5">
          <InstallCoach forceVisible />
          <SettingsScreen />
        </div>
      );
    case 'vitals':
      return <WebVitalsScreen />;
    case 'today':
    case 'login':
    default:
      return (
        <div className="space-y-5">
          <InstallCoach />
          <CommandDeckScreen />
        </div>
      );
  }
};

const AuthenticatedWorkspace: React.FC = () => {
  const { reducedMotion } = useApp();

  useEffect(() => {
    // Request persistent browser storage after sign-in so iOS/Chromium keeps offline Zoho queue safe
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      navigator.storage.persist().catch(() => {});
    }
  }, []);

  return (
    <WorkspaceProvider>
      <AmbientCanvas />
      <Shell>
        <div key="workspace" className={reducedMotion ? 'reduce-motion' : ''}>
          <Suspense fallback={<ModuleFallback />}>
            <ScreenSwitch />
          </Suspense>
        </div>
      </Shell>
      <SwUpdateToast />
    </WorkspaceProvider>
  );
};

const Gate: React.FC = () => {
  const { status } = useAuth();
  if (status === 'booting') return <BootSplash />;
  if (status !== 'authenticated') {
    return (
      <Suspense fallback={<BootSplash />}>
        <LoginScreen />
      </Suspense>
    );
  }
  return <AuthenticatedWorkspace />;
};

export const App: React.FC = () => {
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = React.useState(false);

  useEffect(() => {
    startWebVitalsMonitor();
  }, []);

  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  return (
    <ErrorBoundary>
      {gmpQuotaExceeded ? (
        <div
          role="alert"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm flex flex-wrap items-center justify-center gap-3"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
          <button
            type="button"
            onClick={() => setGmpQuotaExceeded(false)}
            className="rounded px-2 py-0.5 text-[11px] font-medium border border-amber-400/60 hover:bg-amber-100"
          >
            Dismiss
          </button>
        </div>
      ) : null}
      <I18nProvider>
        <AppProvider>
          <AuthProvider>
            <RouterProvider>
              <Gate />
            </RouterProvider>
          </AuthProvider>
        </AppProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
};

export default App;
