import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CheckSquare,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  FormInput,
  LogOut,
  Mail,
  MessageSquare,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { useWorkspace } from '../workspace';
import { Button, Chip, EmptyState, PageHeader, Panel, SearchField, SectionHead, Tabs } from '../ui';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { WorkspaceNotesPins } from '../components/workspace/WorkspaceNotesPins';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { evaluateGoogleSyncState } from '../../lib/sync-state';
import { triggerHaptic } from '../../lib/haptics';

const GWS_LAST_SYNC_KEY = 'rta_gws_last_sync_v1';
import {
  FIREBASE_PROJECT_ID,
  getAccessToken,
  getFirebaseUser,
  googleSignIn,
  googleSignOut,
  initGoogleAuth,
} from '../../lib/firebase';
import {
  appendSheetRow,
  appendTextToDoc,
  createCalendarEvent,
  createContact,
  createDriveFolder,
  createGoogleDoc,
  createSpreadsheet,
  createTask,
  dbWorkspace,
  deleteCalendarEvent,
  deleteChatMessage,
  deleteContact,
  deleteDriveFile,
  deleteTask,
  getGoogleDoc,
  getGoogleForm,
  getSpreadsheetMeta,
  listCalendarEvents,
  listChatMessages,
  listChatSpaces,
  listContacts,
  listDriveFiles,
  listFormResponses,
  listGmailMessages,
  listTaskLists,
  listTasks,
  openGooglePicker,
  readSheetRange,
  renameDriveFile,
  sendChatMessage,
  sendGmailMessage,
  toggleTaskStatus,
  trashGmailMessage,
  uploadDriveTextFile,
  type CalendarEventItem,
  type ChatMessageItem,
  type ChatSpaceItem,
  type ContactPerson,
  type DriveFileItem,
  type GmailMessageSummary,
  type GoogleDocContent,
  type GoogleFormInfo,
  type GoogleFormResponse,
  type GoogleTaskItem,
  type GoogleTaskList,
  type SpreadsheetMeta,
  type WorkspaceActivityRecord,
  type WorkspaceNoteRecord,
  type WorkspacePinRecord,
} from '../../lib/google-workspace';
import {
  buildConfirmationSummary,
  classifyDriveMimeType,
  extractDocPlainText,
  formatCalendarWhen,
  isSafeHttpUrl,
  type PendingWorkspaceConfirmation,
} from '../../lib/workspace-helpers';
import {
  defaultQuickEventWindow,
  validateQuickEventInput,
} from '../../lib/quick-action-helpers';

type ServiceTab =
  | 'drive'
  | 'sheets'
  | 'docs'
  | 'gmail'
  | 'calendar'
  | 'tasks'
  | 'forms'
  | 'chat'
  | 'contacts'
  | 'notes';

export const WorkspaceScreen: React.FC = () => {
  const { notify } = useWorkspace();
  const { isOnline } = useNetworkStatus();
  const [tab, setTab] = useState<ServiceTab>('drive');
  const [needsAuth, setNeedsAuth] = useState<boolean>(() => !getAccessToken());
  const [accessToken, setAccessToken] = useState<string | null>(() => getAccessToken());
  const [googleUser, setGoogleUser] = useState<User | null>(() => getFirebaseUser());
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(GWS_LAST_SYNC_KEY);
    } catch {
      return null;
    }
  });

  // Cloud SQL persisted state
  const [pins, setPins] = useState<WorkspacePinRecord[]>([]);
  const [notes, setNotes] = useState<WorkspaceNoteRecord[]>([]);
  const [activity, setActivity] = useState<WorkspaceActivityRecord[]>([]);

  // Confirmation modal state
  const [pendingConfirm, setPendingConfirm] = useState<{
    meta: PendingWorkspaceConfirmation;
    execute: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Drive state
  const [driveQuery, setDriveQuery] = useState('');
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [newFolderName, setNewFolderName] = useState('');
  const [uploadName, setUploadName] = useState('');
  const [uploadBody, setUploadBody] = useState('');
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  // Sheets state
  const [spreadsheetId, setSpreadsheetId] = useState('');
  const [sheetMeta, setSheetMeta] = useState<SpreadsheetMeta | null>(null);
  const [selectedSheetTitle, setSelectedSheetTitle] = useState('');
  const [sheetRangeInput, setSheetRangeInput] = useState('A1:H25');
  const [sheetRows, setSheetRows] = useState<string[][]>([]);
  const [newSheetTitle, setNewSheetTitle] = useState('');
  const [appendRowCsv, setAppendRowCsv] = useState('');

  // Docs state
  const [docIdInput, setDocIdInput] = useState('');
  const [loadedDoc, setLoadedDoc] = useState<GoogleDocContent | null>(null);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [appendDocText, setAppendDocText] = useState('');

  // Gmail state
  const [gmailQuery, setGmailQuery] = useState('');
  const [gmailMessages, setGmailMessages] = useState<GmailMessageSummary[]>([]);
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');

  // Calendar state
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [eventSummary, setEventSummary] = useState('');
  const [eventStart, setEventStart] = useState(() => defaultQuickEventWindow().startLocal);
  const [eventEnd, setEventEnd] = useState(() => defaultQuickEventWindow().endLocal);
  const [eventLocation, setEventLocation] = useState('');

  // Tasks state
  const [taskLists, setTaskLists] = useState<GoogleTaskList[]>([]);
  const [selectedTaskListId, setSelectedTaskListId] = useState('');
  const [tasks, setTasks] = useState<GoogleTaskItem[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskNotes, setNewTaskNotes] = useState('');

  // Forms state
  const [formIdInput, setFormIdInput] = useState('');
  const [loadedForm, setLoadedForm] = useState<GoogleFormInfo | null>(null);
  const [formResponses, setFormResponses] = useState<GoogleFormResponse[]>([]);

  // Chat state
  const [chatSpaces, setChatSpaces] = useState<ChatSpaceItem[]>([]);
  const [chatSetupRequired, setChatSetupRequired] = useState(false);
  const [chatSetupMessage, setChatSetupMessage] = useState('');
  const [selectedSpace, setSelectedSpace] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);
  const [chatText, setChatText] = useState('');

  // Contacts state
  const [contacts, setContacts] = useState<ContactPerson[]>([]);
  const [contactGiven, setContactGiven] = useState('');
  const [contactFamily, setContactFamily] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  const loadSavedWorkspace = useCallback(async () => {
    if (!getFirebaseUser()) return;
    try {
      await dbWorkspace.syncMe();
      const [p, n, a] = await Promise.all([
        dbWorkspace.listPins(),
        dbWorkspace.listNotes(),
        dbWorkspace.listActivity(),
      ]);
      setPins(p.pins);
      setNotes(n.notes);
      setActivity(a.activity);
      const iso = new Date().toISOString();
      setLastSyncedAt(iso);
      try {
        window.localStorage.setItem(GWS_LAST_SYNC_KEY, iso);
      } catch {
        /* ignore */
      }
      window.dispatchEvent(new Event('rta-gws-synced'));
    } catch {
      /* Ignore background DB sync issues until user acts */
    }
  }, []);

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (user, token) => {
        setGoogleUser(user);
        setAccessToken(token);
        setNeedsAuth(false);
        void loadSavedWorkspace();
      },
      (user) => {
        setGoogleUser(user);
        setAccessToken(getAccessToken());
        setNeedsAuth(!getAccessToken());
        if (user) void loadSavedWorkspace();
      },
    );
    const onAuthChanged = () => {
      const tok = getAccessToken();
      setGoogleUser(getFirebaseUser());
      setAccessToken(tok);
      setNeedsAuth(!tok);
      if (tok) void loadSavedWorkspace();
    };
    window.addEventListener('karm:google-auth', onAuthChanged);
    return () => {
      unsubscribe();
      window.removeEventListener('karm:google-auth', onAuthChanged);
    };
  }, [loadSavedWorkspace]);

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const result = await googleSignIn();
      setGoogleUser(result.user);
      setAccessToken(result.accessToken);
      setNeedsAuth(false);
      await loadSavedWorkspace();
      notify(`Connected Google account (${result.user.email ?? 'Workspace'}).`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setAuthError(msg);
      notify(msg, 'warning');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleDisconnect = async () => {
    await googleSignOut();
    setGoogleUser(null);
    setAccessToken(null);
    setNeedsAuth(true);
    setPins([]);
    setNotes([]);
    setActivity([]);
    notify('Disconnected Google Workspace.', 'info');
  };

  const requestConfirmation = (
    meta: PendingWorkspaceConfirmation,
    execute: () => Promise<void>,
  ) => {
    setPendingConfirm({ meta, execute });
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    try {
      await pendingConfirm.execute();
      setPendingConfirm(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed.', 'warning');
    } finally {
      setConfirmBusy(false);
    }
  };

  const requireToken = useCallback((): string | null => {
    const tok = accessToken || getAccessToken();
    if (!tok) {
      setNeedsAuth(true);
      notify('Sign in with Google to run Workspace requests.', 'warning');
      return null;
    }
    return tok;
  }, [accessToken, notify]);

  const loadDrive = useCallback(async (q = driveQuery) => {
    const tok = requireToken();
    if (!tok) return;
    setBusy(true);
    try {
      const files = await listDriveFiles(tok, q);
      setDriveFiles(files);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load Drive files.', 'warning');
    } finally {
      setBusy(false);
    }
  }, [driveQuery, notify, requireToken]);

  const loadGmail = useCallback(async (q = gmailQuery) => {
    const tok = requireToken();
    if (!tok) return;
    setBusy(true);
    try {
      setGmailMessages(await listGmailMessages(tok, q));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load Gmail.', 'warning');
    } finally {
      setBusy(false);
    }
  }, [gmailQuery, notify, requireToken]);

  const loadCalendar = useCallback(async () => {
    const tok = requireToken();
    if (!tok) return;
    setBusy(true);
    try {
      setEvents(await listCalendarEvents(tok));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load Calendar.', 'warning');
    } finally {
      setBusy(false);
    }
  }, [notify, requireToken]);

  const loadTasksData = useCallback(async (listIdOverride?: string) => {
    const tok = requireToken();
    if (!tok) return;
    setBusy(true);
    try {
      const lists = await listTaskLists(tok);
      setTaskLists(lists);
      const targetId = listIdOverride || selectedTaskListId || lists[0]?.id || '';
      setSelectedTaskListId(targetId);
      if (targetId) {
        setTasks(await listTasks(tok, targetId));
      } else {
        setTasks([]);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load Tasks.', 'warning');
    } finally {
      setBusy(false);
    }
  }, [notify, requireToken, selectedTaskListId]);

  const loadChat = useCallback(async () => {
    const tok = requireToken();
    if (!tok) return;
    setBusy(true);
    try {
      const res = await listChatSpaces(tok);
      setChatSpaces(res.spaces);
      setChatSetupRequired(res.requiresSetup);
      setChatSetupMessage(res.setupMessage ?? '');
      const firstSpace = selectedSpace || res.spaces[0]?.name || '';
      setSelectedSpace(firstSpace);
      if (firstSpace && !res.requiresSetup) {
        setChatMessages(await listChatMessages(tok, firstSpace));
      } else {
        setChatMessages([]);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load Google Chat.', 'warning');
    } finally {
      setBusy(false);
    }
  }, [notify, requireToken, selectedSpace]);

  const loadContactsData = useCallback(async () => {
    const tok = requireToken();
    if (!tok) return;
    setBusy(true);
    try {
      setContacts(await listContacts(tok));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load Contacts.', 'warning');
    } finally {
      setBusy(false);
    }
  }, [notify, requireToken]);

  useEffect(() => {
    if (needsAuth || !accessToken) return;
    if (tab === 'drive' && driveFiles.length === 0) void loadDrive('');
    if (tab === 'gmail' && gmailMessages.length === 0) void loadGmail('');
    if (tab === 'calendar' && events.length === 0) void loadCalendar();
    if (tab === 'tasks' && taskLists.length === 0) void loadTasksData();
    if (tab === 'chat' && chatSpaces.length === 0 && !chatSetupRequired) void loadChat();
    if (tab === 'contacts' && contacts.length === 0) void loadContactsData();
  }, [
    tab,
    needsAuth,
    accessToken,
    driveFiles.length,
    gmailMessages.length,
    events.length,
    taskLists.length,
    chatSpaces.length,
    chatSetupRequired,
    contacts.length,
    loadDrive,
    loadGmail,
    loadCalendar,
    loadTasksData,
    loadChat,
    loadContactsData,
  ]);

  useEffect(() => {
    const onWorkspaceUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ kind?: string }>).detail;
      void loadSavedWorkspace();
      if (!getAccessToken()) return;
      if (detail?.kind === 'task') void loadTasksData();
      if (detail?.kind === 'event') void loadCalendar();
      if (detail?.kind === 'doc') void loadDrive('');
    };
    window.addEventListener('karm:workspace-updated', onWorkspaceUpdated);
    return () => window.removeEventListener('karm:workspace-updated', onWorkspaceUpdated);
  }, [loadCalendar, loadDrive, loadSavedWorkspace, loadTasksData]);

  const handleOpenPicker = async () => {
    const tok = requireToken();
    if (!tok) return;
    try {
      const picked = await openGooglePicker(tok);
      if (!picked.length) return;
      const first = picked[0];
      if (first.mimeType === 'application/vnd.google-apps.spreadsheet') {
        setSpreadsheetId(first.id);
        setTab('sheets');
        const meta = await getSpreadsheetMeta(tok, first.id);
        setSheetMeta(meta);
        const firstTab = meta.sheets[0]?.title ?? '';
        setSelectedSheetTitle(firstTab);
        if (firstTab) {
          setSheetRows(await readSheetRange(tok, first.id, firstTab, sheetRangeInput));
        }
        notify(`Opened "${first.name}" in Sheets.`, 'success');
      } else if (first.mimeType === 'application/vnd.google-apps.document') {
        setDocIdInput(first.id);
        setTab('docs');
        setLoadedDoc(await getGoogleDoc(tok, first.id));
        notify(`Opened "${first.name}" in Docs.`, 'success');
      } else if (first.mimeType === 'application/vnd.google-apps.form') {
        setFormIdInput(first.id);
        setTab('forms');
        setLoadedForm(await getGoogleForm(tok, first.id));
        setFormResponses(await listFormResponses(tok, first.id));
        notify(`Opened "${first.name}" in Forms.`, 'success');
      } else {
        setDriveFiles((prev) => [
          {
            id: first.id,
            name: first.name,
            mimeType: first.mimeType,
            ...(first.url ? { webViewLink: first.url } : {}),
          },
          ...prev.filter((f) => f.id !== first.id),
        ]);
        notify(`Picked "${first.name}" from Google Picker.`, 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Google Picker failed.', 'warning');
    }
  };

  const handleLoadSpreadsheet = async (id = spreadsheetId.trim()) => {
    const tok = requireToken();
    if (!tok || !id) return;
    setBusy(true);
    try {
      const meta = await getSpreadsheetMeta(tok, id);
      setSheetMeta(meta);
      const firstTitle = meta.sheets[0]?.title ?? '';
      setSelectedSheetTitle(firstTitle);
      if (firstTitle) {
        setSheetRows(await readSheetRange(tok, id, firstTitle, sheetRangeInput));
      } else {
        setSheetRows([]);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to read spreadsheet.', 'warning');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadDoc = async (id = docIdInput.trim()) => {
    const tok = requireToken();
    if (!tok || !id) return;
    setBusy(true);
    try {
      setLoadedDoc(await getGoogleDoc(tok, id));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to read Google Doc.', 'warning');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadForm = async (id = formIdInput.trim()) => {
    const tok = requireToken();
    if (!tok || !id) return;
    setBusy(true);
    try {
      const [info, responses] = await Promise.all([
        getGoogleForm(tok, id),
        listFormResponses(tok, id),
      ]);
      setLoadedForm(info);
      setFormResponses(responses);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load Google Form.', 'warning');
    } finally {
      setBusy(false);
    }
  };

  const tabItems: Array<{ id: ServiceTab; label: string }> = [
    { id: 'drive', label: 'Drive & Picker' },
    { id: 'sheets', label: 'Sheets' },
    { id: 'docs', label: 'Docs' },
    { id: 'gmail', label: 'Gmail' },
    { id: 'calendar', label: 'Calendar' },
    { id: 'tasks', label: 'Tasks' },
    { id: 'forms', label: 'Forms' },
    { id: 'chat', label: 'Chat' },
    { id: 'contacts', label: 'Contacts' },
    { id: 'notes', label: 'Notes & Pins' },
  ];

  const pinItem = async (input: { service: string; externalId: string; title: string; subtitle?: string; url?: string }) => {
    if (!getFirebaseUser()) {
      notify('Sign in with Google to save pinned items.', 'warning');
      return;
    }
    try {
      await dbWorkspace.createPin(input);
      await loadSavedWorkspace();
      notify(`Pinned "${input.title}".`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to pin item.', 'warning');
    }
  };

  return (
    <div className="space-y-5 xl:space-y-6">
      <PageHeader
        eyebrow="Google Workspace"
        title={
          <>
            Connected <em>Workspace.</em>
          </>
        }
        description="Browse and manage Drive, Picker, Sheets, Docs, Gmail, Calendar, Tasks, Forms, Chat, Contacts, and operational notes inside your KARM console. Every write or delete action asks for explicit confirmation."
        meta={
          (() => {
            const gwsState = evaluateGoogleSyncState({
              isOnline,
              hasToken: !needsAuth && Boolean(accessToken),
              userEmail: googleUser?.email ?? null,
              lastSyncedAt,
            });
            return (
              <>
                <Chip tone={gwsState.tone} dot>
                  {gwsState.label}{gwsState.level === 'connected' && googleUser?.email ? ` · ${googleUser.email}` : ''}
                </Chip>
                <Chip tone="neutral">{gwsState.detail}</Chip>
                <Chip tone="violet">{pins.length} pinned</Chip>
                <Chip tone="neutral">{notes.length} notes</Chip>
              </>
            );
          })()
        }
        actions={
          !needsAuth ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="ghost"
                disabled={busy || !isOnline}
                onClick={() => {
                  triggerHaptic('tap');
                  void loadSavedWorkspace().then(() => notify('Google Workspace sync status refreshed.', 'info'));
                }}
              >
                <RefreshCw size={13} className={busy ? 'k-spin' : ''} /> Sync
              </Button>
              <Button size="sm" onClick={() => void handleOpenPicker()}>
                <FolderOpen size={13} /> Google Picker
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void handleGoogleDisconnect()}>
                <LogOut size={13} /> Disconnect Google
              </Button>
            </div>
          ) : null
        }
      />

      <Tabs items={tabItems} active={tab} onChange={(next) => setTab(next as ServiceTab)} />

      {needsAuth && tab !== 'notes' ? (
        <Panel className="p-6 md:p-8">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl">
              <div className="k-eyebrow mb-2">Google authentication</div>
              <h2 className="k-title text-[22px]">Connect your Google account</h2>
              <p className="mt-2 text-[12.5px] leading-relaxed k-muted">
                Sign in with Google to browse files with Drive and Picker, read and append Google Sheets and Docs,
                manage Gmail, Calendar events, Tasks, Forms, Chat spaces, and Contacts directly from this workspace.
              </p>
              {authError ? (
                <div className="mt-3 rounded-xl border border-[var(--k-rose)]/30 bg-[var(--k-rose-soft)] px-3.5 py-2.5 text-[11.5px] text-[var(--k-rose)]">
                  {authError}
                </div>
              ) : null}
            </div>
            <div className="shrink-0">
              <GoogleSignInButton onClick={() => void handleGoogleLogin()} busy={isLoggingIn} />
            </div>
          </div>
        </Panel>
      ) : null}

      {/* DRIVE & PICKER */}
      {!needsAuth && tab === 'drive' ? (
        <div className="space-y-4">
          <Panel className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SearchField
                value={driveQuery}
                onChange={setDriveQuery}
                placeholder="Filter Drive files by name…"
                className="w-full sm:w-80"
                onSubmit={() => void loadDrive(driveQuery)}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={() => void loadDrive(driveQuery)} disabled={busy}>
                  <RefreshCw size={13} className={busy ? 'k-spin' : ''} /> Refresh
                </Button>
                <Button size="sm" variant="primary" onClick={() => void handleOpenPicker()}>
                  <FolderOpen size={13} /> Open Google Picker
                </Button>
              </div>
            </div>

            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
                <div className="k-eyebrow mb-2">Create folder</div>
                <div className="flex gap-2">
                  <input
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="New folder name"
                    className="k-input !min-h-[38px]"
                  />
                  <Button
                    size="sm"
                    disabled={!newFolderName.trim()}
                    onClick={() => {
                      const folderTitle = newFolderName.trim();
                      requestConfirmation(
                        buildConfirmationSummary({
                          service: 'Google Drive',
                          actionLabel: 'create_folder',
                          verb: 'Create folder',
                          targets: [folderTitle],
                        }),
                        async () => {
                          const tok = requireToken();
                          if (!tok) return;
                          await createDriveFolder(tok, folderTitle);
                          await dbWorkspace.recordActivity({ service: 'drive', action: 'create_folder', targetLabel: folderTitle }).catch(() => {});
                          setNewFolderName('');
                          await loadDrive(driveQuery);
                          await loadSavedWorkspace();
                          notify(`Created folder "${folderTitle}".`, 'success');
                        },
                      );
                    }}
                  >
                    <Plus size={13} /> Create
                  </Button>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
                <div className="k-eyebrow mb-2">Upload quick text file</div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={uploadName}
                    onChange={(e) => setUploadName(e.target.value)}
                    placeholder="File name (e.g. dispatch-log.txt)"
                    className="k-input !min-h-[38px]"
                  />
                  <input
                    value={uploadBody}
                    onChange={(e) => setUploadBody(e.target.value)}
                    placeholder="File contents…"
                    className="k-input !min-h-[38px]"
                  />
                  <Button
                    size="sm"
                    disabled={!uploadName.trim()}
                    onClick={() => {
                      const fname = uploadName.trim();
                      const fbody = uploadBody;
                      requestConfirmation(
                        buildConfirmationSummary({
                          service: 'Google Drive',
                          actionLabel: 'upload_file',
                          verb: 'Upload',
                          targets: [fname],
                        }),
                        async () => {
                          const tok = requireToken();
                          if (!tok) return;
                          await uploadDriveTextFile(tok, fname, fbody || 'Empty file');
                          await dbWorkspace.recordActivity({ service: 'drive', action: 'upload_file', targetLabel: fname }).catch(() => {});
                          setUploadName('');
                          setUploadBody('');
                          await loadDrive(driveQuery);
                          await loadSavedWorkspace();
                          notify(`Uploaded "${fname}".`, 'success');
                        },
                      );
                    }}
                  >
                    <Upload size={13} /> Upload
                  </Button>
                </div>
              </div>
            </div>

            <div className="mt-5 overflow-x-auto">
              <table className="k-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Type</th>
                    <th>Modified</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {driveFiles.map((file) => {
                    const kind = classifyDriveMimeType(file.mimeType);
                    return (
                      <tr key={file.id}>
                        <td className="font-semibold text-[var(--k-t1)]">
                          {renameId === file.id ? (
                            <div className="flex items-center gap-2">
                              <input
                                value={renameValue}
                                onChange={(e) => setRenameValue(e.target.value)}
                                className="k-input !min-h-[34px] max-w-[240px]"
                              />
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => {
                                  const nextName = renameValue.trim();
                                  if (!nextName) return;
                                  requestConfirmation(
                                    buildConfirmationSummary({
                                      service: 'Google Drive',
                                      actionLabel: 'rename_file',
                                      verb: 'Rename',
                                      targets: [`${file.name} → ${nextName}`],
                                    }),
                                    async () => {
                                      const tok = requireToken();
                                      if (!tok) return;
                                      await renameDriveFile(tok, file.id, nextName);
                                      await dbWorkspace.recordActivity({ service: 'drive', action: 'rename_file', targetLabel: nextName }).catch(() => {});
                                      setRenameId(null);
                                      await loadDrive(driveQuery);
                                      await loadSavedWorkspace();
                                      notify(`Renamed to "${nextName}".`, 'success');
                                    },
                                  );
                                }}
                              >
                                Save
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setRenameId(null)}>
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            file.name
                          )}
                        </td>
                        <td>
                          <Chip tone={kind.tone}>{kind.kind}</Chip>
                        </td>
                        <td className="k-mono text-[11px] k-faint">
                          {file.modifiedTime ? new Date(file.modifiedTime).toLocaleDateString('en-IN') : '—'}
                        </td>
                        <td className="text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {file.mimeType === 'application/vnd.google-apps.spreadsheet' ? (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setSpreadsheetId(file.id);
                                  setTab('sheets');
                                  void handleLoadSpreadsheet(file.id);
                                }}
                              >
                                Open in Sheets
                              </Button>
                            ) : null}
                            {file.mimeType === 'application/vnd.google-apps.document' ? (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setDocIdInput(file.id);
                                  setTab('docs');
                                  void handleLoadDoc(file.id);
                                }}
                              >
                                Open in Docs
                              </Button>
                            ) : null}
                            {file.mimeType === 'application/vnd.google-apps.form' ? (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setFormIdInput(file.id);
                                  setTab('forms');
                                  void handleLoadForm(file.id);
                                }}
                              >
                                Open Form
                              </Button>
                            ) : null}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setRenameId(file.id);
                                setRenameValue(file.name);
                              }}
                            >
                              Rename
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                void pinItem({
                                  service: 'drive',
                                  externalId: file.id,
                                  title: file.name,
                                  subtitle: kind.kind,
                                  ...(file.webViewLink ? { url: file.webViewLink } : {}),
                                })
                              }
                            >
                              <Pin size={12} />
                            </Button>
                            {isSafeHttpUrl(file.webViewLink) ? (
                              <a
                                href={file.webViewLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="k-btn !min-h-[32px] !px-2.5 !text-[11px]"
                              >
                                <ExternalLink size={12} />
                              </a>
                            ) : null}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                requestConfirmation(
                                  buildConfirmationSummary({
                                    service: 'Google Drive',
                                    actionLabel: 'delete_file',
                                    verb: 'Delete',
                                    targets: [file.name],
                                    destructive: true,
                                  }),
                                  async () => {
                                    const tok = requireToken();
                                    if (!tok) return;
                                    await deleteDriveFile(tok, file.id);
                                    await dbWorkspace.recordActivity({ service: 'drive', action: 'delete_file', targetLabel: file.name }).catch(() => {});
                                    await loadDrive(driveQuery);
                                    await loadSavedWorkspace();
                                    notify(`Deleted "${file.name}".`, 'info');
                                  },
                                );
                              }}
                            >
                              <Trash2 size={12} />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {driveFiles.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    icon={<FolderOpen size={20} />}
                    title="No Drive files loaded"
                    detail="Search above, upload a file, or click Open Google Picker to browse your Google Drive."
                  />
                </div>
              ) : null}
            </div>
          </Panel>
        </div>
      ) : null}

      {/* GOOGLE SHEETS */}
      {!needsAuth && tab === 'sheets' ? (
        <Panel className="space-y-5 p-5">
          <SectionHead
            eyebrow="Google Sheets"
            title="Read & append spreadsheets"
            subtitle="Sheet tab names are fetched from spreadsheet metadata automatically — pick any spreadsheet from Drive or enter its ID."
            action={
              <Button size="sm" onClick={() => void handleOpenPicker()}>
                <FolderOpen size={13} /> Pick Spreadsheet
              </Button>
            }
          />

          <div className="grid gap-3 md:grid-cols-[1fr_auto]">
            <div className="flex flex-wrap gap-2">
              <input
                value={spreadsheetId}
                onChange={(e) => setSpreadsheetId(e.target.value)}
                placeholder="Spreadsheet ID"
                className="k-input flex-1"
              />
              <input
                value={sheetRangeInput}
                onChange={(e) => setSheetRangeInput(e.target.value)}
                placeholder="A1:H25"
                className="k-input w-32"
              />
              <Button variant="primary" onClick={() => void handleLoadSpreadsheet()} disabled={!spreadsheetId.trim() || busy}>
                <Search size={13} /> Load sheet
              </Button>
            </div>
            <div className="flex gap-2">
              <input
                value={newSheetTitle}
                onChange={(e) => setNewSheetTitle(e.target.value)}
                placeholder="New spreadsheet title"
                className="k-input"
              />
              <Button
                disabled={!newSheetTitle.trim()}
                onClick={() => {
                  const title = newSheetTitle.trim();
                  requestConfirmation(
                    buildConfirmationSummary({
                      service: 'Google Sheets',
                      actionLabel: 'create_spreadsheet',
                      verb: 'Create spreadsheet',
                      targets: [title],
                    }),
                    async () => {
                      const tok = requireToken();
                      if (!tok) return;
                      const created = await createSpreadsheet(tok, title);
                      await dbWorkspace.recordActivity({ service: 'sheets', action: 'create_spreadsheet', targetLabel: title }).catch(() => {});
                      setNewSheetTitle('');
                      setSpreadsheetId(created.spreadsheetId);
                      await handleLoadSpreadsheet(created.spreadsheetId);
                      await loadSavedWorkspace();
                      notify(`Created "${title}".`, 'success');
                    },
                  );
                }}
              >
                <Plus size={13} /> Create
              </Button>
            </div>
          </div>

          {sheetMeta ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
                <div>
                  <div className="text-[13px] font-bold text-[var(--k-t1)]">{sheetMeta.title}</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {sheetMeta.sheets.map((s) => (
                      <Button
                        key={s.sheetId}
                        size="sm"
                        variant={selectedSheetTitle === s.title ? 'primary' : 'default'}
                        onClick={async () => {
                          setSelectedSheetTitle(s.title);
                          const tok = requireToken();
                          if (!tok) return;
                          setBusy(true);
                          try {
                            setSheetRows(await readSheetRange(tok, sheetMeta.spreadsheetId, s.title, sheetRangeInput));
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Unable to read spreadsheet tab.', 'warning');
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        {s.title}
                      </Button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    value={appendRowCsv}
                    onChange={(e) => setAppendRowCsv(e.target.value)}
                    placeholder="Comma-separated values to append"
                    className="k-input !min-h-[36px] w-64"
                  />
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={!appendRowCsv.trim() || !selectedSheetTitle}
                    onClick={() => {
                      const values = appendRowCsv.split(',').map((v) => v.trim());
                      requestConfirmation(
                        buildConfirmationSummary({
                          service: 'Google Sheets',
                          actionLabel: 'append_row',
                          verb: 'Append row to',
                          targets: [`${sheetMeta.title} (${selectedSheetTitle})`],
                          detail: `Row values: ${values.join(' | ')}`,
                        }),
                        async () => {
                          const tok = requireToken();
                          if (!tok) return;
                          await appendSheetRow(tok, sheetMeta.spreadsheetId, selectedSheetTitle, values);
                          await dbWorkspace.recordActivity({ service: 'sheets', action: 'append_row', targetLabel: sheetMeta.title }).catch(() => {});
                          setAppendRowCsv('');
                          setSheetRows(await readSheetRange(tok, sheetMeta.spreadsheetId, selectedSheetTitle, sheetRangeInput));
                          await loadSavedWorkspace();
                          notify('Row appended.', 'success');
                        },
                      );
                    }}
                  >
                    Append row
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="k-table">
                  <tbody>
                    {sheetRows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className={rIdx === 0 ? 'font-bold text-[var(--k-t1)]' : ''}>
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {sheetRows.length === 0 ? (
                  <EmptyState
                    icon={<FileSpreadsheet size={20} />}
                    title="No cells in selected range"
                    detail="Append a row above or adjust the A1 range."
                  />
                ) : null}
              </div>
            </div>
          ) : (
            <EmptyState
              icon={<FileSpreadsheet size={20} />}
              title="No spreadsheet selected"
              detail="Pick a Google Sheet from Drive or Google Picker, or create a new spreadsheet above."
            />
          )}
        </Panel>
      ) : null}

      {/* GOOGLE DOCS */}
      {!needsAuth && tab === 'docs' ? (
        <Panel className="space-y-5 p-5">
          <SectionHead
            eyebrow="Google Docs"
            title="Read & update documents"
            action={
              <Button size="sm" onClick={() => void handleOpenPicker()}>
                <FolderOpen size={13} /> Pick Doc
              </Button>
            }
          />
          <div className="grid gap-3 md:grid-cols-2">
            <div className="flex gap-2">
              <input
                value={docIdInput}
                onChange={(e) => setDocIdInput(e.target.value)}
                placeholder="Google Doc ID"
                className="k-input"
              />
              <Button variant="primary" onClick={() => void handleLoadDoc()} disabled={!docIdInput.trim() || busy}>
                Load Doc
              </Button>
            </div>
            <div className="flex gap-2">
              <input
                value={newDocTitle}
                onChange={(e) => setNewDocTitle(e.target.value)}
                placeholder="New Google Doc title"
                className="k-input"
              />
              <Button
                disabled={!newDocTitle.trim()}
                onClick={() => {
                  const title = newDocTitle.trim();
                  requestConfirmation(
                    buildConfirmationSummary({
                      service: 'Google Docs',
                      actionLabel: 'create_doc',
                      verb: 'Create document',
                      targets: [title],
                    }),
                    async () => {
                      const tok = requireToken();
                      if (!tok) return;
                      const created = await createGoogleDoc(tok, title);
                      await dbWorkspace.recordActivity({ service: 'docs', action: 'create_doc', targetLabel: title }).catch(() => {});
                      setNewDocTitle('');
                      setDocIdInput(created.documentId);
                      setLoadedDoc(await getGoogleDoc(tok, created.documentId));
                      await loadSavedWorkspace();
                      notify(`Created "${title}".`, 'success');
                    },
                  );
                }}
              >
                <Plus size={13} /> Create Doc
              </Button>
            </div>
          </div>

          {loadedDoc ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
                <div className="text-[14px] font-bold text-[var(--k-t1)]">{loadedDoc.title}</div>
                <pre className="mt-3 whitespace-pre-wrap font-sans text-[12.5px] leading-relaxed text-[var(--k-t2)]">
                  {extractDocPlainText(loadedDoc) || '(Empty document)'}
                </pre>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <textarea
                  value={appendDocText}
                  onChange={(e) => setAppendDocText(e.target.value)}
                  placeholder="Append paragraph to this document…"
                  className="k-input k-textarea flex-1"
                />
                <Button
                  variant="primary"
                  disabled={!appendDocText.trim()}
                  onClick={() => {
                    const text = appendDocText.trim();
                    requestConfirmation(
                      buildConfirmationSummary({
                        service: 'Google Docs',
                        actionLabel: 'append_doc',
                        verb: 'Append text to',
                        targets: [loadedDoc.title],
                      }),
                      async () => {
                        const tok = requireToken();
                        if (!tok) return;
                        await appendTextToDoc(tok, loadedDoc.documentId, text);
                        await dbWorkspace.recordActivity({ service: 'docs', action: 'append_doc', targetLabel: loadedDoc.title }).catch(() => {});
                        setAppendDocText('');
                        setLoadedDoc(await getGoogleDoc(tok, loadedDoc.documentId));
                        await loadSavedWorkspace();
                        notify('Appended text to document.', 'success');
                      },
                    );
                  }}
                >
                  Append text
                </Button>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={<FileText size={20} />}
              title="No document loaded"
              detail="Select a Google Doc from Drive or Google Picker, or create a new document above."
            />
          )}
        </Panel>
      ) : null}

      {/* GMAIL */}
      {!needsAuth && tab === 'gmail' ? (
        <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <Panel className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SearchField
                value={gmailQuery}
                onChange={setGmailQuery}
                placeholder="Search Gmail (e.g. from:gst or subject:invoice)…"
                className="w-full sm:w-72"
                onSubmit={() => void loadGmail(gmailQuery)}
              />
              <Button size="sm" onClick={() => void loadGmail(gmailQuery)} disabled={busy}>
                <RefreshCw size={13} className={busy ? 'k-spin' : ''} /> Refresh
              </Button>
            </div>
            <div className="mt-4 space-y-2.5">
              {gmailMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-bold text-[var(--k-t1)]">{msg.subject}</div>
                      <div className="mt-0.5 truncate text-[11px] text-[var(--k-cyan)]">{msg.from}</div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        requestConfirmation(
                          buildConfirmationSummary({
                            service: 'Gmail',
                            actionLabel: 'trash_email',
                            verb: 'Move to Trash',
                            targets: [msg.subject],
                            destructive: true,
                          }),
                          async () => {
                            const tok = requireToken();
                            if (!tok) return;
                            await trashGmailMessage(tok, msg.id);
                            await dbWorkspace.recordActivity({ service: 'gmail', action: 'trash_email', targetLabel: msg.subject }).catch(() => {});
                            await loadGmail(gmailQuery);
                            await loadSavedWorkspace();
                            notify('Message moved to Trash.', 'info');
                          },
                        );
                      }}
                    >
                      <Trash2 size={12} /> Trash
                    </Button>
                  </div>
                  <p className="mt-2 line-clamp-2 text-[11.5px] k-muted">{msg.snippet}</p>
                </div>
              ))}
              {gmailMessages.length === 0 ? (
                <EmptyState
                  icon={<Mail size={20} />}
                  title="No messages matched"
                  detail="Refresh or adjust your Gmail search query."
                />
              ) : null}
            </div>
          </Panel>

          <Panel className="p-5">
            <SectionHead eyebrow="Compose" title="Send email via Gmail" />
            <div className="mt-4 space-y-3">
              <input
                value={emailTo}
                onChange={(e) => setEmailTo(e.target.value)}
                placeholder="Recipient email (To)"
                className="k-input"
              />
              <input
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                placeholder="Subject"
                className="k-input"
              />
              <textarea
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                placeholder="Message body…"
                className="k-input k-textarea"
              />
              <Button
                variant="primary"
                className="w-full"
                disabled={!emailTo.trim() || !emailSubject.trim() || !emailBody.trim()}
                onClick={() => {
                  const to = emailTo.trim();
                  const subject = emailSubject.trim();
                  const body = emailBody;
                  requestConfirmation(
                    buildConfirmationSummary({
                      service: 'Gmail',
                      actionLabel: 'send_email',
                      verb: 'Send email to',
                      targets: [`${to} — "${subject}"`],
                      detail: 'Sending an email delivers externally from your Gmail account and cannot be unsent.',
                    }),
                    async () => {
                      const tok = requireToken();
                      if (!tok) return;
                      await sendGmailMessage(tok, { to, subject, body });
                      await dbWorkspace.recordActivity({ service: 'gmail', action: 'send_email', targetLabel: subject }).catch(() => {});
                      setEmailTo('');
                      setEmailSubject('');
                      setEmailBody('');
                      await loadGmail(gmailQuery);
                      await loadSavedWorkspace();
                      notify('Email sent via Gmail.', 'success');
                    },
                  );
                }}
              >
                <Send size={14} /> Send email
              </Button>
            </div>
          </Panel>
        </div>
      ) : null}

      {/* GOOGLE CALENDAR */}
      {!needsAuth && tab === 'calendar' ? (
        <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <Panel className="p-5">
            <SectionHead
              eyebrow="Schedule"
              title="Upcoming Calendar events"
              action={
                <Button size="sm" onClick={() => void loadCalendar()} disabled={busy}>
                  <RefreshCw size={13} className={busy ? 'k-spin' : ''} /> Refresh
                </Button>
              }
            />
            <div className="mt-4 space-y-2.5">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-[var(--k-t1)]">{ev.summary || '(Untitled event)'}</div>
                    <div className="mt-1 k-mono text-[10.5px] text-[var(--k-cyan)]">
                      {formatCalendarWhen(ev.start)}
                    </div>
                    {ev.location ? <div className="mt-0.5 text-[11px] k-faint">{ev.location}</div> : null}
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      requestConfirmation(
                        buildConfirmationSummary({
                          service: 'Google Calendar',
                          actionLabel: 'delete_event',
                          verb: 'Delete event',
                          targets: [ev.summary || 'Untitled event'],
                          destructive: true,
                        }),
                        async () => {
                          const tok = requireToken();
                          if (!tok) return;
                          await deleteCalendarEvent(tok, ev.id);
                          await dbWorkspace.recordActivity({ service: 'calendar', action: 'delete_event', targetLabel: ev.summary || ev.id }).catch(() => {});
                          await loadCalendar();
                          await loadSavedWorkspace();
                          notify('Calendar event deleted.', 'info');
                        },
                      );
                    }}
                  >
                    <Trash2 size={12} /> Delete
                  </Button>
                </div>
              ))}
              {events.length === 0 ? (
                <EmptyState
                  icon={<Calendar size={20} />}
                  title="No upcoming events"
                  detail="Create an event on the right or refresh your primary calendar."
                />
              ) : null}
            </div>
          </Panel>

          <Panel className="p-5">
            <SectionHead eyebrow="Schedule event" title="New Calendar event" />
            <div className="mt-4 space-y-3">
              <input
                value={eventSummary}
                onChange={(e) => setEventSummary(e.target.value)}
                placeholder="Event title"
                className="k-input"
              />
              <label className="block text-[11px] k-muted">
                Start
                <input
                  type="datetime-local"
                  value={eventStart}
                  onChange={(e) => setEventStart(e.target.value)}
                  className="k-input mt-1"
                />
              </label>
              <label className="block text-[11px] k-muted">
                End
                <input
                  type="datetime-local"
                  value={eventEnd}
                  onChange={(e) => setEventEnd(e.target.value)}
                  className="k-input mt-1"
                />
              </label>
              <input
                value={eventLocation}
                onChange={(e) => setEventLocation(e.target.value)}
                placeholder="Location (optional)"
                className="k-input"
              />
              <Button
                variant="primary"
                className="w-full"
                disabled={!eventSummary.trim() || !eventStart || !eventEnd}
                onClick={() => {
                  const validated = validateQuickEventInput({
                    summary: eventSummary,
                    startLocal: eventStart,
                    endLocal: eventEnd,
                    location: eventLocation,
                    description: '',
                  });
                  if (!validated.ok) {
                    notify(validated.error, 'warning');
                    return;
                  }
                  const { summary, startIso, endIso, location } = validated.value;
                  requestConfirmation(
                    buildConfirmationSummary({
                      service: 'Google Calendar',
                      actionLabel: 'create_event',
                      verb: 'Create event',
                      targets: [summary],
                    }),
                    async () => {
                      const tok = requireToken();
                      if (!tok) return;
                      await createCalendarEvent(tok, {
                        summary,
                        startIso,
                        endIso,
                        location,
                      });
                      await dbWorkspace.recordActivity({ service: 'calendar', action: 'create_event', targetLabel: summary }).catch(() => {});
                      const win = defaultQuickEventWindow();
                      setEventSummary('');
                      setEventLocation('');
                      setEventStart(win.startLocal);
                      setEventEnd(win.endLocal);
                      await loadCalendar();
                      await loadSavedWorkspace();
                      notify('Calendar event created.', 'success');
                    },
                  );
                }}
              >
                <Plus size={14} /> Create event
              </Button>
            </div>
          </Panel>
        </div>
      ) : null}

      {/* GOOGLE TASKS */}
      {!needsAuth && tab === 'tasks' ? (
        <Panel className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {taskLists.map((list) => (
                <Button
                  key={list.id}
                  size="sm"
                  variant={selectedTaskListId === list.id ? 'primary' : 'default'}
                  onClick={() => void loadTasksData(list.id)}
                >
                  {list.title}
                </Button>
              ))}
            </div>
            <Button size="sm" onClick={() => void loadTasksData()} disabled={busy}>
              <RefreshCw size={13} className={busy ? 'k-spin' : ''} /> Refresh
            </Button>
          </div>

          <div className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
            <input
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="New task title"
              className="k-input"
            />
            <input
              value={newTaskNotes}
              onChange={(e) => setNewTaskNotes(e.target.value)}
              placeholder="Task notes (optional)"
              className="k-input"
            />
            <Button
              variant="primary"
              disabled={!newTaskTitle.trim() || !selectedTaskListId}
              onClick={() => {
                const title = newTaskTitle.trim();
                const notesText = newTaskNotes.trim();
                requestConfirmation(
                  buildConfirmationSummary({
                    service: 'Google Tasks',
                    actionLabel: 'create_task',
                    verb: 'Create task',
                    targets: [title],
                  }),
                  async () => {
                    const tok = requireToken();
                    if (!tok) return;
                    await createTask(tok, selectedTaskListId, title, notesText);
                    await dbWorkspace.recordActivity({ service: 'tasks', action: 'create_task', targetLabel: title }).catch(() => {});
                    setNewTaskTitle('');
                    setNewTaskNotes('');
                    await loadTasksData(selectedTaskListId);
                    await loadSavedWorkspace();
                    notify('Task created.', 'success');
                  },
                );
              }}
            >
              <Plus size={14} /> Add task
            </Button>
          </div>

          <div className="space-y-2">
            {tasks.map((task) => {
              const completed = task.status === 'completed';
              return (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3"
                >
                  <div className="min-w-0">
                    <div className={`text-[12.5px] font-semibold ${completed ? 'line-through opacity-60' : 'text-[var(--k-t1)]'}`}>
                      {task.title}
                    </div>
                    {task.notes ? <div className="mt-0.5 text-[11px] k-faint">{task.notes}</div> : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      size="sm"
                      onClick={() => {
                        requestConfirmation(
                          buildConfirmationSummary({
                            service: 'Google Tasks',
                            actionLabel: 'toggle_task',
                            verb: completed ? 'Reopen task' : 'Complete task',
                            targets: [task.title],
                          }),
                          async () => {
                            const tok = requireToken();
                            if (!tok) return;
                            await toggleTaskStatus(tok, selectedTaskListId, task.id, !completed);
                            await dbWorkspace.recordActivity({ service: 'tasks', action: completed ? 'reopen_task' : 'complete_task', targetLabel: task.title }).catch(() => {});
                            await loadTasksData(selectedTaskListId);
                            await loadSavedWorkspace();
                            notify(completed ? 'Task reopened.' : 'Task completed.', 'success');
                          },
                        );
                      }}
                    >
                      <CheckSquare size={12} /> {completed ? 'Reopen' : 'Done'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        requestConfirmation(
                          buildConfirmationSummary({
                            service: 'Google Tasks',
                            actionLabel: 'delete_task',
                            verb: 'Delete task',
                            targets: [task.title],
                            destructive: true,
                          }),
                          async () => {
                            const tok = requireToken();
                            if (!tok) return;
                            await deleteTask(tok, selectedTaskListId, task.id);
                            await dbWorkspace.recordActivity({ service: 'tasks', action: 'delete_task', targetLabel: task.title }).catch(() => {});
                            await loadTasksData(selectedTaskListId);
                            await loadSavedWorkspace();
                            notify('Task deleted.', 'info');
                          },
                        );
                      }}
                    >
                      <Trash2 size={12} />
                    </Button>
                  </div>
                </div>
              );
            })}
            {tasks.length === 0 ? (
              <EmptyState
                icon={<CheckSquare size={20} />}
                title="No tasks in this list"
                detail="Create a task above to sync directly with Google Tasks."
              />
            ) : null}
          </div>
        </Panel>
      ) : null}

      {/* GOOGLE FORMS */}
      {!needsAuth && tab === 'forms' ? (
        <Panel className="space-y-4 p-5">
          <SectionHead
            eyebrow="Google Forms"
            title="Inspect forms & responses"
            action={
              <Button size="sm" onClick={() => void handleOpenPicker()}>
                <FolderOpen size={13} /> Pick Form
              </Button>
            }
          />
          <div className="flex gap-2">
            <input
              value={formIdInput}
              onChange={(e) => setFormIdInput(e.target.value)}
              placeholder="Google Form ID"
              className="k-input max-w-md"
            />
            <Button variant="primary" onClick={() => void handleLoadForm()} disabled={!formIdInput.trim() || busy}>
              Load Form
            </Button>
          </div>
          {loadedForm ? (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
                <div className="text-[14px] font-bold text-[var(--k-t1)]">
                  {loadedForm.info?.title || loadedForm.info?.documentTitle || 'Untitled Form'}
                </div>
                <div className="mt-3 space-y-1.5">
                  {(loadedForm.items ?? []).map((item, idx) => (
                    <div key={item.itemId ?? idx} className="text-[12px] text-[var(--k-t2)]">
                      {idx + 1}. {item.title || 'Untitled question'}
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
                <div className="k-eyebrow mb-2">Recent responses ({formResponses.length})</div>
                <div className="space-y-2">
                  {formResponses.map((resp) => (
                    <div key={resp.responseId} className="rounded-lg border border-[var(--k-line)] p-2.5 text-[11.5px]">
                      <div className="font-semibold text-[var(--k-t1)]">
                        {resp.respondentEmail || resp.responseId}
                      </div>
                      <div className="k-mono text-[10px] k-faint">
                        {resp.lastSubmittedTime ? new Date(resp.lastSubmittedTime).toLocaleString('en-IN') : 'Submitted'}
                      </div>
                    </div>
                  ))}
                  {formResponses.length === 0 ? (
                    <div className="text-[11.5px] k-faint">No responses recorded yet.</div>
                  ) : null}
                </div>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={<FormInput size={20} />}
              title="No Google Form loaded"
              detail="Select a Form from Drive or Google Picker, or enter a Form ID above."
            />
          )}
        </Panel>
      ) : null}

      {/* GOOGLE CHAT */}
      {!needsAuth && tab === 'chat' ? (
        <Panel className="space-y-4 p-5">
          <SectionHead
            eyebrow="Google Chat"
            title="Spaces & messages"
            action={
              <Button size="sm" onClick={() => void loadChat()} disabled={busy}>
                <RefreshCw size={13} className={busy ? 'k-spin' : ''} /> Refresh
              </Button>
            }
          />

          {chatSetupRequired ? (
            <div className="rounded-2xl border border-[var(--k-amber)]/30 bg-[var(--k-amber-soft)] p-5">
              <div className="text-[13.5px] font-bold text-[var(--k-amber)]">
                Google Chat API setup required in Google Workspace
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--k-t2)]">
                Google Chat requires a Business/Enterprise Google Workspace account and an active Chat app configuration
                in your Google Cloud Console project ({FIREBASE_PROJECT_ID}).
              </p>
              {chatSetupMessage ? (
                <div className="mt-2 k-mono text-[10.5px] k-faint">{chatSetupMessage}</div>
              ) : null}
              <a
                href={`https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${FIREBASE_PROJECT_ID}`}
                target="_blank"
                rel="noopener noreferrer"
                className="k-btn k-btn-primary mt-4 inline-flex"
              >
                Open Google Chat API Console <ExternalLink size={13} />
              </a>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
              <div className="space-y-1.5">
                {chatSpaces.map((space) => (
                  <button
                    key={space.name}
                    onClick={async () => {
                      setSelectedSpace(space.name);
                      const tok = requireToken();
                      if (!tok) return;
                      setBusy(true);
                      try {
                        setChatMessages(await listChatMessages(tok, space.name));
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Unable to load Chat messages.', 'warning');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left text-[12px] font-semibold transition-colors ${
                      selectedSpace === space.name
                        ? 'border-[var(--k-cyan)]/40 bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                        : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)]'
                    }`}
                  >
                    {space.displayName || space.name}
                  </button>
                ))}
                {chatSpaces.length === 0 ? (
                  <EmptyState icon={<MessageSquare size={18} />} title="No spaces found" detail="No accessible Chat spaces were returned." />
                ) : null}
              </div>
              <div className="space-y-3">
                <div className="space-y-2">
                  {chatMessages.map((msg) => (
                    <div key={msg.name} className="flex items-start justify-between gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                      <div>
                        <div className="text-[11px] font-bold text-[var(--k-cyan)]">
                          {msg.sender?.displayName || 'Member'}
                        </div>
                        <div className="mt-1 text-[12px] text-[var(--k-t1)]">{msg.text || '(Attachment)'}</div>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          requestConfirmation(
                            buildConfirmationSummary({
                              service: 'Google Chat',
                              actionLabel: 'delete_message',
                              verb: 'Delete message',
                              targets: [msg.text?.slice(0, 60) || msg.name],
                              destructive: true,
                            }),
                            async () => {
                              const tok = requireToken();
                              if (!tok) return;
                              await deleteChatMessage(tok, msg.name);
                              setChatMessages(await listChatMessages(tok, selectedSpace));
                              notify('Chat message deleted.', 'info');
                            },
                          );
                        }}
                      >
                        <Trash2 size={12} />
                      </Button>
                    </div>
                  ))}
                </div>
                {selectedSpace ? (
                  <div className="flex gap-2">
                    <input
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Send message to selected space…"
                      className="k-input"
                    />
                    <Button
                      variant="primary"
                      disabled={!chatText.trim()}
                      onClick={() => {
                        const text = chatText.trim();
                        requestConfirmation(
                          buildConfirmationSummary({
                            service: 'Google Chat',
                            actionLabel: 'send_message',
                            verb: 'Send message to',
                            targets: [selectedSpace],
                            detail: `Message: "${text}"`,
                          }),
                          async () => {
                            const tok = requireToken();
                            if (!tok) return;
                            await sendChatMessage(tok, selectedSpace, text);
                            await dbWorkspace.recordActivity({ service: 'chat', action: 'send_message', targetLabel: selectedSpace }).catch(() => {});
                            setChatText('');
                            setChatMessages(await listChatMessages(tok, selectedSpace));
                            await loadSavedWorkspace();
                            notify('Chat message sent.', 'success');
                          },
                        );
                      }}
                    >
                      <Send size={13} /> Send
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </Panel>
      ) : null}

      {/* GOOGLE CONTACTS (PEOPLE API) */}
      {!needsAuth && tab === 'contacts' ? (
        <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <Panel className="p-5">
            <SectionHead
              eyebrow="People API"
              title="Google Contacts"
              action={
                <Button size="sm" onClick={() => void loadContactsData()} disabled={busy}>
                  <RefreshCw size={13} className={busy ? 'k-spin' : ''} /> Refresh
                </Button>
              }
            />
            <div className="mt-4 space-y-2">
              {contacts.map((person) => (
                <div
                  key={person.resourceName}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3"
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold text-[var(--k-t1)]">{person.displayName}</div>
                    <div className="mt-0.5 flex flex-wrap gap-3 text-[11px] k-muted">
                      {person.email ? <span>{person.email}</span> : null}
                      {person.phone ? <span className="k-mono">{person.phone}</span> : null}
                      {person.organization ? <span>{person.organization}</span> : null}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      requestConfirmation(
                        buildConfirmationSummary({
                          service: 'Google Contacts',
                          actionLabel: 'delete_contact',
                          verb: 'Delete contact',
                          targets: [person.displayName],
                          destructive: true,
                        }),
                        async () => {
                          const tok = requireToken();
                          if (!tok) return;
                          await deleteContact(tok, person.resourceName);
                          await dbWorkspace.recordActivity({ service: 'contacts', action: 'delete_contact', targetLabel: person.displayName }).catch(() => {});
                          await loadContactsData();
                          await loadSavedWorkspace();
                          notify(`Deleted contact "${person.displayName}".`, 'info');
                        },
                      );
                    }}
                  >
                    <Trash2 size={12} /> Delete
                  </Button>
                </div>
              ))}
              {contacts.length === 0 ? (
                <EmptyState
                  icon={<Users size={20} />}
                  title="No contacts loaded"
                  detail="Refresh or create a new contact on the right."
                />
              ) : null}
            </div>
          </Panel>

          <Panel className="p-5">
            <SectionHead eyebrow="Add contact" title="Create Google Contact" />
            <div className="mt-4 space-y-3">
              <input
                value={contactGiven}
                onChange={(e) => setContactGiven(e.target.value)}
                placeholder="First name *"
                className="k-input"
              />
              <input
                value={contactFamily}
                onChange={(e) => setContactFamily(e.target.value)}
                placeholder="Last name"
                className="k-input"
              />
              <input
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="Email address"
                className="k-input"
              />
              <input
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="Phone number"
                className="k-input"
              />
              <Button
                variant="primary"
                className="w-full"
                disabled={!contactGiven.trim()}
                onClick={() => {
                  const fullName = `${contactGiven.trim()} ${contactFamily.trim()}`.trim();
                  requestConfirmation(
                    buildConfirmationSummary({
                      service: 'Google Contacts',
                      actionLabel: 'create_contact',
                      verb: 'Create contact',
                      targets: [fullName],
                    }),
                    async () => {
                      const tok = requireToken();
                      if (!tok) return;
                      await createContact(tok, {
                        givenName: contactGiven,
                        familyName: contactFamily,
                        email: contactEmail,
                        phone: contactPhone,
                      });
                      await dbWorkspace.recordActivity({ service: 'contacts', action: 'create_contact', targetLabel: fullName }).catch(() => {});
                      setContactGiven('');
                      setContactFamily('');
                      setContactEmail('');
                      setContactPhone('');
                      await loadContactsData();
                      await loadSavedWorkspace();
                      notify(`Added contact "${fullName}".`, 'success');
                    },
                  );
                }}
              >
                <Plus size={14} /> Create contact
              </Button>
            </div>
          </Panel>
        </div>
      ) : null}

      {/* NOTES & PINS (CLOUD SQL + KEEP HONEST NOTICE) */}
      {tab === 'notes' ? (
        <WorkspaceNotesPins
          signedInToGoogle={Boolean(googleUser)}
          notes={notes}
          pins={pins}
          activity={activity}
          onReloadSaved={loadSavedWorkspace}
          onRequestConfirm={requestConfirmation}
          notify={notify}
        />
      ) : null}

      <ConfirmActionModal
        pending={pendingConfirm?.meta ?? null}
        busy={confirmBusy}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => void executeConfirmedAction()}
      />
    </div>
  );
};

export default WorkspaceScreen;
