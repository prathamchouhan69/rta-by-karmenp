const DEV_DIAGNOSTICS_KEY = 'rta_dev_diagnostics_v1';
const DEV_DIAGNOSTICS_EVENT = 'rta-dev-diagnostics-changed';
export const DEV_UNLOCK_TAPS = 7;

export function isDevDiagnosticsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(DEV_DIAGNOSTICS_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setDevDiagnosticsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (enabled) {
      window.localStorage.setItem(DEV_DIAGNOSTICS_KEY, 'true');
    } else {
      window.localStorage.removeItem(DEV_DIAGNOSTICS_KEY);
    }
    window.dispatchEvent(new CustomEvent(DEV_DIAGNOSTICS_EVENT, { detail: { enabled } }));
  } catch {
    /* ignore storage errors */
  }
}

export function subscribeDevDiagnostics(cb: (enabled: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const custom = event as CustomEvent<{ enabled?: boolean }>;
    cb(Boolean(custom.detail?.enabled ?? isDevDiagnosticsEnabled()));
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === DEV_DIAGNOSTICS_KEY) cb(isDevDiagnosticsEnabled());
  };
  window.addEventListener(DEV_DIAGNOSTICS_EVENT, handler);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(DEV_DIAGNOSTICS_EVENT, handler);
    window.removeEventListener('storage', onStorage);
  };
}
