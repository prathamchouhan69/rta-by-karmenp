import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { RouteKey } from './nav';

export interface RouteState {
  key: RouteKey;
  sub: string | null;
  id: string | null;
  raw: string;
}

interface RouteContextValue {
  route: RouteState;
  navigate: (key: RouteKey, options?: { sub?: string; id?: string }) => void;
  setSub: (sub: string | null) => void;
  closeDetail: () => void;
}

const VALID: RouteKey[] = [
  'dashboard',
  'today',
  'money',
  'projects',
  'fleet',
  'materials',
  'gates',
  'people',
  'clients',
  'customers',
  'vendors',
  'documents',
  'charts',
  'atlas',
  'workspace',
  'flux',
  'agent',
  'gallery',
  'motion-lab',
  'selftest',
  'lock',
  'settings',
  'vitals',
  'login',
];

export const VALID_ROUTE_KEYS: readonly RouteKey[] = VALID;
export function isRouteKey(value: string): value is RouteKey {
  return (VALID as string[]).includes(value);
}

function parseSegments(raw: string): RouteState {
  const cleaned = raw.replace(/^[#/]+/, '').split('?')[0];
  const segments = cleaned.split('/').filter(Boolean);
  const first = (segments[0] as RouteKey) || 'today';
  const normalized: RouteKey = first === 'clients' ? 'customers' : first;
  const resolved: RouteKey = VALID.includes(normalized) ? normalized : 'today';
  return {
    key: resolved,
    sub: segments[1] ?? null,
    id: segments[2] ?? null,
    raw: cleaned || 'today',
  };
}

function readLocationRoute(): RouteState {
  if (typeof window === 'undefined') {
    return { key: 'today', sub: null, id: null, raw: 'today' };
  }
  const hash = window.location.hash;
  if (hash && hash.length > 2) {
    return parseSegments(hash);
  }
  const pathname = window.location.pathname;
  if (pathname && pathname !== '/' && !pathname.startsWith('/api')) {
    return parseSegments(pathname);
  }
  return { key: 'today', sub: null, id: null, raw: 'today' };
}

function pushLocationRoute(route: RouteState): void {
  if (typeof window === 'undefined') return;
  const parts = [route.key, route.sub, route.id].filter(Boolean);
  const nextPath = `/${parts.join('/')}`;
  const search = window.location.search || '';
  if (window.location.pathname !== nextPath || window.location.hash) {
    try {
      window.history.pushState(null, '', `${nextPath}${search}`);
    } catch {
      window.location.hash = `#${nextPath}`;
    }
  }
}

const RouterContext = createContext<RouteContextValue | null>(null);

export const RouterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<RouteState>(() => readLocationRoute());

  useEffect(() => {
    const sync = () => setRoute(readLocationRoute());
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    if (window.location.pathname === '/' && !window.location.hash) {
      try {
        window.history.replaceState(null, '', `/today${window.location.search || ''}`);
      } catch {
        // ignore
      }
    }
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);

  const navigate = useCallback((key: RouteKey, options?: { sub?: string; id?: string }) => {
    const resolvedKey: RouteKey = key === 'clients' ? 'customers' : key;
    const next: RouteState = {
      key: resolvedKey,
      sub: options?.sub ?? null,
      id: options?.id ?? null,
      raw: '',
    };
    next.raw = [resolvedKey, next.sub, next.id].filter(Boolean).join('/');
    setRoute(next);
    pushLocationRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const setSub = useCallback((sub: string | null) => {
    setRoute((previous) => {
      const next = { ...previous, sub, id: null, raw: [previous.key, sub].filter(Boolean).join('/') };
      pushLocationRoute(next);
      return next;
    });
  }, []);

  const closeDetail = useCallback(() => {
    setRoute((previous) => {
      const next = { ...previous, sub: null, id: null, raw: previous.key };
      pushLocationRoute(next);
      return next;
    });
  }, []);

  const value = useMemo(() => ({ route, navigate, setSub, closeDetail }), [route, navigate, setSub, closeDetail]);

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
};

export function useRouter(): RouteContextValue {
  const value = useContext(RouterContext);
  if (!value) throw new Error('useRouter must be used inside RouterProvider');
  return value;
}
