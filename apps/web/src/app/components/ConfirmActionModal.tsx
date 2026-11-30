import React from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { Button, Chip, Modal } from '../ui';
import type { PendingWorkspaceConfirmation } from '../../lib/workspace-helpers';

interface ConfirmActionModalProps {
  pending: PendingWorkspaceConfirmation | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  pending,
  busy = false,
  onCancel,
  onConfirm,
}) => (
  <Modal
    open={Boolean(pending)}
    onClose={busy ? () => {} : onCancel}
    title={pending?.title ?? 'Confirm action'}
    eyebrow={pending ? `${pending.service} · confirmation required` : 'Confirmation required'}
    width={480}
  >
    {pending ? (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
            style={{
              borderColor: pending.destructive
                ? 'color-mix(in srgb, var(--k-rose) 35%, transparent)'
                : 'color-mix(in srgb, var(--k-amber) 35%, transparent)',
              background: pending.destructive ? 'var(--k-rose-soft)' : 'var(--k-amber-soft)',
              color: pending.destructive ? 'var(--k-rose)' : 'var(--k-amber)',
            }}
          >
            {pending.destructive ? <ShieldAlert size={18} /> : <AlertTriangle size={18} />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={pending.destructive ? 'rose' : 'amber'}>
                {pending.destructive ? 'destructive action' : 'write action'}
              </Chip>
              <span className="k-mono text-[10px] uppercase tracking-[0.08em] k-faint">
                {pending.affectedItems.length} item{pending.affectedItems.length === 1 ? '' : 's'}
              </span>
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--k-t2)]">{pending.description}</p>
          </div>
        </div>

        {pending.affectedItems.length > 0 ? (
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
            <div className="k-eyebrow mb-2 !text-[8px]">Affected target{pending.affectedItems.length === 1 ? '' : 's'}</div>
            <ul className="max-h-36 space-y-1.5 overflow-y-auto text-[11.5px] text-[var(--k-t1)]">
              {pending.affectedItems.map((item, idx) => (
                <li key={`${item}-${idx}`} className="flex items-center gap-2 truncate">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--k-cyan)]" />
                  <span className="truncate">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="button"
            variant={pending.destructive ? 'violet' : 'primary'}
            onClick={onConfirm}
            disabled={busy}
            style={
              pending.destructive
                ? {
                    background: 'var(--k-rose)',
                    color: '#1b0710',
                  }
                : undefined
            }
          >
            {busy ? 'Applying…' : pending.confirmButtonText ?? 'Confirm'}
          </Button>
        </div>
      </div>
    ) : null}
  </Modal>
);
