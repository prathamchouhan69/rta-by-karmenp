import { getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import bundledFirebaseConfig from '../../../../firebase-applet-config.json';
import { WORKSPACE_SCOPES } from './workspace-helpers';

const DEFAULT_FIREBASE_PROJECT_ID = 'rta-by-karm-69';
const DEFAULT_FIRESTORE_DATABASE_ID = 'default';

const env = (import.meta.env ?? {}) as Record<string, string | undefined>;
const bundledProjectId = bundledFirebaseConfig.projectId?.trim();
const firebaseConfig = {
  projectId:
    env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    (bundledProjectId && bundledProjectId !== 'proud-rig-ndrm3' ? bundledProjectId : DEFAULT_FIREBASE_PROJECT_ID),
  appId: env.VITE_FIREBASE_APP_ID?.trim() || bundledFirebaseConfig.appId || '',
  apiKey: env.VITE_FIREBASE_API_KEY?.trim() || bundledFirebaseConfig.apiKey || '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || bundledFirebaseConfig.authDomain || '',
  firestoreDatabaseId:
    env.VITE_FIREBASE_FIRESTORE_DATABASE_ID?.trim() ||
    bundledFirebaseConfig.firestoreDatabaseId?.trim() ||
    DEFAULT_FIRESTORE_DATABASE_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || bundledFirebaseConfig.storageBucket || '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || bundledFirebaseConfig.messagingSenderId || '',
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID?.trim() || bundledFirebaseConfig.measurementId || '',
  oAuthClientId: env.VITE_FIREBASE_OAUTH_CLIENT_ID?.trim() || bundledFirebaseConfig.oAuthClientId || '',
};

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

const workspaceProvider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  workspaceProvider.addScope(scope);
}
workspaceProvider.setCustomParameters({
  include_granted_scopes: 'true',
  prompt: 'select_account',
});

const basicGoogleProvider = new GoogleAuthProvider();
basicGoogleProvider.setCustomParameters({
  prompt: 'select_account',
});

let isSigningIn = false;
let cachedAccessToken: string | null = null;

const POPUP_BLOCKED_CODE = 'auth/popup-blocked';

function isPopupBlocked(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === POPUP_BLOCKED_CODE);
}

// Restore OAuth access tokens after a popup-blocked sign-in falls back to redirect.
async function resolveRedirectResult(): Promise<void> {
  try {
    const result = await getRedirectResult(auth);
    if (!result) return;
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) cachedAccessToken = credential.accessToken;
    emitGoogleAuthChange();
  } catch {
    /* Auth state is still restored by onAuthStateChanged. */
  }
}
void resolveRedirectResult();

export const OAUTH_CLIENT_ID = firebaseConfig.oAuthClientId;
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

let firestoreProbeStarted = false;
let firestoreAvailable: boolean | null = null;

export function isFirestoreMissingOrDeniedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code ?? '') : '';
  const msg = error instanceof Error ? error.message : String(error);
  return (
    code === 'not-found' ||
    code === 'permission-denied' ||
    code === 'unavailable' ||
    /database\s+['"]?\(?default\)?['"]?\s+not\s+found|does not exist|the client is offline/i.test(msg)
  );
}

export function getFirestoreAvailability(): boolean | null {
  return firestoreAvailable;
}

// Validate Firestore connection only after a user signs in so the anonymous login
// screen never emits noisy database-not-found warnings before database creation.
async function testConnectionOnce(): Promise<void> {
  if (firestoreProbeStarted) return;
  firestoreProbeStarted = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    firestoreAvailable = true;
  } catch (error) {
    if (isFirestoreMissingOrDeniedError(error)) {
      firestoreAvailable = false;
      return;
    }
    firestoreAvailable = false;
  }
}

if (typeof window !== 'undefined') {
  const unsubscribeProbe = onAuthStateChanged(auth, (user) => {
    if (!user) return;
    unsubscribeProbe();
    void testConnectionOnce();
  });
}

function emitGoogleAuthChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('karm:google-auth'));
  }
}

export function waitForFirebaseAuth(): Promise<User | null> {
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  return new Promise((resolve) => {
    let settled = false;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (settled) return;
      settled = true;
      unsubscribe();
      resolve(user);
    });
    setTimeout(() => {
      if (settled) return;
      settled = true;
      unsubscribe();
      resolve(auth.currentUser);
    }, 1500);
  });
}

export function initGoogleAuth(
  onAuthSuccess?: (user: User, accessToken: string) => void,
  onAuthFailure?: (user: User | null) => void,
) {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
      return;
    }
    if (!user) {
      cachedAccessToken = null;
    }
    if (!isSigningIn) {
      onAuthFailure?.(user);
    }
  });
}

export async function googleSignIn(): Promise<{ user: User; accessToken: string }> {
  try {
    isSigningIn = true;
    let result;
    try {
      result = await signInWithPopup(auth, workspaceProvider);
    } catch (err) {
      if (isPopupBlocked(err)) {
        await signInWithRedirect(auth, workspaceProvider);
        // Wait for the browser to navigate to Google; the redirect result is
        // restored by resolveRedirectResult() on the return trip.
        return await new Promise<{ user: User; accessToken: string }>(() => {});
      }
      throw err;
    }
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google sign-in did not return an OAuth access token.');
    }
    cachedAccessToken = credential.accessToken;
    emitGoogleAuthChange();
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function googleSignInBasic(): Promise<User> {
  try {
    isSigningIn = true;
    let result;
    try {
      result = await signInWithPopup(auth, basicGoogleProvider);
    } catch (err) {
      if (isPopupBlocked(err)) {
        await signInWithRedirect(auth, basicGoogleProvider);
        return await new Promise<User>(() => {});
      }
      throw err;
    }
    emitGoogleAuthChange();
    return result.user;
  } finally {
    isSigningIn = false;
  }
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearAccessToken(): void {
  cachedAccessToken = null;
  emitGoogleAuthChange();
}

export async function getFirebaseIdToken(): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken();
}

export function getFirebaseUser(): User | null {
  return auth.currentUser;
}

export async function googleSignOut(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
  emitGoogleAuthChange();
}
