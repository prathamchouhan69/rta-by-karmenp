import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, KeyRound, PencilLine, Plus, RefreshCw } from 'lucide-react';
import { api } from '../api';
import { useRouter } from '../router';
import { useWorkspace } from '../workspace';
import { Amount, Button, Chip, PageHeader, Panel, SearchField, Tabs } from '../ui';
import { WaitingLoader, RetryStateBanner } from '../../motion/Loaders';
import { formatAsOfLabel } from '../format';
import { ZohoContactModal, type EditableZohoContact } from '../components/money/ZohoContactModal';

interface ZohoContactRow extends EditableZohoContact {
  contact_type?: string;
  outstanding_receivable_amount?: string;
  outstanding_receivable_amount_formatted?: string;
  unused_credits_receivable_amount?: string;
  unused_credits_receivable_amount_formatted?: string;
}

type CustomersTab = 'directory' | 'receivables';

export const CustomersScreen: React.FC = () => {
  const { navigate } = useRouter();
  const { source, notify } = useWorkspace();
  const [contacts, setContacts] = useState<ZohoContactRow[]>([]);
  const [asOf, setAsOf] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [needsConnect, setNeedsConnect] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<CustomersTab>('directory');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EditableZohoContact | null>(null);

  const load = useCallback(async () => {
    setError(null);
    if (!api.readToken()) {
      setContacts([]);
      setNeedsConnect(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setNeedsConnect(false);
    try {
      const rows = (await api.contactsByType('customer')) as ZohoContactRow[];
      setContacts(Array.isArray(rows) ? rows : []);
      setAsOf(new Date().toISOString());
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        setContacts([]);
        setNeedsConnect(true);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load customers from live Zoho Books.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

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

  const openReceivables = useMemo(
    () =>
      filtered.filter((c) => {
        const raw = String(c.outstanding_receivable_amount ?? '').trim();
        return raw !== '' && raw !== '0' && raw !== '0.00' && raw !== '0.0';
      }),
    [filtered],
  );

  const visibleRows = tab === 'receivables' ? openReceivables : filtered;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Customers · Live Zoho Books Contacts"
        title={
          <>
            Customers &amp; <em>live receivables</em>.
          </>
        }
        description="Unified customer directory and receivables view loaded directly from Zoho Books — zero synthetic sample contacts or local totals."
        meta={
          <>
            <Chip tone={needsConnect ? 'amber' : 'cyan'} dot>
              {needsConnect ? 'Connect Zoho Books' : `${filtered.length} live customers`}
            </Chip>
            {asOf ? <Chip tone="neutral">As of {formatAsOfLabel(asOf)}</Chip> : null}
          </>
        }
        actions={
          <>
            <Button onClick={() => void load()} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'k-spin' : ''} /> Refresh
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            >
              <Plus size={14} /> New Customer
            </Button>
          </>
        }
      />

      {loading ? <WaitingLoader label="Loading live Zoho Books customers…" /> : null}
      {error ? <RetryStateBanner message="Could not load live customers" hint={error} onRetry={() => void load()} /> : null}

      {needsConnect && !loading ? (
        <Panel className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[14px] font-semibold text-[var(--k-t1)]">
                Connect your live Zoho Books session to view real customers
              </div>
              <p className="text-[12px] text-[var(--k-t3)]">
                Sign in with Google or your setup code once your Zoho refresh token is verified in Settings → Secrets Management.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void load()}>
                <RefreshCw size={13} /> Retry Live Sync
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  try {
                    window.sessionStorage.setItem('karm:settings-tab', 'secrets');
                  } catch {
                    /* ignore */
                  }
                  navigate('settings');
                }}
              >
                <KeyRound size={13} /> Open Secrets
              </Button>
            </div>
          </div>
        </Panel>
      ) : (
        <div className="space-y-4">
          <Tabs
            active={tab}
            onChange={(id) => setTab(id as CustomersTab)}
            items={[
              { id: 'directory', label: 'All customers', count: filtered.length },
              { id: 'receivables', label: 'Open receivables', count: openReceivables.length },
            ]}
          />

          <Panel className="overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--k-line)] p-4">
              <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[var(--k-t1)]">
                <Building2 size={14} className="text-[var(--k-cyan)]" />{' '}
                {tab === 'receivables' ? 'Accounts with Open Balances (Verbatim)' : 'Zoho Customer Directory'}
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
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((c) => (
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
                      <td className="text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditing(c);
                            setModalOpen(true);
                          }}
                        >
                          <PencilLine size={12} /> Edit
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {visibleRows.length === 0 && !loading ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-[12px] text-[var(--k-t3)]">
                        {tab === 'receivables'
                          ? 'No customers with open receivables reported by Zoho Books.'
                          : 'No customer contacts found in your Zoho Books account.'}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            <div className="border-t border-[var(--k-line)] px-4 py-2.5 text-[11px] text-[var(--k-t3)]">
              Balances are shown verbatim per customer from Zoho Books — never summed locally. Open Ageing reports inside Zoho Books for period totals.
            </div>
          </Panel>
        </div>
      )}

      <ZohoContactModal
        open={modalOpen}
        contactType="customer"
        existing={editing}
        isLiveConnected={source === 'live'}
        onClose={() => setModalOpen(false)}
        onCompleted={(message) => {
          notify(message, 'success');
          void load();
        }}
      />
    </div>
  );
};
