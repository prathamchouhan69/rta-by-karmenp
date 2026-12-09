import React from 'react';
import { Palette, Sparkles } from 'lucide-react';
import { useRouter } from '../router';
import { Amount, Button, Chip, PageHeader, Panel, SectionHead, StatusChip } from '../ui';
import { QueueSendLoader, RetryStateBanner, WaitingLoader, ZohoSyncLoader } from '../../motion/Loaders';

export const GalleryScreen: React.FC = () => {
  const { navigate } = useRouter();
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Component Gallery · ṚTA by KARM Design System"
        title={
          <>
            Living surfaces, <em>strict clarity</em>.
          </>
        }
        description="Reference specimens for typography, status semantics, verbatim Zoho money formatting, accessible loaders, and quick links into Motion Lab and the 25-preset Charts Gallery."
        actions={
          <>
            <Button onClick={() => navigate('motion-lab')}>Open Motion Lab</Button>
            <Button variant="primary" onClick={() => navigate('charts')}>Open Charts Gallery</Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="p-5">
          <SectionHead eyebrow="Verbatim Money Law" title="String-sliced Indian grouping" action={<Sparkles size={14} className="text-[var(--k-cyan)]" />} />
          <div className="mt-4 space-y-2.5">
            {[
              { label: 'Golden Invoice INV-KE-270031', val: '64944.84' },
              { label: 'Trailing zeros preserved', val: '100.50' },
              { label: 'Crore-scale Indian grouping', val: '12345678.90' },
              { label: 'Negative credit adjustment', val: '-45200.00' },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5">
                <span className="text-[12px] text-[var(--k-t2)]">{item.label}</span>
                <Amount value={item.val} className="text-[14px] font-semibold text-[var(--k-t1)]" />
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="p-5">
          <SectionHead eyebrow="Semantics & Status" title="Chips & state indicators" action={<Palette size={14} className="text-[var(--k-violet)]" />} />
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
            <RetryStateBanner message="Sample recoverable error state" hint="Exact proxy hint surfaces here." />
          </div>
        </Panel>
      </div>
    </div>
  );
};
