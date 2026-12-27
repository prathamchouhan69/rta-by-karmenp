import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithCredential,
  GoogleAuthProvider,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';

// Public Firebase client configuration (safe for client apps; never put private keys here).
// Matches root /firebase-applet-config.json so Expo Go and web share the exact same Firebase project.
export const MOBILE_FIREBASE_CONFIG = {
  projectId: 'rta-by-karm-69',
  appId: '1:57988316448:web:2ac26f22b0cda560d56b45',
  apiKey: 'AIzaSyCeuK__ytO_-kX2uSsPDjxqjp6Y44VcbDU',
  authDomain: 'rta-by-karm-69.firebaseapp.com',
  firestoreDatabaseId: '(default)',
  storageBucket: 'rta-by-karm-69.firebasestorage.app',
  messagingSenderId: '57988316448',
} as const;

let cachedAuth: Auth | null = null;

export function getMobileFirebaseAuth(): Auth {
  if (cachedAuth) return cachedAuth;
  const app = getApps().length ? getApp() : initializeApp(MOBILE_FIREBASE_CONFIG);
  cachedAuth = getAuth(app);
  return cachedAuth;
}

export function subscribeAuthState(listener: (user: User | null) => void): () => void {
  const auth = getMobileFirebaseAuth();
  return onAuthStateChanged(auth, listener);
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const auth = getMobileFirebaseAuth();
  const credential = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  return credential.user;
}

export async function signInWithGoogleIdToken(idToken: string, accessToken?: string): Promise<User> {
  const auth = getMobileFirebaseAuth();
  const credential = GoogleAuthProvider.credential(idToken, accessToken);
  const result = await signInWithCredential(auth, credential);
  return result.user;
}

export async function signUpWithEmail(email: string, password: string): Promise<User> {
  const auth = getMobileFirebaseAuth();
  const credential = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  try {
    await sendEmailVerification(credential.user);
  } catch {
    /* non-fatal if rate-limited */
  }
  return credential.user;
}

export async function resendVerificationEmail(): Promise<void> {
  const auth = getMobileFirebaseAuth();
  if (!auth.currentUser) throw new Error('Not signed in.');
  await sendEmailVerification(auth.currentUser);
}

export async function signOutUser(): Promise<void> {
  const auth = getMobileFirebaseAuth();
  await signOut(auth);
}

/**
 * Retrieves a valid, automatically refreshed Firebase ID token.
 * Firebase caches and silently refreshes short-lived tokens; pass forceRefresh=true after a 401.
 */
export async function getFreshIdToken(forceRefresh = false): Promise<string | null> {
  const auth = getMobileFirebaseAuth();
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

/**
 * Fetch wrapper that attaches `Authorization: Bearer <token>` on every API/sync request
 * and transparently retries once with a force-refreshed Firebase ID token on HTTP 401.
 */
export async function authorizedFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = await getFreshIdToken(false);
  const headers = new Headers(init.headers ?? {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(input, { ...init, headers });

  if (response.status === 401 && getMobileFirebaseAuth().currentUser) {
    const refreshed = await getFreshIdToken(true);
    if (refreshed) {
      headers.set('Authorization', `Bearer ${refreshed}`);
      return fetch(input, { ...init, headers });
    }
  }

  return response;
}
