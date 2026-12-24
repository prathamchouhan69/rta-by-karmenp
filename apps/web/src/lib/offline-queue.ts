/**
 * IndexedDB Offline Queue & Document Cache for Zoho Books writes & reads.
 * Strictly zero local money math: queued items hold raw inputs only ("Waiting for Zoho").
 */

export type QueueItemStatus = 'waiting' | 'sending' | 'error_4xx' | 'retrying_5xx';

export interface OfflineQueueItem {
  id: string;
  entity: string;
  label: string;
  method: 'POST' | 'PUT' | 'DELETE';
  path: string;
  idempotencyKey: string;
  headers?: Record<string, string>;
  payload: Record<string, unknown>;
  createdAt: number;
  attempts: number;
  nextRetryAt: number;
  status: QueueItemStatus;
  lastError?: string;
  lastHint?: string;
}

export interface CachedZohoCollection {
  entity: string;
  asOf: string;
  records: Array<Record<string, unknown>>;
}

export interface OfflineStorageAdapter {
  listQueue(): Promise<OfflineQueueItem[]>;
  putQueue(item: OfflineQueueItem): Promise<void>;
  deleteQueue(id: string): Promise<void>;
  getCache(entity: string): Promise<CachedZohoCollection | null>;
  putCache(entry: CachedZohoCollection): Promise<void>;
}

const DB_NAME = 'rta_zoho_offline_v1';
const DB_VERSION = 1;
const STORE_QUEUE = 'queue';
const STORE_CACHE = 'cache';
const MAX_RETRY_ATTEMPTS = 8;

export function createMemoryOfflineStorage(): OfflineStorageAdapter {
  const queue = new Map<string, OfflineQueueItem>();
  const cache = new Map<string, CachedZohoCollection>();
  return {
    async listQueue() {
      return Array.from(queue.values()).sort((a, b) => a.createdAt - b.createdAt);
    },
    async putQueue(item) {
      queue.set(item.id, { ...item });
    },
    async deleteQueue(id) {
      queue.delete(id);
    },
    async getCache(entity) {
      const hit = cache.get(entity);
      return hit ? { ...hit, records: [...hit.records] } : null;
    },
    async putCache(entry) {
      cache.set(entry.entity, { ...entry, records: [...entry.records] });
    },
  };
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_CACHE)) {
        db.createObjectStore(STORE_CACHE, { keyPath: 'entity' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

function createIndexedDbStorage(): OfflineStorageAdapter {
  return {
    async listQueue() {
      const db = await openIdb();
      return new Promise<OfflineQueueItem[]>((resolve, reject) => {
        const tx = db.transaction(STORE_QUEUE, 'readonly');
        const req = tx.objectStore(STORE_QUEUE).getAll();
        req.onsuccess = () => {
          const rows = (req.result as OfflineQueueItem[]) ?? [];
          resolve(rows.sort((a, b) => a.createdAt - b.createdAt));
        };
        req.onerror = () => reject(req.error);
      });
    },
    async putQueue(item) {
      const db = await openIdb();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_QUEUE, 'readwrite');
        tx.objectStore(STORE_QUEUE).put(item);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    },
    async deleteQueue(id) {
      const db = await openIdb();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_QUEUE, 'readwrite');
        tx.objectStore(STORE_QUEUE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    },
    async getCache(entity) {
      const db = await openIdb();
      return new Promise<CachedZohoCollection | null>((resolve, reject) => {
        const tx = db.transaction(STORE_CACHE, 'readonly');
        const req = tx.objectStore(STORE_CACHE).get(entity);
        req.onsuccess = () => resolve((req.result as CachedZohoCollection | undefined) ?? null);
        req.onerror = () => reject(req.error);
      });
    },
    async putCache(entry) {
      const db = await openIdb();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_CACHE, 'readwrite');
        tx.objectStore(STORE_CACHE).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    },
  };
}

const fallbackMem = createMemoryOfflineStorage();

export function getDefaultOfflineStorage(): OfflineStorageAdapter {
  if (typeof indexedDB !== 'undefined') {
    return createIndexedDbStorage();
  }
  return fallbackMem;
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `rta-${crypto.randomUUID()}`;
  }
  return `rta-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function computeBackoffMs(attempts: number): number {
  const exp = Math.min(8, Math.max(1, attempts));
  return Math.min(120_000, 1000 * 2 ** (exp - 1));
}

function broadcastQueueCount(count: number) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem('rta_offline_queue_count_v1', String(count));
    window.dispatchEvent(new CustomEvent('rta-offline-queue-changed', { detail: { count } }));
  } catch {
    // ignore
  }
}

const ZOHO_PATH_GUARD = /(\/zoho|\/invoices|\/bills|\/contacts|\/customers|\/vendors|\/estimates|\/purchaseorders|\/bankaccounts|\/payments)/i;

export async function enqueueInternalDraft(
  input: {
    entity: 'internal_task' | 'internal_note';
    label: string;
    method?: 'POST' | 'PUT';
    path: string;
    payload: Record<string, unknown>;
    headers?: Record<string, string>;
    idempotencyKey?: string;
  },
  storage: OfflineStorageAdapter = getDefaultOfflineStorage(),
  nowMs = Date.now(),
): Promise<OfflineQueueItem> {
  if (ZOHO_PATH_GUARD.test(input.path)) {
    throw new Error('Zoho writes cannot be queued offline. Reconnect and confirm live before submitting to Zoho Books.');
  }
  const item: OfflineQueueItem = {
    id: generateIdempotencyKey(),
    entity: input.entity,
    label: input.label,
    method: input.method ?? 'POST',
    path: input.path,
    idempotencyKey: input.idempotencyKey ?? generateIdempotencyKey(),
    ...(input.headers ? { headers: input.headers } : {}),
    payload: input.payload,
    createdAt: nowMs,
    attempts: 0,
    nextRetryAt: nowMs,
    status: 'waiting',
  };
  await storage.putQueue(item);
  const all = await storage.listQueue();
  broadcastQueueCount(all.length);
  return item;
}

export async function enqueueZohoWrite(
  input: {
    entity: string;
    label: string;
    method: 'POST' | 'PUT' | 'DELETE';
    path: string;
    payload: Record<string, unknown>;
    headers?: Record<string, string>;
    idempotencyKey?: string;
  },
  _storage: OfflineStorageAdapter = getDefaultOfflineStorage(),
  _nowMs = Date.now(),
): Promise<OfflineQueueItem> {
  throw new Error(
    `Offline Zoho writes are disabled for safety (${input.entity}: ${input.method} ${input.path}). Connect to the internet and submit with fresh authorization and explicit confirmation.`,
  );
}

export async function listOfflineQueue(
  storage: OfflineStorageAdapter = getDefaultOfflineStorage(),
): Promise<OfflineQueueItem[]> {
  const all = await storage.listQueue();
  broadcastQueueCount(all.length);
  return all;
}

export async function removeOfflineQueueItem(
  id: string,
  storage: OfflineStorageAdapter = getDefaultOfflineStorage(),
): Promise<void> {
  await storage.deleteQueue(id);
  const all = await storage.listQueue();
  broadcastQueueCount(all.length);
}

export interface QueueSendResponse {
  ok: boolean;
  status: number;
  errorMessage?: string;
  errorHint?: string;
}

export type QueueSender = (item: OfflineQueueItem) => Promise<QueueSendResponse>;

export interface FlushResult {
  sent: number;
  failed4xx: number;
  retrying5xx: number;
  remaining: number;
}

/**
 * Flushes queued Zoho writes strictly in FIFO order:
 * - 2xx removes item from queue
 * - 4xx keeps item in queue with Zoho's exact error message (no blind retry)
 * - 5xx / network error schedules growing backoff retries up to 8 attempts
 */
export async function flushOfflineQueue(
  sender: QueueSender,
  storage: OfflineStorageAdapter = getDefaultOfflineStorage(),
  nowMs = Date.now(),
): Promise<FlushResult> {
  const items = await storage.listQueue();
  let sent = 0;
  let failed4xx = 0;
  let retrying5xx = 0;

  for (const item of items) {
    if (item.status === 'error_4xx') continue;
    if (item.attempts >= MAX_RETRY_ATTEMPTS) continue;
    if (item.nextRetryAt > nowMs) continue;

    await storage.putQueue({ ...item, status: 'sending' });

    let response: QueueSendResponse;
    try {
      response = await sender(item);
    } catch (err) {
      response = {
        ok: false,
        status: 503,
        errorMessage: err instanceof Error ? err.message : 'Network unavailable',
        errorHint: 'Will retry automatically when connectivity returns.',
      };
    }

    if (response.ok && response.status >= 200 && response.status < 300) {
      await storage.deleteQueue(item.id);
      sent += 1;
      continue;
    }

    if (response.status >= 400 && response.status < 500) {
      const isConflict = response.status === 409;
      await storage.putQueue({
        ...item,
        status: 'error_4xx',
        attempts: item.attempts + 1,
        lastError:
          response.errorMessage ||
          (isConflict
            ? 'Server version changed (409 Conflict).'
            : `Request rejected (${response.status})`),
        lastHint:
          response.errorHint ||
          (isConflict
            ? 'Server version changed — review and reconcile your draft before resending.'
            : 'Edit and resubmit this draft or discard it.'),
      });
      failed4xx += 1;
      continue;
    }

    // 5xx or transient failure: retry with growing backoff up to 8 attempts
    const nextAttempts = item.attempts + 1;
    const delayMs = computeBackoffMs(nextAttempts);
    await storage.putQueue({
      ...item,
      status: 'retrying_5xx',
      attempts: nextAttempts,
      nextRetryAt: nowMs + delayMs,
      lastError: response.errorMessage || `Temporary Zoho/proxy error (${response.status})`,
      lastHint:
        nextAttempts >= MAX_RETRY_ATTEMPTS
          ? 'Reached 8 retry attempts. Tap Retry manually when Zoho is healthy.'
          : `Retrying automatically (attempt ${nextAttempts} of ${MAX_RETRY_ATTEMPTS}).`,
    });
    retrying5xx += 1;
    // Preserve FIFO ordering when a transient failure occurs
    break;
  }

  const remainingList = await storage.listQueue();
  broadcastQueueCount(remainingList.length);
  return {
    sent,
    failed4xx,
    retrying5xx,
    remaining: remainingList.length,
  };
}

const SENSITIVE_FINANCIAL_ENTITIES = /(invoice|bill|bank|payment|report|balance|ledger|tax|gst)/i;

export async function cacheZohoDocuments(
  entity: string,
  records: Array<Record<string, unknown>>,
  asOf = new Date().toISOString(),
  storage: OfflineStorageAdapter = getDefaultOfflineStorage(),
): Promise<void> {
  if (SENSITIVE_FINANCIAL_ENTITIES.test(entity)) {
    throw new Error(
      `Caching sensitive financial data ("${entity}") in offline storage is disabled for security.`,
    );
  }
  await storage.putCache({ entity, asOf, records });
}

export async function readCachedZohoDocuments(
  entity: string,
  storage: OfflineStorageAdapter = getDefaultOfflineStorage(),
): Promise<CachedZohoCollection | null> {
  if (SENSITIVE_FINANCIAL_ENTITIES.test(entity)) {
    return null;
  }
  return storage.getCache(entity);
}
