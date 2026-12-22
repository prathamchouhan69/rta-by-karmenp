import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '../ui';
import { hasUnsavedInput } from '../../lib/reload-safety';

export const SwUpdateToast: React.FC = () => {
  const [updateReady, setUpdateReady] = useState(false);
  const [deferredForForm, setDeferredForForm] = useState(false);

  useEffect(() => {
    const onUpdateReady = () => {
      const hasOpenForm = hasUnsavedInput();
      setUpdateReady(true);
      setDeferredForForm(hasOpenForm);
    };
    window.addEventListener('rta-sw-update-ready', onUpdateReady);
    let mounted = true;
    void navigator.serviceWorker?.getRegistration().then((registration) => {
      if (mounted && registration?.waiting && navigator.serviceWorker.controller) onUpdateReady();
    }).catch(() => {});
    const poll = window.setInterval(() => {
      if (updateReady && !document.hidden) {
        setDeferredForForm(hasUnsavedInput());
      }
    }, 1500);
    return () => {
      mounted = false;
      window.removeEventListener('rta-sw-update-ready', onUpdateReady);
      window.clearInterval(poll);
    };
  }, [updateReady]);

  if (!updateReady) return null;

  const applyUpdate = () => {
    if (hasUnsavedInput()) {
      setDeferredForForm(true);
      return;
    }
    window.dispatchEvent(new CustomEvent('rta-sw-apply-update'));
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[max(5rem,calc(env(safe-area-inset-bottom)+4.5rem))] left-[max(1rem,env(safe-area-inset-left))] right-[max(1rem,env(safe-area-inset-right))] z-50 flex flex-wrap items-center gap-3 rounded-xl border border-[var(--k-line-strong)] bg-[var(--k-panel-solid)] px-4 py-3 text-sm shadow-2xl sm:left-auto"
    >
      <span className="font-medium text-[var(--k-t1)]">
        {deferredForForm ? 'Update ready. Save or close your edits before refreshing.' : 'New version of ṚTA by KARM ready'}
      </span>
      <Button size="sm" variant="primary" onClick={applyUpdate} disabled={deferredForForm}>
        <RefreshCw size={12} /> Refresh
      </Button>
    </div>
  );
};
