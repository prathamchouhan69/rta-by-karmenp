import React, { useState } from 'react';
import { ExternalLink, Pin, Plus, StickyNote, Trash2 } from 'lucide-react';
import { Button, Chip, EmptyState, Panel, SectionHead } from '../../ui';
import {
  dbWorkspace,
  type WorkspaceActivityRecord,
  type WorkspaceNoteRecord,
  type WorkspacePinRecord,
} from '../../../lib/google-workspace';
import type { PendingWorkspaceConfirmation } from '../../../lib/workspace-helpers';
import { buildConfirmationSummary, isSafeHttpUrl } from '../../../lib/workspace-helpers';

interface WorkspaceNotesPinsProps {
  signedInToGoogle: boolean;
  notes: WorkspaceNoteRecord[];
  pins: WorkspacePinRecord[];
  activity: WorkspaceActivityRecord[];
  onReloadSaved: () => Promise<void>;
  onRequestConfirm: (
    meta: PendingWorkspaceConfirmation,
    execute: () => Promise<void>,
  ) => void;
  notify: (message: string, tone?: 'success' | 'warning' | 'info') => void;
}

export const WorkspaceNotesPins: React.FC<WorkspaceNotesPinsProps> = ({
  signedInToGoogle,
  notes,
  pins,
  activity,
  onReloadSaved,
  onRequestConfirm,
  notify,
}) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tag, setTag] = useState('operations');
  const [saving, setSaving] = useState(false);

  const handleCreateNote = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    try {
      await dbWorkspace.createNote({
        title: title.trim(),
        content: content.trim(),
        tag: tag.trim() || 'general',
        pinned: false,
      });
      setTitle('');
      setContent('');
      await onReloadSaved();
      notify('Note saved to your workspace.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save note.', 'warning');
    } finally {
      setSaving(false);
    }
  };

  if (!signedInToGoogle) {
    return (
      <Panel className="p-5">
        <EmptyState
          icon={<StickyNote size={22} />}
          title="Sign in with Google to sync notes and pinned items"
          detail="Your pinned files, emails, and operational notes stay attached to your Google account."
        />
      </Panel>
    );
  }

  return (
    <div className="space-y-4">
      <Panel className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <SectionHead
            eyebrow="Notes & Keep"
            title="Operational notes"
            subtitle="Google Keep's REST API requires Google Workspace enterprise domain-wide delegation, so notes here persist directly to your workspace account."
          />
          <Chip tone="amber">Keep API · enterprise only</Chip>
        </div>

        <form onSubmit={(e) => void handleCreateNote(e)} className="mt-4 grid gap-3 md:grid-cols-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Note title (e.g., Quarry dispatch checklist)"
            className="k-input"
            aria-label="Note title"
          />
          <select
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            className="k-select"
            aria-label="Note category"
          >
            <option value="operations">Operations</option>
            <option value="finance">Finance</option>
            <option value="compliance">Compliance</option>
            <option value="general">General</option>
          </select>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write a quick field note, GST follow-up, or meeting summary…"
            className="k-input k-textarea md:col-span-2"
            aria-label="Note content"
          />
          <div className="flex justify-end md:col-span-2">
            <Button type="submit" variant="primary" disabled={saving || !title.trim() || !content.trim()}>
              <Plus size={14} /> {saving ? 'Saving…' : 'Save note'}
            </Button>
          </div>
        </form>

        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {notes.map((note) => (
            <div
              key={note.id}
              className="flex flex-col justify-between rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[13px] font-bold text-[var(--k-t1)]">{note.title}</div>
                  <div className="flex items-center gap-1">
                    <Chip tone={note.pinned ? 'cyan' : 'neutral'}>{note.tag}</Chip>
                  </div>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-[12px] leading-relaxed text-[var(--k-t2)]">
                  {note.content}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[var(--k-line)] pt-2.5">
                <span className="k-mono text-[11px] k-faint">
                  {new Date(note.updatedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      onRequestConfirm(
                        buildConfirmationSummary({
                          service: 'Workspace Notes',
                          actionLabel: 'toggle_pin',
                          verb: note.pinned ? 'Unpin' : 'Pin',
                          targets: [note.title],
                          destructive: false,
                        }),
                        async () => {
                          await dbWorkspace.updateNote(note.id, { pinned: !note.pinned });
                          await onReloadSaved();
                          notify(note.pinned ? 'Note unpinned.' : 'Note pinned.', 'success');
                        },
                      );
                    }}
                  >
                    <Pin size={12} /> {note.pinned ? 'Unpin' : 'Pin'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      onRequestConfirm(
                        buildConfirmationSummary({
                          service: 'Workspace Notes',
                          actionLabel: 'delete_note',
                          verb: 'Delete',
                          targets: [note.title],
                          destructive: true,
                        }),
                        async () => {
                          await dbWorkspace.deleteNote(note.id);
                          await onReloadSaved();
                          notify('Note deleted.', 'info');
                        },
                      );
                    }}
                  >
                    <Trash2 size={12} /> Delete
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {notes.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={<StickyNote size={20} />}
              title="No saved notes yet"
              detail="Add an operational note above to keep reminders alongside your Drive, Gmail, and Calendar items."
            />
          </div>
        ) : null}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="p-5">
          <SectionHead eyebrow="Bookmarks" title="Pinned Google Workspace items" />
          <div className="mt-4 space-y-2">
            {pins.map((pin) => (
              <div
                key={pin.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Chip tone="violet">{pin.service}</Chip>
                    <span className="truncate text-[12px] font-semibold text-[var(--k-t1)]">{pin.title}</span>
                  </div>
                  {pin.subtitle ? <div className="mt-1 truncate text-[10px] k-faint">{pin.subtitle}</div> : null}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {isSafeHttpUrl(pin.url) && pin.url ? (
                    <a
                      href={pin.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="k-btn !min-h-[30px] !px-2.5 !text-[10.5px]"
                    >
                      Open <ExternalLink size={11} />
                    </a>
                  ) : null}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      onRequestConfirm(
                        buildConfirmationSummary({
                          service: 'Workspace Pins',
                          actionLabel: 'delete_pin',
                          verb: 'Remove pin for',
                          targets: [pin.title],
                          destructive: true,
                        }),
                        async () => {
                          await dbWorkspace.deletePin(pin.id);
                          await onReloadSaved();
                          notify('Pin removed.', 'info');
                        },
                      );
                    }}
                  >
                    <Trash2 size={12} />
                  </Button>
                </div>
              </div>
            ))}
            {pins.length === 0 ? (
              <EmptyState
                icon={<Pin size={18} />}
                title="No pinned Workspace items"
                detail="Pin files from Google Drive or Google Picker to access them quickly here."
              />
            ) : null}
          </div>
        </Panel>

        <Panel className="p-5">
          <SectionHead eyebrow="History" title="Recent Workspace actions" />
          <div className="mt-4 space-y-2">
            {activity.slice(0, 12).map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="truncate text-[11.5px] font-semibold text-[var(--k-t1)]">
                    {entry.action.replace(/_/g, ' ')} · {entry.targetLabel}
                  </div>
                  <div className="mt-0.5 k-mono text-[11px] uppercase tracking-[0.08em] k-faint">
                    {entry.service}
                  </div>
                </div>
                <span className="shrink-0 k-mono text-[11px] k-faint">
                  {new Date(entry.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
            {activity.length === 0 ? (
              <EmptyState
                title="No recorded activity yet"
                detail="Actions performed across Drive, Gmail, Sheets, Docs, Calendar, Tasks, Contacts, and Notes appear here."
              />
            ) : null}
          </div>
        </Panel>
      </div>
    </div>
  );
};
