export const WORKSPACE_SCOPES: readonly string[] = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
  'https://mail.google.com/',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/documents.readonly',
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/tasks.readonly',
  'https://www.googleapis.com/auth/chat.spaces.readonly',
  'https://www.googleapis.com/auth/chat.spaces',
  'https://www.googleapis.com/auth/chat.messages',
  'https://www.googleapis.com/auth/chat.messages.readonly',
  'https://www.googleapis.com/auth/chat.messages.create',
  'https://www.googleapis.com/auth/chat.delete',
  'https://www.googleapis.com/auth/forms.body',
  'https://www.googleapis.com/auth/forms.body.readonly',
  'https://www.googleapis.com/auth/forms.responses.readonly',
  'https://www.googleapis.com/auth/contacts',
  'https://www.googleapis.com/auth/contacts.readonly',
  'https://www.googleapis.com/auth/directory.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

export interface EmailComposePayload {
  to: string;
  subject: string;
  body: string;
  cc?: string;
}

export function encodeEmailRfc2822(payload: EmailComposePayload): string {
  const lines = [
    `To: ${payload.to.trim()}`,
    ...(payload.cc && payload.cc.trim() ? [`Cc: ${payload.cc.trim()}`] : []),
    `Subject: ${payload.subject.trim()}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    payload.body,
  ];
  const raw = lines.join('\r\n');
  const bytes = new TextEncoder().encode(raw);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function formatSheetRange(sheetTitle: string, a1Range: string): string {
  const cleanedRange = a1Range.trim() || 'A1:Z50';
  const trimmedTitle = sheetTitle.trim();
  if (!trimmedTitle) return cleanedRange;
  const escaped = trimmedTitle.replace(/'/g, "''");
  const needsQuotes = /[^A-Za-z0-9_]/.test(trimmedTitle);
  const prefix = needsQuotes ? `'${escaped}'` : escaped;
  return `${prefix}!${cleanedRange}`;
}

export interface DriveMimeSummary {
  kind: string;
  tone: 'cyan' | 'violet' | 'amber' | 'rose' | 'neutral';
}

export function classifyDriveMimeType(mimeType: string): DriveMimeSummary {
  switch (mimeType) {
    case 'application/vnd.google-apps.folder':
      return { kind: 'Folder', tone: 'amber' };
    case 'application/vnd.google-apps.document':
      return { kind: 'Google Doc', tone: 'cyan' };
    case 'application/vnd.google-apps.spreadsheet':
      return { kind: 'Google Sheet', tone: 'violet' };
    case 'application/vnd.google-apps.presentation':
      return { kind: 'Google Slides', tone: 'amber' };
    case 'application/vnd.google-apps.form':
      return { kind: 'Google Form', tone: 'violet' };
    case 'application/pdf':
      return { kind: 'PDF', tone: 'rose' };
    default:
      return { kind: mimeType.split('/').pop() || 'File', tone: 'neutral' };
  }
}

export interface DocElementNode {
  paragraph?: {
    elements?: Array<{
      textRun?: { content?: string };
    }>;
  };
}

export function extractDocPlainText(doc: { body?: { content?: DocElementNode[] } } | null | undefined): string {
  const blocks = doc?.body?.content ?? [];
  const parts: string[] = [];
  for (const block of blocks) {
    const elements = block.paragraph?.elements ?? [];
    for (const el of elements) {
      if (typeof el.textRun?.content === 'string') {
        parts.push(el.textRun.content);
      }
    }
  }
  return parts.join('').trim();
}

export function getDocAppendIndex(doc: { body?: { content?: Array<{ endIndex?: number }> } } | null | undefined): number {
  const content = doc?.body?.content ?? [];
  const last = content[content.length - 1];
  const endIndex = typeof last?.endIndex === 'number' ? last.endIndex : 1;
  return Math.max(1, endIndex - 1);
}

export function extractGmailHeader(
  headers: Array<{ name?: string; value?: string }> | undefined,
  headerName: string,
): string {
  const lower = headerName.toLowerCase();
  const hit = (headers ?? []).find((h) => h.name?.toLowerCase() === lower);
  return hit?.value ?? '';
}

export function formatCalendarWhen(start?: { dateTime?: string; date?: string }): string {
  if (!start) return 'Unscheduled';
  if (start.dateTime) {
    const parsed = new Date(start.dateTime);
    if (!Number.isNaN(parsed.getTime())) {
      return new Intl.DateTimeFormat('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(parsed);
    }
    return start.dateTime;
  }
  return start.date ? `${start.date} (All day)` : 'Unscheduled';
}

export interface PendingWorkspaceConfirmation {
  service: string;
  actionLabel: string;
  title: string;
  description: string;
  affectedItems: string[];
  destructive?: boolean;
  confirmButtonText?: string;
}

export function buildConfirmationSummary(input: {
  service: string;
  actionLabel: string;
  verb: string;
  targets: string[];
  detail?: string;
  destructive?: boolean;
}): PendingWorkspaceConfirmation {
  const count = input.targets.length;
  const targetLabel =
    count === 1
      ? `"${input.targets[0]}"`
      : count > 1
        ? `${count} items`
        : 'this item';

  return {
    service: input.service,
    actionLabel: input.actionLabel,
    title: `${input.verb} ${targetLabel} in ${input.service}?`,
    description:
      input.detail ??
      (input.destructive
        ? `This will modify or remove ${targetLabel} in your ${input.service} account.`
        : `This will write changes to ${targetLabel} in your ${input.service} account.`),
    affectedItems: input.targets,
    destructive: Boolean(input.destructive),
    confirmButtonText: input.destructive ? input.verb : 'Confirm',
  };
}

export function hasOpenBalance(value: string | number | null | undefined): boolean {
  if (value === null || value === undefined) return false;
  const cleaned = String(value).replace(/[,₹\s]/g, '').trim();
  if (!cleaned || cleaned.startsWith('-')) return false;
  return /[1-9]/.test(cleaned);
}

export function isSafeHttpUrl(value: string | null | undefined): boolean {
  if (!value || typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function assertValidChatSpaceName(spaceName: string): string {
  const trimmed = spaceName.trim();
  if (!/^spaces\/[A-Za-z0-9_-]+$/.test(trimmed)) {
    throw new Error('Invalid Google Chat space resource name.');
  }
  return trimmed;
}

export function assertValidChatMessageName(messageName: string): string {
  const trimmed = messageName.trim();
  if (!/^spaces\/[A-Za-z0-9_-]+\/messages\/[A-Za-z0-9_.-]+$/.test(trimmed)) {
    throw new Error('Invalid Google Chat message resource name.');
  }
  return trimmed;
}

export function assertValidPersonResourceName(resourceName: string): string {
  const trimmed = resourceName.trim();
  if (!/^people\/[A-Za-z0-9_.-]+$/.test(trimmed)) {
    throw new Error('Invalid Google Contacts person resource name.');
  }
  return trimmed;
}

