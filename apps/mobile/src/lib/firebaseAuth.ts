import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';

// Public Firebase client configuration (safe for client apps; never put private keys here).
// Matches root /firebase-applet-config.json so Expo Go and web share the exact same Firebase project.
export const MOBILE_FIREBASE_CONFIG = {
  projectId: 'proud-rig-ndrm3',
  appId: '1:251578079414:web:5f78c1a713ba106568ee17',
  apiKey: 'AIzaSyCwwaXgcqsCWCbPFiOsoMsVrjxshNdpDyE',
  authDomain: 'proud-rig-ndrm3.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-rtabykarmenp-eef68cda-e6fd-4a22-9c14-28bc0a7545f1',
  storageBucket: 'proud-rig-ndrm3.firebasestorage.app',
  messagingSenderId: '251578079414',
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
