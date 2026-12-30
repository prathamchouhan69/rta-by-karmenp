import React, { useState } from 'react';
import { Palette, SlidersHorizontal, Sparkles, Type } from 'lucide-react';
import { useRouter } from '../router';
import {
  Amount,
  Button,
  Checkbox,
  Chip,
  PageHeader,
  Panel,
  Radio,
  SectionHead,
  Select,
  StatusChip,
  Switch,
  Tabs,
} from '../ui';
import {
  QueueSendLoader,
  RetryStateBanner,
  WaitingLoader,
  ZohoSyncLoader,
} from '../../motion/Loaders';
import { ReferenceRegistry } from '../components/ReferenceRegistry';

export const GalleryScreen: React.FC = () => {
  const { navigate } = useRouter();
  const [autoSync, setAutoSync] = useState(true);
  const [includeTax, setIncludeTax] = useState(true);
  const [dispatchMode, setDispatchMode] = useState<'quarry' | 'site'>('quarry');
  const [cadence, setCadence] = useState('daily');
  const [specimenTab, setSpecimenTab] = useState('ledger');

  return (
    <div className="space-y-5 xl:space-y-6">
      <PageHeader
        eyebrow="Gallery · Design System & Component Specimens"
        title={
          <>
            Calm craft, <em>every component</em>.
          </>
        }
        description="Live component specimens for ṚTA by KARM: verbatim string-sliced Indian currency formatting, semantic status chips, accessible loaders, and typography hierarchy."
        meta={
          <>
            <Chip tone="cyan" dot>Signal &amp; Studio themes</Chip>
            <Chip tone="violet">Zero local money math</Chip>
            <Chip tone="neutral">WCAG AA contrast</Chip>
          </>
        }
        actions={
          <>
            <Button onClick={() => navigate('motion-lab')}>Open Motion Lab</Button>
            <Button variant="primary" onClick={() => navigate('charts')}>Open Charts Gallery</Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="p-5">
          <SectionHead
            eyebrow="Verbatim Money Law"
            title="String-sliced Indian grouping"
            action={<Sparkles size={14} className="text-[var(--k-cyan)]" />}
          />
          <div className="mt-4 space-y-2.5">
            {[
              { label: 'Golden Invoice INV-KE-270031', val: '64944.84' },
              { label: 'Trailing zeros preserved', val: '100.50' },
              { label: 'Crore-scale Indian grouping', val: '12345678.90' },
              { label: 'Negative credit adjustment', val: '-45200.00' },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5"
              >
                <span className="text-[12px] text-[var(--k-t2)]">{item.label}</span>
                <Amount value={item.val} className="text-[14px] font-semibold text-[var(--k-t1)]" />
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="p-5">
          <SectionHead
            eyebrow="Semantics & Status"
            title="Chips & state indicators"
            action={<Palette size={14} className="text-[var(--k-violet)]" />}
          />
          <div className="mt-4 flex flex-wrap gap-2">
            <Chip tone="cyan" dot>Zoho Live</Chip>
            <Chip tone="violet" dot>Practice Mode</Chip>
            <Chip tone="amber" dot>Waiting for Zoho</Chip>
            <Chip tone="rose" dot>Action Required</Chip>
            <StatusChip status="overdue" />
            <StatusChip status="sent" />
            <StatusChip status="draft" />
            <StatusChip status="paid" />
          </div>
          <div className="mt-4 space-y-2">
            <WaitingLoader />
            <ZohoSyncLoader />
            <QueueSendLoader count={3} />
            <RetryStateBanner
              message="Sample recoverable error state"
              hint="Exact proxy hint surfaces here."
            />
          </div>
        </Panel>
      </div>

      <Panel className="p-5">
        <SectionHead
          eyebrow="Interaction Controls"
          title="Buttons, checks, switches, selects & tabs"
          subtitle="Subtle state-change-only feedback in KARM cyan, indigo, and brass — zero idle loops."
          action={<SlidersHorizontal size={14} className="text-[var(--k-cyan)]" />}
        />
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="space-y-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
            <div className="k-eyebrow">Buttons &amp; Tabs</div>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm">Primary</Button>
              <Button variant="violet" size="sm">Indigo</Button>
              <Button size="sm">Default</Button>
              <Button variant="ghost" size="sm" disabled>Disabled</Button>
            </div>
            <Tabs
              active={specimenTab}
              onChange={setSpecimenTab}
              items={[
                { id: 'ledger', label: 'Ledger' },
                { id: 'sites', label: 'Sites' },
                { id: 'docs', label: 'Docs' },
              ]}
            />
          </div>

          <div className="space-y-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
            <div className="k-eyebrow">Check &amp; Radio</div>
            <div className="space-y-2.5">
              <Checkbox checked={includeTax} onChange={setIncludeTax} label="Show Zoho GST lines" />
              <Checkbox checked={false} onChange={() => {}} disabled label="Locked audit trail" />
              <div className="flex flex-wrap gap-4 pt-1">
                <Radio
                  name="specimen-corridor"
                  value="quarry"
                  checked={dispatchMode === 'quarry'}
                  onChange={() => setDispatchMode('quarry')}
                  label="Kolar Quarry"
                />
                <Radio
                  name="specimen-corridor"
                  value="site"
                  checked={dispatchMode === 'site'}
                  onChange={() => setDispatchMode('site')}
                  label="NH-46 Site"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
            <div className="k-eyebrow">Switch &amp; Select</div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[12.5px] font-medium text-[var(--k-t2)]">Auto-sync drafts</span>
              <Switch checked={autoSync} onChange={setAutoSync} label="Auto-sync drafts" />
            </div>
            <Select
              aria-label="Briefing cadence"
              value={cadence}
              onChange={(e) => setCadence(e.target.value)}
              options={[
                { label: 'Daily at 09:00 IST', value: 'daily' },
                { label: 'Shift handover (18:00)', value: 'shift' },
                { label: 'Weekly summary', value: 'weekly' },
              ]}
            />
          </div>
        </div>
      </Panel>

      <Panel className="p-5">
        <SectionHead
          eyebrow="Typography"
          title="Display, editorial serif & tabular numeric hierarchy"
          action={<Type size={14} className="text-[var(--k-t3)]" />}
        />
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
            <div className="k-eyebrow">Display &amp; Brand</div>
            <div className="k-page-title mt-2 text-[26px]">
              See the <em>signal.</em>
            </div>
            <p className="mt-2 text-[12px] text-[var(--k-t3)]">
              Space Grotesk display headlines, Inter operational copy, JetBrains Mono tabular figures, and Noto Sans Devanagari script support.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
            <div className="k-eyebrow">Interface Copy</div>
            <p className="mt-2 text-[14px] text-[var(--k-t1)]">
              Calm, readable operational copy tuned for dark control rooms and daylight studio desks.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
            <div className="k-eyebrow">Tabular Numerics</div>
            <div className="k-num mt-2 text-[22px] font-bold text-[var(--k-cyan)]">₹1,23,45,678.90</div>
            <p className="mt-2 text-[12px] text-[var(--k-t3)]">
              JetBrains Mono with strict tabular lining figures.
            </p>
          </div>
        </div>
      </Panel>

      <Panel className="p-5">
        <ReferenceRegistry />
      </Panel>
    </div>
  );
};
