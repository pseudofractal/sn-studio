/** Hands the page `window.snDesktop` (see `src/lib/desktop/api.ts`); nothing else crosses over. */
import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron';
import type {
  DesktopApi,
  LocalFile,
  NotebookSyncProgress,
  SyncFolderChange,
} from '../src/lib/desktop/types';

const api: DesktopApi = {
  settings: () => ipcRenderer.invoke('settings:get'),
  chooseFolder: (folder) => ipcRenderer.invoke('settings:chooseFolder', folder),
  resetFolder: (folder) => ipcRenderer.invoke('settings:resetFolder', folder),
  setRemembersRecent: (remembers) => ipcRenderer.invoke('settings:setRemembersRecent', remembers),
  showFolder: (path) => ipcRenderer.invoke('settings:showFolder', path),
  logEvent: (entry) => ipcRenderer.send('diagnostics:log', entry),
  setActiveNotebook: (path) => ipcRenderer.send('diagnostics:activeNotebook', path),
  reportProblem: () => ipcRenderer.invoke('diagnostics:report'),
  setUiScale: (scale) => ipcRenderer.invoke('window:setUiScale', scale),

  chooseSyncFolder: () => ipcRenderer.invoke('sync:choose'),
  useFoundSyncFolder: (folder) => ipcRenderer.invoke('sync:useFound', folder),
  driveSetupStatus: () => ipcRenderer.invoke('setup:status'),
  findStarNoteFolders: () => ipcRenderer.invoke('setup:findStarNoteFolders'),
  addCopyTimer: () => ipcRenderer.invoke('setup:addCopyTimer'),
  openGuideLink: (link) => ipcRenderer.invoke('setup:openGuideLink', link),
  restoreSyncFolder: () => ipcRenderer.invoke('sync:restore'),
  listSyncFolder: () => ipcRenderer.invoke('sync:list'),
  readNotebook: (notebookId) => ipcRenderer.invoke('sync:readNotebook', notebookId),
  readNotebookFiles: (notebookId, paths) => ipcRenderer.invoke('sync:readFiles', notebookId, paths),
  readCovers: (names) => ipcRenderer.invoke('sync:readCovers', names),
  backupRecords: (notebookId) => ipcRenderer.invoke('sync:backupRecords', notebookId),
  libraryRecords: () => ipcRenderer.invoke('sync:libraryRecords'),
  forcedSyncAvailability: () => ipcRenderer.invoke('sync:forcedSyncAvailability'),
  syncNotebook: (notebookId) => ipcRenderer.invoke('sync:syncNotebook', notebookId),
  nextTimerCopy: () => ipcRenderer.invoke('sync:nextTimerCopy'),

  chooseArchiveSource: () => ipcRenderer.invoke('archive:chooseSource'),
  chooseArchiveTarget: () => ipcRenderer.invoke('archive:chooseTarget'),
  readArchiveNote: (id) => ipcRenderer.invoke('archive:readNote', id),
  writeArchivePdf: (relativePath, bytes) =>
    ipcRenderer.invoke('archive:writePdf', relativePath, bytes),
  showArchiveTarget: () => ipcRenderer.invoke('archive:showTarget'),
  onSyncFolderChange(listener) {
    const forward = (_event: IpcRendererEvent, change: SyncFolderChange) => listener(change);
    ipcRenderer.on('sync:changed', forward);
    return () => ipcRenderer.removeListener('sync:changed', forward);
  },

  chooseNotes: () => ipcRenderer.invoke('files:chooseNotes'),
  onNotebookSyncProgress(listener) {
    const forward = (_event: IpcRendererEvent, progress: NotebookSyncProgress) =>
      listener(progress);
    ipcRenderer.on('sync:notebookProgress', forward);
    return () => ipcRenderer.removeListener('sync:notebookProgress', forward);
  },
  async droppedNote(file) {
    const path = webUtils.getPathForFile(file);
    return path ? ipcRenderer.invoke('files:note', path) : null;
  },
  noteFile: (path) => ipcRenderer.invoke('files:note', path),
  saveAs: (suggestedName, kind, bytes) =>
    ipcRenderer.invoke('files:saveAs', suggestedName, kind, bytes),

  openWithSystem: (fileName, bytes) => ipcRenderer.invoke('files:openWithSystem', fileName, bytes),

  recentNotebooks: () => ipcRenderer.invoke('recent:list'),
  rememberNotebook: (notebook, cover) => ipcRenderer.invoke('recent:remember', notebook, cover),
  forgetNotebook: (id) => ipcRenderer.invoke('recent:forget', id),
  forgetAllNotebooks: () => ipcRenderer.invoke('recent:forgetAll'),

  userFonts: () => ipcRenderer.invoke('fonts:list'),
  addUserFont: (fileName, bytes) => ipcRenderer.invoke('fonts:add', fileName, bytes),
  removeUserFont: (fileName) => ipcRenderer.invoke('fonts:remove', fileName),

  readJournal: (notebookKey) => ipcRenderer.invoke('journal:read', notebookKey),
  appendJournal: (notebookKey, entryId, json) =>
    ipcRenderer.invoke('journal:append', notebookKey, entryId, json),
  saveNoteCopy: (title, bytes) => ipcRenderer.invoke('journal:saveNote', title, bytes),
  onOpenRequest(listener) {
    ipcRenderer.on('files:openRequested', (_event: IpcRendererEvent, files: LocalFile[]) =>
      listener(files),
    );
    void ipcRenderer.invoke('files:openRequestsReady').then((files: LocalFile[]) => {
      if (files.length) listener(files);
    });
  },
  onBeforeClose(flush) {
    ipcRenderer.on('app:beforeClose', () => {
      void flush().finally(() => ipcRenderer.send('app:flushed'));
    });
  },
};

contextBridge.exposeInMainWorld('snDesktop', api);
