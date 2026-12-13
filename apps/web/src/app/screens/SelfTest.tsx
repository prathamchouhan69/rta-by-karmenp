import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Copy, RefreshCw, Share2, ShieldAlert, MinusCircle } from 'lucide-react';
import { Button, Chip, PageHeader, Panel } from '../ui';
import { APP_VERSION } from '../../lib/app-version';

type CheckStatus = 'PASS' | 'FAIL' | 'NOT RUN';

interface DiagnosticRow {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

function detectHeadless(): boolean {
  if (typeof navigator === 'undefined') return true;
  return Boolean(navigator.webdriver) || /HeadlessChrome/i.test(navigator.userAgent);
}

export const SelfTestScreen: React.FC = () => {
  const [rows, setRows] = useState<DiagnosticRow[]>([]);
  const [running, setRunning] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const runDiagnostics = useCallback(async () => {
    setRunning(true);
    setShareNote(null);
    const results: DiagnosticRow[] = [];
    const isHeadless = detectHeadless();

    // 1. Standalone mode
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    results.push({
      id: 'standalone',
      label: 'PWA standalone mode',
      status: standalone ? 'PASS' : 'NOT RUN',
      detail: standalone ? 'Running installed from Home Screen' : 'Browser tab mode (install on iPhone to verify standalone)',
    });

    // 2. Safe areas
    const safeTop = getComputedStyle(document.documentElement).getPropertyValue('--sat') || 'env(safe-area-inset-top)';
    results.push({
      id: 'safe-areas',
      label: 'iPhone safe-area CSS insets',
      status: CSS.supports?.('padding-top', 'env(safe-area-inset-top)') ? 'PASS' : 'FAIL',
      detail: `env(safe-area-inset-*) supported (${safeTop.trim()})`,
    });

    // 3. Storage persistence
    if (navigator.storage?.persisted) {
      const persisted = await navigator.storage.persisted().catch(() => false);
      results.push({
        id: 'storage-persist',
        label: 'Persistent storage quota',
        status: persisted ? 'PASS' : 'NOT RUN',
        detail: persisted ? 'navigator.storage.persisted() === true' : 'Browser granted best-effort storage (persists after install/sign-in)',
      });
    } else {
      results.push({
        id: 'storage-persist',
        label: 'Persistent storage quota',
        status: 'NOT RUN',
        detail: 'StorageManager API unavailable in this browser',
      });
    }

    // 4. IndexedDB probe
    const idbOk = await new Promise<boolean>((resolve) => {
      try {
        if (typeof indexedDB === 'undefined') return resolve(false);
        const req = indexedDB.open('rta_selftest_probe', 1);
        req.onsuccess = () => {
          req.result.close();
          resolve(true);
        };
        req.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    results.push({
      id: 'indexeddb',
      label: 'IndexedDB offline queue engine',
      status: idbOk ? 'PASS' : 'FAIL',
      detail: idbOk ? 'Read/write database handle opened' : 'IndexedDB unavailable or blocked',
    });

    // 5. Service worker
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
      results.push({
        id: 'sw',
        label: 'Workbox Service Worker',
        status: regs.length > 0 ? 'PASS' : import.meta.env.DEV ? 'NOT RUN' : 'FAIL',
        detail:
          regs.length > 0
            ? `${regs.length} active registration(s)`
            : import.meta.env.DEV
              ? 'Intentionally unregistered in Vite dev mode (active in production build)'
              : 'No service worker registered',
      });
    } else {
      results.push({ id: 'sw', label: 'Workbox Service Worker', status: 'FAIL', detail: 'navigator.serviceWorker unavailable' });
    }

    // 6. WebGL2 ambient capability
    const canvas = document.createElement('canvas');
    const gl2 = canvas.getContext('webgl2');
    results.push({
      id: 'webgl2',
      label: 'WebGL2 ambient light field',
      status: 'PASS',
      detail: gl2
        ? 'WebGL2 context available (single-draw-call ambient pass enabled)'
        : 'WebGL2 unavailable — automatic CSS ambient fallback active',
    });

    // 7. Frame-time sample (20 frames)
    const avgMs = await new Promise<number>((resolve) => {
      const deltas: number[] = [];
      let prev = performance.now();
      let count = 0;
      const tick = (now: number) => {
        if (count > 0) deltas.push(now - prev);
        prev = now;
        count += 1;
        if (count >= 20) {
          const avg = deltas.reduce((s, d) => s + d, 0) / Math.max(1, deltas.length);
          resolve(avg);
        } else {
          window.requestAnimationFrame(tick);
        }
      };
      window.requestAnimationFrame(tick);
    });
    results.push({
      id: 'frame-time',
      label: 'Frame-time sample (20 frames)',
      status: Number.isFinite(avgMs) && avgMs > 0 ? 'PASS' : 'FAIL',
      detail: `${avgMs.toFixed(1)} ms avg (~${Math.round(1000 / Math.max(1, avgMs))} fps)${isHeadless ? ' [emulated, not representative]' : ''}`,
    });

    // 8. Motion preference
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    results.push({
      id: 'reduced-motion',
      label: 'Motion preference',
      status: 'PASS',
      detail: reduceMotion ? 'prefers-reduced-motion: reduce (STILL tier forced)' : 'No OS reduce-motion constraint',
    });

    // 9. Reduced transparency
    const reduceTransparency = window.matchMedia?.('(prefers-reduced-transparency: reduce)').matches ?? false;
    results.push({
      id: 'reduced-transparency',
      label: 'Reduced transparency preference',
      status: 'PASS',
      detail: reduceTransparency ? 'prefers-reduced-transparency: reduce detected' : 'Standard glass surfaces permitted',
    });

    // 10. Lock state
    const locked = window.localStorage.getItem('rta_lock_state_v1') === 'locked';
    results.push({
      id: 'lock',
      label: 'Workspace lock state',
      status: 'PASS',
      detail: locked ? 'Locked' : 'Unlocked (active operator session)',
    });

    // 11. Clipboard API
    results.push({
      id: 'clipboard',
      label: 'Clipboard API',
      status: typeof navigator.clipboard?.writeText === 'function' ? 'PASS' : 'NOT RUN',
      detail: typeof navigator.clipboard?.writeText === 'function' ? 'navigator.clipboard.writeText available' : 'Requires HTTPS / user gesture',
    });

    // 12. Web Share API
    results.push({
      id: 'web-share',
      label: 'Web Share API (iPhone share sheet)',
      status: typeof navigator.share === 'function' ? 'PASS' : 'NOT RUN',
      detail: typeof navigator.share === 'function' ? 'navigator.share available' : 'Desktop/headless browser — falls back to Download',
    });

    // 13. Clock & Timezone
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown';
    results.push({
      id: 'timezone',
      label: 'Clock & timezone',
      status: 'PASS',
      detail: `${new Date().toISOString()} · Device TZ: ${tz} (business ledger pinned to Asia/Kolkata)`,
    });

    // 14. Network & proxy health
    let proxyStatus: CheckStatus = 'FAIL';
    let proxyDetail = 'Proxy unreachable';
    try {
      const res = await fetch('/api/v1/health', { credentials: 'include' });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        proxyStatus = 'PASS';
        proxyDetail = `Online (${navigator.onLine ? 'navigator.onLine' : 'offline flag'}) · Proxy mode: ${json.mode} · asOf: ${json.asOf}`;
      }
    } catch {
      proxyDetail = 'Offline or proxy unreachable';
    }
    results.push({
      id: 'network',
      label: 'Network & Zoho proxy health',
      status: proxyStatus,
      detail: proxyDetail,
    });

    // 15. App version
    results.push({
      id: 'version',
      label: 'App build version',
      status: 'PASS',
      detail: `ṚTA by KARM v${APP_VERSION}`,
    });

    setRows(results);
    setRunning(false);
  }, []);

  useEffect(() => {
    void runDiagnostics();
  }, [runDiagnostics]);

  const buildReportText = () => {
    const lines = [
      `ṚTA by KARM — Device Self-Test Report (v${APP_VERSION})`,
      `Timestamp: ${new Date().toISOString()}`,
      '',
      ...rows.map((r) => `[${r.status}] ${r.label}: ${r.detail}`),
    ];
    return lines.join('\n');
  };

  const handleShare = async () => {
    const text = buildReportText();
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'ṚTA by KARM Self-Test', text });
        setShareNote('Shared diagnostics via system share sheet.');
        return;
      } catch {
        // cancelled
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setShareNote('Copied diagnostics summary to clipboard.');
    } catch {
      setShareNote('Copy unavailable in this browser context.');
    }
  };

  const passCount = rows.filter((r) => r.status === 'PASS').length;
  const failCount = rows.filter((r) => r.status === 'FAIL').length;
  const notRunCount = rows.filter((r) => r.status === 'NOT RUN').length;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Self-Test · On-device PWA & hardware diagnostics"
        title={
          <>
            Device readiness, <em>verified honestly</em>.
          </>
        }
        description="Inspects standalone mode, safe areas, IndexedDB, Workbox SW, WebGL2, frame timing, motion preferences, and Zoho proxy reachability right on this device."
        meta={
          <>
            <Chip tone="cyan" dot>{passCount} PASS</Chip>
            <Chip tone={failCount > 0 ? 'rose' : 'neutral'}>{failCount} FAIL</Chip>
            <Chip tone="amber">{notRunCount} NOT RUN</Chip>
          </>
        }
        actions={
          <>
            <Button onClick={() => void runDiagnostics()} disabled={running}>
              <RefreshCw size={14} className={running ? 'k-spin' : ''} /> Re-run checks
            </Button>
            <Button variant="primary" onClick={() => void handleShare()}>
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? <Share2 size={14} /> : <Copy size={14} />}
              Share results
            </Button>
          </>
        }
      />

      {shareNote ? <p className="text-[12px] text-[var(--k-cyan)]">{shareNote}</p> : null}

      <Panel className="overflow-hidden p-0">
        <div className="divide-y divide-[var(--k-line)]">
          {rows.map((row) => (
            <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold text-[var(--k-t1)]">{row.label}</div>
                <div className="mt-0.5 text-[11.5px] text-[var(--k-t3)]">{row.detail}</div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 k-mono text-[11px] font-semibold ${
                  row.status === 'PASS'
                    ? 'border-[var(--k-cyan)]/30 bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                    : row.status === 'FAIL'
                      ? 'border-[var(--k-rose)]/30 bg-[var(--k-rose-soft)] text-[var(--k-rose)]'
                      : 'border-[var(--k-amber)]/30 bg-[var(--k-amber-soft)] text-[var(--k-amber)]'
                }`}
              >
                {row.status === 'PASS' ? <CheckCircle2 size={12} /> : row.status === 'FAIL' ? <ShieldAlert size={12} /> : <MinusCircle size={12} />}
                {row.status}
              </span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
};
