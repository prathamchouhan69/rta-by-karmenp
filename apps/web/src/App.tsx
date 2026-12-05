import React, { Suspense, lazy, useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthProvider, useAuth } from './app/auth';
import { RouterProvider, useRouter } from './app/router';
import { WorkspaceProvider } from './app/workspace';
import { Shell } from './app/Shell';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { startWebVitalsMonitor } from './lib/web-vitals';

const LoginScreen = lazy(() =>
  import('./app/screens/Login').then((mod) => ({ default: mod.LoginScreen })),
);
const CommandDeckScreen = lazy(() =>
  import('./app/screens/CommandDeck').then((mod) => ({ default: mod.CommandDeckScreen })),
);
const DashboardScreen = lazy(() =>
  import('./app/screens/Dashboard').then((mod) => ({ default: mod.DashboardScreen })),
);
const MoneyScreen = lazy(() =>
  import('./app/screens/Money').then((mod) => ({ default: mod.MoneyScreen })),
);
const ProjectsScreen = lazy(() =>
  import('./app/screens/Projects').then((mod) => ({ default: mod.ProjectsScreen })),
);
const FleetScreen = lazy(() =>
  import('./app/screens/Fleet').then((mod) => ({ default: mod.FleetScreen })),
);
const MaterialsScreen = lazy(() =>
  import('./app/screens/Materials').then((mod) => ({ default: mod.MaterialsScreen })),
);
const GatesScreen = lazy(() =>
  import('./app/screens/Gates').then((mod) => ({ default: mod.GatesScreen })),
);
const PeopleScreen = lazy(() =>
  import('./app/screens/People').then((mod) => ({ default: mod.PeopleScreen })),
);
const ClientsScreen = lazy(() =>
  import('./app/screens/Clients').then((mod) => ({ default: mod.ClientsScreen })),
);
const DocumentsScreen = lazy(() =>
  import('./app/screens/Documents').then((mod) => ({ default: mod.DocumentsScreen })),
);
const WorkspaceScreen = lazy(() =>
  import('./app/screens/Workspace').then((mod) => ({ default: mod.WorkspaceScreen })),
);
const FluxScreen = lazy(() =>
  import('./app/screens/Flux').then((mod) => ({ default: mod.FluxScreen })),
);
const SettingsScreen = lazy(() =>
  import('./app/screens/Settings').then((mod) => ({ default: mod.SettingsScreen })),
);
const WebVitalsScreen = lazy(() =>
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
      aria-label="Opening the RTA by KARM workspace"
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
        <div className="mt-6 text-[19px] font-extrabold tracking-[-0.05em]">
          RTA <span className="font-medium opacity-60">by</span> KARM
        </div>
        <div
          className="mt-1.5 font-mono text-[8px] uppercase tracking-[0.24em]"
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
        <p className="mt-4 text-[10px] opacity-50">Opening the operating deck…</p>
      </div>
    </div>
  );
};

const ModuleFallback: React.FC = () => (
  <div className="k-panel flex min-h-[320px] items-center justify-center p-8" role="status" aria-live="polite">
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="h-7 w-7 rounded-full border-2 border-[var(--k-line-strong)] border-t-[var(--k-cyan)] k-spin" />
      <span className="k-mono text-[10px] uppercase tracking-[0.18em] text-[var(--k-t3)]">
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
  useEffect(() => {
    startWebVitalsMonitor();
  }, []);

  return (
    <ErrorBoundary>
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
