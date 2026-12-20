import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Factory, KeyRound, PencilLine, Plus, RefreshCw } from 'lucide-react';
import { api } from '../api';
import { useRouter } from '../router';
import { useWorkspace } from '../workspace';
import { Amount, Button, Chip, PageHeader, Panel, SearchField } from '../ui';
import { WaitingLoader, RetryStateBanner } from '../../motion/Loaders';
import { formatAsOfLabel } from '../format';
import { ZohoContactModal, type EditableZohoContact } from '../components/money/ZohoContactModal';

interface ZohoVendorRow extends EditableZohoContact {
  contact_type?: string;
  outstanding_payable_amount?: string;
  outstanding_payable_amount_formatted?: string;
  unused_credits_payable_amount?: string;
  unused_credits_payable_amount_formatted?: string;
}

export const VendorsScreen: React.FC = () => {
  const { navigate } = useRouter();
  const { source, notify } = useWorkspace();
  const [vendors, setVendors] = useState<ZohoVendorRow[]>([]);
  const [asOf, setAsOf] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [needsConnect, setNeedsConnect] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EditableZohoContact | null>(null);

  const load = useCallback(async () => {
    setError(null);
    if (!api.readToken()) {
      setVendors([]);
      setNeedsConnect(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setNeedsConnect(false);
    try {
      const rows = (await api.contactsByType('vendor')) as ZohoVendorRow[];
      setVendors(Array.isArray(rows) ? rows : []);
      setAsOf(new Date().toISOString());
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        setVendors([]);
        setNeedsConnect(true);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load vendors from live Zoho Books.');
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
    return vendors.filter(
      (v) =>
        (!v.contact_type || v.contact_type === 'vendor') &&
        (!q || `${v.contact_name} ${v.gst_no ?? ''}`.toLowerCase().includes(q)),
    );
  }, [vendors, query]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Vendors · Live Zoho Books Suppliers"
        title={
          <>
            Vendors &amp; <em>live payables</em>.
          </>
        }
        description="Always loaded directly from your connected Zoho Books account — never silently replaced with fake sample vendors."
        meta={
          <>
            <Chip tone={needsConnect ? 'amber' : 'violet'} dot>
              {needsConnect ? 'Connect Zoho Books' : `${filtered.length} live vendors`}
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
              <Plus size={14} /> New Vendor
            </Button>
          </>
        }
      />

      {loading ? <WaitingLoader label="Loading live Zoho Books vendors…" /> : null}
      {error ? <RetryStateBanner message="Could not load live vendors" hint={error} onRetry={() => void load()} /> : null}

      {needsConnect && !loading ? (
        <Panel className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[14px] font-semibold text-[var(--k-t1)]">
                Connect your live Zoho Books session to view real vendors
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
                  <th className="text-right">Actions</th>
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
                    <td className="text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditing(v);
                          setModalOpen(true);
                        }}
                      >
                        <PencilLine size={12} /> Edit
                      </Button>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && !loading ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[12px] text-[var(--k-t3)]">
                      No vendor contacts found in your Zoho Books account.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <ZohoContactModal
        open={modalOpen}
        contactType="vendor"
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
