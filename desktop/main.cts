/**
 * The desktop app: the page in a window, and the files it works with.
 *
 * The page is served from the built app (`dist/`) over a private `app://` scheme, so it has a
 * proper origin for its workers and storage. Large files are streamed from the same scheme rather
 * than sent over IPC. Every request to the network is refused: notes never leave the machine. Set
 * SN_STUDIO_DEV_URL to load the Vite dev server instead.
 */
import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, session, shell } from 'electron';
import { createReadStream, type FSWatcher } from 'node:fs';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import type {
  AppSettings,
  ChoosableFolder,
  DriveSetupStatus,
  SaveKind,
  SyncLibraryListing,
} from '../src/lib/desktop/types';
import { backupRecords, newestBackups } from './backups.cjs';
import {
  driveRoots,
  findStarNoteFolders,
  GUIDE_LINKS,
  isDriveInstalled,
  isGuideLink,
  setupPlatform,
} from './driveSetup.cjs';
import { addCopyTimer, findRclone, linuxSetupStatus } from './linuxSetup.cjs';
import { forcedSyncAvailability, NotebookCopies, nextTimerCopy } from './rcloneSync.cjs';
import { appendJournal, readJournal, saveNoteCopy } from './journal.cjs';
import { APP_NAME, APP_SLUG } from './brand.cjs';
import {
  handleDiagnostics,
  installCrashHandlers,
  logStartup,
  setupDiagnostics,
} from './diagnostics.cjs';
import { isInside, pathBelow } from './paths.cjs';
import { archiveBackups, archiveNoteFile, writeArchivePdf } from './pdfArchive.cjs';
import {
  addUserFont,
  coverPath,
  existingLocalFile,
  forgetAllNotebooks,
  forgetNotebook,
  localFile,
  readablePath,
  recentNotebooks,
  rememberNotebook,
  removeUserFont,
  userFonts,
  writeWhole,
} from './library.cjs';
import {
  appSettings,
  FOLDER_SETTINGS,
  isChoosableFolder,
  readStoredSettings,
  updateStoredSettings,
} from './settings.cjs';
import {
  findDocumentFolder,
  isNotebookId,
  listNotebooks,
  notebookFile,
  readCovers,
  readNotebook,
  readNotebookFiles,
  starNoteFolderOf,
  watchDocumentFolder,
} from './syncFolder.cjs';

const APP_SCHEME = 'app';
const APP_HOST = 'studio';
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
const DIST_FOLDER = join(__dirname, '..', 'dist');
const DEV_URL = process.env.SN_STUDIO_DEV_URL;
const DEV_ORIGIN = DEV_URL ? new URL(DEV_URL).origin : null;
/** Matches the app's dark background, so the window does not flash white while it loads. */
const WINDOW_BACKGROUND = '#1e1e2e';
/** A page that does not answer the close request within this long is closed anyway. */
const CLOSE_FLUSH_TIMEOUT_MS = 5_000;
/** Wide bounds for the renderer's interface-size setting; it offers steps from 80% to 200%. */
const MIN_UI_SCALE = 0.5;
const MAX_UI_SCALE = 2.5;
const NOTE_FILE = /\.note$/i;

// One folder on every platform and whether packaged or not; a --user-data-dir given on the
// command line (as the end-to-end checks do) still wins.
if (!app.commandLine.hasSwitch('user-data-dir')) {
  app.setPath('userData', join(app.getPath('appData'), APP_SLUG));
}
setupDiagnostics(join(app.getPath('userData'), 'logs'));
installCrashHandlers();

/**
 * `.note` files the system asked to open (from the file manager, or a second launch), held until
 * the page is ready for them.
 */
const openRequests: { pending: string[]; window: BrowserWindow | null; isPageReady: boolean } = {
  pending: [],
  window: null,
  isPageReady: false,
};

/** The `.note` paths among command-line arguments, as a file manager passes them. */
function notePathsIn(argv: string[], workingDirectory: string): string[] {
  return argv
    .filter((argument) => !argument.startsWith('-') && NOTE_FILE.test(argument))
    .map((argument) => resolve(workingDirectory, argument));
}

function requestOpen(paths: string[]): void {
  if (!paths.length) return;
  const window = openRequests.window;
  if (!window || !openRequests.isPageReady) {
    openRequests.pending.push(...paths);
    return;
  }
  if (window.isMinimized()) window.restore();
  window.focus();
  void Promise.all(paths.map((path) => existingLocalFile(path, APP_ORIGIN))).then((files) => {
    const found = files.filter((file) => file !== null);
    if (found.length && !window.isDestroyed())
      window.webContents.send('files:openRequested', found);
  });
}

// A second launch (opening a file while the app runs) hands its files to this one and quits.
const isFirstInstance = app.requestSingleInstanceLock();
if (!isFirstInstance) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv, workingDirectory) => {
    const window = openRequests.window;
    if (window?.isMinimized()) window.restore();
    window?.focus();
    requestOpen(notePathsIn(argv, workingDirectory));
  });
  requestOpen(notePathsIn(process.argv.slice(1), process.cwd()));
}

// macOS passes files to open as events, possibly before the app is ready.
app.on('open-file', (event, path) => {
  event.preventDefault();
  requestOpen([path]);
});

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    // corsEnabled lets the dev server's page fetch streamed files from this scheme.
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      codeCache: true,
      corsEnabled: true,
    },
  },
]);

/** The sync folder being followed, and the watcher that reports its changes. */
const sync: { chosen?: string; documentFolder?: string; watcher?: FSWatcher } = {};

async function currentSettings(): Promise<AppSettings> {
  const starNoteFolder = sync.documentFolder ? starNoteFolderOf(sync.documentFolder) : null;
  return appSettings(await readStoredSettings(), starNoteFolder);
}

function streamUrl(notebookId: string, path: string): string {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  return `${APP_ORIGIN}/sync/${notebookId}/${encodedPath}`;
}

const corsHeaders: Record<string, string> = DEV_ORIGIN
  ? { 'Access-Control-Allow-Origin': DEV_ORIGIN }
  : {};

function notFound(): Response {
  return new Response('Not found', { status: 404, headers: corsHeaders });
}

/** Stream a file from disk; 404 when it is missing. */
async function streamFile(path: string | null, contentType?: string): Promise<Response> {
  if (!path) return notFound();
  try {
    const { size } = await stat(path);
    const body = Readable.toWeb(createReadStream(path)) as ReadableStream<Uint8Array>;
    const headers: Record<string, string> = { ...corsHeaders, 'Content-Length': String(size) };
    if (contentType) headers['Content-Type'] = contentType;
    return new Response(body, { headers });
  } catch {
    return notFound();
  }
}

function syncFilePath(rest: string): string | null {
  const [notebookId = '', ...parts] = rest.split('/');
  const path = parts.map(decodeURIComponent).join('/');
  return sync.documentFolder ? notebookFile(sync.documentFolder, notebookId, path) : null;
}

function distFilePath(pathname: string): string | null {
  const target = resolve(DIST_FOLDER, `.${decodeURIComponent(pathname)}`);
  const below = pathBelow(DIST_FOLDER, target);
  if (below === null) return null;
  return below === '' ? join(DIST_FOLDER, 'index.html') : target;
}

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
};

function contentType(path: string): string | undefined {
  const dot = path.lastIndexOf('.');
  return dot >= 0 ? CONTENT_TYPES[path.slice(dot).toLowerCase()] : undefined;
}

/** Read a built app asset directly from `dist/` without Node/Web stream bridging overhead. */
async function serveDistFile(path: string | null, pathname: string): Promise<Response> {
  if (!path) return notFound();
  try {
    const bytes = await readFile(path);
    const headers: Record<string, string> = {
      ...corsHeaders,
      'Content-Length': String(bytes.byteLength),
    };
    const type = contentType(path);
    if (type) headers['Content-Type'] = type;
    if (pathname.startsWith('/assets/')) {
      headers['Cache-Control'] = 'public, max-age=31536000, immutable';
    }
    return new Response(bytes, { headers });
  } catch {
    return notFound();
  }
}

/**
 * `app://studio/`: the built app, plus files streamed from disk: `/sync/<notebookId>/<path>`
 * from the sync folder, `/local/<token>` for `.note` files the user chose, and `/cover/<name>`
 * for the recent shelf's covers.
 */
function serveApp(): void {
  protocol.handle(APP_SCHEME, (request) => {
    const { host, pathname } = new URL(request.url);
    if (host !== APP_HOST) return notFound();
    const [, route = '', ...rest] = pathname.split('/');
    if (route === 'sync') return streamFile(syncFilePath(rest.join('/')));
    if (route === 'local') return streamFile(readablePath(rest.join('/')));
    if (route === 'cover') return streamFile(coverPath(rest.join('/')), 'image/png');
    return serveDistFile(distFilePath(pathname), pathname);
  });
}

/** Refuse every request that would leave the machine. */
function blockNetwork(): void {
  // The browser process fetches hunspell dictionaries from Google's CDN outside webRequest, so
  // the spellchecker is turned off before anything asks for a language.
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setSpellCheckerLanguages([]);
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    const url = new URL(details.url);
    const isLocal = ['app:', 'blob:', 'data:', 'devtools:'].includes(url.protocol);
    const isDevServer = DEV_ORIGIN !== null && url.origin === DEV_ORIGIN;
    callback({ cancel: !(isLocal || isDevServer) });
  });
}

/** Folders holding backups: the StarNote folder, and the save folder for this app's copies. */
async function backupFolders(): Promise<string[]> {
  const settings = await currentSettings();
  return [settings.starNoteFolder, settings.saveFolder].filter((folder) => folder !== null);
}

/** The followed folder's notebooks, titled from their newest backups. */
async function listFollowed(): Promise<SyncLibraryListing> {
  const [listing, backups] = await Promise.all([
    listNotebooks(sync.chosen!, requireDocumentFolder(), streamUrl),
    backupFolders().then(newestBackups),
  ]);
  for (const notebook of listing.notebooks) {
    notebook.backupTitle = backups.get(notebook.id)?.title ?? null;
  }
  return listing;
}

async function followSyncFolder(window: BrowserWindow, chosen: string) {
  const documentFolder = await findDocumentFolder(chosen);
  sync.watcher?.close();
  Object.assign(sync, { chosen, documentFolder });
  sync.watcher = watchDocumentFolder(documentFolder, (change) => {
    if (!window.isDestroyed()) window.webContents.send('sync:changed', change);
  });
  return listFollowed();
}

/** Follow `chosen` and remember it for the next launch. */
async function useSyncFolder(window: BrowserWindow, chosen: string): Promise<SyncLibraryListing> {
  const listing = await followSyncFolder(window, chosen);
  await updateStoredSettings({ syncFolder: listing.folder });
  return listing;
}

/** The StarNote folders the setup guide found last; only these can be followed without a dialog. */
let foundStarNoteFolders: string[] = [];

function handleSetup(): void {
  const platform = setupPlatform(process.platform);
  const setupStatus = async (): Promise<DriveSetupStatus> => ({
    platform,
    isDriveInstalled: await isDriveInstalled(platform, process.env),
    linux: platform === 'linux' ? await linuxSetupStatus(process.env, homedir()) : null,
    guideLinks: GUIDE_LINKS,
  });
  ipcMain.handle('setup:status', setupStatus);
  ipcMain.handle('setup:addCopyTimer', async () => {
    if (platform !== 'linux') throw new Error('The copy timer is for Linux only.');
    await addCopyTimer(process.env, homedir());
    return setupStatus();
  });
  ipcMain.handle('setup:findStarNoteFolders', async () => {
    const roots = await driveRoots(platform, homedir(), process.env);
    foundStarNoteFolders = await findStarNoteFolders(roots);
    return foundStarNoteFolders;
  });
  ipcMain.handle('setup:openGuideLink', async (_event, link: unknown) => {
    if (!isGuideLink(link)) throw new Error(`not a page of the setup guide: ${String(link)}`);
    await shell.openExternal(GUIDE_LINKS[link]);
  });
}

function requireDocumentFolder(): string {
  if (!sync.documentFolder) throw new Error('No sync folder is open.');
  return sync.documentFolder;
}

async function saveFolder(): Promise<string> {
  return (await currentSettings()).saveFolder;
}

const FOLDER_DIALOG_TITLES: Record<ChoosableFolder, string> = {
  save: `Choose where ${APP_NAME} saves your edits`,
  export: 'Choose where exports and PDFs go',
};

function requireChoosableFolder(folder: unknown): ChoosableFolder {
  if (isChoosableFolder(folder)) return folder;
  throw new Error(`not a folder of these settings: ${String(folder)}`);
}

function handleSettings(window: BrowserWindow): void {
  ipcMain.handle('settings:get', () => currentSettings());
  ipcMain.handle('settings:chooseFolder', async (_event, folder: unknown) => {
    const kind = requireChoosableFolder(folder);
    const settings = await currentSettings();
    const result = await dialog.showOpenDialog(window, {
      title: FOLDER_DIALOG_TITLES[kind],
      defaultPath: kind === 'save' ? settings.saveFolder : settings.exportFolder,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    await updateStoredSettings({ [FOLDER_SETTINGS[kind]]: result.filePaths[0] });
    return currentSettings();
  });
  ipcMain.handle('settings:resetFolder', async (_event, folder: unknown) => {
    const kind = requireChoosableFolder(folder);
    await updateStoredSettings({ [FOLDER_SETTINGS[kind]]: undefined });
    return currentSettings();
  });
  ipcMain.handle('settings:setRemembersRecent', async (_event, remembers: boolean) => {
    await updateStoredSettings({ remembersRecent: remembers });
    if (!remembers) await forgetAllNotebooks();
    return currentSettings();
  });
  ipcMain.handle('settings:showFolder', async (_event, path: string) => {
    const settings = await currentSettings();
    const known = [
      settings.saveFolder,
      settings.exportFolder,
      settings.starNoteFolder,
      settings.syncFolder,
    ];
    if (!known.includes(path)) throw new Error(`not a folder of these settings: ${path}`);
    await mkdir(path, { recursive: true });
    const problem = await shell.openPath(path);
    if (problem) throw new Error(problem);
  });
}

/** Zoom the sender's window to the interface size chosen in Settings or with Ctrl+Shift+=. */
function handleWindow(): void {
  ipcMain.handle('window:setUiScale', (event, scale: unknown) => {
    if (typeof scale !== 'number' || !Number.isFinite(scale)) {
      throw new Error(`invalid interface scale: ${String(scale)}`);
    }
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) return;
    const factor = Math.min(MAX_UI_SCALE, Math.max(MIN_UI_SCALE, scale));
    window.webContents.setZoomFactor(factor);
  });
}

function handleSync(window: BrowserWindow): void {
  ipcMain.handle('sync:choose', async () => {
    const result = await dialog.showOpenDialog(window, {
      title: 'Choose your StarNote sync folder',
      properties: ['openDirectory'],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    return useSyncFolder(window, result.filePaths[0]);
  });
  ipcMain.handle('sync:useFound', (_event, folder: unknown) => {
    if (typeof folder !== 'string' || !foundStarNoteFolders.includes(folder)) {
      throw new Error(`not a StarNote folder found on this computer: ${String(folder)}`);
    }
    return useSyncFolder(window, folder);
  });
  ipcMain.handle('sync:restore', async () => {
    if (sync.chosen && sync.documentFolder) return listFollowed();
    const { syncFolder } = await readStoredSettings();
    if (!syncFolder) return null;
    try {
      return await followSyncFolder(window, syncFolder);
    } catch (error) {
      throw new Error(
        `The sync folder chosen before (${syncFolder}) could not be opened: ${(error as Error).message}. Choose it again on the start page.`,
        { cause: error },
      );
    }
  });
  ipcMain.handle('sync:list', () => (sync.chosen && sync.documentFolder ? listFollowed() : null));
  ipcMain.handle('sync:readNotebook', (_event, notebookId: string) =>
    readNotebook(requireDocumentFolder(), notebookId, streamUrl),
  );
  ipcMain.handle('sync:readFiles', (_event, notebookId: string, paths: string[]) =>
    readNotebookFiles(requireDocumentFolder(), notebookId, paths, streamUrl),
  );
  ipcMain.handle('sync:readCovers', (_event, names: string[]) =>
    readCovers(requireDocumentFolder(), names),
  );
  ipcMain.handle('sync:backupRecords', async (_event, notebookId: string) => {
    const backup = (await newestBackups(await backupFolders())).get(notebookId);
    return backup ? backupRecords(backup) : null;
  });
  ipcMain.handle('sync:libraryRecords', async () => {
    const backups = [...(await newestBackups(await backupFolders())).values()];
    const found = await Promise.all(
      backups.map(async (backup) => {
        try {
          return [backup.notebookId, (await backupRecords(backup)).noteInfo] as const;
        } catch (error) {
          console.warn(`No library record in ${backup.path}:`, error);
          return null;
        }
      }),
    );
    return Object.fromEntries(found.filter((entry) => entry !== null));
  });
}

const notebookCopies = new NotebookCopies();

/** Copy what is new on Drive into one notebook's folder, reporting progress to the window. */
async function syncNotebook(window: BrowserWindow, notebookId: unknown) {
  if (typeof notebookId !== 'string' || !isNotebookId(notebookId)) {
    throw new Error(`not a notebook id: ${String(notebookId)}`);
  }
  const documentFolder = requireDocumentFolder();
  const starNoteFolder = starNoteFolderOf(documentFolder);
  const availability = await forcedSyncAvailability(
    process.env,
    homedir(),
    process.platform,
    starNoteFolder,
  );
  if (!availability.isAvailable) throw new Error(availability.reason);
  const rclonePath = await findRclone(process.env, homedir());
  if (!rclonePath) throw new Error('rclone was not found.');
  return notebookCopies.copy({
    rclonePath,
    starNoteFolder,
    notebookFolder: join(documentFolder, notebookId),
    onProgress: (progress) => {
      if (!window.isDestroyed()) {
        window.webContents.send('sync:notebookProgress', { notebookId, ...progress });
      }
    },
  });
}

function handleForcedSync(window: BrowserWindow): void {
  ipcMain.handle('sync:forcedSyncAvailability', () =>
    forcedSyncAvailability(
      process.env,
      homedir(),
      process.platform,
      sync.documentFolder ? starNoteFolderOf(sync.documentFolder) : null,
    ),
  );
  ipcMain.handle('sync:nextTimerCopy', () => nextTimerCopy(process.platform));
  ipcMain.handle('sync:syncNotebook', (_event, notebookId: unknown) =>
    syncNotebook(window, notebookId),
  );
}

/** The StarNote folder and export folder chosen for exporting backups as PDFs. */
const archive: { source: string | null; target: string | null } = { source: null, target: null };

function handleArchive(window: BrowserWindow): void {
  ipcMain.handle('archive:chooseSource', async () => {
    const result = await dialog.showOpenDialog(window, {
      title: 'Choose the StarNote folder with your backups',
      defaultPath: (await currentSettings()).starNoteFolder ?? undefined,
      properties: ['openDirectory'],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    archive.source = result.filePaths[0];
    archive.target = null;
    return { folder: archive.source, backups: await archiveBackups(archive.source) };
  });
  ipcMain.handle('archive:chooseTarget', async () => {
    if (!archive.source) throw new Error('Choose the StarNote folder first.');
    const result = await dialog.showOpenDialog(window, {
      title: 'Choose where the PDFs go',
      defaultPath: (await currentSettings()).exportFolder,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    archive.target = result.filePaths[0];
    return { folder: archive.target, isInsideSource: isInside(archive.target, archive.source) };
  });
  ipcMain.handle('archive:readNote', (_event, id: string) => archiveNoteFile(id));
  ipcMain.handle('archive:writePdf', (_event, relativePath: string, bytes: Uint8Array) => {
    if (!archive.target) throw new Error('Choose where the PDFs go first.');
    return writeArchivePdf(archive.target, relativePath, bytes);
  });
  ipcMain.handle('archive:showTarget', async () => {
    if (!archive.target) throw new Error('Choose where the PDFs go first.');
    const problem = await shell.openPath(archive.target);
    if (problem) throw new Error(problem);
  });
}

function handleFiles(window: BrowserWindow): void {
  ipcMain.handle('files:chooseNotes', async () => {
    const result = await dialog.showOpenDialog(window, {
      title: 'Open notebooks',
      filters: [{ name: 'StarNote notebooks', extensions: ['note'] }],
      properties: ['openFile', 'multiSelections'],
    });
    return result.canceled ? [] : result.filePaths.map((path) => localFile(path, APP_ORIGIN));
  });
  ipcMain.handle('files:note', (_event, path: string) => existingLocalFile(path, APP_ORIGIN));
  ipcMain.handle('files:openRequestsReady', async () => {
    openRequests.isPageReady = true;
    const paths = openRequests.pending.splice(0);
    const files = await Promise.all(paths.map((path) => existingLocalFile(path, APP_ORIGIN)));
    return files.filter((file) => file !== null);
  });
  ipcMain.handle(
    'files:saveAs',
    async (_event, suggestedName: string, kind: SaveKind, bytes: Uint8Array) => {
      const result = await dialog.showSaveDialog(window, {
        defaultPath: join((await currentSettings()).exportFolder, suggestedName),
        filters: [{ name: kind.description, extensions: [kind.extension] }],
      });
      if (result.canceled || !result.filePath) return null;
      await writeWhole(result.filePath, bytes);
      return result.filePath;
    },
  );
  ipcMain.handle('files:openWithSystem', async (_event, fileName: string, bytes: Uint8Array) => {
    const folder = join(app.getPath('temp'), APP_SLUG);
    await mkdir(folder, { recursive: true });
    const path = join(folder, basename(fileName));
    await writeWhole(path, bytes);
    const problem = await shell.openPath(path);
    if (problem) throw new Error(problem);
  });
  ipcMain.handle('recent:list', () => recentNotebooks(APP_ORIGIN));
  ipcMain.handle('recent:remember', async (_event, notebook, cover: Uint8Array | null) => {
    if ((await currentSettings()).remembersRecent) {
      await rememberNotebook({ ...notebook, hasCover: false }, cover);
    }
    return recentNotebooks(APP_ORIGIN);
  });
  ipcMain.handle('recent:forget', async (_event, id: string) => {
    await forgetNotebook(id);
    return recentNotebooks(APP_ORIGIN);
  });
  ipcMain.handle('recent:forgetAll', async () => {
    await forgetAllNotebooks();
    return recentNotebooks(APP_ORIGIN);
  });
  ipcMain.handle('fonts:list', () => userFonts());
  ipcMain.handle('fonts:add', (_event, fileName: string, bytes: Uint8Array) =>
    addUserFont(fileName, bytes),
  );
  ipcMain.handle('fonts:remove', (_event, fileName: string) => removeUserFont(fileName));
  ipcMain.handle('journal:read', async (_event, notebookKey: string) =>
    readJournal(await saveFolder(), notebookKey),
  );
  ipcMain.handle(
    'journal:append',
    async (_event, notebookKey: string, entryId: string, json: string) =>
      appendJournal(await saveFolder(), notebookKey, entryId, json),
  );
  ipcMain.handle('journal:saveNote', async (_event, title: string, bytes: Uint8Array) =>
    saveNoteCopy(await saveFolder(), title, bytes),
  );
}

/** Let the page write what is waiting before the window closes. */
function flushBeforeClose(window: BrowserWindow): void {
  let canClose = false;
  let isFlushing = false;
  window.on('close', (event) => {
    if (canClose) return;
    event.preventDefault();
    // Closing again while the page writes waits for the same flush.
    if (isFlushing) return;
    isFlushing = true;
    const close = () => {
      clearTimeout(timer);
      ipcMain.removeListener('app:flushed', close);
      canClose = true;
      if (!window.isDestroyed()) window.close();
    };
    const timer = setTimeout(close, CLOSE_FLUSH_TIMEOUT_MS);
    ipcMain.once('app:flushed', close);
    window.webContents.send('app:beforeClose');
  });
}

/** Whether `url` is an http or https page that belongs in the system's browser. */
function isWebUrl(url: string): boolean {
  try {
    const { protocol } = new URL(url);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1400,
    height: 900,
    show: false,
    backgroundColor: WINDOW_BACKGROUND,
    // Packaged builds take their icon from the platform's own files; this one is for running
    // from source on Linux and Windows.
    icon: join(DIST_FOLDER, 'icon.png'),
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  window.once('ready-to-show', () => window.show());
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isWebUrl(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  const pageOrigin = DEV_ORIGIN ?? APP_ORIGIN;
  window.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin !== pageOrigin) event.preventDefault();
  });
  return window;
}

app.whenReady().then(() => {
  if (!isFirstInstance) return;
  logStartup();
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  serveApp();
  blockNetwork();
  const window = createWindow();
  openRequests.window = window;
  handleSettings(window);
  handleWindow();
  handleSetup();
  handleSync(window);
  handleForcedSync(window);
  handleArchive(window);
  handleFiles(window);
  handleDiagnostics(window);
  flushBeforeClose(window);
  void window.loadURL(DEV_URL ?? `${APP_ORIGIN}/index.html`);
});

app.on('window-all-closed', () => {
  sync.watcher?.close();
  notebookCopies.stopAll();
  app.quit();
});
