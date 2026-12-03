import { getFirebaseIdToken, clearAccessToken } from './firebase';
import {
  assertValidChatMessageName,
  assertValidChatSpaceName,
  assertValidPersonResourceName,
  encodeEmailRfc2822,
  extractGmailHeader,
  formatSheetRange,
  getDocAppendIndex,
  type EmailComposePayload,
} from './workspace-helpers';

export class WorkspaceApiError extends Error {
  status: number;
  code: string | undefined;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.status = status;
    this.code = code;
  }
}

async function googleFetch<T>(url: string, accessToken: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, { ...init, headers });
  const text = await response.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = {};
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearAccessToken();
    }
    const apiErr = (json.error ?? {}) as { message?: string; status?: string };
    const message =
      typeof apiErr.message === 'string' && apiErr.message
        ? apiErr.message
        : `Google API returned HTTP ${response.status}`;
    throw new WorkspaceApiError(message, response.status, typeof apiErr.status === 'string' ? apiErr.status : undefined);
  }

  return json as T;
}

async function dbFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const idToken = await getFirebaseIdToken();
  if (!idToken) {
    throw new WorkspaceApiError('Sign in with Google to access saved workspace items.', 401);
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${idToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, { ...init, headers });
  const json = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    throw new WorkspaceApiError(json.error || `Request failed (${response.status})`, response.status);
  }
  return json;
}

/* ---------------- Google Drive ---------------- */
export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
}

export async function listDriveFiles(accessToken: string, query = ''): Promise<DriveFileItem[]> {
  const params = new URLSearchParams({
    pageSize: '20',
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,modifiedTime,size,webViewLink)',
  });
  const baseQ = 'trashed = false';
  const trimmed = query.trim().replace(/'/g, "\\'");
  params.set('q', trimmed ? `${baseQ} and name contains '${trimmed}'` : baseQ);
  const data = await googleFetch<{ files?: DriveFileItem[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken,
  );
  return data.files ?? [];
}

export async function createDriveFolder(accessToken: string, name: string): Promise<DriveFileItem> {
  return googleFetch<DriveFileItem>('https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,webViewLink', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      name: name.trim(),
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
}

export async function uploadDriveTextFile(
  accessToken: string,
  name: string,
  content: string,
  mimeType = 'text/plain',
): Promise<DriveFileItem> {
  const metadata = { name: name.trim(), mimeType };
  const boundary = 'rta_karm_boundary_90210';
  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}; charset=UTF-8\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`;

  return googleFetch<DriveFileItem>(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    },
  );
}

export async function renameDriveFile(accessToken: string, fileId: string, name: string): Promise<DriveFileItem> {
  return googleFetch<DriveFileItem>(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,webViewLink`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({ name: name.trim() }),
    },
  );
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  await googleFetch<Record<string, unknown>>(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    accessToken,
    { method: 'DELETE' },
  );
}

/* ---------------- Google Picker ---------------- */
export interface PickedDriveFile {
  id: string;
  name: string;
  mimeType: string;
  url?: string;
}

declare global {
  interface Window {
    gapi?: {
      load: (api: string, cb: () => void) => void;
    };
    google?: {
      picker?: {
        Action: { PICKED: string };
        Response: { DOCUMENTS: string };
        Document: { ID: string; NAME: string; MIME_TYPE: string; URL: string };
        DocsView: new (viewId?: unknown) => {
          setIncludeFolders: (val: boolean) => unknown;
        };
        ViewId: { DOCS: unknown };
        PickerBuilder: new () => {
          addView: (view: unknown) => unknown;
          setOAuthToken: (token: string) => unknown;
          setOrigin: (origin: string) => unknown;
          setCallback: (cb: (data: Record<string, unknown>) => void) => unknown;
          build: () => { setVisible: (visible: boolean) => void };
        };
      };
    };
  }
}

export async function openGooglePicker(accessToken: string): Promise<PickedDriveFile[]> {
  if (!window.gapi) {
    throw new WorkspaceApiError('Google Picker script is still loading. Try again in a moment.', 503);
  }
  await new Promise<void>((resolveLoad) => {
    window.gapi!.load('picker', () => resolveLoad());
  });
  const pickerApi = window.google?.picker;
  if (!pickerApi) {
    throw new WorkspaceApiError('Google Picker API failed to initialize.', 503);
  }

  return new Promise<PickedDriveFile[]>((resolvePick) => {
    const pickerOrigin =
      window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
        ? window.location.ancestorOrigins[0]
        : window.location.origin;

    const view = new pickerApi.DocsView(pickerApi.ViewId.DOCS);
    view.setIncludeFolders(true);

    const builder = new pickerApi.PickerBuilder();
    builder.addView(view);
    builder.setOAuthToken(accessToken);
    builder.setOrigin(pickerOrigin);
    builder.setCallback((data: Record<string, unknown>) => {
      if (data.action === pickerApi.Action.PICKED) {
        const docs = (data[pickerApi.Response.DOCUMENTS] as Array<Record<string, string>> | undefined) ?? [];
        resolvePick(
          docs.map((doc) => {
            const url = doc[pickerApi.Document.URL];
            return {
              id: doc[pickerApi.Document.ID] ?? '',
              name: doc[pickerApi.Document.NAME] ?? 'Untitled',
              mimeType: doc[pickerApi.Document.MIME_TYPE] ?? 'application/octet-stream',
              ...(url ? { url } : {}),
            };
          }),
        );
      } else if (data.action === 'cancel') {
        resolvePick([]);
      }
    });
    const picker = builder.build();
    picker.setVisible(true);
  });
}

/* ---------------- Google Sheets ---------------- */
export interface SheetTabMeta {
  sheetId: number;
  title: string;
}

export interface SpreadsheetMeta {
  spreadsheetId: string;
  title: string;
  sheets: SheetTabMeta[];
}

export async function getSpreadsheetMeta(accessToken: string, spreadsheetId: string): Promise<SpreadsheetMeta> {
  const data = await googleFetch<{
    spreadsheetId?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,properties.title,sheets.properties`,
    accessToken,
  );
  return {
    spreadsheetId: data.spreadsheetId || spreadsheetId,
    title: data.properties?.title || 'Untitled Spreadsheet',
    sheets: (data.sheets ?? []).map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title ?? 'Sheet',
    })),
  };
}

export async function readSheetRange(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  a1Range = 'A1:H25',
): Promise<string[][]> {
  const range = formatSheetRange(sheetTitle, a1Range);
  const data = await googleFetch<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`,
    accessToken,
  );
  return data.values ?? [];
}

export async function appendSheetRow(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  values: string[],
): Promise<void> {
  const range = formatSheetRange(sheetTitle, 'A1');
  await googleFetch<Record<string, unknown>>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ values: [values] }),
    },
  );
}

export async function createSpreadsheet(accessToken: string, title: string): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> {
  return googleFetch<{ spreadsheetId: string; spreadsheetUrl: string }>(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ properties: { title: title.trim() } }),
    },
  );
}

/* ---------------- Google Docs ---------------- */
export interface GoogleDocContent {
  documentId: string;
  title: string;
  body?: {
    content?: Array<{
      endIndex?: number;
      paragraph?: {
        elements?: Array<{ textRun?: { content?: string } }>;
      };
    }>;
  };
}

export async function getGoogleDoc(accessToken: string, documentId: string): Promise<GoogleDocContent> {
  return googleFetch<GoogleDocContent>(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`,
    accessToken,
  );
}

export async function createGoogleDoc(accessToken: string, title: string): Promise<{ documentId: string; title: string }> {
  return googleFetch<{ documentId: string; title: string }>(
    'https://docs.googleapis.com/v1/documents',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ title: title.trim() }),
    },
  );
}

export async function appendTextToDoc(accessToken: string, documentId: string, text: string): Promise<void> {
  const doc = await getGoogleDoc(accessToken, documentId);
  const index = getDocAppendIndex(doc);
  await googleFetch<Record<string, unknown>>(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              location: { index },
              text: `\n${text}`,
            },
          },
        ],
      }),
    },
  );
}

/* ---------------- Gmail ---------------- */
export interface GmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
}

export async function listGmailMessages(accessToken: string, query = ''): Promise<GmailMessageSummary[]> {
  const params = new URLSearchParams({ maxResults: '12' });
  if (query.trim()) params.set('q', query.trim());
  const list = await googleFetch<{ messages?: Array<{ id: string }> }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    accessToken,
  );
  const ids = (list.messages ?? []).slice(0, 12);
  const details = await Promise.all(
    ids.map(async ({ id }) => {
      const msg = await googleFetch<{
        id: string;
        threadId: string;
        snippet?: string;
        payload?: { headers?: Array<{ name?: string; value?: string }> };
      }>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        accessToken,
      );
      return {
        id: msg.id,
        threadId: msg.threadId,
        subject: extractGmailHeader(msg.payload?.headers, 'Subject') || '(No subject)',
        from: extractGmailHeader(msg.payload?.headers, 'From') || 'Unknown sender',
        date: extractGmailHeader(msg.payload?.headers, 'Date'),
        snippet: msg.snippet ?? '',
      };
    }),
  );
  return details;
}

export async function sendGmailMessage(accessToken: string, payload: EmailComposePayload): Promise<void> {
  const raw = encodeEmailRfc2822(payload);
  await googleFetch<Record<string, unknown>>(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ raw }),
    },
  );
}

export async function trashGmailMessage(accessToken: string, messageId: string): Promise<void> {
  await googleFetch<Record<string, unknown>>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}/trash`,
    accessToken,
    { method: 'POST' },
  );
}

/* ---------------- Google Calendar ---------------- */
export interface CalendarEventItem {
  id: string;
  summary: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

export async function listCalendarEvents(accessToken: string): Promise<CalendarEventItem[]> {
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '20',
    timeMin: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
  });
  const data = await googleFetch<{ items?: CalendarEventItem[] }>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    accessToken,
  );
  return data.items ?? [];
}

export async function createCalendarEvent(
  accessToken: string,
  input: { summary: string; startIso: string; endIso: string; description?: string; location?: string },
): Promise<CalendarEventItem> {
  return googleFetch<CalendarEventItem>(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        summary: input.summary.trim(),
        description: input.description?.trim() || undefined,
        location: input.location?.trim() || undefined,
        start: { dateTime: input.startIso },
        end: { dateTime: input.endIso },
      }),
    },
  );
}

export async function deleteCalendarEvent(accessToken: string, eventId: string): Promise<void> {
  await googleFetch<Record<string, unknown>>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    accessToken,
    { method: 'DELETE' },
  );
}

/* ---------------- Google Tasks ---------------- */
export interface GoogleTaskList {
  id: string;
  title: string;
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string;
}

export async function listTaskLists(accessToken: string): Promise<GoogleTaskList[]> {
  const data = await googleFetch<{ items?: GoogleTaskList[] }>(
    'https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=20',
    accessToken,
  );
  return data.items ?? [];
}

export async function listTasks(accessToken: string, taskListId: string): Promise<GoogleTaskItem[]> {
  const data = await googleFetch<{ items?: GoogleTaskItem[] }>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks?showCompleted=true&maxResults=40`,
    accessToken,
  );
  return data.items ?? [];
}

export async function createTask(
  accessToken: string,
  taskListId: string,
  title: string,
  notes?: string,
): Promise<GoogleTaskItem> {
  return googleFetch<GoogleTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ title: title.trim(), notes: notes?.trim() || undefined }),
    },
  );
}

export async function toggleTaskStatus(
  accessToken: string,
  taskListId: string,
  taskId: string,
  completed: boolean,
): Promise<GoogleTaskItem> {
  return googleFetch<GoogleTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status: completed ? 'completed' : 'needsAction',
        completed: completed ? new Date().toISOString() : null,
      }),
    },
  );
}

export async function deleteTask(accessToken: string, taskListId: string, taskId: string): Promise<void> {
  await googleFetch<Record<string, unknown>>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    accessToken,
    { method: 'DELETE' },
  );
}

/* ---------------- Google Forms ---------------- */
export interface GoogleFormInfo {
  formId: string;
  info?: { title?: string; documentTitle?: string };
  responderUri?: string;
  items?: Array<{ itemId?: string; title?: string }>;
}

export interface GoogleFormResponse {
  responseId: string;
  lastSubmittedTime?: string;
  respondentEmail?: string;
}

export async function getGoogleForm(accessToken: string, formId: string): Promise<GoogleFormInfo> {
  return googleFetch<GoogleFormInfo>(
    `https://forms.googleapis.com/v1/forms/${encodeURIComponent(formId)}`,
    accessToken,
  );
}

export async function listFormResponses(accessToken: string, formId: string): Promise<GoogleFormResponse[]> {
  const data = await googleFetch<{ responses?: GoogleFormResponse[] }>(
    `https://forms.googleapis.com/v1/forms/${encodeURIComponent(formId)}/responses?pageSize=20`,
    accessToken,
  );
  return data.responses ?? [];
}

/* ---------------- Google Chat ---------------- */
export interface ChatSpaceItem {
  name: string;
  displayName?: string;
  spaceType?: string;
}

export interface ChatMessageItem {
  name: string;
  text?: string;
  createTime?: string;
  sender?: { displayName?: string; type?: string };
}

export async function listChatSpaces(accessToken: string): Promise<{
  spaces: ChatSpaceItem[];
  requiresSetup: boolean;
  setupMessage?: string;
}> {
  try {
    const data = await googleFetch<{ spaces?: ChatSpaceItem[] }>(
      'https://chat.googleapis.com/v1/spaces?pageSize=20',
      accessToken,
    );
    return { spaces: data.spaces ?? [], requiresSetup: false };
  } catch (error) {
    if (error instanceof WorkspaceApiError && error.status === 404) {
      return {
        spaces: [],
        requiresSetup: true,
        setupMessage: error.message,
      };
    }
    throw error;
  }
}

export async function listChatMessages(accessToken: string, spaceName: string): Promise<ChatMessageItem[]> {
  const safeSpace = assertValidChatSpaceName(spaceName);
  const data = await googleFetch<{ messages?: ChatMessageItem[] }>(
    `https://chat.googleapis.com/v1/${safeSpace}/messages?pageSize=20`,
    accessToken,
  );
  return data.messages ?? [];
}

export async function sendChatMessage(accessToken: string, spaceName: string, text: string): Promise<ChatMessageItem> {
  const safeSpace = assertValidChatSpaceName(spaceName);
  return googleFetch<ChatMessageItem>(
    `https://chat.googleapis.com/v1/${safeSpace}/messages`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ text: text.trim() }),
    },
  );
}

export async function deleteChatMessage(accessToken: string, messageName: string): Promise<void> {
  const safeMessage = assertValidChatMessageName(messageName);
  await googleFetch<Record<string, unknown>>(
    `https://chat.googleapis.com/v1/${safeMessage}`,
    accessToken,
    { method: 'DELETE' },
  );
}

/* ---------------- Google Contacts (People API) ---------------- */
export interface ContactPerson {
  resourceName: string;
  etag?: string;
  displayName: string;
  email: string;
  phone: string;
  organization: string;
}

export async function listContacts(accessToken: string): Promise<ContactPerson[]> {
  const data = await googleFetch<{
    connections?: Array<{
      resourceName: string;
      etag?: string;
      names?: Array<{ displayName?: string }>;
      emailAddresses?: Array<{ value?: string }>;
      phoneNumbers?: Array<{ value?: string }>;
      organizations?: Array<{ name?: string }>;
    }>;
  }>(
    'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers,organizations&pageSize=40',
    accessToken,
  );
  return (data.connections ?? []).map((person) => ({
    resourceName: person.resourceName,
    ...(person.etag ? { etag: person.etag } : {}),
    displayName: person.names?.[0]?.displayName || 'Unnamed Contact',
    email: person.emailAddresses?.[0]?.value || '',
    phone: person.phoneNumbers?.[0]?.value || '',
    organization: person.organizations?.[0]?.name || '',
  }));
}

export async function createContact(
  accessToken: string,
  input: { givenName: string; familyName?: string; email?: string; phone?: string },
): Promise<void> {
  await googleFetch<Record<string, unknown>>(
    'https://people.googleapis.com/v1/people:createContact',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        names: [{ givenName: input.givenName.trim(), familyName: input.familyName?.trim() || undefined }],
        ...(input.email?.trim() ? { emailAddresses: [{ value: input.email.trim() }] } : {}),
        ...(input.phone?.trim() ? { phoneNumbers: [{ value: input.phone.trim() }] } : {}),
      }),
    },
  );
}

export async function deleteContact(accessToken: string, resourceName: string): Promise<void> {
  const safeResource = assertValidPersonResourceName(resourceName);
  await googleFetch<Record<string, unknown>>(
    `https://people.googleapis.com/v1/${safeResource}:deleteContact`,
    accessToken,
    { method: 'DELETE' },
  );
}

/* ---------------- Cloud SQL Workspace Persistence ---------------- */
export interface WorkspacePinRecord {
  id: number;
  service: string;
  externalId: string;
  title: string;
  subtitle: string | null;
  url: string | null;
  createdAt: string;
}

export interface WorkspaceNoteRecord {
  id: number;
  title: string;
  content: string;
  tag: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceActivityRecord {
  id: number;
  service: string;
  action: string;
  targetLabel: string;
  createdAt: string;
}

export const dbWorkspace = {
  syncMe: () => dbFetch<{ ok: boolean; user: { id: number; email: string; displayName: string | null } }>('/api/db/me'),
  listPins: () => dbFetch<{ ok: boolean; pins: WorkspacePinRecord[] }>('/api/db/pins'),
  createPin: (input: { service: string; externalId: string; title: string; subtitle?: string; url?: string }) =>
    dbFetch<{ ok: boolean; pin: WorkspacePinRecord }>('/api/db/pins', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  deletePin: (id: number) => dbFetch<{ ok: boolean; id: number }>(`/api/db/pins/${id}`, { method: 'DELETE' }),
  listNotes: () => dbFetch<{ ok: boolean; notes: WorkspaceNoteRecord[] }>('/api/db/notes'),
  createNote: (input: { title: string; content: string; tag: string; pinned?: boolean }) =>
    dbFetch<{ ok: boolean; note: WorkspaceNoteRecord }>('/api/db/notes', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateNote: (id: number, input: { title?: string; content?: string; tag?: string; pinned?: boolean }) =>
    dbFetch<{ ok: boolean; note: WorkspaceNoteRecord }>(`/api/db/notes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  deleteNote: (id: number) => dbFetch<{ ok: boolean; id: number }>(`/api/db/notes/${id}`, { method: 'DELETE' }),
  listActivity: () => dbFetch<{ ok: boolean; activity: WorkspaceActivityRecord[] }>('/api/db/activity'),
  recordActivity: (input: { service: string; action: string; targetLabel: string }) =>
    dbFetch<{ ok: boolean }>('/api/db/activity', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
};
