/**
 * The StarNote sync folder on disk, read for the page and watched for changes. Another tool keeps
 * it up to date; this app only reads it.
 *
 * Layout: `<StarNote>/sync/v1/<accountId>/document/<notebookId>/` per notebook, holding
 * `inc/<yyyy-mm>/<changeSetId>.zip`, `template/`, `resource/` and `<notebookId>.png`.
 */
import { watch, type FSWatcher } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, join, relative, resolve, sep } from 'node:path';
import { pathBelow } from './paths.cjs';
import { UUID7, uuid7TimeMs } from './uuid7.cjs';
import type {
  SyncFile,
  SyncFolderChange,
  SyncLibraryListing,
  SyncNotebookSummary,
} from '../src/lib/desktop/types';

const NOTEBOOK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CHANGE_SET_SUFFIX = '.zip';
/** Folders below a notebook whose files the page reads. */
const NOTEBOOK_PARTS = ['inc', 'template', 'resource'];
/** How deep below the chosen folder to look for `sync/v1/<accountId>/document`. */
const SEARCH_DEPTH = 4;
/** Sync tools write a file in several steps; changes are sent once the folder is quiet this long. */
const QUIET_MS = 400;
/**
 * Files at least this big (mostly the PDFs a notebook was made from) are not sent over IPC: the
 * page fetches them from `streamUrl`, so the main process never holds a copy.
 */
const STREAMED_FILE_BYTES = 1024 * 1024;

export function isNotebookId(id: string): boolean {
  return NOTEBOOK_ID.test(id);
}

async function subfolders(path: string): Promise<string[]> {
  try {
    const entries = await readdir(path, { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory()).map((entry) => join(path, entry.name));
  } catch {
    return [];
  }
}

const DOCUMENT_FOLDER_NAME = 'document';

/** The notebook folders in a `document/` folder. */
async function notebookFolders(documentFolder: string): Promise<string[]> {
  const folders = await subfolders(documentFolder);
  return folders.filter((folder) => isNotebookId(basename(folder)));
}

/**
 * The `document/` folder at or below `chosen`, which may be the `StarNote` folder or any folder on
 * the way down. With several accounts, the one with the most notebooks is used. A `document/`
 * folder without notebooks yet, as during a sync tool's first copy, gets its own message.
 */
export async function findDocumentFolder(chosen: string): Promise<string> {
  const found: string[] = [];
  let hasEmptyDocumentFolder = false;
  let level = [chosen];
  for (let depth = 0; depth <= SEARCH_DEPTH && level.length; depth++) {
    const next: string[] = [];
    for (const folder of level) {
      if (basename(folder) !== DOCUMENT_FOLDER_NAME) {
        next.push(...(await subfolders(folder)));
      } else if ((await notebookFolders(folder)).length) {
        found.push(folder);
      } else {
        hasEmptyDocumentFolder = true;
      }
    }
    level = next;
  }
  if (!found.length && hasEmptyDocumentFolder) {
    throw new Error(
      `${chosen} has a StarNote sync folder, but no notebook has synced into it yet. Wait until your Drive sync tool has copied the notebooks, then choose it again.`,
    );
  }
  if (!found.length) {
    throw new Error(
      `${chosen} holds no StarNote sync folder (sync/v1/<account>/document). Choose the StarNote folder your Drive sync tool keeps.`,
    );
  }
  const sizes = await Promise.all(
    found.map(async (folder) => (await notebookFolders(folder)).length),
  );
  return found[sizes.indexOf(Math.max(...sizes))];
}

/** Whether a notebook has synced into `folder`, so that following it would work. */
export async function hasSyncedNotebooks(folder: string): Promise<boolean> {
  return findDocumentFolder(folder).then(
    () => true,
    () => false,
  );
}

/** Every file below `folder`, as paths relative to it with `/` separators. */
async function filesBelow(folder: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(folder, { withFileTypes: true, recursive: true });
  } catch {
    return [];
  }
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/'));
}

/** Change sets are `<version-7 UUID>.zip`, so their names sort and date them. */
function isChangeSetFile(name: string): boolean {
  return name.endsWith(CHANGE_SET_SUFFIX) && UUID7.test(name.slice(0, -CHANGE_SET_SUFFIX.length));
}

async function readOptional(path: string): Promise<Uint8Array | null> {
  try {
    return await readFile(path);
  } catch {
    return null;
  }
}

type StreamUrl = (notebookId: string, path: string) => string;

/** The folder holding `sync/`: four levels above `sync/v1/<account>/document`. */
export function starNoteFolderOf(documentFolder: string): string {
  return resolve(documentFolder, '..', '..', '..', '..');
}

async function hasFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function summary(
  documentFolder: string,
  id: string,
  streamUrl: StreamUrl,
): Promise<SyncNotebookSummary | null> {
  const folder = join(documentFolder, id);
  const changeSets = (await filesBelow(join(folder, 'inc')))
    .map((path) => path.split('/').pop()!)
    .filter(isChangeSetFile);
  // Library folders get a thumbnail too, but no change sets.
  if (!changeSets.length) return null;
  const pdfNames = (await filesBelow(join(folder, 'resource', 'content')))
    .filter((name) => name.toLowerCase().endsWith('.pdf'))
    .map((name) => name.replace(/\.pdf$/i, ''));
  return {
    id,
    pdfNames,
    changeSetCount: changeSets.length,
    lastChangeMs: Math.max(...changeSets.map(uuid7TimeMs)),
    thumbnailUrl: (await hasFile(join(folder, `${id}.png`))) ? streamUrl(id, `${id}.png`) : null,
    backupTitle: null,
  };
}

export async function listNotebooks(
  chosen: string,
  documentFolder: string,
  streamUrl: StreamUrl,
): Promise<SyncLibraryListing> {
  const ids = (await subfolders(documentFolder))
    .map((folder) => basename(folder))
    .filter(isNotebookId);
  const notebooks = (
    await Promise.all(ids.map((id) => summary(documentFolder, id, streamUrl)))
  ).filter((notebook): notebook is SyncNotebookSummary => notebook !== null);
  notebooks.sort((first, second) => second.lastChangeMs - first.lastChangeMs);
  return { folder: chosen, notebooks };
}

/** The file at `path` below a notebook's folder, or null when the path would leave it. */
export function notebookFile(
  documentFolder: string,
  notebookId: string,
  path: string,
): string | null {
  if (!isNotebookId(notebookId)) return null;
  const notebookFolder = join(documentFolder, notebookId);
  const target = resolve(notebookFolder, path);
  // The notebook folder itself is not a file to read.
  return pathBelow(notebookFolder, target) ? target : null;
}

async function fileSize(path: string): Promise<number | null> {
  try {
    return (await stat(path)).size;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

/**
 * Read files below a notebook's folder. A file that is gone has null data; a large one has null
 * data and a URL to fetch it from, made by `streamUrl`.
 */
export async function readNotebookFiles(
  documentFolder: string,
  notebookId: string,
  paths: string[],
  streamUrl: StreamUrl,
): Promise<SyncFile[]> {
  if (!isNotebookId(notebookId)) throw new Error(`not a notebook id: ${notebookId}`);
  return Promise.all(
    paths.map(async (path): Promise<SyncFile> => {
      const target = notebookFile(documentFolder, notebookId, path);
      if (!target) throw new Error(`path outside the notebook: ${path}`);
      const size = await fileSize(target);
      if (size === null) return { path, data: null };
      if (size >= STREAMED_FILE_BYTES)
        return { path, data: null, url: streamUrl(notebookId, path) };
      return { path, data: await readOptional(target) };
    }),
  );
}

/** A cover picture's file name, as templates name it under `note/coverRes/`. */
const COVER_NAME = /^[0-9a-f]{32}\.(?:png|jpe?g|webp)$/;

/**
 * Read cover pictures by file name. The account keeps them once for all its notebooks, in
 * `userData/coverRes/` beside the `document` folder.
 */
export async function readCovers(documentFolder: string, names: string[]): Promise<SyncFile[]> {
  const coverFolder = join(documentFolder, '..', 'userData', 'coverRes');
  return Promise.all(
    names.map(async (name) => {
      if (!COVER_NAME.test(name)) throw new Error(`not a cover picture name: ${name}`);
      return { path: name, data: await readOptional(join(coverFolder, name)) };
    }),
  );
}

export async function readNotebook(
  documentFolder: string,
  notebookId: string,
  streamUrl: StreamUrl,
): Promise<SyncFile[]> {
  if (!isNotebookId(notebookId)) throw new Error(`not a notebook id: ${notebookId}`);
  const folder = join(documentFolder, notebookId);
  const paths = (
    await Promise.all(
      NOTEBOOK_PARTS.map(async (part) =>
        (await filesBelow(join(folder, part))).map((path) => `${part}/${path}`),
      ),
    )
  ).flat();
  return readNotebookFiles(documentFolder, notebookId, paths, streamUrl);
}

/**
 * Watch the document folder and report changed notebook files, a notebook at a time, once the
 * folder has been quiet for a moment. A change with no paths means notebooks came or went.
 */
export function watchDocumentFolder(
  documentFolder: string,
  onChange: (change: SyncFolderChange) => void,
): FSWatcher {
  const pending = new Map<string, Set<string>>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    for (const [notebookId, paths] of pending) onChange({ notebookId, paths: [...paths] });
    pending.clear();
  };
  return watch(documentFolder, { recursive: true }, (_event, fileName) => {
    if (!fileName) return;
    const [notebookId, ...rest] = fileName.split(sep);
    if (!isNotebookId(notebookId)) return;
    const path = rest.join('/');
    const isNotebookPart = NOTEBOOK_PARTS.includes(rest[0] ?? '') && rest.length > 1;
    let paths = pending.get(notebookId);
    if (!paths) pending.set(notebookId, (paths = new Set()));
    if (isNotebookPart) paths.add(path);
    clearTimeout(timer);
    timer = setTimeout(flush, QUIET_MS);
  });
}
