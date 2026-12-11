/**
 * The save folder: each notebook's edit journal, and whole `.note` copies saved from it.
 *
 * Layout, below the save folder (by default `<StarNote>/SN Studio/`):
 *
 * - `journal/<notebookId>/<yyyy-mm>/<entryId>.json.gz`: one small entry per batch of edits, named
 *   by a version-7 UUID so the names sort by time, as StarNote names its own change sets.
 * - `<title>_<yyyy-mm-dd_hh_mm_ss>.note`: whole notebooks, named like StarNote's own backups.
 *
 * Every file is written beside its final name first and then moved there, so a sync tool never
 * uploads half a file.
 */
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import { writeWhole } from './library.cjs';
import { UUID7, uuid7TimeMs } from './uuid7.cjs';

const JOURNAL_FOLDER = 'journal';
const ENTRY_SUFFIX = '.json.gz';
/** The notebook's UUID, or a stand-in made from a file path; either is a safe folder name. */
const JOURNAL_KEY = /^[\w-]{1,128}$/;
/** Characters no common file system allows in a name, besides control characters. */
const UNSAFE_NAME_CHARACTERS = /[<>:"/\\|?*]/g;
const FIRST_PRINTABLE_CODE = 0x20;
const MAX_TITLE_LENGTH = 120;

const gzipped = promisify(gzip);
const gunzipped = promisify(gunzip);

function journalFolder(saveFolder: string, notebookKey: string): string {
  if (!JOURNAL_KEY.test(notebookKey)) throw new Error(`not a journal key: ${notebookKey}`);
  return join(saveFolder, JOURNAL_FOLDER, notebookKey);
}

/** Every entry of a notebook's journal, as JSON text, oldest first. */
export async function readJournal(saveFolder: string, notebookKey: string): Promise<string[]> {
  const folder = journalFolder(saveFolder, notebookKey);
  let entries;
  try {
    entries = await readdir(folder, { withFileTypes: true, recursive: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  const files = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(ENTRY_SUFFIX))
    .map((entry) => ({ name: entry.name, path: join(entry.parentPath, entry.name) }))
    .sort((first, second) => (first.name < second.name ? -1 : 1));
  return Promise.all(
    files.map(async ({ path }) => {
      try {
        return (await gunzipped(await readFile(path))).toString('utf8');
      } catch (error) {
        const name = relative(folder, path).split(sep).join('/');
        throw new Error(`journal entry ${name} could not be read: ${(error as Error).message}`, {
          cause: error,
        });
      }
    }),
  );
}

function entryMonth(entryId: string): string {
  return new Date(uuid7TimeMs(entryId)).toISOString().slice(0, 7);
}

export async function appendJournal(
  saveFolder: string,
  notebookKey: string,
  entryId: string,
  json: string,
): Promise<void> {
  if (!UUID7.test(entryId)) throw new Error(`not a version-7 UUID: ${entryId}`);
  const folder = join(journalFolder(saveFolder, notebookKey), entryMonth(entryId));
  await mkdir(folder, { recursive: true });
  await writeWhole(join(folder, `${entryId}${ENTRY_SUFFIX}`), await gzipped(json));
}

/** `2026-12-11_09_05_03`, in local time, as StarNote's backups are named. */
function backupStamp(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return `${day}_${two(date.getHours())}_${two(date.getMinutes())}_${two(date.getSeconds())}`;
}

/** Write a whole notebook as `<title>_<stamp>.note`; returns its path. */
export async function saveNoteCopy(
  saveFolder: string,
  title: string,
  bytes: Uint8Array,
  now = new Date(),
): Promise<string> {
  const printable = [...title]
    .map((character) => (character.charCodeAt(0) < FIRST_PRINTABLE_CODE ? '_' : character))
    .join('');
  const safeTitle =
    printable.replace(UNSAFE_NAME_CHARACTERS, '_').trim().slice(0, MAX_TITLE_LENGTH) || 'Notebook';
  await mkdir(saveFolder, { recursive: true });
  const path = join(saveFolder, `${safeTitle}_${backupStamp(now)}.note`);
  await writeWhole(path, bytes);
  return path;
}
