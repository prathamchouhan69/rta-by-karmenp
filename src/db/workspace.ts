import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users, workspaceActivity, workspaceNotes, workspacePins } from './schema.ts';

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
