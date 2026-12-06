import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from './firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId ?? null,
          email: provider.email ?? null,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export type SavedInsightKind =
  | 'decision'
  | 'document'
  | 'research'
  | 'search'
  | 'maps'
  | 'embedding'
  | 'chat'
  | 'translation';

export interface SavedAiInsightRecord {
  id: string;
  ownerId: string;
  kind: SavedInsightKind;
  title: string;
  summary: string;
  model: string;
  pinned: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

const MAX_TITLE_LEN = 160;
const MAX_SUMMARY_LEN = 4000;
const MAX_MODEL_LEN = 64;
const MAX_NAME_LEN = 120;
const MAX_EMAIL_LEN = 200;

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96);
  return cleaned || `id_${Date.now().toString(36)}`;
}

export async function ensureFirestoreUserProfile(preferredModel = 'gemini-4-hydrogen'): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    const safeName = (user.displayName || user.email?.split('@')[0] || 'Operator').slice(0, MAX_NAME_LEN);
    const safeEmail = (user.email || `${user.uid}@example.com`).slice(0, MAX_EMAIL_LEN);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: safeName,
        email: safeEmail,
        preferredModel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: safeName,
        preferredModel,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveInsightToFirestore(input: {
  kind: SavedInsightKind;
  title: string;
  summary: string;
  model: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with Google first to save to Firestore.');
  }
  await ensureFirestoreUserProfile();
  const insightId = sanitizeId(`ins_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `users/${user.uid}/insights/${insightId}`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'insights', insightId), {
      ownerId: user.uid,
      kind: input.kind,
      title: input.title.trim().slice(0, MAX_TITLE_LEN) || 'Saved AI Insight',
      summary: input.summary.trim().slice(0, MAX_SUMMARY_LEN) || 'No summary content.',
      model: input.model.trim().slice(0, MAX_MODEL_LEN) || 'gemini-4-hydrogen',
      pinned: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return insightId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleInsightPinFirestore(insightId: string, pinned: boolean): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const path = `users/${user.uid}/insights/${insightId}`;
  try {
    await updateDoc(doc(db, 'users', user.uid, 'insights', insightId), {
      pinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInsightFromFirestore(insightId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const path = `users/${user.uid}/insights/${insightId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'insights', insightId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listUserInsightsOnce(): Promise<SavedAiInsightRecord[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const path = `users/${user.uid}/insights`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'insights'),
      where('ownerId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SavedAiInsightRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeUserInsights(
  uid: string,
  onData: (rows: SavedAiInsightRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `users/${uid}/insights`;
  const q = query(
    collection(db, 'users', uid, 'insights'),
    where('ownerId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(25),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SavedAiInsightRecord, 'id'>),
      }));
      onData(rows);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}
