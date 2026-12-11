/**
 * Exporting a StarNote folder's backups as PDFs: the backups to read, and the folder the PDFs go
 * into. The page renders each PDF and hands it back with a path relative to that folder; only
 * paths inside it are written.
 */
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { ArchiveBackup } from '../src/lib/desktop/types';
import { randomUUID } from 'node:crypto';
import { backupNoteFile, newestBackups, type Backup } from './backups.cjs';
import { writeWhole } from './library.cjs';
import { pathBelow } from './paths.cjs';

const PDF_FILE = /\.pdf$/i;
/** Characters no file system on the three platforms accepts in a name. */
const UNSAFE_NAME = /[\\/:*?"<>|\0]/;

/** Backups handed to the page, by the id it asks for them with. */
const listed = new Map<string, Backup>();

/**
 * The newest backup of each notebook directly in `folder`, by title: notebooks' own backups and
 * the notebooks in library backups.
 */
export async function archiveBackups(folder: string): Promise<ArchiveBackup[]> {
  listed.clear();
  const backups = [...(await newestBackups([folder])).values()];
  return backups
    .map((backup) => {
      const id = randomUUID();
      listed.set(id, backup);
      return {
        id,
        notebookId: backup.notebookId,
        title: backup.title,
        madeMs: backup.madeMs,
        path: backup.path,
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

/** A listed notebook's backup as a `.note` file. */
export function archiveNoteFile(id: string): Promise<Buffer> {
  const backup = listed.get(id);
  if (!backup) throw new Error('That backup is no longer listed; choose the folder again.');
  return backupNoteFile(backup);
}

/**
 * Write a PDF to `relativePath` below `target`, replacing a file of that name. The path is
 * `/`-separated, each part a plain name; anything else is refused.
 */
export async function writeArchivePdf(
  target: string,
  relativePath: string,
  bytes: Uint8Array,
): Promise<string> {
  const parts = relativePath.split('/');
  const isPlainName = (part: string) =>
    part.trim() !== '' && part !== '.' && part !== '..' && !UNSAFE_NAME.test(part);
  if (!PDF_FILE.test(relativePath) || !parts.every(isPlainName)) {
    throw new Error(`not a PDF path inside the export folder: ${relativePath}`);
  }
  const path = resolve(target, ...parts);
  // A name, not the folder itself.
  if (!pathBelow(target, path)) {
    throw new Error(`not a PDF path inside the export folder: ${relativePath}`);
  }
  await mkdir(dirname(path), { recursive: true });
  await writeWhole(path, bytes);
  return path;
}
