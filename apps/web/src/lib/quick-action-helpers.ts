import { buildConfirmationSummary, type PendingWorkspaceConfirmation } from './workspace-helpers';

export type QuickActionKind = 'doc' | 'task' | 'event';

export interface QuickDocDraft {
  title: string;
  initialContent: string;
}

export interface QuickTaskDraft {
  title: string;
  notes: string;
  taskListId: string;
}

export interface QuickEventDraft {
  summary: string;
  startLocal: string;
  endLocal: string;
  location: string;
  description: string;
}

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatLocalDateTimeInput(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function defaultQuickEventWindow(nowMs = Date.now()): { startLocal: string; endLocal: string } {
  const start = new Date(nowMs + 60 * 60 * 1000);
  start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return {
    startLocal: formatLocalDateTimeInput(start),
    endLocal: formatLocalDateTimeInput(end),
  };
}

export function validateQuickDocInput(draft: QuickDocDraft): ValidationResult<{
  title: string;
  initialContent: string;
}> {
  const title = draft.title.trim();
  if (!title) {
    return { ok: false, error: 'Enter a document title.' };
  }
  if (title.length > 200) {
    return { ok: false, error: 'Document title must be 200 characters or fewer.' };
  }
  return {
    ok: true,
    value: {
      title,
      initialContent: draft.initialContent.trim(),
    },
  };
}

export function validateQuickTaskInput(draft: QuickTaskDraft): ValidationResult<{
  title: string;
  notes: string;
  taskListId: string;
}> {
  const title = draft.title.trim();
  if (!title) {
    return { ok: false, error: 'Enter a task title.' };
  }
  if (title.length > 250) {
    return { ok: false, error: 'Task title must be 250 characters or fewer.' };
  }
  return {
    ok: true,
    value: {
      title,
      notes: draft.notes.trim(),
      taskListId: draft.taskListId.trim() || '@default',
    },
  };
}

export function validateQuickEventInput(draft: QuickEventDraft): ValidationResult<{
  summary: string;
  startIso: string;
  endIso: string;
  location: string;
  description: string;
}> {
  const summary = draft.summary.trim();
  if (!summary) {
    return { ok: false, error: 'Enter an event title.' };
  }
  if (!draft.startLocal.trim() || !draft.endLocal.trim()) {
    return { ok: false, error: 'Select both start and end times.' };
  }
  const startDate = new Date(draft.startLocal);
  const endDate = new Date(draft.endLocal);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return { ok: false, error: 'Enter valid start and end dates.' };
  }
  if (endDate.getTime() <= startDate.getTime()) {
    return { ok: false, error: 'End time must be after the start time.' };
  }
  return {
    ok: true,
    value: {
      summary,
      startIso: startDate.toISOString(),
      endIso: endDate.toISOString(),
      location: draft.location.trim(),
      description: draft.description.trim(),
    },
  };
}

export function buildQuickActionConfirmation(
  kind: QuickActionKind,
  label: string,
  detail?: string,
): PendingWorkspaceConfirmation {
  if (kind === 'doc') {
    return buildConfirmationSummary({
      service: 'Google Docs',
      actionLabel: 'create_doc',
      verb: 'Create document',
      targets: [label],
      ...(detail ? { detail } : {}),
    });
  }
  if (kind === 'task') {
    return buildConfirmationSummary({
      service: 'Google Tasks',
      actionLabel: 'create_task',
      verb: 'Create task',
      targets: [label],
      ...(detail ? { detail } : {}),
    });
  }
  return buildConfirmationSummary({
    service: 'Google Calendar',
    actionLabel: 'create_event',
    verb: 'Schedule event',
    targets: [label],
    ...(detail ? { detail } : {}),
  });
}
