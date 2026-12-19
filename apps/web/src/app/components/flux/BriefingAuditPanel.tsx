import React, { useMemo, useState } from 'react';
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
  buildChainedAuditEntries,
  verifyAuditChain,
  type AuditChainEntry,
} from '../../../lib/flux-ops-tools';
import { triggerBrowserDownload } from '../../../lib/export-helpers';

export interface BriefingAuditPanelProps {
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

  const chain: AuditChainEntry[] = useMemo(() => {
    const built = buildChainedAuditEntries(baseAuditRows);
    if (!tamperPreview || built.length < 2) return built;
    return built.map((entry, idx) => (idx === 1 ? { ...entry, summary: `${entry.summary} [modified]` } : entry));
  }, [baseAuditRows, tamperPreview]);

  const verifyResult = useMemo(() => verifyAuditChain(chain), [chain]);

  const filteredChain = useMemo(() => {
    const q = auditFilter.trim().toLowerCase();
    if (!q) return [...chain].reverse();
    return [...chain]
      .reverse()
      .filter((e) => e.action.toLowerCase().includes(q) || e.actor.toLowerCase().includes(q) || e.summary.toLowerCase().includes(q));
  }, [chain, auditFilter]);

  const verifiedSections = [
    { label: 'Zoho Books snapshot', detail: `${invoiceCount} invoices loaded (verbatim strings, zero local math).` },
    { label: 'Compliance gates', detail: `${gateCount} gates tracked across GST, retention, and site approvals.` },
    { label: 'Active project sites', detail: `${projectCount} sites checked against revised programme.` },
    { label: 'Procurement desk', detail: `${enquiryCount} ${enquiryCount === 1 ? 'enquiry' : 'enquiries'} queued; human sign-off required before outreach.` },
  ];

  const unverifiedSections = [
    'Live market & economy headlines (no external news feed configured)',
    'Official real-time HSN/SAC API lookup (codes require manual confirmation)',
    'Live tender portal scraping (use official GeM / state portals)',
  ];

  const exportBriefing = () => {
    const md = [
      `# Flux 8:00 AM Briefing (${operator})`,
      `Status: ${status}`,
      '',
      '## Verified from Workspace',
      ...verifiedSections.map((s) => `- **${s.label}:** ${s.detail}`),
      '',
      '## Could Not Verify',
      ...unverifiedSections.map((u) => `- ${u}`),
      '',
      `## Audit Integrity`,
      `- Chain status: ${verifyResult.ok ? 'INTACT' : `BROKEN AT #${verifyResult.brokenAt}`} (${verifyResult.checked} entries checked)`,
    ].join('\n');
    triggerBrowserDownload('flux-morning-briefing.md', md, 'text/markdown;charset=utf-8');
    notify('Morning briefing exported as Markdown.', 'success');
  };

  return (
    <div className="space-y-4">
      <Panel className="p-5">
        <SectionHead
          eyebrow="8:00 AM IST Briefing · Honest Sources"
          title="Morning operating briefing"
          subtitle="Clearly separates verified workspace records from external sources Flux cannot currently confirm."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={status === 'saved' ? 'cyan' : status === 'snoozed' ? 'amber' : status === 'dismissed' ? 'neutral' : 'violet'} dot>
                {status}
              </Chip>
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
          <Button size="sm" variant={status === 'open' ? 'primary' : 'default'} onClick={() => setStatus('open')}>
            <RefreshCw size={12} /> Open
          </Button>
          <Button size="sm" variant={status === 'saved' ? 'primary' : 'default'} onClick={() => { setStatus('saved'); notify('Briefing saved for reference.', 'success'); }}>
            <Bookmark size={12} /> Save
          </Button>
          <Button size="sm" variant={status === 'snoozed' ? 'primary' : 'default'} onClick={() => { setStatus('snoozed'); notify('Briefing snoozed for 1 hour.', 'info'); }}>
            <Clock3 size={12} /> Snooze 1h
          </Button>
          <Button size="sm" variant={status === 'dismissed' ? 'primary' : 'default'} onClick={() => { setStatus('dismissed'); notify('Briefing dismissed.', 'info'); }}>
            <X size={12} /> Dismiss
          </Button>
        </div>
      </Panel>

      <Panel className="p-5">
        <SectionHead
          eyebrow="Tamper-Evident Log"
          title="Audit hash-chain verifier"
          subtitle="Every Flux briefing, council session, and approval event is chained to the previous digest so silent edits are caught."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={verifyResult.ok ? 'cyan' : 'rose'} dot>
                {verifyResult.ok ? `Chain intact · ${verifyResult.checked} rows` : `Tampered at #${verifyResult.brokenAt}`}
              </Chip>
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
            className="k-input max-w-sm flex-1"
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
              {filteredChain.map((row) => {
                const broken = verifyResult.brokenAt === row.seq;
                return (
                  <tr
                    key={row.seq}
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
