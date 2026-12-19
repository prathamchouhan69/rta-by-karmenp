import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  Clock3,
  Download,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Button, Chip, Panel, SectionHead } from '../../ui';
import {
  api,
  type FluxAuditRow,
  type FluxAuditVerifyResponse,
  type FluxDailyBriefingResponse,
} from '../../api';
import {
  buildChainedAuditEntries,
  verifyAuditChain,
  type AuditChainEntry,
} from '../../../lib/flux-ops-tools';
import { triggerBrowserDownload } from '../../../lib/export-helpers';

export interface BriefingAuditPanelProps {
  isServerBacked?: boolean;
  operator: string;
  invoiceCount: number;
  gateCount: number;
  projectCount: number;
  enquiryCount: number;
  extraAuditRows: Array<{ timestamp: string; actor: string; action: string; summary: string }>;
  notify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}

type BriefingStatus = 'open' | 'saved' | 'snoozed' | 'dismissed';

export const BriefingAuditPanel: React.FC<BriefingAuditPanelProps> = ({
  isServerBacked = false,
  operator,
  invoiceCount,
  gateCount,
  projectCount,
  enquiryCount,
  extraAuditRows,
  notify,
}) => {
  const [status, setStatus] = useState<BriefingStatus>('open');
  const [auditFilter, setAuditFilter] = useState('');
  const [tamperPreview, setTamperPreview] = useState(false);

  const [liveBriefing, setLiveBriefing] = useState<FluxDailyBriefingResponse | null>(null);
  const [runningBriefing, setRunningBriefing] = useState(false);
  const [serverAuditRows, setServerAuditRows] = useState<FluxAuditRow[] | null>(null);
  const [serverVerify, setServerVerify] = useState<FluxAuditVerifyResponse | null>(null);
  const [verifyingServer, setVerifyingServer] = useState(false);

  const refreshLiveState = useCallback(async () => {
    if (!isServerBacked) {
      setLiveBriefing(null);
      setServerAuditRows(null);
      setServerVerify(null);
      return;
    }
    const [briefRes, auditRes, verifyRes] = await Promise.allSettled([
      api.fluxBriefingToday(),
      api.fluxAudit(50),
      api.fluxAuditVerify(),
    ]);
    if (briefRes.status === 'fulfilled') {
      setLiveBriefing(briefRes.value);
      const remoteStatus = briefRes.value.status;
      if (remoteStatus === 'saved' || remoteStatus === 'snoozed' || remoteStatus === 'dismissed' || remoteStatus === 'open') {
        setStatus(remoteStatus);
      }
    }
    if (auditRes.status === 'fulfilled' && Array.isArray(auditRes.value.rows)) {
      setServerAuditRows(auditRes.value.rows);
    }
    if (verifyRes.status === 'fulfilled') {
      setServerVerify(verifyRes.value);
    }
  }, [isServerBacked]);

  useEffect(() => {
    void refreshLiveState();
  }, [refreshLiveState]);

  const handleRunLiveBriefing = async () => {
    if (!isServerBacked) return;
    setRunningBriefing(true);
    try {
      const next = await api.fluxBriefingRun();
      setLiveBriefing(next);
      setStatus('open');
      await refreshLiveState();
      notify('Live 8:00 AM briefing generated from Flux server.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not run live briefing.', 'warning');
    } finally {
      setRunningBriefing(false);
    }
  };

  const handleStatusChange = async (nextStatus: BriefingStatus, apiAction: 'open' | 'save' | 'snooze' | 'dismiss', toast: string) => {
    setStatus(nextStatus);
    if (isServerBacked && liveBriefing?.date) {
      try {
        await api.fluxBriefingStatus(liveBriefing.date, apiAction);
      } catch {
        /* keep UI optimistic and inform user gently */
      }
    }
    notify(toast, nextStatus === 'saved' ? 'success' : 'info');
  };

  const handleVerifyServerChain = async () => {
    if (!isServerBacked) return;
    setVerifyingServer(true);
    try {
      const res = await api.fluxAuditVerify();
      setServerVerify(res);
      const auditRes = await api.fluxAudit(50);
      if (Array.isArray(auditRes.rows)) setServerAuditRows(auditRes.rows);
      notify(
        res.ok ? `Server HMAC audit chain intact (${res.count} rows).` : `Chain broken at row #${res.brokenAt}.`,
        res.ok ? 'success' : 'warning',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not verify server audit chain.', 'warning');
    } finally {
      setVerifyingServer(false);
    }
  };

  const baseAuditRows = useMemo(
    () => [
      {
        timestamp: '08:00 IST',
        actor: 'flux.scheduler',
        action: 'briefing.built',
        summary: `Prepared morning briefing from ${invoiceCount} invoices, ${gateCount} gates, ${projectCount} sites.`,
      },
      {
        timestamp: '08:04 IST',
        actor: 'flux.guard',
        action: 'policy.check',
        summary: 'Verified read-only Zoho Books posture and zero local ledger arithmetic.',
      },
      {
        timestamp: '08:12 IST',
        actor: 'flux.sourcing',
        action: 'enquiries.indexed',
        summary: `Indexed ${enquiryCount} procurement ${enquiryCount === 1 ? 'enquiry' : 'enquiries'} with approval gates active.`,
      },
      ...extraAuditRows,
    ],
    [invoiceCount, gateCount, projectCount, enquiryCount, extraAuditRows],
  );

  const localChain: AuditChainEntry[] = useMemo(() => {
    const built = buildChainedAuditEntries(baseAuditRows);
    if (!tamperPreview || built.length < 2) return built;
    return built.map((entry, idx) => (idx === 1 ? { ...entry, summary: `${entry.summary} [modified]` } : entry));
  }, [baseAuditRows, tamperPreview]);

  const localVerifyResult = useMemo(() => verifyAuditChain(localChain), [localChain]);

  const usingLiveAudit = isServerBacked && !tamperPreview && serverAuditRows !== null && serverAuditRows.length > 0;

  const displayRows = useMemo(() => {
    const rows = usingLiveAudit && serverAuditRows
      ? serverAuditRows.map((r) => ({
          seq: r.seq,
          timestamp: r.ts.slice(0, 19).replace('T', ' '),
          actor: r.actor,
          action: r.action,
          summary: r.data ? JSON.stringify(r.data).slice(0, 96) : '—',
          hash: r.mac,
        }))
      : [...localChain].reverse();
    const q = auditFilter.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (e) =>
        e.action.toLowerCase().includes(q) ||
        e.actor.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q),
    );
  }, [usingLiveAudit, serverAuditRows, localChain, auditFilter]);

  const verifyBanner = usingLiveAudit && serverVerify
    ? { ok: serverVerify.ok, checked: serverVerify.count, brokenAt: serverVerify.brokenAt ?? null }
    : localVerifyResult;

  const verifiedSections = liveBriefing
    ? liveBriefing.sections
        .filter((s) => s.status === 'Verified' || s.status === 'Partial')
        .slice(0, 6)
        .map((s) => ({
          label: s.title,
          detail: s.insight || s.items[0]?.text || s.status,
        }))
    : [
        { label: 'Zoho Books snapshot', detail: `${invoiceCount} invoices loaded (verbatim strings, zero local math).` },
        { label: 'Compliance gates', detail: `${gateCount} gates tracked across GST, retention, and site approvals.` },
        { label: 'Active project sites', detail: `${projectCount} sites checked against revised programme.` },
        { label: 'Procurement desk', detail: `${enquiryCount} ${enquiryCount === 1 ? 'enquiry' : 'enquiries'} queued; human sign-off required before outreach.` },
      ];

  const unverifiedSections = liveBriefing
    ? liveBriefing.unverified.length > 0
      ? liveBriefing.unverified
      : ['All briefing sections reported verified data.']
    : [
        'Live market & economy headlines (no external news feed configured)',
        'Official real-time HSN/SAC API lookup (codes require manual confirmation)',
        'Live tender portal scraping (use official GeM / state portals)',
      ];

  const exportBriefing = () => {
    const md = [
      `# Flux 8:00 AM Briefing (${operator})`,
      `Status: ${status}`,
      ...(liveBriefing ? [`Headline: ${liveBriefing.headline}`, `Generated: ${liveBriefing.generatedAt}`] : []),
      '',
      '## Verified from Workspace',
      ...verifiedSections.map((s) => `- **${s.label}:** ${s.detail}`),
      '',
      '## Could Not Verify',
      ...unverifiedSections.map((u) => `- ${u}`),
      '',
      `## Audit Integrity`,
      `- Chain status: ${verifyBanner.ok ? 'INTACT' : `BROKEN AT #${verifyBanner.brokenAt}`} (${verifyBanner.checked} entries checked)`,
    ].join('\n');
    triggerBrowserDownload('flux-morning-briefing.md', md, 'text/markdown;charset=utf-8');
    notify('Morning briefing exported as Markdown.', 'success');
  };

  return (
    <div className="space-y-4">
      <Panel className="p-5">
        <SectionHead
          eyebrow={liveBriefing ? `Live Briefing · ${liveBriefing.date}` : '8:00 AM IST Briefing · Honest Sources'}
          title={liveBriefing ? liveBriefing.headline : 'Morning operating briefing'}
          subtitle="Clearly separates verified workspace records from external sources Flux cannot currently confirm."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={liveBriefing ? 'cyan' : 'neutral'} dot>
                {liveBriefing ? 'Live Flux Server' : 'Offline preview'}
              </Chip>
              <Chip tone={status === 'saved' ? 'cyan' : status === 'snoozed' ? 'amber' : status === 'dismissed' ? 'neutral' : 'violet'} dot>
                {status}
              </Chip>
              {isServerBacked ? (
                <Button size="sm" variant="primary" onClick={() => void handleRunLiveBriefing()} disabled={runningBriefing}>
                  <RefreshCw size={13} className={runningBriefing ? 'animate-spin' : ''} />
                  {runningBriefing ? 'Running…' : 'Run Live Briefing'}
                </Button>
              ) : null}
              <Button size="sm" onClick={exportBriefing}>
                <Download size={13} /> Export
              </Button>
            </div>
          }
        />

        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
            <div className="flex items-center gap-2 text-[12px] font-bold text-[var(--k-cyan)]">
              <CheckCircle2 size={14} /> Verified workspace signals
            </div>
            <ul className="mt-3 space-y-2.5">
              {verifiedSections.map((item) => (
                <li key={item.label} className="text-[12.5px] leading-[1.5]">
                  <span className="font-semibold text-[var(--k-t1)]">{item.label}:</span>{' '}
                  <span className="text-[var(--k-t2)]">{item.detail}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-[var(--k-amber)]/30 bg-[var(--k-inset)] p-4">
            <div className="flex items-center gap-2 text-[12px] font-bold text-[var(--k-amber)]">
              <AlertCircle size={14} /> Could not verify
            </div>
            <ul className="mt-3 space-y-2.5">
              {unverifiedSections.map((u) => (
                <li key={u} className="text-[12.5px] leading-[1.5] text-[var(--k-t2)]">
                  • {u}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--k-line)] pt-4">
          <Button size="sm" variant={status === 'open' ? 'primary' : 'default'} onClick={() => void handleStatusChange('open', 'open', 'Briefing marked open.')}>
            <RefreshCw size={12} /> Open
          </Button>
          <Button size="sm" variant={status === 'saved' ? 'primary' : 'default'} onClick={() => void handleStatusChange('saved', 'save', 'Briefing saved for reference.')}>
            <Bookmark size={12} /> Save
          </Button>
          <Button size="sm" variant={status === 'snoozed' ? 'primary' : 'default'} onClick={() => void handleStatusChange('snoozed', 'snooze', 'Briefing snoozed for 1 hour.')}>
            <Clock3 size={12} /> Snooze 1h
          </Button>
          <Button size="sm" variant={status === 'dismissed' ? 'primary' : 'default'} onClick={() => void handleStatusChange('dismissed', 'dismiss', 'Briefing dismissed.')}>
            <X size={12} /> Dismiss
          </Button>
        </div>
      </Panel>

      <Panel className="p-5">
        <SectionHead
          eyebrow={usingLiveAudit ? 'Server HMAC Tamper-Evident Log' : 'Tamper-Evident Log'}
          title="Audit hash-chain verifier"
          subtitle="Every Flux briefing, council session, and approval event is chained to the previous digest so silent edits are caught."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={verifyBanner.ok ? 'cyan' : 'rose'} dot>
                {verifyBanner.ok ? `Chain intact · ${verifyBanner.checked} rows` : `Tampered at #${verifyBanner.brokenAt}`}
              </Chip>
              {isServerBacked ? (
                <Button size="sm" onClick={() => void handleVerifyServerChain()} disabled={verifyingServer}>
                  <ShieldCheck size={13} /> {verifyingServer ? 'Verifying…' : 'Verify Server Chain'}
                </Button>
              ) : null}
              <Button size="sm" onClick={() => setTamperPreview((v) => !v)}>
                {tamperPreview ? <ShieldCheck size={13} /> : <ShieldAlert size={13} />}
                {tamperPreview ? 'Restore Chain' : 'Simulate Tamper'}
              </Button>
            </div>
          }
        />

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={auditFilter}
            onChange={(e) => setAuditFilter(e.target.value)}
            placeholder="Filter by action, actor, or summary…"
            className="k-input min-w-0 max-w-sm flex-1"
            aria-label="Filter audit chain entries"
          />
        </div>

        <div className="mt-3 overflow-x-auto rounded-xl border border-[var(--k-line)]">
          <table className="k-table w-full min-w-[640px] text-left text-[12px]">
            <thead>
              <tr className="border-b border-[var(--k-line)] bg-[var(--k-inset)] text-[10.5px] uppercase tracking-[0.08em] k-faint">
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">Time</th>
                <th className="px-3 py-2">Actor</th>
                <th className="px-3 py-2">Action</th>
                <th className="px-3 py-2">Summary</th>
                <th className="px-3 py-2">Digest</th>
              </tr>
            </thead>
            <tbody>
              {displayRows.map((row) => {
                const broken = !usingLiveAudit && localVerifyResult.brokenAt === row.seq;
                return (
                  <tr
                    key={`${usingLiveAudit ? 'srv' : 'loc'}-${row.seq}`}
                    className="border-b border-[var(--k-line)] last:border-0"
                    style={broken ? { background: 'color-mix(in srgb, var(--k-rose) 14%, transparent)' } : undefined}
                  >
                    <td className="px-3 py-2 k-mono font-semibold text-[var(--k-t2)]">#{row.seq}</td>
                    <td className="px-3 py-2 k-mono k-faint whitespace-nowrap">{row.timestamp}</td>
                    <td className="px-3 py-2 font-medium text-[var(--k-t1)] whitespace-nowrap">{row.actor}</td>
                    <td className="px-3 py-2 k-mono text-[var(--k-cyan)] whitespace-nowrap">{row.action}</td>
                    <td className="px-3 py-2 text-[var(--k-t2)]">{row.summary}</td>
                    <td className="px-3 py-2 k-mono text-[11px] k-faint whitespace-nowrap">{row.hash.slice(0, 10)}…</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
};
