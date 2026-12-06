import React, { Suspense, lazy, useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthProvider, useAuth } from './app/auth';
import { RouterProvider, useRouter } from './app/router';
import { WorkspaceProvider } from './app/workspace';
import { Shell } from './app/Shell';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { startWebVitalsMonitor } from './lib/web-vitals';
import { CommandDeckScreen } from './app/screens/CommandDeck';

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

const LoginScreen = lazyWithRetry(() =>
  import('./app/screens/Login').then((mod) => ({ default: mod.LoginScreen })),
);
const DashboardScreen = lazyWithRetry(() =>
  import('./app/screens/Dashboard').then((mod) => ({ default: mod.DashboardScreen })),
);
const MoneyScreen = lazyWithRetry(() =>
  import('./app/screens/Money').then((mod) => ({ default: mod.MoneyScreen })),
);
const ProjectsScreen = lazyWithRetry(() =>
  import('./app/screens/Projects').then((mod) => ({ default: mod.ProjectsScreen })),
);
const FleetScreen = lazyWithRetry(() =>
  import('./app/screens/Fleet').then((mod) => ({ default: mod.FleetScreen })),
);
const MaterialsScreen = lazyWithRetry(() =>
  import('./app/screens/Materials').then((mod) => ({ default: mod.MaterialsScreen })),
);
const GatesScreen = lazyWithRetry(() =>
  import('./app/screens/Gates').then((mod) => ({ default: mod.GatesScreen })),
);
const PeopleScreen = lazyWithRetry(() =>
  import('./app/screens/People').then((mod) => ({ default: mod.PeopleScreen })),
);
const ClientsScreen = lazyWithRetry(() =>
  import('./app/screens/Clients').then((mod) => ({ default: mod.ClientsScreen })),
);
const DocumentsScreen = lazyWithRetry(() =>
  import('./app/screens/Documents').then((mod) => ({ default: mod.DocumentsScreen })),
);
const WorkspaceScreen = lazyWithRetry(() =>
  import('./app/screens/Workspace').then((mod) => ({ default: mod.WorkspaceScreen })),
);
const FluxScreen = lazyWithRetry(() =>
  import('./app/screens/Flux').then((mod) => ({ default: mod.FluxScreen })),
);
const SettingsScreen = lazyWithRetry(() =>
  import('./app/screens/Settings').then((mod) => ({ default: mod.SettingsScreen })),
);
const WebVitalsScreen = lazyWithRetry(() =>
  import('./app/screens/WebVitals').then((mod) => ({ default: mod.WebVitalsScreen })),
);

const BootSplash: React.FC = () => {
  const { themeMode } = useApp();
  const studio = themeMode === 'studio' || themeMode === 'day';
  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden px-6"
      style={{ background: studio ? '#eee8f5' : '#07070b', color: studio ? '#221a2e' : '#f6f3ec' }}
      role="status"
      aria-live="polite"
      aria-label="Opening the ṚTA by KARM workspace"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-80"
        style={{
          background: studio
            ? 'radial-gradient(ellipse 70% 60% at 50% 0%, rgba(109,74,255,0.18), transparent 62%)'
            : 'radial-gradient(ellipse 70% 60% at 50% 0%, rgba(34,211,238,0.14), transparent 62%)',
        }}
      />
      <div className="relative flex flex-col items-center text-center">
        <div
          className="relative flex h-20 w-20 items-center justify-center rounded-[26px] border"
          style={{
            borderColor: studio ? 'rgba(51,30,82,0.14)' : 'rgba(255,255,255,0.1)',
            background: studio ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.04)',
          }}
        >
          <img src="/karm-symbol-white.png" alt="" className="h-12 w-12 object-contain" />
          <span
            className="absolute -right-1 -top-1 h-2 w-2 rounded-full"
            style={{ background: studio ? '#6d4aff' : '#22d3ee', boxShadow: '0 0 12px rgba(34,211,238,0.5)' }}
          />
        </div>
        <div className="k-brand mt-6 text-[22px]">
          ṚTA <span className="k-brand-by opacity-65">by</span> KARM
        </div>
        <div
          className="font-numeric mt-1.5 text-[10.5px] font-semibold uppercase tracking-[0.2em]"
          style={{ color: studio ? '#6d4aff' : '#22d3ee' }}
        >
          living business operating system
        </div>
        <div className="mt-8 h-[2px] w-40 overflow-hidden rounded-full" style={{ background: studio ? 'rgba(51,30,82,0.1)' : 'rgba(255,255,255,0.08)' }}>
          <span
            className="block h-full w-1/3 rounded-full"
            style={{
              background: studio ? '#6d4aff' : '#22d3ee',
              animation: 'k-loading 1.4s ease-in-out infinite',
            }}
          />
        </div>
        <p className="font-interface mt-4 text-[12.5px] font-medium opacity-65">Opening the operating deck…</p>
      </div>
    </div>
  );
};

const ModuleFallback: React.FC = () => (
  <div className="k-panel flex min-h-[320px] items-center justify-center p-8" role="status" aria-live="polite">
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="h-7 w-7 rounded-full border-2 border-[var(--k-line-strong)] border-t-[var(--k-cyan)] k-spin" />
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
    case 'documents':
      return <DocumentsScreen />;
    case 'workspace':
      return <WorkspaceScreen />;
    case 'flux':
      return <FluxScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'vitals':
      return <WebVitalsScreen />;
    case 'today':
    case 'login':
    default:
      return <CommandDeckScreen />;
  }
};

const AuthenticatedWorkspace: React.FC = () => {
  const { reducedMotion } = useApp();
  return (
    <WorkspaceProvider>
      <Shell>
        <div key="workspace" className={reducedMotion ? 'reduce-motion' : ''}>
          <Suspense fallback={<ModuleFallback />}>
            <ScreenSwitch />
          </Suspense>
        </div>
      </Shell>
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
          className="sticky top-0 z-50 border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            Google Maps demo key quota reached. Switch to your own Google Cloud project key to keep using Maps without interruption.
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline"
            >
              Resolve quota limit
            </a>
            <button
              type="button"
              onClick={() => setGmpQuotaExceeded(false)}
              className="rounded px-2 py-0.5 text-[11px] font-medium border border-amber-400/60 hover:bg-amber-100"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
      <AppProvider>
        <AuthProvider>
          <RouterProvider>
            <Gate />
          </RouterProvider>
        </AuthProvider>
      </AppProvider>
    </ErrorBoundary>
  );
};

export default App;
