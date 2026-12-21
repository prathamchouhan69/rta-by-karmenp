import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '../ui';

export const SwUpdateToast: React.FC = () => {
  const [updateReady, setUpdateReady] = useState(false);
  const [deferredForForm, setDeferredForForm] = useState(false);

  useEffect(() => {
    const onUpdateReady = () => {
      const hasOpenForm = Boolean(document.querySelector('[data-open-form="true"]'));
      setUpdateReady(true);
      setDeferredForForm(hasOpenForm);
    };
    window.addEventListener('rta-sw-update-ready', onUpdateReady);
    const poll = window.setInterval(() => {
      if (updateReady) {
        setDeferredForForm(Boolean(document.querySelector('[data-open-form="true"]')));
      }
    }, 1500);
    return () => {
      window.removeEventListener('rta-sw-update-ready', onUpdateReady);
      window.clearInterval(poll);
    };
  }, [updateReady]);

  if (!updateReady || deferredForForm) return null;

  const applyUpdate = () => {
    window.dispatchEvent(new CustomEvent('rta-sw-apply-update'));
    window.setTimeout(() => window.location.reload(), 160);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[max(5rem,calc(env(safe-area-inset-bottom)+4.5rem))] right-[max(1rem,env(safe-area-inset-right))] z-50 flex items-center gap-3 rounded-xl border border-[var(--k-violet)]/40 bg-[var(--k-panel-solid)] px-4 py-3 text-[12px] shadow-2xl"
    >
      <span className="font-medium text-[var(--k-t1)]">New version of ṚTA by KARM ready</span>
      <Button size="sm" variant="primary" onClick={applyUpdate}>
        <RefreshCw size={12} /> Refresh
      </Button>
    </div>
  );
};
