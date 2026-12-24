import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const DEFAULT_FIREBASE_PROJECT_ID = 'rta-by-karm-69';

function resolveFirebaseProjectId(): string {
  const envProjectId = process.env.FIREBASE_PROJECT_ID?.trim() || process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (envProjectId) return envProjectId;

  const configPath = resolve(process.cwd(), 'firebase-applet-config.json');
  if (existsSync(configPath)) {
    try {
      const parsed = JSON.parse(readFileSync(configPath, 'utf8')) as { projectId?: string };
      const fileProjectId = parsed.projectId?.trim();
      if (fileProjectId && fileProjectId !== 'proud-rig-ndrm3') return fileProjectId;
    } catch {
      /* fall through */
    }
  }
  return DEFAULT_FIREBASE_PROJECT_ID;
}

const projectId = resolveFirebaseProjectId();

if (!getApps().length) {
  initializeApp({ projectId });
}

export const adminAuth = getAuth();
export const resolvedFirebaseProjectId = projectId;
