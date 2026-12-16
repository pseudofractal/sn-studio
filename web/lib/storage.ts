/**
 * The website's versioned browser storage. Everything it keeps stays in this browser: the settings
 * envelope uses a schema version in localStorage, and IndexedDB records carry their own schema
 * version so a later release can migrate them without discarding unknown newer records.
 */
import type { RecentPage } from '../../src/lib/desktop/types';

export const WEB_DB_NAME = 'sn-studio-web';
export const WEB_DB_VERSION = 1;

export const RECENT_SCHEMA_VERSION = 1;
export const FILE_SCHEMA_VERSION = 1;
export const FONT_SCHEMA_VERSION = 1;
export const SETTINGS_SCHEMA_VERSION = 1;

export const SETTINGS_STORAGE_KEY = 'sn-studio.web.settings';

export const RECENTS_STORE = 'recents';
export const FILES_STORE = 'files';
export const FONTS_STORE = 'fonts';

export interface StoredRecent {
  version: typeof RECENT_SCHEMA_VERSION;
  id: string;
  origin: { kind: 'file'; path: string };
  title: string;
  pageCount: number;
  openedAt: number;
  lastPage?: RecentPage;
  cover: Uint8Array<ArrayBuffer> | null;
}

export interface StoredFile {
  version: typeof FILE_SCHEMA_VERSION;
  path: string;
  fileName: string;
  bytes: Uint8Array<ArrayBuffer>;
}

export interface StoredFont {
  version: typeof FONT_SCHEMA_VERSION;
  fileName: string;
  bytes: Uint8Array<ArrayBuffer>;
  addedAt: number;
}

export interface WebSettings {
  remembersRecent: boolean;
}

function asObject(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function bytesOf(value: unknown): Uint8Array<ArrayBuffer> | null {
  if (value instanceof Uint8Array) return new Uint8Array(value);
  if (value instanceof ArrayBuffer) return new Uint8Array(value.slice(0));
  return null;
}

function optionalPage(value: unknown): RecentPage | undefined {
  const record = asObject(value);
  if (!record || typeof record.uuid !== 'string' || typeof record.number !== 'number') {
    return undefined;
  }
  return { uuid: record.uuid, number: record.number };
}

/** Read a stored recent record; newer schema versions are left untouched rather than discarded. */
export function migrateRecentRecord(raw: unknown): StoredRecent | null {
  const record = asObject(raw);
  if (!record) return null;
  const version = typeof record.version === 'number' ? record.version : 0;
  if (version > RECENT_SCHEMA_VERSION) return null;
  const origin = asObject(record.origin);
  if (
    typeof record.id !== 'string' ||
    !origin ||
    origin.kind !== 'file' ||
    typeof origin.path !== 'string' ||
    typeof record.title !== 'string' ||
    typeof record.pageCount !== 'number' ||
    typeof record.openedAt !== 'number'
  ) {
    return null;
  }
  return {
    version: RECENT_SCHEMA_VERSION,
    id: record.id,
    origin: { kind: 'file', path: origin.path },
    title: record.title,
    pageCount: record.pageCount,
    openedAt: record.openedAt,
    ...(optionalPage(record.lastPage) ? { lastPage: optionalPage(record.lastPage) } : {}),
    cover: bytesOf(record.cover),
  };
}

export function migrateFileRecord(raw: unknown): StoredFile | null {
  const record = asObject(raw);
  if (!record) return null;
  const version = typeof record.version === 'number' ? record.version : 0;
  if (version > FILE_SCHEMA_VERSION) return null;
  const bytes = bytesOf(record.bytes);
  if (typeof record.path !== 'string' || typeof record.fileName !== 'string' || !bytes) {
    return null;
  }
  return {
    version: FILE_SCHEMA_VERSION,
    path: record.path,
    fileName: record.fileName,
    bytes,
  };
}

export function migrateFontRecord(raw: unknown): StoredFont | null {
  const record = asObject(raw);
  if (!record) return null;
  const version = typeof record.version === 'number' ? record.version : 0;
  if (version > FONT_SCHEMA_VERSION) return null;
  const bytes = bytesOf(record.bytes);
  if (typeof record.fileName !== 'string' || typeof record.addedAt !== 'number' || !bytes) {
    return null;
  }
  return {
    version: FONT_SCHEMA_VERSION,
    fileName: record.fileName,
    bytes,
    addedAt: record.addedAt,
  };
}

/** Accept the current envelope and the earlier flat settings objects. */
export function normaliseWebSettings(raw: unknown): WebSettings {
  const record = asObject(raw);
  if (!record) return { remembersRecent: true };
  const data = asObject(record.data) ?? record;
  if (typeof data.remembersRecent === 'boolean') {
    return { remembersRecent: data.remembersRecent };
  }
  if (typeof data.remember === 'boolean') {
    return { remembersRecent: data.remember };
  }
  return { remembersRecent: true };
}

export function readWebSettings(storage: Storage = localStorage): WebSettings {
  try {
    return normaliseWebSettings(JSON.parse(storage.getItem(SETTINGS_STORAGE_KEY) ?? 'null'));
  } catch {
    return { remembersRecent: true };
  }
}

export function writeWebSettings(settings: WebSettings, storage: Storage = localStorage): void {
  try {
    storage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ version: SETTINGS_SCHEMA_VERSION, data: settings }),
    );
  } catch {
    // Only the remembered setting is lost.
  }
}

let databasePromise: Promise<IDBDatabase> | null = null;

/** Open the browser database, creating the first schema on a fresh browser. */
export function openWebDatabase(): Promise<IDBDatabase> {
  databasePromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(WEB_DB_NAME, WEB_DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(RECENTS_STORE)) {
        database.createObjectStore(RECENTS_STORE, { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains(FILES_STORE)) {
        database.createObjectStore(FILES_STORE, { keyPath: 'path' });
      }
      if (!database.objectStoreNames.contains(FONTS_STORE)) {
        database.createObjectStore(FONTS_STORE, { keyPath: 'fileName' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Browser storage could not be opened'));
    request.onblocked = () => reject(new Error('Browser storage is open in another tab'));
  });
  return databasePromise;
}

type StoreName = typeof RECENTS_STORE | typeof FILES_STORE | typeof FONTS_STORE;

/** Run requests in one transaction and wait until it has committed. */
export async function transact<T>(
  stores: StoreName[],
  mode: IDBTransactionMode,
  work: (transaction: IDBTransaction) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const database = await openWebDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(stores, mode);
    const request = work(transaction);
    transaction.oncomplete = () => resolve(request ? request.result : undefined);
    transaction.onerror = () => reject(transaction.error ?? new Error('Browser storage failed'));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error('Browser storage was aborted'));
  });
}

export async function allRecords<T>(
  store: StoreName,
  migrate: (raw: unknown) => T | null,
): Promise<T[]> {
  const rows = await transact<unknown[]>([store], 'readonly', (transaction) =>
    transaction.objectStore(store).getAll(),
  );
  return (rows ?? []).flatMap((row) => {
    const migrated = migrate(row);
    return migrated ? [migrated] : [];
  });
}

export async function getRecord<T>(
  store: StoreName,
  key: string,
  migrate: (raw: unknown) => T | null,
): Promise<T | null> {
  const row = await transact<unknown>([store], 'readonly', (transaction) =>
    transaction.objectStore(store).get(key),
  );
  return migrate(row);
}

export async function putRecord(store: StoreName, value: unknown): Promise<void> {
  await transact([store], 'readwrite', (transaction) => {
    transaction.objectStore(store).put(value);
  });
}

export async function deleteRecord(store: StoreName, key: string): Promise<void> {
  await transact([store], 'readwrite', (transaction) => {
    transaction.objectStore(store).delete(key);
  });
}

export async function clearStores(stores: StoreName[]): Promise<void> {
  await transact(stores, 'readwrite', (transaction) => {
    for (const store of stores) transaction.objectStore(store).clear();
  });
}

export async function deleteRecords(store: StoreName, keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  await transact([store], 'readwrite', (transaction) => {
    for (const key of keys) transaction.objectStore(store).delete(key);
  });
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (!navigator.storage?.estimate) return null;
  try {
    const estimate = await navigator.storage.estimate();
    return { usage: estimate.usage ?? 0, quota: estimate.quota ?? 0 };
  } catch {
    return null;
  }
}
