import { useEffect, useState } from 'react';
import { formatOfflineDuration } from '../lib/pwa-helpers';

export interface NetworkStatus {
  isOnline: boolean;
  wasOffline: boolean;
  offlineSinceMs: number | null;
  offlineDurationLabel: string;
}

export function useNetworkStatus(): NetworkStatus {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [wasOffline, setWasOffline] = useState(false);
  const [offlineSinceMs, setOfflineSinceMs] = useState<number | null>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? Date.now() : null,
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setOfflineSinceMs(null);
      setWasOffline(true);
    };
    const handleOffline = () => {
      setIsOnline(false);
      setOfflineSinceMs(Date.now());
      setNowMs(Date.now());
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (isOnline || offlineSinceMs === null) return undefined;
    const timer = window.setInterval(() => setNowMs(Date.now()), 5_000);
    return () => window.clearInterval(timer);
  }, [isOnline, offlineSinceMs]);

  useEffect(() => {
    if (!wasOffline || !isOnline) return undefined;
    const timer = window.setTimeout(() => setWasOffline(false), 4_000);
    return () => window.clearTimeout(timer);
  }, [wasOffline, isOnline]);

  return {
    isOnline,
    wasOffline,
    offlineSinceMs,
    offlineDurationLabel: formatOfflineDuration(offlineSinceMs, nowMs),
  };
}
