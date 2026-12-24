import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function resolveFirebaseProjectId(): string {
  const envProjectId = process.env.FIREBASE_PROJECT_ID?.trim() || process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (envProjectId) return envProjectId;

  const configPath = resolve(process.cwd(), 'firebase-applet-config.json');
  if (existsSync(configPath)) {
    try {
      const parsed = JSON.parse(readFileSync(configPath, 'utf8')) as { projectId?: string };
      if (parsed.projectId?.trim()) return parsed.projectId.trim();
    } catch {
      /* fall through */
    }
  }
  return '';
}

const projectId = resolveFirebaseProjectId();

if (!getApps().length) {
  initializeApp(projectId ? { projectId } : {});
}

export const adminAuth = getAuth();
export const resolvedFirebaseProjectId = projectId;
