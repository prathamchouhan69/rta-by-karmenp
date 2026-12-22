import React, { useCallback, useEffect, useState } from 'react';
import { triggerHaptic } from '../../lib/haptics';
import {
  Calendar,
  CheckCircle2,
  CheckSquare,
  ExternalLink,
  FileText,
  Plus,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  appendTextToDoc,
  createCalendarEvent,
  createGoogleDoc,
  createTask,
  dbWorkspace,
  listTaskLists,
  type GoogleTaskList,
} from '../../lib/google-workspace';
import {
  getAccessToken,
  getFirebaseUser,
  googleSignIn,
  initGoogleAuth,
} from '../../lib/firebase';
import {
  buildQuickActionConfirmation,
  defaultQuickEventWindow,
  validateQuickDocInput,
  validateQuickEventInput,
  validateQuickTaskInput,
  type QuickActionKind,
} from '../../lib/quick-action-helpers';
import type { PendingWorkspaceConfirmation } from '../../lib/workspace-helpers';
import { cx } from '../format';
import { useRouter } from '../router';
import { Button, Modal, Tabs } from '../ui';
import { useWorkspace } from '../workspace';
import { ConfirmActionModal } from './ConfirmActionModal';
import { GoogleSignInButton } from './GoogleSignInButton';
import { useAnimatedMount, useDialogA11y } from '../hooks/useDialogA11y';

interface CreatedResource {
  kind: QuickActionKind;
  title: string;
  url?: string;
}

const ACTION_ITEMS: Array<{
  kind: QuickActionKind;
  label: string;
  hint: string;
  icon: typeof FileText;
}> = [
  {
    kind: 'doc',
    label: 'New Google Doc',
    hint: 'Create a new Google Doc',
    icon: FileText,
  },
  {
    kind: 'task',
    label: 'New Google Task',
    hint: 'Add to your Google Tasks',
    icon: CheckSquare,
  },
  {
    kind: 'event',
    label: 'New Calendar Event',
    hint: 'Schedule on Google Calendar',
    icon: Calendar,
  },
];

export const GlobalQuickAction: React.FC = () => {
  const { notify } = useWorkspace();
  const { navigate } = useRouter();

  const [menuOpen, setMenuOpen] = useState(false);
  const { mounted: menuMounted, closing: menuClosing } = useAnimatedMount(menuOpen, 150);
  const menuRef = useDialogA11y<HTMLDivElement>(menuOpen, () => setMenuOpen(false));
  const [modalOpen, setModalOpen] = useState(false);
  const [kind, setKind] = useState<QuickActionKind>('doc');

  // Auth state synced in memory
  const [accessToken, setAccessToken] = useState<string | null>(() => getAccessToken());
  const [googleUser, setGoogleUser] = useState<User | null>(() => getFirebaseUser());
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Form state
  const [docTitle, setDocTitle] = useState('');
  const [docBody, setDocBody] = useState('');

  const [taskLists, setTaskLists] = useState<GoogleTaskList[]>([]);
  const [taskListId, setTaskListId] = useState('@default');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskNotes, setTaskNotes] = useState('');

  const [eventSummary, setEventSummary] = useState('');
  const [eventStart, setEventStart] = useState(() => defaultQuickEventWindow().startLocal);
  const [eventEnd, setEventEnd] = useState(() => defaultQuickEventWindow().endLocal);
  const [eventLocation, setEventLocation] = useState('');
  const [eventDescription, setEventDescription] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<CreatedResource | null>(null);

  // Explicit write confirmation state
  const [pendingConfirm, setPendingConfirm] = useState<{
    meta: PendingWorkspaceConfirmation;
    execute: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const syncAuthFromMemory = useCallback(() => {
    setAccessToken(getAccessToken());
    setGoogleUser(getFirebaseUser());
  }, []);

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (user, token) => {
        setGoogleUser(user);
        setAccessToken(token);
      },
      (user) => {
        setGoogleUser(user);
        setAccessToken(getAccessToken());
      },
    );
    window.addEventListener('karm:google-auth', syncAuthFromMemory);
    return () => {
      unsubscribe();
      window.removeEventListener('karm:google-auth', syncAuthFromMemory);
    };
  }, [syncAuthFromMemory]);

  useEffect(() => {
    if (!modalOpen || kind !== 'task' || !accessToken) return;
    let cancelled = false;
    listTaskLists(accessToken)
      .then((lists) => {
        if (cancelled) return;
        setTaskLists(lists);
        if (lists.length > 0 && taskListId === '@default') {
          setTaskListId(lists[0].id);
        }
      })
      .catch(() => {
        /* Fallback to @default task list if list fetch fails */
      });
    return () => {
      cancelled = true;
    };
  }, [modalOpen, kind, accessToken, taskListId]);

  const resetForms = useCallback(() => {
    const win = defaultQuickEventWindow();
    setDocTitle('');
    setDocBody('');
    setTaskTitle('');
    setTaskNotes('');
    setEventSummary('');
    setEventStart(win.startLocal);
    setEventEnd(win.endLocal);
    setEventLocation('');
    setEventDescription('');
    setFormError(null);
    setCreatedResult(null);
  }, []);

  const openActionModal = (targetKind: QuickActionKind) => {
    setMenuOpen(false);
    setKind(targetKind);
    setFormError(null);
    setCreatedResult(null);
    if (targetKind === 'event' && (!eventStart || !eventEnd)) {
      const win = defaultQuickEventWindow();
      setEventStart(win.startLocal);
      setEventEnd(win.endLocal);
    }
    syncAuthFromMemory();
    setModalOpen(true);
  };

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    setFormError(null);
    try {
      const res = await googleSignIn();
      setGoogleUser(res.user);
      setAccessToken(res.accessToken);
      window.dispatchEvent(new CustomEvent('karm:google-auth'));
      notify(`Connected Google account (${res.user.email ?? 'Workspace'}).`, 'success');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google sign-in failed.';
      setFormError(message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const token = accessToken || getAccessToken();

    if (kind === 'doc') {
      const validated = validateQuickDocInput({ title: docTitle, initialContent: docBody });
      if (!validated.ok) {
        setFormError(validated.error);
        return;
      }
      if (!token) {
        setFormError('Sign in with Google above before creating a Google Doc.');
        return;
      }
      const { title, initialContent } = validated.value;
      setPendingConfirm({
        meta: buildQuickActionConfirmation(
          'doc',
          title,
          initialContent
            ? `Creates "${title}" in your Google Docs account and inserts your initial text.`
            : `Creates a new blank Google Doc titled "${title}" in your Google Drive.`,
        ),
        execute: async () => {
          const created = await createGoogleDoc(token, title);
          if (initialContent) {
            await appendTextToDoc(token, created.documentId, initialContent);
          }
          await dbWorkspace
            .recordActivity({ service: 'Google Docs', action: 'quick_create_doc', targetLabel: title })
            .catch(() => {});
          window.dispatchEvent(new CustomEvent('karm:workspace-updated', { detail: { kind: 'doc' } }));
          setCreatedResult({
            kind: 'doc',
            title: created.title || title,
            url: `https://docs.google.com/document/d/${created.documentId}/edit`,
          });
          notify(`Created Google Doc "${title}".`, 'success');
        },
      });
      return;
    }

    if (kind === 'task') {
      const validated = validateQuickTaskInput({
        title: taskTitle,
        notes: taskNotes,
        taskListId,
      });
      if (!validated.ok) {
        setFormError(validated.error);
        return;
      }
      if (!token) {
        setFormError('Sign in with Google above before adding a Google Task.');
        return;
      }
      const { title, notes, taskListId: listId } = validated.value;
      setPendingConfirm({
        meta: buildQuickActionConfirmation(
          'task',
          title,
          `Adds "${title}" to your Google Tasks list.`,
        ),
        execute: async () => {
          await createTask(token, listId, title, notes || undefined);
          await dbWorkspace
            .recordActivity({ service: 'Google Tasks', action: 'quick_create_task', targetLabel: title })
            .catch(() => {});
          window.dispatchEvent(new CustomEvent('karm:workspace-updated', { detail: { kind: 'task' } }));
          setCreatedResult({
            kind: 'task',
            title,
          });
          notify(`Added Google Task "${title}".`, 'success');
        },
      });
      return;
    }

    const validated = validateQuickEventInput({
      summary: eventSummary,
      startLocal: eventStart,
      endLocal: eventEnd,
      location: eventLocation,
      description: eventDescription,
    });
    if (!validated.ok) {
      setFormError(validated.error);
      return;
    }
    if (!token) {
      setFormError('Sign in with Google above before scheduling a Calendar event.');
      return;
    }
    const { summary, startIso, endIso, location, description } = validated.value;
    setPendingConfirm({
      meta: buildQuickActionConfirmation(
        'event',
        summary,
        `Schedules "${summary}" on your primary Google Calendar.`,
      ),
      execute: async () => {
        const created = await createCalendarEvent(token, {
          summary,
          startIso,
          endIso,
          ...(location ? { location } : {}),
          ...(description ? { description } : {}),
        });
        await dbWorkspace
          .recordActivity({ service: 'Google Calendar', action: 'quick_create_event', targetLabel: summary })
          .catch(() => {});
        window.dispatchEvent(new CustomEvent('karm:workspace-updated', { detail: { kind: 'event' } }));
        setCreatedResult({
          kind: 'event',
          title: created.summary || summary,
          ...(created.htmlLink ? { url: created.htmlLink } : {}),
        });
        notify(`Scheduled "${summary}" on Google Calendar.`, 'success');
      },
    });
  };

  const executeConfirmed = async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    try {
      await pendingConfirm.execute();
      setPendingConfirm(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete action.';
      setFormError(msg);
      setPendingConfirm(null);
      notify(msg, 'warning');
    } finally {
      setConfirmBusy(false);
    }
  };

  const modalTitle =
    kind === 'doc'
      ? 'New Google Doc'
      : kind === 'task'
        ? 'New Google Task'
        : 'New Calendar Event';

  return (
    <>
      {menuMounted ? (
        <button
          type="button"
          className={cx(
            'fixed inset-0 z-[84] cursor-default bg-black/25',
            menuClosing ? 'k-backdrop-out' : 'k-backdrop-in',
          )}
          onClick={() => setMenuOpen(false)}
          aria-label="Close quick action menu"
          tabIndex={-1}
        />
      ) : null}

      <div className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-[85] flex flex-col items-end gap-2.5 lg:bottom-6 lg:right-[max(1.5rem,env(safe-area-inset-right))]">
        {menuMounted ? (
          <div
            ref={menuRef}
            role="menu"
            aria-label="Global quick actions"
            className={cx(
              'w-[288px] max-w-[calc(100vw-32px)] rounded-2xl border border-[var(--k-line-strong)] bg-[var(--k-panel-solid)] p-2 shadow-2xl',
              menuClosing ? 'k-dialog-out' : 'k-dialog-in',
            )}
          >
            <div className="px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.06em] text-[var(--k-t3)]">
              Quick create · Google Workspace
            </div>
            <div className="mt-1 space-y-1">
              {ACTION_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.kind}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      triggerHaptic('select');
                      openActionModal(item.kind);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-[background-color,transform] hover:bg-[var(--k-raised)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-cyan)]">
                      <Icon size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold text-[var(--k-t1)]">
                        {item.label}
                      </span>
                      <span className="mt-0.5 block truncate text-[10.5px] text-[var(--k-t3)]">
                        {item.hint}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <button
          type="button"
          data-testid="global-quick-action-trigger"
          aria-label="Global quick action"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={() => setMenuOpen((prev) => !prev)}
          className={cx(
            'k-btn k-btn-primary !min-h-[46px] !rounded-2xl !px-4 shadow-xl transition-transform duration-150',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-cyan)]',
          )}
        >
          <Plus
            size={18}
            className={cx('shrink-0 transition-transform duration-150', menuOpen && 'rotate-45')}
          />
          <span className="hidden whitespace-nowrap sm:inline">Quick action</span>
        </button>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setFormError(null);
        }}
        title={modalTitle}
        eyebrow="Global quick action"
        width={520}
      >
        <div className="space-y-4">
          <Tabs
            items={[
              { id: 'doc', label: 'Google Doc' },
              { id: 'task', label: 'Google Task' },
              { id: 'event', label: 'Calendar Event' },
            ]}
            active={kind}
            onChange={(next) => {
              setKind(next as QuickActionKind);
              setFormError(null);
              setCreatedResult(null);
            }}
          />

          {!accessToken ? (
            <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-[var(--k-line-strong)] bg-[var(--k-inset)] p-3.5 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="text-[12px] font-semibold text-[var(--k-t1)]">
                  Connect your Google account
                </div>
                <p className="mt-0.5 text-[11px] text-[var(--k-t3)]">
                  Sign in once to create Docs, Tasks, or Calendar events from any screen.
                </p>
              </div>
              <div className="shrink-0">
                <GoogleSignInButton onClick={() => void handleGoogleLogin()} busy={isLoggingIn} />
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--k-t3)]">
              <span>Connected as {googleUser?.email ?? 'Google Workspace'}</span>
              <span>Confirmation required before saving</span>
            </div>
          )}

          {createdResult ? (
            <div className="space-y-4 rounded-xl border border-[var(--k-cyan)]/35 bg-[var(--k-cyan-soft)] p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[var(--k-cyan)]" />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold text-[var(--k-t1)]">
                    Created {createdResult.title}
                  </div>
                  <p className="mt-1 text-[11.5px] text-[var(--k-t2)]">
                    Saved directly to your connected Google account.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {createdResult.url ? (
                  <a
                    href={createdResult.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="k-btn !min-h-[36px] !px-3 !text-[12px]"
                  >
                    <ExternalLink size={13} /> Open in Google
                  </a>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setModalOpen(false);
                    navigate('workspace');
                  }}
                >
                  Open Workspace
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={resetForms}
                >
                  Create another
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
              {kind === 'doc' ? (
                <>
                  <div>
                    <label htmlFor="qa-doc-title" className="mb-1.5 block text-[11.5px] font-semibold text-[var(--k-t2)]">
                      Document title
                    </label>
                    <input
                      id="qa-doc-title"
                      value={docTitle}
                      onChange={(e) => {
                        setDocTitle(e.target.value);
                        setFormError(null);
                      }}
                      placeholder="e.g., Weekly Operations Brief"
                      className="k-input"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label htmlFor="qa-doc-body" className="mb-1.5 block text-[11.5px] font-semibold text-[var(--k-t2)]">
                      Opening notes (optional)
                    </label>
                    <textarea
                      id="qa-doc-body"
                      value={docBody}
                      onChange={(e) => setDocBody(e.target.value)}
                      placeholder="Add initial text to insert into the document…"
                      className="k-input k-textarea !min-h-[88px]"
                    />
                  </div>
                </>
              ) : null}

              {kind === 'task' ? (
                <>
                  <div>
                    <label htmlFor="qa-task-title" className="mb-1.5 block text-[11.5px] font-semibold text-[var(--k-t2)]">
                      Task title
                    </label>
                    <input
                      id="qa-task-title"
                      value={taskTitle}
                      onChange={(e) => {
                        setTaskTitle(e.target.value);
                        setFormError(null);
                      }}
                      placeholder="e.g., Review vendor challan batch"
                      className="k-input"
                      autoFocus
                    />
                  </div>
                  {taskLists.length > 0 ? (
                    <div>
                      <label htmlFor="qa-task-list" className="mb-1.5 block text-[11.5px] font-semibold text-[var(--k-t2)]">
                        Task list
                      </label>
                      <select
                        id="qa-task-list"
                        value={taskListId}
                        onChange={(e) => setTaskListId(e.target.value)}
                        className="k-select"
                      >
                        {taskLists.map((list) => (
                          <option key={list.id} value={list.id}>
                            {list.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                  <div>
                    <label htmlFor="qa-task-notes" className="mb-1.5 block text-[11.5px] font-semibold text-[var(--k-t2)]">
                      Notes (optional)
                    </label>
                    <textarea
                      id="qa-task-notes"
                      value={taskNotes}
                      onChange={(e) => setTaskNotes(e.target.value)}
                      placeholder="Context, reference invoice, or owner…"
                      className="k-input k-textarea !min-h-[84px]"
                    />
                  </div>
                </>
              ) : null}

              {kind === 'event' ? (
                <>
                  <div>
                    <label htmlFor="qa-event-summary" className="mb-1.5 block text-[11.5px] font-semibold text-[var(--k-t2)]">
                      Event title
                    </label>
                    <input
                      id="qa-event-summary"
                      value={eventSummary}
                      onChange={(e) => {
                        setEventSummary(e.target.value);
                        setFormError(null);
                      }}
                      placeholder="e.g., Site inspection sync"
                      className="k-input"
                      autoFocus
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="qa-event-start" className="mb-1.5 block text-[11.5px] font-semibold text-[var(--k-t2)]">
                        Start time
                      </label>
                      <input
                        id="qa-event-start"
                        type="datetime-local"
                        value={eventStart}
                        onChange={(e) => {
                          setEventStart(e.target.value);
                          setFormError(null);
                        }}
                        className="k-input"
                      />
                    </div>
                    <div>
                      <label htmlFor="qa-event-end" className="mb-1.5 block text-[11.5px] font-semibold text-[var(--k-t2)]">
                        End time
                      </label>
                      <input
                        id="qa-event-end"
                        type="datetime-local"
                        value={eventEnd}
                        onChange={(e) => {
                          setEventEnd(e.target.value);
                          setFormError(null);
                        }}
                        className="k-input"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="qa-event-location" className="mb-1.5 block text-[11.5px] font-semibold text-[var(--k-t2)]">
                      Location (optional)
                    </label>
                    <input
                      id="qa-event-location"
                      value={eventLocation}
                      onChange={(e) => setEventLocation(e.target.value)}
                      placeholder="e.g., Bhopal plant office or Meet link"
                      className="k-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="qa-event-description" className="mb-1.5 block text-[11.5px] font-semibold text-[var(--k-t2)]">
                      Description (optional)
                    </label>
                    <textarea
                      id="qa-event-description"
                      value={eventDescription}
                      onChange={(e) => setEventDescription(e.target.value)}
                      placeholder="Agenda or preparation notes…"
                      className="k-input k-textarea !min-h-[76px]"
                    />
                  </div>
                </>
              ) : null}

              {formError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[var(--k-rose)]/35 bg-[var(--k-rose-soft)] px-3.5 py-2.5 text-[11.5px] text-[var(--k-rose)]"
                >
                  {formError}
                </div>
              ) : null}

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setModalOpen(false);
                    setFormError(null);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  {kind === 'doc'
                    ? 'Create Google Doc'
                    : kind === 'task'
                      ? 'Create Google Task'
                      : 'Schedule Event'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </Modal>

      <ConfirmActionModal
        pending={pendingConfirm?.meta ?? null}
        busy={confirmBusy}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => void executeConfirmed()}
      />
    </>
  );
};
