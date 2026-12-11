/**
 * Files the user works with outside the sync folder: `.note` files opened from disk, the recent
 * shelf and its covers, and user-supplied fonts. All kept in Electron's `userData` folder.
 *
 * The page reads a `.note` file from a URL (`app://studio/local/<token>`) handed out here, so a
 * page can only read files the user chose, dropped or opened before.
 */
import { app } from 'electron';
import { randomUUID } from 'node:crypto';
import { access, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { LocalFile, RecentNotebook } from '../src/lib/desktop/types';

const RECENT_FILE = 'recent.json';
const COVERS_FOLDER = 'covers';
const FONTS_FOLDER = 'fonts';
/** Older notebooks drop off the shelf beyond this many. */
const MAX_RECENT = 24;
const NOTE_FILE = /\.note$/i;
const FONT_FILE = /^[^/\\]+\.(?:ttf|otf)$/i;

type StoredRecent = Omit<RecentNotebook, 'coverUrl' | 'isMissing'> & { hasCover: boolean };

const userData = (...parts: string[]) => join(app.getPath('userData'), ...parts);

/** Write `bytes` to a new file beside `path`, then move it into place, so readers never see half. */
export async function writeWhole(path: string, bytes: Uint8Array | string): Promise<void> {
  const partial = `${path}.${randomUUID()}.partial`;
  await writeFile(partial, bytes);
  await rename(partial, path);
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/** Paths of `.note` files the page may read, by the token in their URL. */
const readableFiles = new Map<string, string>();

/** Make a `.note` file readable at a URL below `origin`. */
export function localFile(path: string, origin: string): LocalFile {
  if (!NOTE_FILE.test(path)) throw new Error(`not a .note file: ${path}`);
  const known = [...readableFiles].find(([, knownPath]) => knownPath === path)?.[0];
  const token = known ?? randomUUID();
  readableFiles.set(token, path);
  return { path, name: basename(path), url: `${origin}/local/${token}` };
}

/** The path behind a `/local/<token>` URL, or null for an unknown token. */
export function readablePath(token: string): string | null {
  return readableFiles.get(token) ?? null;
}

/** A `.note` file by path, when it is still there. */
export async function existingLocalFile(path: string, origin: string): Promise<LocalFile | null> {
  if (!NOTE_FILE.test(path)) return null;
  try {
    if (!(await stat(path)).isFile()) return null;
  } catch {
    return null;
  }
  return localFile(path, origin);
}

async function readStoredRecent(): Promise<StoredRecent[]> {
  try {
    return JSON.parse(await readFile(userData(RECENT_FILE), 'utf8')) as StoredRecent[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

async function writeStoredRecent(notebooks: StoredRecent[]): Promise<void> {
  await mkdir(userData(), { recursive: true });
  await writeWhole(userData(RECENT_FILE), JSON.stringify(notebooks));
}

/** File names of covers are the notebook ID made safe for any file system. */
function coverName(id: string): string {
  return `${Buffer.from(id).toString('base64url')}.png`;
}

/** The cover file behind a `/cover/<name>` URL, or null for a name not made here. */
export function coverPath(name: string): string | null {
  return /^[\w-]+\.png$/.test(name) ? userData(COVERS_FOLDER, name) : null;
}

export async function recentNotebooks(origin: string): Promise<RecentNotebook[]> {
  const stored = await readStoredRecent();
  return Promise.all(
    stored.map(async ({ hasCover, ...notebook }) => ({
      ...notebook,
      coverUrl: hasCover
        ? `${origin}/cover/${coverName(notebook.id)}?t=${notebook.openedAt}`
        : null,
      isMissing: notebook.origin.kind === 'file' && !(await exists(notebook.origin.path)),
    })),
  );
}

export async function rememberNotebook(
  notebook: StoredRecent,
  cover: Uint8Array | null,
): Promise<void> {
  if (cover) {
    await mkdir(userData(COVERS_FOLDER), { recursive: true });
    await writeWhole(userData(COVERS_FOLDER, coverName(notebook.id)), cover);
  }
  const stored = await readStoredRecent();
  const previous = stored.find((other) => other.id === notebook.id);
  const others = stored.filter((other) => other.id !== notebook.id);
  const hasCover = cover !== null || (previous?.hasCover ?? false);
  const kept = [{ ...notebook, hasCover }, ...others].slice(0, MAX_RECENT);
  for (const dropped of others.slice(MAX_RECENT - 1)) await forgetCover(dropped.id);
  await writeStoredRecent(kept);
}

async function forgetCover(id: string): Promise<void> {
  await rm(userData(COVERS_FOLDER, coverName(id)), { force: true });
}

export async function forgetNotebook(id: string): Promise<void> {
  await forgetCover(id);
  await writeStoredRecent((await readStoredRecent()).filter((other) => other.id !== id));
}

export async function forgetAllNotebooks(): Promise<void> {
  await rm(userData(COVERS_FOLDER), { recursive: true, force: true });
  await writeStoredRecent([]);
}

export async function userFonts(): Promise<
  { fileName: string; bytes: Uint8Array; addedAt: number }[]
> {
  let names: string[];
  try {
    names = await readdir(userData(FONTS_FOLDER));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  return Promise.all(
    names
      .filter((name) => FONT_FILE.test(name))
      .map(async (fileName) => {
        const path = userData(FONTS_FOLDER, fileName);
        const [bytes, info] = await Promise.all([readFile(path), stat(path)]);
        return { fileName, bytes, addedAt: info.mtimeMs };
      }),
  );
}

function fontPath(fileName: string): string {
  if (!FONT_FILE.test(fileName)) throw new Error(`not a font file name: ${fileName}`);
  return userData(FONTS_FOLDER, fileName);
}

export async function addUserFont(fileName: string, bytes: Uint8Array): Promise<void> {
  await mkdir(userData(FONTS_FOLDER), { recursive: true });
  await writeWhole(fontPath(fileName), bytes);
}

export async function removeUserFont(fileName: string): Promise<void> {
  await rm(fontPath(fileName), { force: true });
}
