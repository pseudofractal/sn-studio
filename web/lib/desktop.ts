/**
 * The website's browser implementation of the desktop API. It opens local `.note` files with a
 * file input or drop, keeps the recent shelf and saved notebooks in versioned IndexedDB, and
 * downloads exports instead of writing through a native save dialog. Sync, editing journals,
 * archive export and folders are desktop-only and throw if something reaches them.
 */
import type {
  AppSettings,
  DesktopApi,
  LocalFile,
  RecentNotebook,
} from '../../src/lib/desktop/types';
import {
  FILES_STORE,
  FONTS_STORE,
  RECENTS_STORE,
  clearStores,
  deleteRecord,
  deleteRecords,
  allRecords,
  getRecord,
  migrateFileRecord,
  migrateFontRecord,
  migrateRecentRecord,
  putRecord,
  readWebSettings,
  transact,
  writeWebSettings,
  type StoredFile,
  type StoredFont,
  type StoredRecent,
} from './storage';

const MAX_RECENT = 12;
const QUERY_PARAM = 'sn-web';

const pendingFiles = new Map<string, { fileName: string; bytes: Uint8Array<ArrayBuffer> }>();
const coverUrls = new Map<string, string>();
const forgottenIds = new Map<string, string>();
let suppressRemembering = false;

function desktopOnly(feature: string): never {
  throw new Error(`${feature} is only available in the desktop app.`);
}

function newPath(): string {
  const id =
    typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random()}`;
  return `${QUERY_PARAM}:${id}`;
}

function copyBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return new Uint8Array(bytes);
}

function objectUrlForBytes(bytes: Uint8Array<ArrayBuffer>): string {
  return URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
}

function addLocalFile(name: string, bytes: Uint8Array<ArrayBuffer>): LocalFile {
  const path = newPath();
  pendingFiles.set(path, { fileName: name, bytes });
  const url = URL.createObjectURL(new Blob([bytes]));
  return { path, name, url };
}

function coverUrlFor(record: StoredRecent): string | null {
  if (!record.cover) return null;
  const existing = coverUrls.get(record.id);
  if (existing) return existing;
  const url = URL.createObjectURL(new Blob([record.cover as BlobPart], { type: 'image/png' }));
  coverUrls.set(record.id, url);
  return url;
}

function dropCoverUrl(id: string): void {
  const url = coverUrls.get(id);
  if (url) URL.revokeObjectURL(url);
  coverUrls.delete(id);
}

function asRecent(record: StoredRecent, isMissing: boolean): RecentNotebook {
  const coverUrl = coverUrlFor(record);
  return {
    id: record.id,
    origin: record.origin,
    title: record.title,
    pageCount: record.pageCount,
    openedAt: record.openedAt,
    ...(record.lastPage ? { lastPage: record.lastPage } : {}),
    coverUrl,
    isMissing,
  };
}

async function storedFilePaths(): Promise<Set<string>> {
  const keys = await transact<IDBValidKey[]>(
    [FILES_STORE],
    'readonly',
    (transaction) => transaction.objectStore(FILES_STORE).getAllKeys() as IDBRequest<IDBValidKey[]>,
  );
  return new Set((keys ?? []).map(String));
}

async function recentList(): Promise<RecentNotebook[]> {
  const [records, paths] = await Promise.all([
    allRecords(RECENTS_STORE, migrateRecentRecord),
    storedFilePaths(),
  ]);
  return records
    .sort((first, second) => second.openedAt - first.openedAt)
    .map((record) => asRecent(record, !paths.has(record.origin.path)));
}

async function trimRecents(): Promise<void> {
  const records = (await allRecords(RECENTS_STORE, migrateRecentRecord)).sort(
    (first, second) => second.openedAt - first.openedAt,
  );
  const dropped = records.slice(MAX_RECENT);
  if (dropped.length === 0) return;
  await deleteRecords(
    RECENTS_STORE,
    dropped.map((record) => record.id),
  );
  await deleteRecords(
    FILES_STORE,
    dropped.map((record) => record.origin.path),
  );
  for (const record of dropped) dropCoverUrl(record.id);
}

async function fileRecord(path: string): Promise<StoredFile | null> {
  return getRecord(FILES_STORE, path, migrateFileRecord);
}

async function currentSettings(): Promise<AppSettings> {
  const web = readWebSettings();
  return {
    syncFolder: null,
    starNoteFolder: null,
    saveFolder: '',
    isSaveFolderDefault: true,
    isSaveFolderInsideStarNote: false,
    exportFolder: '',
    isExportFolderDefault: true,
    remembersRecent: web.remembersRecent,
  };
}

async function chooseBrowserFiles(): Promise<File[]> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.note,application/zip,application/octet-stream';
    input.multiple = true;
    input.style.display = 'none';
    document.body.append(input);
    let settled = false;
    const finish = (files: File[]) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(files);
    };
    input.addEventListener('change', () => finish([...(input.files ?? [])]));
    input.addEventListener('cancel', () => finish([]));
    try {
      input.click();
    } catch (error) {
      input.remove();
      reject(error);
    }
  });
}

async function forgetAll(): Promise<void> {
  suppressRemembering = true;
  const records = await allRecords(RECENTS_STORE, migrateRecentRecord);
  for (const record of records) {
    forgottenIds.set(record.id, record.origin.path);
    dropCoverUrl(record.id);
  }
  try {
    await clearStores([RECENTS_STORE, FILES_STORE]);
  } finally {
    pendingFiles.clear();
  }
}

function mimeForExtension(extension: string): string {
  switch (extension.toLowerCase()) {
    case 'pdf':
      return 'application/pdf';
    case 'png':
      return 'image/png';
    case 'svg':
      return 'image/svg+xml';
    case 'json':
      return 'application/json';
    case 'zip':
      return 'application/zip';
    case 'webm':
      return 'video/webm';
    default:
      return 'application/octet-stream';
  }
}

/** The desktop API as a browser can provide it. */
export function createWebDesktop(): DesktopApi {
  return {
    async settings() {
      return currentSettings();
    },
    async chooseFolder() {
      return currentSettings();
    },
    async resetFolder() {
      return currentSettings();
    },
    async setRemembersRecent(remembers) {
      writeWebSettings({ remembersRecent: remembers });
      if (!remembers) await forgetAll();
      else suppressRemembering = false;
      return currentSettings();
    },
    async showFolder() {
      // No local folders in the browser.
    },
    logEvent() {
      // The browser viewer keeps no desktop diagnostic log.
    },
    setActiveNotebook() {
      // Only the desktop app creates notebook reports.
    },
    async reportProblem() {
      desktopOnly('Problem reports');
    },
    async setUiScale(scale) {
      document.documentElement.style.zoom = String(scale);
    },

    async chooseSyncFolder() {
      return desktopOnly('StarNote sync');
    },
    async useFoundSyncFolder() {
      return desktopOnly('StarNote sync');
    },
    async driveSetupStatus() {
      return desktopOnly('StarNote sync setup');
    },
    async findStarNoteFolders() {
      return desktopOnly('StarNote sync setup');
    },
    async addCopyTimer() {
      return desktopOnly('StarNote sync setup');
    },
    async openGuideLink() {
      desktopOnly('The sync setup guide');
    },
    async restoreSyncFolder() {
      return null;
    },
    async listSyncFolder() {
      return null;
    },
    async readNotebook() {
      return desktopOnly('StarNote sync');
    },
    async readNotebookFiles() {
      return desktopOnly('StarNote sync');
    },
    async readCovers() {
      return desktopOnly('StarNote sync');
    },
    async backupRecords() {
      return desktopOnly('StarNote sync');
    },
    async libraryRecords() {
      return {};
    },
    async forcedSyncAvailability() {
      return { isAvailable: false, reason: 'Sync is only available in the desktop app.' };
    },
    async syncNotebook() {
      return desktopOnly('StarNote sync');
    },
    async nextTimerCopy() {
      return null;
    },
    onNotebookSyncProgress() {
      return () => undefined;
    },

    async chooseArchiveSource() {
      return desktopOnly('Exporting a StarNote folder');
    },
    async readArchiveNote() {
      return desktopOnly('Exporting a StarNote folder');
    },
    async chooseArchiveTarget() {
      return desktopOnly('Exporting a StarNote folder');
    },
    async writeArchivePdf() {
      return desktopOnly('Exporting a StarNote folder');
    },
    async showArchiveTarget() {
      desktopOnly('Exporting a StarNote folder');
    },
    onSyncFolderChange() {
      return () => undefined;
    },

    async chooseNotes() {
      const files = await chooseBrowserFiles();
      suppressRemembering = false;
      forgottenIds.clear();
      const notes: LocalFile[] = [];
      for (const file of files) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        notes.push(addLocalFile(file.name, bytes));
      }
      return notes;
    },
    async droppedNote(file) {
      if (!/\.note$/i.test(file.name)) return null;
      suppressRemembering = false;
      forgottenIds.clear();
      const bytes = new Uint8Array(await file.arrayBuffer());
      return addLocalFile(file.name, bytes);
    },
    async noteFile(path) {
      const record = await fileRecord(path);
      if (!record) return null;
      suppressRemembering = false;
      forgottenIds.forEach((storedPath, id) => {
        if (storedPath === path) forgottenIds.delete(id);
      });
      return {
        path,
        name: record.fileName,
        url: objectUrlForBytes(record.bytes),
      };
    },
    async saveAs(suggestedName, kind, bytes) {
      const blob = new Blob([copyBytes(bytes)], { type: mimeForExtension(kind.extension) });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = suggestedName;
      link.style.display = 'none';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      return suggestedName;
    },
    async openWithSystem(fileName, bytes) {
      const blob = new Blob([copyBytes(bytes)], {
        type: mimeForExtension(fileName.split('.').pop() ?? ''),
      });
      const url = URL.createObjectURL(blob);
      // window.open with noopener returns null even when the tab opens; a link click does not.
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.style.display = 'none';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 120_000);
    },

    recentNotebooks: recentList,
    async rememberNotebook(notebook, cover) {
      if (notebook.origin.kind !== 'file') return recentList();
      const settings = readWebSettings();
      if (!settings.remembersRecent || suppressRemembering || forgottenIds.has(notebook.id)) {
        return recentList();
      }
      const previous = await getRecord(RECENTS_STORE, notebook.id, migrateRecentRecord);
      const nextCover = cover ? copyBytes(cover) : (previous?.cover ?? null);
      const record: StoredRecent = {
        version: 1,
        id: notebook.id,
        origin: { kind: 'file', path: notebook.origin.path },
        title: notebook.title,
        pageCount: notebook.pageCount,
        openedAt: notebook.openedAt,
        ...(notebook.lastPage ? { lastPage: notebook.lastPage } : {}),
        cover: nextCover,
      };
      if (cover) dropCoverUrl(notebook.id);
      await putRecord(RECENTS_STORE, record);
      const pending = pendingFiles.get(notebook.origin.path);
      if (pending) {
        const file: StoredFile = {
          version: 1,
          path: notebook.origin.path,
          fileName: pending.fileName,
          bytes: copyBytes(pending.bytes),
        };
        await putRecord(FILES_STORE, file);
        pendingFiles.delete(notebook.origin.path);
      }
      if (previous && previous.origin.path !== notebook.origin.path) {
        await deleteRecord(FILES_STORE, previous.origin.path);
      }
      await trimRecents();
      return recentList();
    },
    async forgetNotebook(id) {
      const record = await getRecord(RECENTS_STORE, id, migrateRecentRecord);
      if (record) {
        forgottenIds.set(id, record.origin.path);
        await deleteRecord(RECENTS_STORE, id);
        await deleteRecord(FILES_STORE, record.origin.path);
        dropCoverUrl(id);
      }
      return recentList();
    },
    async forgetAllNotebooks() {
      await forgetAll();
      return [];
    },

    async userFonts() {
      const fonts = await allRecords(FONTS_STORE, migrateFontRecord);
      return fonts.map((font) => ({
        fileName: font.fileName,
        bytes: font.bytes,
        addedAt: font.addedAt,
      }));
    },
    async addUserFont(fileName, bytes) {
      const record: StoredFont = {
        version: 1,
        fileName,
        bytes: copyBytes(bytes),
        addedAt: Date.now(),
      };
      await putRecord(FONTS_STORE, record);
    },
    async removeUserFont(fileName) {
      await deleteRecord(FONTS_STORE, fileName);
    },

    async readJournal() {
      return [];
    },
    async appendJournal() {
      // The browser viewer is read-only: there are no edits to journal.
    },
    async saveNoteCopy() {
      return desktopOnly('Saving a .note copy');
    },
    onOpenRequest() {
      // Files reach the page through the file input and drag/drop.
    },
    onBeforeClose() {
      // Nothing to flush in the read-only viewer.
    },
  };
}

export function installWebDesktop(): void {
  window.snDesktop = createWebDesktop();
}
