import { db, isPostgresConfigured } from './index.ts';
import { users } from './schema.ts';

export interface DbUserRecord {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
  createdAt: Date | null;
  updatedAt: Date | null;
}

const memoryUsersByUid = new Map<string, DbUserRecord>();
let nextMemoryUserId = 1;

export function getMemoryUserByUid(uid: string): DbUserRecord | undefined {
  return memoryUsersByUid.get(uid);
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
  photoUrl?: string | null,
): Promise<DbUserRecord> {
  if (!isPostgresConfigured()) {
    const now = new Date();
    const existing = memoryUsersByUid.get(uid);
    if (existing) {
      const updated: DbUserRecord = {
        ...existing,
        email,
        displayName: displayName ?? null,
        photoUrl: photoUrl ?? null,
        updatedAt: now,
      };
      memoryUsersByUid.set(uid, updated);
      return updated;
    }
    const created: DbUserRecord = {
      id: nextMemoryUserId++,
      uid,
      email,
      displayName: displayName ?? null,
      photoUrl: photoUrl ?? null,
      createdAt: now,
      updatedAt: now,
    };
    memoryUsersByUid.set(uid, created);
    return created;
  }

  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
        photoUrl: photoUrl ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName ?? null,
          photoUrl: photoUrl ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();

    const user = result[0];
    if (!user) {
      throw new Error('User upsert returned no record.');
    }
    return user;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}
