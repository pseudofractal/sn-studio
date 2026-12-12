/**
 * The main process's file handling: path guards, version-7 UUIDs, the edit journal, and reading
 * backups (plain, wrapped, library, zip64). Every file is synthetic and written to a temporary
 * folder.
 */
import { zipSync, type Zippable } from 'fflate';
import { mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as rendererBrand from '../src/lib/brand';
import { uuid7 as newUuid7 } from '../src/lib/journalEntries';
import {
  backups,
  brand,
  driveSetup,
  journal,
  linuxSetup,
  paths,
  pdfArchive,
  syncFolder,
  uuid7,
} from './desktopModules';

const encoder = new TextEncoder();
const NOTEBOOK_A = 'aaaaaaaa-0000-4000-8000-000000000001';
const NOTEBOOK_B = 'bbbbbbbb-0000-4000-8000-000000000002';
const NOTE_INFO = 'note/pb/note_info';
const EXTRA = 'extra/pb/extra';
const STORED = { level: 0 } as const;
const DEFLATED = { level: 6 } as const;

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'sn-studio-test-'));
});

afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

describe('brand', () => {
  it('names the app in the main process as the page does', () => {
    expect(brand.APP_NAME).toBe(rendererBrand.APP_NAME);
    expect(brand.APP_SLUG).toBe(rendererBrand.APP_SLUG);
  });
});

describe('driveSetup', () => {
  async function makeFolder(...parts: string[]): Promise<string> {
    const path = join(folder, ...parts);
    await mkdir(path, { recursive: true });
    return path;
  }

  /** A StarNote folder as a sync tool copies it, with one notebook unless `isEmpty`. */
  function makeStarNote(isEmpty: boolean, ...parts: string[]): Promise<string> {
    const documentFolder = [...parts, 'StarNote', 'sync', 'v1', 'account', 'document'];
    return makeFolder(...documentFolder, ...(isEmpty ? [] : [NOTEBOOK_A]));
  }

  it('finds synced StarNote folders in a Drive root or one level below, in any language', async () => {
    await makeStarNote(false, 'G', 'My Drive');
    await makeStarNote(false, 'G', 'Meine Ablage');
    await makeStarNote(false, 'H');
    await makeFolder('I', 'My Drive', 'StarNote');
    await makeStarNote(true, 'J');
    const roots = ['G', 'H', 'I', 'J', 'missing'].map((name) => join(folder, name));
    const found = await driveSetup.findStarNoteFolders(roots);
    expect(found.sort()).toEqual(
      [
        join(folder, 'G', 'Meine Ablage', 'StarNote'),
        join(folder, 'G', 'My Drive', 'StarNote'),
        join(folder, 'H', 'StarNote'),
      ].sort(),
    );
  });

  it('says when a sync folder has no notebook yet, and when there is none', async () => {
    const empty = await makeStarNote(true, 'copying');
    const starNote = join(empty, '..', '..', '..', '..');
    await expect(syncFolder.findDocumentFolder(starNote)).rejects.toThrow(
      'no notebook has synced into it yet',
    );
    const other = await makeFolder('other');
    await expect(syncFolder.findDocumentFolder(other)).rejects.toThrow('holds no StarNote sync');
    await makeFolder('copying', 'StarNote', 'sync', 'v1', 'account', 'document', NOTEBOOK_A);
    expect(await syncFolder.findDocumentFolder(starNote)).toBe(empty);
  });

  it('looks in every Google Drive account under macOS CloudStorage, not other providers', async () => {
    await makeFolder('Library', 'CloudStorage', 'GoogleDrive-someone@example.com');
    await makeFolder('Library', 'CloudStorage', 'OneDrive-Personal');
    const roots = await driveSetup.driveRoots('macos', folder, {});
    expect(roots).toContain(
      join(folder, 'Library', 'CloudStorage', 'GoogleDrive-someone@example.com'),
    );
    expect(roots.some((root) => root.includes('OneDrive'))).toBe(false);
  });

  it('looks on every Windows drive letter and in the user folder', async () => {
    const roots = await driveSetup.driveRoots('windows', folder, { USERPROFILE: 'C:\\Users\\me' });
    expect(roots).toContain('G:\\');
    expect(roots).toContain('C:\\Users\\me');
  });

  it('names the platforms and opens only its own guide pages', () => {
    expect(driveSetup.setupPlatform('win32')).toBe('windows');
    expect(driveSetup.setupPlatform('darwin')).toBe('macos');
    expect(driveSetup.setupPlatform('freebsd')).toBe('other');
    expect(driveSetup.isGuideLink('driveDownload')).toBe(true);
    expect(driveSetup.isGuideLink('https://example.com')).toBe(false);
    expect(driveSetup.isGuideLink('toString')).toBe(false);
    for (const url of Object.values(driveSetup.GUIDE_LINKS)) expect(url).toMatch(/^https:\/\//);
  });
});

describe('linuxSetup', () => {
  const osRelease = (id: string, idLike?: string) =>
    linuxSetup.parseOsRelease(`NAME="Test"\nID=${id}\n${idLike ? `ID_LIKE="${idLike}"\n` : ''}`);

  it('reads os-release with and without quotes', () => {
    const fields = linuxSetup.parseOsRelease(
      'NAME="Arch Linux"\nPRETTY_NAME=\'Arch Linux\'\nID=arch\n# comment\n\nBUILD_ID=rolling\n',
    );
    expect(fields).toMatchObject({ NAME: 'Arch Linux', PRETTY_NAME: 'Arch Linux', ID: 'arch' });
  });

  it('gives derived distributions their parent family', () => {
    expect(linuxSetup.distroFamily(osRelease('arch'))).toBe('arch');
    expect(linuxSetup.distroFamily(osRelease('manjaro', 'arch'))).toBe('arch');
    expect(linuxSetup.distroFamily(osRelease('endeavouros', 'arch'))).toBe('arch');
    expect(linuxSetup.distroFamily(osRelease('ubuntu', 'debian'))).toBe('ubuntu');
    expect(linuxSetup.distroFamily(osRelease('linuxmint', 'ubuntu debian'))).toBe('ubuntu');
    expect(linuxSetup.distroFamily(osRelease('debian'))).toBe('ubuntu');
    expect(linuxSetup.distroFamily(osRelease('fedora'))).toBe('fedora');
    expect(linuxSetup.distroFamily(osRelease('nobara', 'fedora'))).toBe('fedora');
    expect(linuxSetup.distroFamily(osRelease('nixos'))).toBe('nixos');
    expect(linuxSetup.distroFamily(osRelease('rhel', 'centos fedora'))).toBe('fedora');
    expect(linuxSetup.distroFamily(osRelease('opensuse-tumbleweed', 'opensuse suse'))).toBe(
      'other',
    );
    expect(linuxSetup.distroFamily({})).toBe('other');
  });

  it('tells a Flatpak or an AppImage from other installs', () => {
    expect(linuxSetup.linuxPackaging({}, true)).toBe('flatpak');
    expect(linuxSetup.linuxPackaging({ APPIMAGE: '/apps/sn.AppImage' }, false)).toBe('appimage');
    expect(linuxSetup.linuxPackaging({}, false)).toBe('other');
  });

  it('looks for rclone on PATH and in Nix profiles, never inside the Nix store', () => {
    const candidates = linuxSetup.rcloneCandidates(
      { PATH: '/nix/store/abc-rclone/bin:/usr/bin', USER: 'me' },
      '/home/me',
    );
    expect(candidates.some((path) => path.startsWith('/nix/store/'))).toBe(false);
    expect(candidates).toContain('/home/me/.nix-profile/bin/rclone');
    expect(candidates).toContain('/etc/profiles/per-user/me/bin/rclone');
    expect(candidates).toContain('/run/current-system/sw/bin/rclone');
    expect(candidates.filter((path) => path === '/usr/bin/rclone')).toHaveLength(1);
  });

  it('copies read-only into ~/StarNote with the rclone found', () => {
    const { service, timer } = linuxSetup.copyUnits('/home/me/.nix-profile/bin/rclone');
    expect(service).toContain(
      'ExecStart=/home/me/.nix-profile/bin/rclone copy starnote:StarNote %h/StarNote --fast-list',
    );
    expect(timer).toContain('WantedBy=timers.target');
    const { homeManager, nixos } = linuxSetup.nixSnippets();
    expect(homeManager).toContain('"${pkgs.rclone}/bin/rclone copy starnote:StarNote');
    expect(nixos).toContain('wantedBy = [ "timers.target" ];');
  });

  it('adds the timer files, keeps identical ones and refuses to replace others', async () => {
    const bin = await mkdir(join(folder, 'bin'), { recursive: true }).then(() =>
      join(folder, 'bin'),
    );
    await writeFile(join(bin, 'rclone'), '');
    const env = { PATH: bin, XDG_CONFIG_HOME: join(folder, 'config') };
    const units = join(folder, 'config', 'systemd', 'user');
    const servicePath = join(units, `${linuxSetup.COPY_UNIT}.service`);

    let status = await linuxSetup.linuxSetupStatus(env, folder);
    expect(status.rclonePath).toBe(join(bin, 'rclone'));
    expect(status.copyTimer).toBe('missing');

    await linuxSetup.addCopyTimer(env, folder);
    expect(await readFile(servicePath, 'utf8')).toContain(`${join(bin, 'rclone')} copy`);
    status = await linuxSetup.linuxSetupStatus(env, folder);
    expect(status.copyTimer).toBe('added');
    await linuxSetup.addCopyTimer(env, folder);

    await writeFile(servicePath, '[Service]\nExecStart=/bin/true\n');
    expect((await linuxSetup.linuxSetupStatus(env, folder)).copyTimer).toBe('different');
    await expect(linuxSetup.addCopyTimer(env, folder)).rejects.toThrow('already exists');
    expect(await readFile(servicePath, 'utf8')).toBe('[Service]\nExecStart=/bin/true\n');

    await mkdir(join(units, 'timers.target.wants'), { recursive: true });
    await writeFile(join(units, 'timers.target.wants', `${linuxSetup.COPY_UNIT}.timer`), '');
    expect((await linuxSetup.linuxSetupStatus(env, folder)).copyTimer).toBe('enabled');
  });
});

describe('paths', () => {
  const base = join('/', 'data', 'notes');

  it('gives the relative path below a folder, empty for the folder itself', () => {
    expect(paths.pathBelow(base, join(base, 'a', 'b.pdf'))).toBe(join('a', 'b.pdf'));
    expect(paths.pathBelow(base, base)).toBe('');
    expect(paths.isInside(base, base)).toBe(true);
  });

  it('keeps names that start with two dots', () => {
    expect(paths.pathBelow(base, join(base, '..notes'))).toBe('..notes');
  });

  it('refuses paths outside, including a sibling sharing the prefix', () => {
    expect(paths.pathBelow(base, join(base, '..'))).toBeNull();
    expect(paths.pathBelow(base, join(base, '..', 'other'))).toBeNull();
    expect(paths.pathBelow(base, `${base}-old`)).toBeNull();
    expect(paths.isInside(join('/', 'data'), base)).toBe(false);
  });
});

describe('uuid7', () => {
  it('reads the time a version-7 UUID starts with', () => {
    const atMs = Date.UTC(2026, 11, 12, 8);
    const id = newUuid7(atMs);
    expect(uuid7.UUID7.test(id)).toBe(true);
    expect(uuid7.uuid7TimeMs(id)).toBe(atMs);
  });

  it('accepts only version 7', () => {
    expect(uuid7.UUID7.test(NOTEBOOK_A)).toBe(false);
    expect(uuid7.UUID7.test(newUuid7(0).toUpperCase())).toBe(false);
  });
});

describe('syncFolder.notebookFile', () => {
  const documentFolder = join('/', 'sync', 'Document');

  it('resolves a file below the notebook folder', () => {
    expect(syncFolder.notebookFile(documentFolder, NOTEBOOK_A, 'changes/x.zip')).toBe(
      join(documentFolder, NOTEBOOK_A, 'changes', 'x.zip'),
    );
  });

  it('refuses the folder itself, paths that leave it, and ids that are not UUIDs', () => {
    expect(syncFolder.notebookFile(documentFolder, NOTEBOOK_A, '')).toBeNull();
    expect(syncFolder.notebookFile(documentFolder, NOTEBOOK_A, '../other/x.zip')).toBeNull();
    expect(syncFolder.notebookFile(documentFolder, NOTEBOOK_A, '/etc/passwd')).toBeNull();
    expect(syncFolder.notebookFile(documentFolder, '..', 'x.zip')).toBeNull();
    expect(syncFolder.notebookFile(documentFolder, 'notes', 'x.zip')).toBeNull();
  });
});

describe('pdfArchive.writeArchivePdf', () => {
  const pdf = encoder.encode('%PDF-1.7 test');

  it('writes nested PDFs and replaces one of the same name', async () => {
    const written = await pdfArchive.writeArchivePdf(folder, 'Classes/Thesis.pdf', pdf);
    expect(written).toBe(join(folder, 'Classes', 'Thesis.pdf'));
    await pdfArchive.writeArchivePdf(folder, 'Classes/Thesis.pdf', encoder.encode('%PDF new'));
    expect(await readFile(written, 'utf8')).toBe('%PDF new');
    expect(await readdir(join(folder, 'Classes'))).toEqual(['Thesis.pdf']);
  });

  it.each([
    '../x.pdf',
    'a/../../x.pdf',
    'a/./x.pdf',
    '/tmp/x.pdf',
    'a//x.pdf',
    ' /x.pdf',
    'notes.txt',
    'a:b.pdf',
    'a\\..\\x.pdf',
    'what?.pdf',
  ])('refuses %s', async (relativePath) => {
    await expect(pdfArchive.writeArchivePdf(folder, relativePath, pdf)).rejects.toThrow(
      /not a PDF path/,
    );
    expect(await readdir(folder)).toEqual([]);
  });
});

describe('journal', () => {
  const key = NOTEBOOK_A;

  it('reads back entries oldest first, filed by month', async () => {
    const december = newUuid7(Date.UTC(2026, 11, 1));
    const november = newUuid7(Date.UTC(2026, 10, 30));
    await journal.appendJournal(folder, key, december, '{"n":2}');
    await journal.appendJournal(folder, key, november, '{"n":1}');
    expect(await journal.readJournal(folder, key)).toEqual(['{"n":1}', '{"n":2}']);
    expect((await readdir(join(folder, 'journal', key))).sort()).toEqual(['2026-11', '2026-12']);
  });

  it('reads an empty journal for a notebook without one', async () => {
    expect(await journal.readJournal(folder, key)).toEqual([]);
  });

  it('refuses keys that are not folder names and entry ids that are not version 7', async () => {
    const id = newUuid7(Date.now());
    await expect(journal.appendJournal(folder, '../x', id, '{}')).rejects.toThrow(/journal key/);
    await expect(journal.readJournal(folder, 'a/b')).rejects.toThrow(/journal key/);
    await expect(journal.appendJournal(folder, key, NOTEBOOK_B, '{}')).rejects.toThrow(/version-7/);
  });

  it('names the entry that cannot be read', async () => {
    const id = newUuid7(Date.UTC(2026, 11, 1));
    await journal.appendJournal(folder, key, id, '{}');
    await writeFile(join(folder, 'journal', key, '2026-12', `${id}.json.gz`), 'not gzip');
    await expect(journal.readJournal(folder, key)).rejects.toThrow(`2026-12/${id}.json.gz`);
  });
});

/** A `.note` zip: members rooted at the notebook's id, records holding the given text. */
function noteZip(notebookId: string, noteInfo: string): Uint8Array {
  const files: Zippable = {
    [`${notebookId}/${NOTE_INFO}`]: encoder.encode(noteInfo),
    [`${notebookId}/${EXTRA}`]: encoder.encode(`extra of ${noteInfo}`),
    [`${notebookId}/page/data`]: new Uint8Array(4096).fill(7),
  };
  return zipSync(files);
}

/** A wrapper as newer app versions write it: `extraInfo` and one or more `.note` files. */
function wrapper(notes: Record<string, Uint8Array>, options: { level: 0 | 6 }): Uint8Array {
  const files: Zippable = { extraInfo: encoder.encode('{}') };
  for (const [name, note] of Object.entries(notes)) files[name] = [note, options];
  return zipSync(files);
}

const ZIP64_END_BYTES = 56;
const ZIP64_LOCATOR_BYTES = 20;
const END_BYTES = 22;
const DIRECTORY_ENTRY_BYTES = 46;
const ZIP64_EXTRA_BYTES = 4 + 16;
const ALL_ONES = 0xffffffff;

/**
 * The same zip written as zip64: each directory entry's compressed size and local offset move to
 * a zip64 extra field, and the directory is found through a zip64 end record.
 */
function asZip64(zip: Uint8Array): Uint8Array {
  const bytes = Buffer.from(zip);
  const endAt = bytes.length - END_BYTES;
  const entryCount = bytes.readUInt16LE(endAt + 10);
  const directoryLength = bytes.readUInt32LE(endAt + 12);
  const directoryOffset = bytes.readUInt32LE(endAt + 16);
  const entries: Buffer[] = [];
  for (let at = directoryOffset; at < directoryOffset + directoryLength;) {
    const nameLength = bytes.readUInt16LE(at + 28);
    const extraLength = bytes.readUInt16LE(at + 30);
    const commentLength = bytes.readUInt16LE(at + 32);
    const nameEnd = at + DIRECTORY_ENTRY_BYTES + nameLength;
    const header = Buffer.from(bytes.subarray(at, nameEnd));
    const extra = Buffer.alloc(ZIP64_EXTRA_BYTES);
    extra.writeUInt16LE(0x0001, 0);
    extra.writeUInt16LE(16, 2);
    extra.writeBigUInt64LE(BigInt(header.readUInt32LE(20)), 4);
    extra.writeBigUInt64LE(BigInt(header.readUInt32LE(42)), 12);
    header.writeUInt32LE(ALL_ONES, 20);
    header.writeUInt32LE(ALL_ONES, 42);
    header.writeUInt16LE(extraLength + ZIP64_EXTRA_BYTES, 30);
    const rest = bytes.subarray(nameEnd, nameEnd + extraLength + commentLength);
    entries.push(header, extra, rest);
    at = nameEnd + extraLength + commentLength;
  }
  const directory = Buffer.concat(entries);
  const zip64EndAt = directoryOffset + directory.length;
  const zip64End = Buffer.alloc(ZIP64_END_BYTES);
  zip64End.writeUInt32LE(0x06064b50, 0);
  zip64End.writeBigUInt64LE(BigInt(ZIP64_END_BYTES - 12), 4);
  zip64End.writeBigUInt64LE(BigInt(entryCount), 24);
  zip64End.writeBigUInt64LE(BigInt(entryCount), 32);
  zip64End.writeBigUInt64LE(BigInt(directory.length), 40);
  zip64End.writeBigUInt64LE(BigInt(directoryOffset), 48);
  const locator = Buffer.alloc(ZIP64_LOCATOR_BYTES);
  locator.writeUInt32LE(0x07064b50, 0);
  locator.writeBigUInt64LE(BigInt(zip64EndAt), 8);
  locator.writeUInt32LE(1, 16);
  const end = Buffer.from(bytes.subarray(endAt));
  end.writeUInt32LE(ALL_ONES, 12);
  end.writeUInt32LE(ALL_ONES, 16);
  return Buffer.concat([bytes.subarray(0, directoryOffset), directory, zip64End, locator, end]);
}

async function writeBackup(name: string, bytes: Uint8Array): Promise<string> {
  const path = join(folder, name);
  await writeFile(path, bytes);
  return path;
}

async function recordsText(backup: { path: string; member: string | null; notebookId: string }) {
  const { noteInfo, extra } = await backups.backupRecords(backup);
  return [Buffer.from(noteInfo).toString(), extra && Buffer.from(extra).toString()];
}

describe('backups', () => {
  const plain = noteZip(NOTEBOOK_A, 'info A');

  it.each([
    ['plain', plain],
    ['wrapped and stored', wrapper({ 'Thesis.note': plain }, STORED)],
    ['wrapped and compressed', wrapper({ 'Thesis.note': plain }, DEFLATED)],
    ['zip64', asZip64(plain)],
    ['wrapped in a zip64 wrapper', asZip64(wrapper({ 'Thesis.note': plain }, STORED))],
  ])('reads a %s backup', async (_, bytes) => {
    await writeBackup('Thesis_2026-12-01_10_00_00.note', bytes);
    const found = await backups.newestBackups([folder]);
    const backup = found.get(NOTEBOOK_A)!;
    expect(backup).toMatchObject({ member: null, notebookId: NOTEBOOK_A, title: 'Thesis' });
    expect(backup.madeMs).toBe(new Date(2026, 11, 1, 10).getTime());
    expect(await recordsText(backup)).toEqual(['info A', 'extra of info A']);
    expect(await backups.backupNoteFile(backup)).toEqual(Buffer.from(bytes));
  });

  it.each([
    ['stored', STORED],
    ['compressed', DEFLATED],
  ])('reads each notebook of a %s library backup', async (_, options) => {
    const notebookB = noteZip(NOTEBOOK_B, 'info B');
    await writeBackup(
      'Library_2026-12-02_09_00_00.note',
      wrapper({ 'Thesis.note': plain, 'Physics notes .note': notebookB }, options),
    );
    const found = await backups.newestBackups([folder]);
    expect([...found.keys()].sort()).toEqual([NOTEBOOK_A, NOTEBOOK_B]);
    const backupB = found.get(NOTEBOOK_B)!;
    expect(backupB).toMatchObject({ member: 'Physics notes .note', title: 'Physics notes' });
    expect(await recordsText(backupB)).toEqual(['info B', 'extra of info B']);
    expect(await backups.backupNoteFile(backupB)).toEqual(Buffer.from(notebookB));
  });

  it('keeps the newest backup of each notebook across folders', async () => {
    await writeBackup('Thesis_2026-12-01_10_00_00.note', plain);
    const saveFolder = join(folder, 'saved');
    await writeFile(join(folder, 'not a backup.note'), 'plain text');
    await mkdir(saveFolder);
    const newer = noteZip(NOTEBOOK_A, 'info A, newer');
    await writeFile(join(saveFolder, 'Thesis renamed_2026-12-03_10_00_00.note'), newer);
    const found = await backups.newestBackups([folder, saveFolder, join(folder, 'missing')]);
    expect([...found.keys()]).toEqual([NOTEBOOK_A]);
    expect(found.get(NOTEBOOK_A)!.title).toBe('Thesis renamed');
    expect(await recordsText(found.get(NOTEBOOK_A)!)).toEqual([
      'info A, newer',
      'extra of info A, newer',
    ]);
  });

  it('reads a rewritten backup again', async () => {
    const path = await writeBackup('Thesis.note', plain);
    const held = { path, member: null, notebookId: NOTEBOOK_A };
    expect((await recordsText(held))[0]).toBe('info A');
    await writeFile(path, noteZip(NOTEBOOK_A, 'info A, edited'));
    const later = new Date(Date.now() + 60_000);
    await utimes(path, later, later);
    expect((await recordsText(held))[0]).toBe('info A, edited');
  });
});
