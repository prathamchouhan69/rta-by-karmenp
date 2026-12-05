import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellPlus,
  Database,
  History,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  Search,
  CheckCheck,
} from 'lucide-react';
import {
  Button,
  Chip,
  EmptyState,
  Panel,
  SectionHead,
  StatusChip,
} from '../../ui';
import {
  ENQUIRY_STATUSES,
  enquiryStatusKey,
  filterSourcingEnquiries,
  formatInr,
  type EnquiryDatabaseFilter,
  type RepeatOrderMemory,
  type SourcingAlert,
  type SourcingEnquiry,
} from '../../../lib/sourcing-helpers';

interface Props {
  enquiries: SourcingEnquiry[];
  alerts: SourcingAlert[];
  memory: RepeatOrderMemory[];
  onOpenEnquiry: (enquiryId: string) => void;
  onCreateAlert: (itemName: string, targetPriceInr: number | null, deliveryCity: string) => Promise<void>;
  onUpdateAlertStatus: (alertId: string, status: 'watching' | 'triggered' | 'acknowledged' | 'paused') => Promise<void>;
  onResearchMemory: (item: RepeatOrderMemory) => void;
}

export const DatabaseMemoryPanel: React.FC<Props> = ({
  enquiries,
  alerts,
  memory,
  onOpenEnquiry,
  onCreateAlert,
  onUpdateAlertStatus,
  onResearchMemory,
}) => {
  const [filters, setFilters] = useState<EnquiryDatabaseFilter>({
    search: '',
    status: 'all',
    city: '',
    minPrice: '',
    maxPrice: '',
    dateStart: '',
    dateEnd: '',
  });

  const [alertForm, setAlertForm] = useState({
    itemName: '',
    targetPrice: '',
    deliveryCity: 'Bhopal',
  });

  const filteredEnquiries = useMemo(
    () => filterSourcingEnquiries(enquiries, filters),
    [enquiries, filters],
  );

  const handleAlertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (alertForm.itemName.trim().length < 2) return;
    await onCreateAlert(
      alertForm.itemName.trim(),
      alertForm.targetPrice ? Number(alertForm.targetPrice) : null,
      alertForm.deliveryCity.trim() || 'Bhopal',
    );
    setAlertForm({ itemName: '', targetPrice: '', deliveryCity: 'Bhopal' });
  };

  return (
    <div className="space-y-4">
      <Panel className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <SectionHead
            eyebrow="Searchable Sourcing Database"
            title={`Enquiry & Procurement Registry (${filteredEnquiries.length} of ${enquiries.length})`}
            subtitle="Search by item, supplier, city, price range, date, status, or Enquiry ID. Click any record to open it in the Enquiries workbench."
          />
          <Button
            size="sm"
            onClick={() =>
              setFilters({
                search: '',
                status: 'all',
                city: '',
                minPrice: '',
                maxPrice: '',
                dateStart: '',
                dateEnd: '',
              })
            }
          >
            <RotateCcw size={12} /> Reset Filters
          </Button>
        </div>

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <label className="k-eyebrow mb-1 block">Search Item / Supplier / ID</label>
            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--k-t3)]" />
              <input
                value={filters.search ?? ''}
                onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
                placeholder="ENQ-..., TMT steel, supplier…"
                className="k-input !pl-8"
              />
            </div>
          </div>
          <div>
            <label className="k-eyebrow mb-1 block">Status</label>
            <select
              value={filters.status ?? 'all'}
              onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}
              className="k-input"
            >
              <option value="all">All Statuses</option>
              {ENQUIRY_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="k-eyebrow mb-1 block">Delivery City</label>
            <input
              value={filters.city ?? ''}
              onChange={(e) => setFilters((p) => ({ ...p, city: e.target.value }))}
              placeholder="e.g. Bhopal"
              className="k-input"
            />
          </div>
          <div>
            <label className="k-eyebrow mb-1 block">Min / Max Price (INR)</label>
            <div className="flex gap-1.5">
              <input
                type="number"
                value={filters.minPrice ?? ''}
                onChange={(e) => setFilters((p) => ({ ...p, minPrice: e.target.value }))}
                placeholder="Min"
                className="k-input"
                aria-label="Minimum price"
              />
              <input
                type="number"
                value={filters.maxPrice ?? ''}
                onChange={(e) => setFilters((p) => ({ ...p, maxPrice: e.target.value }))}
                placeholder="Max"
                className="k-input"
                aria-label="Maximum price"
              />
            </div>
          </div>
          <div>
            <label className="k-eyebrow mb-1 block">From Date</label>
            <input
              type="date"
              value={filters.dateStart ?? ''}
              onChange={(e) => setFilters((p) => ({ ...p, dateStart: e.target.value }))}
              className="k-input"
            />
          </div>
        </div>

        {filteredEnquiries.length > 0 ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-[11px]">
              <thead className="border-b border-[var(--k-line)] text-[9.5px] uppercase tracking-wider k-faint">
                <tr>
                  <th className="py-2 pr-3">Enquiry ID</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Requested By</th>
                  <th className="py-2 pr-3">Item Details</th>
                  <th className="py-2 pr-3">Qty</th>
                  <th className="py-2 pr-3">Budget</th>
                  <th className="py-2 pr-3">Best Quote</th>
                  <th className="py-2 pr-3">Selected Supplier</th>
                  <th className="py-2 pr-3">Purchase Status</th>
                  <th className="py-2 pr-3">Follow-Up</th>
                  <th className="py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--k-line)]">
                {filteredEnquiries.map((row) => (
                  <tr
                    key={row.enquiry_id}
                    onClick={() => onOpenEnquiry(row.enquiry_id)}
                    className="cursor-pointer transition-colors hover:bg-[var(--k-inset)]"
                  >
                    <td className="py-2.5 pr-3">
                      <span className="k-mono font-bold text-[var(--k-cyan)]">{row.enquiryNumber}</span>
                    </td>
                    <td className="py-2.5 pr-3 k-num k-muted">{row.date}</td>
                    <td className="py-2.5 pr-3">{row.requestedBy}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-[var(--k-t1)]">{row.itemName}</div>
                      <div className="text-[10px] k-faint">
                        {[row.brand, row.deliveryCity].filter(Boolean).join(' · ')}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 k-num">{row.quantity} {row.unit}</td>
                    <td className="py-2.5 pr-3 k-num">{row.budget ? formatInr(row.budget) : '—'}</td>
                    <td className="py-2.5 pr-3 k-num font-semibold text-[var(--k-cyan)]">
                      {row.bestQuotedPrice ? formatInr(row.bestQuotedPrice) : 'Pending'}
                    </td>
                    <td className="py-2.5 pr-3">{row.selectedSupplier || 'Shortlist pending'}</td>
                    <td className="py-2.5 pr-3">
                      <StatusChip status={enquiryStatusKey(row.status)} label={row.status} />
                    </td>
                    <td className="py-2.5 pr-3 k-num k-muted">{row.followUpDate || '—'}</td>
                    <td className="max-w-[180px] truncate py-2.5 k-muted" title={row.notes || ''}>
                      {row.notes || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-4">
            <EmptyState
              icon={<Database size={22} />}
              title="No sourcing records match the current filters"
              detail="Adjust your search terms or reset filters to view all enquiries."
            />
          </div>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="p-5">
          <SectionHead
            eyebrow="Price Alerts & Watchlist"
            title={`Tracked Items (${alerts.length})`}
            subtitle="Alerts trigger on price drops, better supplier listings, or quotation updates."
          />

          <form onSubmit={handleAlertSubmit} className="mt-3 grid gap-2 sm:grid-cols-[1.4fr_1fr_1fr_auto]">
            <input
              required
              value={alertForm.itemName}
              onChange={(e) => setAlertForm({ ...alertForm, itemName: e.target.value })}
              placeholder="Item to watch…"
              className="k-input"
            />
            <input
              type="number"
              min="1"
              value={alertForm.targetPrice}
              onChange={(e) => setAlertForm({ ...alertForm, targetPrice: e.target.value })}
              placeholder="Target ₹"
              className="k-input"
            />
            <input
              value={alertForm.deliveryCity}
              onChange={(e) => setAlertForm({ ...alertForm, deliveryCity: e.target.value })}
              placeholder="City"
              className="k-input"
            />
            <Button type="submit" variant="primary" size="sm" disabled={alertForm.itemName.trim().length < 2}>
              <BellPlus size={13} /> Add
            </Button>
          </form>

          <div className="mt-3 space-y-2">
            {alerts.length === 0 ? (
              <EmptyState icon={<Bell size={20} />} title="No active price alerts" detail="Track an item above to watch supplier price movements." />
            ) : (
              alerts.map((alert) => (
                <div key={alert.alert_id} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-[var(--k-t1)]">{alert.itemName}</span>
                      <span className="ml-2 text-[10px] k-faint">· {alert.deliveryCity}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {alert.targetPriceInr ? (
                        <Chip tone="cyan">Target {formatInr(alert.targetPriceInr)}</Chip>
                      ) : null}
                      <StatusChip status={alert.status} label={alert.status} />
                    </div>
                  </div>
                  <div className="mt-1 text-[10.5px] k-muted">{alert.triggerReason}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {alert.status !== 'acknowledged' ? (
                      <Button size="sm" onClick={() => onUpdateAlertStatus(alert.alert_id, 'acknowledged')}>
                        <CheckCheck size={12} /> Acknowledge
                      </Button>
                    ) : null}
                    {alert.status === 'paused' ? (
                      <Button size="sm" onClick={() => onUpdateAlertStatus(alert.alert_id, 'watching')}>
                        <PlayCircle size={12} /> Resume
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => onUpdateAlertStatus(alert.alert_id, 'paused')}>
                        <PauseCircle size={12} /> Pause
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </Panel>

        <Panel className="p-5">
          <SectionHead
            eyebrow="Repeat Order Memory"
            title={`Historical Purchases & Preferred Suppliers (${memory.length})`}
            subtitle="Automatically captured from approved enquiries so repeat orders surface past rates instantly."
          />

          <div className="mt-3 space-y-2">
            {memory.length === 0 ? (
              <EmptyState icon={<History size={20} />} title="No repeat order history yet" detail="Approve a purchase order or quotation to save it to repeat memory." />
            ) : (
              memory.map((item) => (
                <div key={item.memory_id} className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[11px]">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-[var(--k-t1)]">{item.itemName}</div>
                      <div className="text-[10px] k-faint">
                        {[item.brand, item.specification].filter(Boolean).join(' · ') || 'Standard spec'}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="k-num text-[13px] font-bold text-[var(--k-cyan)]">
                        {item.lastPriceFormatted} / {item.unit}
                      </div>
                      <div className="text-[9.5px] k-faint">{item.orderCount} past order(s)</div>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--k-line)] pt-2">
                    <span className="text-[10.5px] k-muted">
                      Preferred: <strong className="text-[var(--k-t1)]">{item.preferredSupplier}</strong> · {item.deliveryCity} · {item.lastOrderedAt}
                    </span>
                    <Button size="sm" onClick={() => onResearchMemory(item)}>
                      <Search size={11} /> Re-search Item
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
};
