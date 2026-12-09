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
    window.location.reload();
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 right-4 z-50 flex items-center gap-3 rounded-xl border border-[var(--k-cyan)]/40 bg-[var(--k-panel-solid)] px-4 py-3 text-[12px] shadow-2xl"
    >
      <span className="font-medium text-[var(--k-t1)]">New version ready — refresh</span>
      <Button size="sm" variant="primary" onClick={applyUpdate}>
        <RefreshCw size={12} /> Refresh
      </Button>
    </div>
  );
};
