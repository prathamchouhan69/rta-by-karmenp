import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, writeToken, type Organization } from './api';
import type { SourceMode } from './types';
import { googleSignIn, googleSignOut, waitForFirebaseAuth } from '../lib/firebase';
import { dbWorkspace } from '../lib/google-workspace';

type AuthStatus = 'booting' | 'anonymous' | 'authenticated';
export type AuthMethod = 'demo' | 'setup_code' | 'google' | 'zoho_keys' | null;

export interface ZohoKeySignInInput {
  organizationId: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  dc: 'in' | 'com' | 'eu' | 'au' | 'ca' | 'jp' | 'uk' | 'sa';
  enableWrites?: boolean;
}

interface AuthContextValue {
  status: AuthStatus;
  mode: SourceMode;
  authMethod: AuthMethod;
  organization: Organization | null;
  error: string | null;
  busy: boolean;
  login: (setupCode: string) => Promise<void>;
  loginWithZohoKeys: (input: ZohoKeySignInInput) => Promise<{ organizationName: string; currencyCode?: string | null; dc: string }>;
  disconnectZohoKeys: () => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  enterDemo: () => void;
  exitDemo: () => void;
  signOut: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const DEMO_KEY = 'karm_demo_workspace';

function readDemo(): boolean {
  try {
    return localStorage.getItem(DEMO_KEY) === '1';
  } catch {
    return false;
  }
}

async function fetchVerifiedZohoOrg(): Promise<{ connected: boolean; organizationName: string | null }> {
  try {
    const res = await fetch('/api/business-os/secrets/status');
    if (!res.ok) return { connected: false, organizationName: null };
    const data = (await res.json()) as {
      zohoConnection?: { connected?: boolean; organizationName?: string | null };
    };
    return {
      connected: Boolean(data.zohoConnection?.connected),
      organizationName: data.zohoConnection?.organizationName?.trim() || null,
    };
  } catch {
    return { connected: false, organizationName: null };
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<AuthStatus>('booting');
  const [mode, setMode] = useState<SourceMode>('demo');
  const [authMethod, setAuthMethod] = useState<AuthMethod>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const boot = async () => {
      const autoStartDemo =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('autostart') === '1';
      if (readDemo() || autoStartDemo) {
        if (autoStartDemo) {
          try {
            localStorage.setItem(DEMO_KEY, '1');
          } catch {
            /* ignore */
          }
        }
        if (!cancelled) {
          setMode('demo');
          setAuthMethod('demo');
          setOrganization({ name: 'Karm Enterprises', mode: 'demo' });
          setStatus('authenticated');
        }
        return;
      }

      const firebaseUser = await waitForFirebaseAuth().catch(() => null);
      if (cancelled) return;
      if (firebaseUser) {
        try {
          const idToken = await firebaseUser.getIdToken();
          await api.bridgeGoogleSession(idToken);
        } catch {
          /* Fall back gracefully to status-only check if owner allowlist blocks or bridge is unavailable */
        }
        const zoho = await fetchVerifiedZohoOrg();
        if (cancelled) return;
        const resolvedMode: SourceMode = zoho.connected ? 'live' : 'practice';
        setMode(resolvedMode);
        setAuthMethod('google');
        setOrganization({
          name: zoho.organizationName || (firebaseUser.displayName ? `${firebaseUser.displayName} · KARM` : 'Karm Enterprises'),
          mode: resolvedMode,
        });
        setStatus('authenticated');
        return;
      }

      try {
        const session = await api.session();
        if (cancelled) return;
        if (session.authenticated) {
          const org = await api.organization();
          if (cancelled) return;
          setMode(org.mode === 'live' ? 'live' : 'practice');
          setAuthMethod('setup_code');
          setOrganization(org);
          setStatus('authenticated');
          return;
        }
      } catch {
        writeToken(null);
      }

      if (!cancelled) {
        setAuthMethod(null);
        setStatus('anonymous');
      }
    };
    void boot();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (setupCode: string) => {
    setBusy(true);
    setError(null);
    try {
      await api.login(setupCode);
      const org = await api.organization();
      try {
        localStorage.removeItem(DEMO_KEY);
      } catch {
        /* ignore */
      }
      setMode(org.mode === 'live' ? 'live' : 'practice');
      setAuthMethod('setup_code');
      setOrganization(org);
      setStatus('authenticated');
    } catch (err) {
      writeToken(null);
      const message = err instanceof Error ? err.message : 'Could not open the workspace.';
      setError(message);
      throw err;
    } finally {
      setBusy(false);
    }
  }, []);

  const loginWithZohoKeys = useCallback(async (input: ZohoKeySignInInput) => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/business-os/secrets/connect-zoho', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'include',
        body: JSON.stringify(input),
      });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        connected?: boolean;
        organizationName?: string | null;
        currencyCode?: string | null;
        dc?: string;
        message?: string;
        data?: { access_token?: string } | null;
      } | null;

      if (!response.ok || !payload?.ok || !payload.connected) {
        throw new Error(payload?.message || 'Could not verify Zoho Books keys.');
      }

      if (payload.data?.access_token) {
        writeToken(payload.data.access_token);
      }

      try {
        localStorage.removeItem(DEMO_KEY);
      } catch {
        /* ignore */
      }

      const orgName = payload.organizationName?.trim() || 'Zoho Books Organization';
      setMode('live');
      setAuthMethod('zoho_keys');
      setOrganization({ name: orgName, mode: 'live' });
      setStatus('authenticated');
      return {
        organizationName: orgName,
        currencyCode: payload.currencyCode ?? null,
        dc: payload.dc || input.dc,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not verify Zoho Books keys.';
      setError(message);
      throw err;
    } finally {
      setBusy(false);
    }
  }, []);

  const disconnectZohoKeys = useCallback(async () => {
    const token = api.readToken();
    const res = await fetch('/api/business-os/secrets/disconnect-zoho', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
    });
    const payload = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!res.ok || !payload?.ok) {
      throw new Error(payload?.error || 'Could not clear in-app Zoho keys.');
    }
    setMode('practice');
    if (authMethod === 'zoho_keys') {
      setAuthMethod(null);
      setOrganization(null);
      writeToken(null);
      setStatus('anonymous');
    } else if (organization) {
      setOrganization({ ...organization, mode: 'practice' });
    }
  }, [authMethod, organization]);

  const loginWithGoogle = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const { user } = await googleSignIn();
      try {
        const idToken = await user.getIdToken();
        await api.bridgeGoogleSession(idToken);
      } catch {
        /* Allow sign-in to proceed while surfacing Zoho status honestly */
      }
      try {
        await dbWorkspace.syncMe();
      } catch {
        /* Proceed even if DB profile sync runs later */
      }
      try {
        localStorage.removeItem(DEMO_KEY);
      } catch {
        /* ignore */
      }
      const zoho = await fetchVerifiedZohoOrg();
      const resolvedMode: SourceMode = zoho.connected ? 'live' : 'practice';
      setMode(resolvedMode);
      setAuthMethod('google');
      setOrganization({
        name: zoho.organizationName || (user.displayName ? `${user.displayName} · KARM` : 'Karm Enterprises'),
        mode: resolvedMode,
      });
      setStatus('authenticated');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google sign-in failed.';
      setError(message);
      throw err;
    } finally {
      setBusy(false);
    }
  }, []);

  const enterDemo = useCallback(() => {
    try {
      localStorage.setItem(DEMO_KEY, '1');
    } catch {
      /* ignore */
    }
    setMode('demo');
    setAuthMethod('demo');
    setOrganization({ name: 'Karm Enterprises', mode: 'demo' });
    setError(null);
    setStatus('authenticated');
  }, []);

  const exitDemo = useCallback(() => {
    try {
      localStorage.removeItem(DEMO_KEY);
    } catch {
      /* ignore */
    }
    setMode('practice');
    setAuthMethod(null);
    setOrganization(null);
    setStatus('anonymous');
  }, []);

  const signOut = useCallback(async () => {
    await api.logout();
    await googleSignOut().catch(() => {});
    try {
      localStorage.removeItem(DEMO_KEY);
    } catch {
      /* ignore */
    }
    setOrganization(null);
    setAuthMethod(null);
    setMode('demo');
    setStatus('anonymous');
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      mode,
      authMethod,
      organization,
      error,
      busy,
      login,
      loginWithZohoKeys,
      disconnectZohoKeys,
      loginWithGoogle,
      enterDemo,
      exitDemo,
      signOut,
      clearError,
    }),
    [status, mode, authMethod, organization, error, busy, login, loginWithZohoKeys, disconnectZohoKeys, loginWithGoogle, enterDemo, exitDemo, signOut, clearError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
