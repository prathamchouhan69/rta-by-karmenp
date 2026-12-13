import { and, desc, eq } from 'drizzle-orm';
import { db, isPostgresConfigured } from './index.ts';
import { users, workspaceActivity, workspaceNotes, workspacePins } from './schema.ts';
import { getMemoryUserByUid } from './users.ts';

export interface CreatePinInput {
  service: string;
  externalId: string;
  title: string;
  subtitle?: string | null;
  url?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface CreateNoteInput {
  title: string;
  content: string;
  tag?: string;
  pinned?: boolean;
}

export interface UpdateNoteInput {
  title?: string;
  content?: string;
  tag?: string;
  pinned?: boolean;
}

interface MemoryPinRecord {
  id: number;
  userId: number;
  service: string;
  externalId: string;
  title: string;
  subtitle: string | null;
  url: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date | null;
}

interface MemoryNoteRecord {
  id: number;
  userId: number;
  title: string;
  content: string;
  tag: string;
  pinned: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
}

interface MemoryActivityRecord {
  id: number;
  userId: number;
  service: string;
  action: string;
  targetLabel: string;
  createdAt: Date | null;
}

const memoryPins: MemoryPinRecord[] = [];
const memoryNotes: MemoryNoteRecord[] = [];
const memoryActivity: MemoryActivityRecord[] = [];
let nextMemoryPinId = 1;
let nextMemoryNoteId = 1;
let nextMemoryActivityId = 1;

function appendMemoryActivity(userId: number, service: string, action: string, targetLabel: string): MemoryActivityRecord {
  const entry: MemoryActivityRecord = {
    id: nextMemoryActivityId++,
    userId,
    service,
    action,
    targetLabel,
    createdAt: new Date(),
  };
  memoryActivity.push(entry);
  return entry;
}

const TRANSIENT_PG_CODES = new Set(['ECONNRESET', 'ETIMEDOUT', 'EPIPE', '57P01', '57P02', '57P03', '40001', '40P01']);

async function withDbRetry<T>(operation: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const code = (error as { code?: string })?.code;
      if (attempt >= maxAttempts || !code || !TRANSIENT_PG_CODES.has(code)) {
        throw error;
      }
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 75 * 2 ** (attempt - 1)));
    }
  }
  throw lastError;
}

export async function listWorkspacePins(uid: string) {
  if (!isPostgresConfigured()) {
    const user = getMemoryUserByUid(uid);
    if (!user) return [];
    return memoryPins
      .filter((pin) => pin.userId === user.id)
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))
      .map(({ id, service, externalId, title, subtitle, url, metadata, createdAt }) => ({
        id,
        service,
        externalId,
        title,
        subtitle,
        url,
        metadata,
        createdAt,
      }));
  }

  try {
    return await withDbRetry(() =>
      db
        .select({
          id: workspacePins.id,
          service: workspacePins.service,
          externalId: workspacePins.externalId,
          title: workspacePins.title,
          subtitle: workspacePins.subtitle,
          url: workspacePins.url,
          metadata: workspacePins.metadata,
          createdAt: workspacePins.createdAt,
        })
        .from(workspacePins)
        .innerJoin(users, eq(workspacePins.userId, users.id))
        .where(eq(users.uid, uid))
        .orderBy(desc(workspacePins.createdAt)),
    );
  } catch (error) {
    console.error('Database query failed (listWorkspacePins):', error);
    throw new Error('Failed to load pinned Workspace items.', { cause: error });
  }
}

export async function createWorkspacePin(userId: number, input: CreatePinInput) {
  if (!isPostgresConfigured()) {
    const existing = memoryPins.find(
      (pin) => pin.userId === userId && pin.service === input.service && pin.externalId === input.externalId,
    );
    if (existing) {
      return existing;
    }
    const created: MemoryPinRecord = {
      id: nextMemoryPinId++,
      userId,
      service: input.service,
      externalId: input.externalId,
      title: input.title,
      subtitle: input.subtitle ?? null,
      url: input.url ?? null,
      metadata: input.metadata ?? null,
      createdAt: new Date(),
    };
    memoryPins.push(created);
    appendMemoryActivity(userId, input.service, 'pin', input.title);
    return created;
  }

  try {
    return await withDbRetry(() =>
      db.transaction(async (tx) => {
        const existing = await tx
          .select()
          .from(workspacePins)
          .where(
            and(
              eq(workspacePins.userId, userId),
              eq(workspacePins.service, input.service),
              eq(workspacePins.externalId, input.externalId),
            ),
          );
        if (existing[0]) {
          return existing[0];
        }
        const inserted = await tx
          .insert(workspacePins)
          .values({
            userId,
            service: input.service,
            externalId: input.externalId,
            title: input.title,
            subtitle: input.subtitle ?? null,
            url: input.url ?? null,
            metadata: input.metadata ?? null,
          })
          .returning();
        await tx.insert(workspaceActivity).values({
          userId,
          service: input.service,
          action: 'pin',
          targetLabel: input.title,
        });
        return inserted[0];
      }),
    );
  } catch (error) {
    console.error('Database write failed (createWorkspacePin):', error);
    throw new Error('Failed to save Workspace pin.', { cause: error });
  }
}

export async function deleteWorkspacePin(userId: number, pinId: number) {
  if (!isPostgresConfigured()) {
    const index = memoryPins.findIndex((pin) => pin.id === pinId && pin.userId === userId);
    if (index === -1) return null;
    const [removed] = memoryPins.splice(index, 1);
    if (removed) {
      appendMemoryActivity(userId, removed.service, 'unpin', removed.title);
      return removed;
    }
    return null;
  }

  try {
    return await withDbRetry(() =>
      db.transaction(async (tx) => {
        const deleted = await tx
          .delete(workspacePins)
          .where(and(eq(workspacePins.id, pinId), eq(workspacePins.userId, userId)))
          .returning();
        const record = deleted[0] ?? null;
        if (record) {
          await tx.insert(workspaceActivity).values({
            userId,
            service: record.service,
            action: 'unpin',
            targetLabel: record.title,
          });
        }
        return record;
      }),
    );
  } catch (error) {
    console.error('Database delete failed (deleteWorkspacePin):', error);
    throw new Error('Failed to remove Workspace pin.', { cause: error });
  }
}

export async function listWorkspaceNotes(uid: string) {
  if (!isPostgresConfigured()) {
    const user = getMemoryUserByUid(uid);
    if (!user) return [];
    return memoryNotes
      .filter((note) => note.userId === user.id)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0);
      })
      .map(({ id, title, content, tag, pinned, createdAt, updatedAt }) => ({
        id,
        title,
        content,
        tag,
        pinned,
        createdAt,
        updatedAt,
      }));
  }

  try {
    return await withDbRetry(() =>
      db
        .select({
          id: workspaceNotes.id,
          title: workspaceNotes.title,
          content: workspaceNotes.content,
          tag: workspaceNotes.tag,
          pinned: workspaceNotes.pinned,
          createdAt: workspaceNotes.createdAt,
          updatedAt: workspaceNotes.updatedAt,
        })
        .from(workspaceNotes)
        .innerJoin(users, eq(workspaceNotes.userId, users.id))
        .where(eq(users.uid, uid))
        .orderBy(desc(workspaceNotes.pinned), desc(workspaceNotes.updatedAt)),
    );
  } catch (error) {
    console.error('Database query failed (listWorkspaceNotes):', error);
    throw new Error('Failed to load Workspace notes.', { cause: error });
  }
}

export async function createWorkspaceNote(userId: number, input: CreateNoteInput) {
  if (!isPostgresConfigured()) {
    const now = new Date();
    const created: MemoryNoteRecord = {
      id: nextMemoryNoteId++,
      userId,
      title: input.title,
      content: input.content,
      tag: input.tag ?? 'general',
      pinned: Boolean(input.pinned),
      createdAt: now,
      updatedAt: now,
    };
    memoryNotes.push(created);
    appendMemoryActivity(userId, 'notes', 'create_note', input.title);
    return created;
  }

  try {
    return await withDbRetry(() =>
      db.transaction(async (tx) => {
        const inserted = await tx
          .insert(workspaceNotes)
          .values({
            userId,
            title: input.title,
            content: input.content,
            tag: input.tag ?? 'general',
            pinned: Boolean(input.pinned),
          })
          .returning();
        await tx.insert(workspaceActivity).values({
          userId,
          service: 'notes',
          action: 'create_note',
          targetLabel: input.title,
        });
        return inserted[0];
      }),
    );
  } catch (error) {
    console.error('Database write failed (createWorkspaceNote):', error);
    throw new Error('Failed to save Workspace note.', { cause: error });
  }
}

export async function updateWorkspaceNote(
  userId: number,
  noteId: number,
  input: UpdateNoteInput,
) {
  if (!isPostgresConfigured()) {
    const note = memoryNotes.find((item) => item.id === noteId && item.userId === userId);
    if (!note) return null;
    if (input.title !== undefined) note.title = input.title;
    if (input.content !== undefined) note.content = input.content;
    if (input.tag !== undefined) note.tag = input.tag;
    if (input.pinned !== undefined) note.pinned = input.pinned;
    note.updatedAt = new Date();
    appendMemoryActivity(userId, 'notes', 'update_note', note.title);
    return note;
  }

  try {
    const patch: {
      title?: string;
      content?: string;
      tag?: string;
      pinned?: boolean;
      updatedAt: Date;
    } = { updatedAt: new Date() };
    if (input.title !== undefined) patch.title = input.title;
    if (input.content !== undefined) patch.content = input.content;
    if (input.tag !== undefined) patch.tag = input.tag;
    if (input.pinned !== undefined) patch.pinned = input.pinned;

    return await withDbRetry(() =>
      db.transaction(async (tx) => {
        const updated = await tx
          .update(workspaceNotes)
          .set(patch)
          .where(and(eq(workspaceNotes.id, noteId), eq(workspaceNotes.userId, userId)))
          .returning();
        const record = updated[0] ?? null;
        if (record) {
          await tx.insert(workspaceActivity).values({
            userId,
            service: 'notes',
            action: 'update_note',
            targetLabel: record.title,
          });
        }
        return record;
      }),
    );
  } catch (error) {
    console.error('Database update failed (updateWorkspaceNote):', error);
    throw new Error('Failed to update Workspace note.', { cause: error });
  }
}

export async function deleteWorkspaceNote(userId: number, noteId: number) {
  if (!isPostgresConfigured()) {
    const index = memoryNotes.findIndex((item) => item.id === noteId && item.userId === userId);
    if (index === -1) return null;
    const [removed] = memoryNotes.splice(index, 1);
    if (removed) {
      appendMemoryActivity(userId, 'notes', 'delete_note', removed.title);
      return removed;
    }
    return null;
  }

  try {
    return await withDbRetry(() =>
      db.transaction(async (tx) => {
        const deleted = await tx
          .delete(workspaceNotes)
          .where(and(eq(workspaceNotes.id, noteId), eq(workspaceNotes.userId, userId)))
          .returning();
        const record = deleted[0] ?? null;
        if (record) {
          await tx.insert(workspaceActivity).values({
            userId,
            service: 'notes',
            action: 'delete_note',
            targetLabel: record.title,
          });
        }
        return record;
      }),
    );
  } catch (error) {
    console.error('Database delete failed (deleteWorkspaceNote):', error);
    throw new Error('Failed to delete Workspace note.', { cause: error });
  }
}

export async function listWorkspaceActivity(uid: string) {
  if (!isPostgresConfigured()) {
    const user = getMemoryUserByUid(uid);
    if (!user) return [];
    return memoryActivity
      .filter((entry) => entry.userId === user.id)
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))
      .slice(0, 50)
      .map(({ id, service, action, targetLabel, createdAt }) => ({
        id,
        service,
        action,
        targetLabel,
        createdAt,
      }));
  }

  try {
    return await db
      .select({
        id: workspaceActivity.id,
        service: workspaceActivity.service,
        action: workspaceActivity.action,
        targetLabel: workspaceActivity.targetLabel,
        createdAt: workspaceActivity.createdAt,
      })
      .from(workspaceActivity)
      .innerJoin(users, eq(workspaceActivity.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(workspaceActivity.createdAt))
      .limit(50);
  } catch (error) {
    console.error('Database query failed (listWorkspaceActivity):', error);
    throw new Error('Failed to load Workspace activity.', { cause: error });
  }
}

export async function recordWorkspaceActivity(
  userId: number,
  service: string,
  action: string,
  targetLabel: string,
) {
  if (!isPostgresConfigured()) {
    return appendMemoryActivity(userId, service, action, targetLabel);
  }

  try {
    const inserted = await db
      .insert(workspaceActivity)
      .values({
        userId,
        service,
        action,
        targetLabel,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database write failed (recordWorkspaceActivity):', error);
    throw new Error('Failed to record Workspace activity.', { cause: error });
  }
}
