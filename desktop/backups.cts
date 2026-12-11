/**
 * The app's manual backups (`<title>_<yyyy-mm-dd_hh_mm_ss>.note` in the StarNote folder) and the
 * dated copies SN Studio saves. The sync folder lacks each notebook's title and library record
 * (`note/pb/note_info`); the newest backup of a notebook has both.
 *
 * Backups can be hundreds of megabytes, so only their zip directories are read to learn which
 * notebook each holds, and a record is read from one only when a notebook is saved. Newer app
 * versions wrap the backup in an outer zip (`extraInfo` and `<title>.note`); the inner one is
 * compressed, so finding its notebook inflates only its first bytes, and reading a record from it
 * inflates all of it.
 */
import { createReadStream } from 'node:fs';
import { open, readdir, readFile, stat, type FileHandle } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { createInflateRaw, inflateRaw } from 'node:zlib';

const inflate = promisify(inflateRaw);

const END_OF_DIRECTORY = 0x06054b50;
const ZIP64_LOCATOR = 0x07064b50;
const ZIP64_END_OF_DIRECTORY = 0x06064b50;
const DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_HEADER = 0x04034b50;
const END_OF_DIRECTORY_BYTES = 22;
const MAX_COMMENT_BYTES = 0xffff;
const ZIP64_LOCATOR_BYTES = 20;
const ZIP64_EXTRA_ID = 0x0001;
const LOCAL_HEADER_BYTES = 30;
const DIRECTORY_ENTRY_BYTES = 46;
const STORED = 0;
const DEFLATED = 8;
/** General-purpose flag bit 3: sizes are in a descriptor after the data, not the header. */
const SIZES_AFTER_DATA = 0x8;
const UINT32_MAX = 0xffffffff;
const WRAPPER_INFO = 'extraInfo';
const NOTE_INFO_PATH = 'note/pb/note_info';
const EXTRA_PATH = 'extra/pb/extra';
const BACKUP_NAME = /^(.*)_(\d{4})-(\d{2})-(\d{2})_(\d{2})_(\d{2})_(\d{2})\.note$/i;
const NOTEBOOK_ROOT = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\//;

/** Reads `length` bytes at `offset` of a zip, which may sit inside a bigger file. */
type ReadRange = (offset: number, length: number) => Promise<Buffer>;

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  localOffset: number;
}

function fileRange(handle: FileHandle, start: number): ReadRange {
  return async (offset, length) => {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, start + offset);
    if (bytesRead !== length) throw new Error('zip ends early');
    return buffer;
  };
}

/** Where the directory is, from the end record (and its zip64 version when sizes overflow). */
async function directoryLocation(
  read: ReadRange,
  size: number,
): Promise<{ offset: number; length: number }> {
  const tailLength = Math.min(size, END_OF_DIRECTORY_BYTES + MAX_COMMENT_BYTES);
  const tail = await read(size - tailLength, tailLength);
  let at = tail.length - END_OF_DIRECTORY_BYTES;
  while (at >= 0 && tail.readUInt32LE(at) !== END_OF_DIRECTORY) at--;
  if (at < 0) throw new Error('no zip directory');
  const length = tail.readUInt32LE(at + 12);
  const offset = tail.readUInt32LE(at + 16);
  if (length !== UINT32_MAX && offset !== UINT32_MAX) return { offset, length };
  const locatorAt = at - ZIP64_LOCATOR_BYTES;
  if (locatorAt < 0 || tail.readUInt32LE(locatorAt) !== ZIP64_LOCATOR) {
    throw new Error('zip64 directory without its locator');
  }
  const end = await read(Number(tail.readBigUInt64LE(locatorAt + 8)), 56);
  if (end.readUInt32LE(0) !== ZIP64_END_OF_DIRECTORY) throw new Error('bad zip64 end record');
  return { length: Number(end.readBigUInt64LE(40)), offset: Number(end.readBigUInt64LE(48)) };
}

/** Sizes and offsets that overflow 32 bits are in the entry's zip64 extra field, in this order. */
function zip64Values(extra: Buffer, wanted: boolean[]): (number | undefined)[] {
  for (let at = 0; at + 4 <= extra.length;) {
    const id = extra.readUInt16LE(at);
    const length = extra.readUInt16LE(at + 2);
    if (id === ZIP64_EXTRA_ID) {
      let field = at + 4;
      return wanted.map((isWanted) => {
        if (!isWanted) return undefined;
        const value = Number(extra.readBigUInt64LE(field));
        field += 8;
        return value;
      });
    }
    at += 4 + length;
  }
  throw new Error('zip64 sizes without their extra field');
}

async function zipDirectory(read: ReadRange, size: number): Promise<ZipEntry[]> {
  const { offset, length } = await directoryLocation(read, size);
  const directory = await read(offset, length);
  const entries: ZipEntry[] = [];
  for (let at = 0; at < directory.length;) {
    if (directory.readUInt32LE(at) !== DIRECTORY_ENTRY) throw new Error('bad zip directory');
    const nameLength = directory.readUInt16LE(at + 28);
    const extraLength = directory.readUInt16LE(at + 30);
    const commentLength = directory.readUInt16LE(at + 32);
    const nameStart = at + DIRECTORY_ENTRY_BYTES;
    const extra = directory.subarray(nameStart + nameLength, nameStart + nameLength + extraLength);
    // The uncompressed size is not needed, but its zip64 value comes first when it overflows.
    const uncompressedSize = directory.readUInt32LE(at + 24);
    let compressedSize = directory.readUInt32LE(at + 20);
    let localOffset = directory.readUInt32LE(at + 42);
    const overflows = [uncompressedSize, compressedSize, localOffset].map((v) => v === UINT32_MAX);
    if (overflows.some(Boolean)) {
      const [, compressed, local] = zip64Values(extra, overflows);
      compressedSize = compressed ?? compressedSize;
      localOffset = local ?? localOffset;
    }
    entries.push({
      name: directory.toString('utf8', nameStart, nameStart + nameLength),
      method: directory.readUInt16LE(at + 10),
      compressedSize,
      localOffset,
    });
    at = nameStart + nameLength + extraLength + commentLength;
  }
  return entries;
}

/** Where an entry's data starts, past its local header. */
async function dataOffset(read: ReadRange, entry: ZipEntry): Promise<number> {
  const header = await read(entry.localOffset, LOCAL_HEADER_BYTES);
  if (header.readUInt32LE(0) !== LOCAL_HEADER) throw new Error(`bad local header: ${entry.name}`);
  return entry.localOffset + LOCAL_HEADER_BYTES + header.readUInt16LE(26) + header.readUInt16LE(28);
}

async function entryBytes(read: ReadRange, entry: ZipEntry): Promise<Buffer> {
  const compressed = await read(await dataOffset(read, entry), entry.compressedSize);
  if (entry.method === STORED) return compressed;
  if (entry.method === DEFLATED) return inflate(compressed);
  throw new Error(`unknown compression method ${entry.method}: ${entry.name}`);
}

/** What to do with an entry met while walking a zip: read its data, pass over it, or stop. */
type EntryChoice = 'read' | 'skip' | 'stop';

/**
 * Walk the entries of a zip compressed inside a file (bytes `start` to `end` inclusive) through
 * their local headers, inflating only as far as `choose` asks to go. Each entry it chooses to read
 * is handed to `take`. Works only where the local headers hold the sizes, as the app writes them.
 */
async function walkCompressedZip(
  path: string,
  start: number,
  end: number,
  choose: (name: string) => EntryChoice,
  take: (name: string, data: Buffer) => void = () => {},
): Promise<void> {
  const stream = createReadStream(path, { start, end }).pipe(createInflateRaw());
  let header = Buffer.alloc(0);
  let toSkip = 0;
  let reading: { name: string; method: number; size: number; parts: Buffer[]; got: number } | null =
    null;
  try {
    for await (const chunk of stream as AsyncIterable<Buffer>) {
      let data = chunk;
      while (data.length) {
        if (toSkip) {
          const skipped = Math.min(toSkip, data.length);
          toSkip -= skipped;
          data = data.subarray(skipped);
          continue;
        }
        if (reading) {
          const part = data.subarray(0, reading.size - reading.got);
          reading.parts.push(part);
          reading.got += part.length;
          data = data.subarray(part.length);
          if (reading.got < reading.size) continue;
          const stored = Buffer.concat(reading.parts);
          take(reading.name, reading.method === DEFLATED ? await inflate(stored) : stored);
          reading = null;
          continue;
        }
        header = Buffer.concat([header, data]);
        data = Buffer.alloc(0);
        if (header.length < LOCAL_HEADER_BYTES) break;
        // The directory follows the last entry.
        if (header.readUInt32LE(0) !== LOCAL_HEADER) return;
        const nameEnd = LOCAL_HEADER_BYTES + header.readUInt16LE(26);
        const dataStart = nameEnd + header.readUInt16LE(28);
        if (header.length < dataStart) continue;
        if (header.readUInt16LE(6) & SIZES_AFTER_DATA) throw new Error('entry sizes follow data');
        const name = header.toString('utf8', LOCAL_HEADER_BYTES, nameEnd);
        const method = header.readUInt16LE(8);
        const size = header.readUInt32LE(18);
        data = header.subarray(dataStart);
        header = Buffer.alloc(0);
        const choice = choose(name);
        if (choice === 'stop') return;
        if (choice === 'skip') toSkip = size;
        else reading = { name, method, size, parts: [], got: 0 };
        if (reading && size === 0) {
          take(name, Buffer.alloc(0));
          reading = null;
        }
      }
    }
  } finally {
    stream.destroy();
  }
}

/** The first entry name of a zip compressed inside a file. */
async function firstEntryName(path: string, start: number, end: number): Promise<string> {
  let first: string | null = null;
  await walkCompressedZip(path, start, end, (name) => {
    first = name;
    return 'stop';
  });
  if (first === null) throw new Error('no entry at the start of the wrapped note');
  return first;
}

export interface Backup {
  path: string;
  /**
   * The notebook's own `.note` inside a library backup, which holds many; null when the file is
   * the notebook's backup (wrapped or not).
   */
  member: string | null;
  notebookId: string;
  title: string;
  /** From the name's date stamp, or the file's modification time without one. */
  madeMs: number;
}

/** Title and time from `<title>_<yyyy-mm-dd_hh_mm_ss>.note`, in local time as the app names it. */
function backupName(fileName: string, modifiedMs: number): { title: string; madeMs: number } {
  const match = BACKUP_NAME.exec(fileName);
  if (!match) return { title: fileName.replace(/\.note$/i, ''), madeMs: modifiedMs };
  const [, title, year, month, day, hours, minutes, seconds] = match;
  const made = new Date(+year, +month - 1, +day, +hours, +minutes, +seconds);
  return { title, madeMs: made.getTime() };
}

const NOTE_FILE = /\.note$/i;

/** A `.note` at the top of a wrapper: the wrapped notebook, or one of a library backup's. */
function isWrappedNote(entry: ZipEntry): boolean {
  return !entry.name.includes('/') && NOTE_FILE.test(entry.name);
}

/** The notebook a zip of a `.note` (rooted at the notebook's id) holds. */
function notebookIdOf(firstName: string): string | null {
  return NOTEBOOK_ROOT.exec(firstName)?.[1] ?? null;
}

/** The notebook of a `.note` stored or compressed at `entry` of the wrapper read by `read`. */
async function innerNotebookId(
  path: string,
  handle: FileHandle,
  read: ReadRange,
  entry: ZipEntry,
): Promise<string | null> {
  const start = await dataOffset(read, entry);
  if (entry.method === STORED) {
    const innerEntries = await zipDirectory(fileRange(handle, start), entry.compressedSize);
    return notebookIdOf(innerEntries[0]?.name ?? '');
  }
  return notebookIdOf(await firstEntryName(path, start, start + entry.compressedSize - 1));
}

type HeldNotebook = { member: string | null; notebookId: string };

/**
 * The notebooks a `.note` holds. A notebook's backup holds one: its members sit in a folder named
 * after it, or, wrapped (`extraInfo`), in the one `.note` inside. A library backup ("Back up" of
 * everything) is a wrapper with one `.note` per notebook, each named after its title.
 */
async function notebooksOf(path: string): Promise<HeldNotebook[]> {
  const handle = await open(path, 'r');
  try {
    const read = fileRange(handle, 0);
    const entries = await zipDirectory(read, (await handle.stat()).size);
    const isWrapped = entries.some((entry) => entry.name === WRAPPER_INFO);
    const inner = entries.filter(isWrappedNote);
    if (!isWrapped || !inner.length) {
      const notebookId = notebookIdOf(entries[0]?.name ?? '');
      return notebookId ? [{ member: null, notebookId }] : [];
    }
    const held: HeldNotebook[] = [];
    for (const entry of inner) {
      const notebookId = await innerNotebookId(path, handle, read, entry);
      if (notebookId) held.push({ member: inner.length === 1 ? null : entry.name, notebookId });
    }
    return held;
  } finally {
    await handle.close();
  }
}

/**
 * What was read from a file, kept while its size and modification time stay the same. Each key
 * holds one entry, so a backup rewritten many times does not fill the cache with old versions.
 */
class FileCache<T> {
  private readonly entries = new Map<string, { stamp: string; value: T }>();

  get(key: string, stamp: string): T | undefined {
    const entry = this.entries.get(key);
    return entry?.stamp === stamp ? entry.value : undefined;
  }

  set(key: string, stamp: string, value: T): void {
    this.entries.set(key, { stamp, value });
  }
}

function fileStamp(info: { size: number; mtimeMs: number }): string {
  return `${info.size}\0${info.mtimeMs}`;
}

/** Notebooks of each backup already looked at, by path. */
const notebookCache = new FileCache<HeldNotebook[]>();

async function backupsIn(folder: string): Promise<Backup[]> {
  let names: string[];
  try {
    names = (await readdir(folder)).filter((name) => NOTE_FILE.test(name));
  } catch {
    return [];
  }
  const found = await Promise.all(
    names.map(async (name): Promise<Backup[]> => {
      const path = join(folder, name);
      try {
        const info = await stat(path);
        if (!info.isFile()) return [];
        const stamp = fileStamp(info);
        let held = notebookCache.get(path, stamp);
        if (!held) {
          held = await notebooksOf(path);
          notebookCache.set(path, stamp, held);
        }
        const { title, madeMs } = backupName(name, info.mtimeMs);
        return held.map(({ member, notebookId }) => ({
          path,
          member,
          notebookId,
          // A library backup's name says when it was made; its members are named by title.
          title: member === null ? title : member.replace(NOTE_FILE, '').trim(),
          madeMs,
        }));
      } catch {
        // A file that is not a readable zip is not a backup.
        return [];
      }
    }),
  );
  return found.flat();
}

/** The newest backup of each notebook in `folders` (the StarNote folder and the save folder). */
export async function newestBackups(folders: string[]): Promise<Map<string, Backup>> {
  const newest = new Map<string, Backup>();
  for (const backup of (await Promise.all(folders.map(backupsIn))).flat()) {
    const known = newest.get(backup.notebookId);
    if (!known || backup.madeMs > known.madeMs) newest.set(backup.notebookId, backup);
  }
  return newest;
}

type BackupRecords = { noteInfo: Uint8Array; extra: Uint8Array | null };

/** The records of a wrapped backup whose inner note is compressed, read in one pass. */
async function wrappedRecords(
  path: string,
  start: number,
  end: number,
  wanted: string[],
): Promise<Map<string, Buffer>> {
  const found = new Map<string, Buffer>();
  await walkCompressedZip(
    path,
    start,
    end,
    (name) => {
      if (found.size === wanted.length) return 'stop';
      return wanted.includes(name) ? 'read' : 'skip';
    },
    (name, data) => found.set(name, data),
  );
  return found;
}

type HeldBy = Pick<Backup, 'path' | 'member' | 'notebookId'>;

/** The wrapped `.note` holding the notebook: the library backup's member, or the only one. */
function innerNote(entries: ZipEntry[], member: string | null): ZipEntry | undefined {
  if (member !== null) return entries.find((entry) => entry.name === member);
  return entries.find(isWrappedNote);
}

async function readBackupRecords({ path, member, notebookId }: HeldBy): Promise<BackupRecords> {
  const wanted = [NOTE_INFO_PATH, EXTRA_PATH].map((inside) => `${notebookId}/${inside}`);
  const handle = await open(path, 'r');
  let found = new Map<string, Buffer>();
  try {
    const read = fileRange(handle, 0);
    let entries = await zipDirectory(read, (await handle.stat()).size);
    let innerRead = read;
    const inner = innerNote(entries, member);
    if (entries.some((entry) => entry.name === WRAPPER_INFO) && inner) {
      const start = await dataOffset(read, inner);
      if (inner.method !== STORED) {
        found = await wrappedRecords(path, start, start + inner.compressedSize - 1, wanted);
        entries = [];
      } else {
        innerRead = fileRange(handle, start);
        entries = await zipDirectory(innerRead, inner.compressedSize);
      }
    }
    for (const entry of entries.filter((candidate) => wanted.includes(candidate.name))) {
      found.set(entry.name, await entryBytes(innerRead, entry));
    }
  } finally {
    await handle.close();
  }
  const [noteInfo, extra] = wanted.map((name) => found.get(name) ?? null);
  if (!noteInfo) throw new Error(`${path} has no ${NOTE_INFO_PATH}`);
  return { noteInfo, extra };
}

/** Records already read, by backup path and notebook (a library backup holds many). */
const recordCache = new FileCache<BackupRecords>();

/** `note/pb/note_info` and `extra/pb/extra` of a notebook in a backup. */
export async function backupRecords(backup: HeldBy): Promise<BackupRecords> {
  const key = `${backup.path}\0${backup.notebookId}`;
  const stamp = fileStamp(await stat(backup.path));
  const cached = recordCache.get(key, stamp);
  if (cached) return cached;
  const records = await readBackupRecords(backup);
  recordCache.set(key, stamp, records);
  return records;
}

/** A notebook's backup as a `.note` file: the file itself, or its member of a library backup. */
export async function backupNoteFile({
  path,
  member,
}: Pick<Backup, 'path' | 'member'>): Promise<Buffer> {
  if (member === null) return readFile(path);
  const handle = await open(path, 'r');
  try {
    const read = fileRange(handle, 0);
    const entry = (await zipDirectory(read, (await handle.stat()).size)).find(
      (candidate) => candidate.name === member,
    );
    if (!entry) throw new Error(`${path} no longer holds ${member}`);
    return await entryBytes(read, entry);
  } finally {
    await handle.close();
  }
}
