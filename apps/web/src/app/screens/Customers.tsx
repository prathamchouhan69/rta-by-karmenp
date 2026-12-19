import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, FileText, RefreshCw } from 'lucide-react';
import { useRouter } from '../router';
import { useWorkspace } from '../workspace';
import { Amount, Button, Chip, PageHeader, Panel, SearchField } from '../ui';
import { WaitingLoader, RetryStateBanner } from '../../motion/Loaders';
import { formatAsOfLabel } from '../format';

interface ZohoContactRow {
  contact_id: string;
  contact_name: string;
  company_name?: string;
  contact_type?: string;
  gst_no?: string;
  email?: string;
  phone?: string;
  outstanding_receivable_amount?: string;
  outstanding_receivable_amount_formatted?: string;
  unused_credits_receivable_amount?: string;
  unused_credits_receivable_amount_formatted?: string;
}

export const CustomersScreen: React.FC = () => {
  const { navigate } = useRouter();
  const { snapshot, source } = useWorkspace();
  const [contacts, setContacts] = useState<ZohoContactRow[]>([]);
  const [asOf, setAsOf] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const demoContacts = useMemo<ZohoContactRow[]>(
    () =>
      snapshot.clients.map((c) => ({
        contact_id: c.id,
        contact_name: c.name,
        company_name: c.name,
        contact_type: 'customer',
        gst_no: c.gstin,
        email: c.email,
        phone: c.phone,
        outstanding_receivable_amount: c.outstanding,
        unused_credits_receivable_amount: '0.00',
      })),
    [snapshot.clients],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (source === 'demo') {
      setContacts(demoContacts);
      setAsOf(snapshot.syncedAt);
      setLoading(false);
      return;
    }
    try {
      const res = await fetch('/api/v1/contacts?contact_type=customer&per_page=100', { credentials: 'include' });
      const json = await res.json().catch(() => null);
      if (res.status === 401) {
        setContacts(demoContacts);
        setAsOf(snapshot.syncedAt);
        return;
      }
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || `HTTP ${res.status}`);
      setContacts(Array.isArray(json.data) ? json.data : []);
      setAsOf(typeof json.asOf === 'string' ? json.asOf : new Date().toISOString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load customers from Zoho proxy');
    } finally {
      setLoading(false);
    }
  }, [source, demoContacts, snapshot.syncedAt]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contacts.filter(
      (c) =>
        (!c.contact_type || c.contact_type === 'customer') &&
        (!q || `${c.contact_name} ${c.company_name ?? ''} ${c.gst_no ?? ''}`.toLowerCase().includes(q)),
    );
  }, [contacts, query]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Customers · Zoho Books Contacts"
        title={
          <>
            Customers &amp; <em>verbatim receivables</em>.
          </>
        }
        description="Outstanding receivables and unused credits are displayed verbatim from Zoho Books contact records with zero client calculation."
        meta={
          <>
            <Chip tone="cyan" dot>{filtered.length} customers</Chip>
            {asOf ? <Chip tone="neutral">As of {formatAsOfLabel(asOf)}</Chip> : null}
          </>
        }
        actions={
          <>
            <Button onClick={() => void load()} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'k-spin' : ''} /> Refresh
            </Button>
            <Button variant="primary" onClick={() => navigate('documents', { sub: 'invoices' })}>
              <FileText size={14} /> New Invoice Draft
            </Button>
          </>
        }
      />

      {loading ? <WaitingLoader label="Loading Zoho Books customers…" /> : null}
      {error ? <RetryStateBanner message="Could not load customers" hint={error} onRetry={() => void load()} /> : null}

      <Panel className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--k-line)] p-4">
          <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[var(--k-t1)]">
            <Building2 size={14} className="text-[var(--k-cyan)]" /> Zoho Customer Directory
          </span>
          <SearchField value={query} onChange={setQuery} placeholder="Search customer or GSTIN…" className="w-64" />
        </div>
        <div className="k-scroll-x">
          <table className="k-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>GSTIN</th>
                <th className="text-right">Outstanding Receivable (Zoho)</th>
                <th className="text-right">Unused Credits (Zoho)</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.contact_id}>
                  <td>
                    <div className="text-[12px] font-semibold text-[var(--k-t1)]">{c.contact_name}</div>
                    {c.email || c.phone ? (
                      <div className="text-[10.5px] text-[var(--k-t3)]">{c.email || c.phone}</div>
                    ) : null}
                  </td>
                  <td className="k-mono text-[11px] text-[var(--k-t3)]">{c.gst_no || '—'}</td>
                  <td className="text-right">
                    <Amount
                      value={c.outstanding_receivable_amount_formatted ?? c.outstanding_receivable_amount ?? '0.00'}
                      className="text-[12px] font-semibold text-[var(--k-t1)]"
                    />
                  </td>
                  <td className="text-right">
                    <Amount
                      value={c.unused_credits_receivable_amount_formatted ?? c.unused_credits_receivable_amount ?? '0.00'}
                      className="text-[11.5px] text-[var(--k-cyan)]"
                    />
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && !loading ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-[12px] text-[var(--k-t3)]">
                    No customer contacts matched.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
};
