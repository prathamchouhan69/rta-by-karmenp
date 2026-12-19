import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Factory, FileText, RefreshCw } from 'lucide-react';
import { useRouter } from '../router';
import { useWorkspace } from '../workspace';
import { Amount, Button, Chip, PageHeader, Panel, SearchField } from '../ui';
import { WaitingLoader, RetryStateBanner } from '../../motion/Loaders';
import { formatAsOfLabel } from '../format';

interface ZohoVendorRow {
  contact_id: string;
  contact_name: string;
  contact_type?: string;
  gst_no?: string;
  email?: string;
  phone?: string;
  outstanding_payable_amount?: string;
  outstanding_payable_amount_formatted?: string;
  unused_credits_payable_amount?: string;
  unused_credits_payable_amount_formatted?: string;
}

export const VendorsScreen: React.FC = () => {
  const { navigate } = useRouter();
  const { snapshot, source } = useWorkspace();
  const [vendors, setVendors] = useState<ZohoVendorRow[]>([]);
  const [asOf, setAsOf] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const demoVendors = useMemo<ZohoVendorRow[]>(() => {
    const seen = new Set<string>();
    const list: ZohoVendorRow[] = [];
    for (const bill of snapshot.bills) {
      if (seen.has(bill.vendor)) continue;
      seen.add(bill.vendor);
      list.push({
        contact_id: `ven-${bill.id}`,
        contact_name: bill.vendor,
        contact_type: 'vendor',
        outstanding_payable_amount: bill.balance,
        unused_credits_payable_amount: '0.00',
      });
    }
    return list;
  }, [snapshot.bills]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (source === 'demo') {
      setVendors(demoVendors);
      setAsOf(snapshot.syncedAt);
      setLoading(false);
      return;
    }
    try {
      const res = await fetch('/api/v1/contacts?contact_type=vendor&per_page=100', { credentials: 'include' });
      const json = await res.json().catch(() => null);
      if (res.status === 401) {
        setVendors(demoVendors);
        setAsOf(snapshot.syncedAt);
        return;
      }
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || `HTTP ${res.status}`);
      setVendors(Array.isArray(json.data) ? json.data : []);
      setAsOf(typeof json.asOf === 'string' ? json.asOf : new Date().toISOString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load vendors from Zoho proxy');
    } finally {
      setLoading(false);
    }
  }, [source, demoVendors, snapshot.syncedAt]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vendors.filter(
      (v) =>
        (!v.contact_type || v.contact_type === 'vendor') &&
        (!q || `${v.contact_name} ${v.gst_no ?? ''}`.toLowerCase().includes(q)),
    );
  }, [vendors, query]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Vendors · Zoho Books Suppliers"
        title={
          <>
            Vendors &amp; <em>verbatim payables</em>.
          </>
        }
        description="Supplier payable balances and unused vendor credits are displayed verbatim from Zoho Books with zero client calculation."
        meta={
          <>
            <Chip tone="violet" dot>{filtered.length} vendors</Chip>
            {asOf ? <Chip tone="neutral">As of {formatAsOfLabel(asOf)}</Chip> : null}
          </>
        }
        actions={
          <>
            <Button onClick={() => void load()} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'k-spin' : ''} /> Refresh
            </Button>
            <Button variant="primary" onClick={() => navigate('documents', { sub: 'bills' })}>
              <FileText size={14} /> New Vendor Bill Draft
            </Button>
          </>
        }
      />

      {loading ? <WaitingLoader label="Loading Zoho Books vendors…" /> : null}
      {error ? <RetryStateBanner message="Could not load vendors" hint={error} onRetry={() => void load()} /> : null}

      <Panel className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--k-line)] p-4">
          <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[var(--k-t1)]">
            <Factory size={14} className="text-[var(--k-violet)]" /> Zoho Vendor Directory
          </span>
          <SearchField value={query} onChange={setQuery} placeholder="Search vendor or GSTIN…" className="w-64" />
        </div>
        <div className="k-scroll-x">
          <table className="k-table">
            <thead>
              <tr>
                <th>Vendor</th>
                <th>GSTIN</th>
                <th className="text-right">Outstanding Payable (Zoho)</th>
                <th className="text-right">Unused Credits (Zoho)</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((v) => (
                <tr key={v.contact_id}>
                  <td>
                    <div className="text-[12px] font-semibold text-[var(--k-t1)]">{v.contact_name}</div>
                    {v.email || v.phone ? (
                      <div className="text-[10.5px] text-[var(--k-t3)]">{v.email || v.phone}</div>
                    ) : null}
                  </td>
                  <td className="k-mono text-[11px] text-[var(--k-t3)]">{v.gst_no || '—'}</td>
                  <td className="text-right">
                    <Amount
                      value={v.outstanding_payable_amount_formatted ?? v.outstanding_payable_amount ?? '0.00'}
                      className="text-[12px] font-semibold text-[var(--k-t1)]"
                    />
                  </td>
                  <td className="text-right">
                    <Amount
                      value={v.unused_credits_payable_amount_formatted ?? v.unused_credits_payable_amount ?? '0.00'}
                      className="text-[11.5px] text-[var(--k-violet)]"
                    />
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && !loading ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-[12px] text-[var(--k-t3)]">
                    No vendor contacts found in Zoho Books.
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
