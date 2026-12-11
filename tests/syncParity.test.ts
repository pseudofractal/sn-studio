/**
 * Parity of sync-folder replay with `.note` backups on real notebooks. Both are private, so they
 * are not in the repository: set SYNC_PARITY_DIR to a folder holding, for each notebook,
 * `<name>.note` (a backup) and `<name>.sync/` (its sync document folder, with only the change sets
 * made before the backup under `inc/`). Skipped otherwise.
 *
 * What a page shows is compared: its live objects with their points, its PDF page and template.
 * Page order, size and theme come from the tablet's library in a backup and from page records in
 * the sync folder, which can differ (see `syncFolder.ts`), so they are not compared.
 *
 * The replayed notebook is also written as a `.note` (`syncNoteWriter.ts`), with and without the
 * backup's library records, and read back: it must show what the replay shows, in the backup's
 * page order.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FormatError } from '../src/lib/format/protobuf';
import { ObjectKind, readNote, type Note, type PageObject } from '../src/lib/format/note';
import { unzipSync } from 'fflate';
import {
  applyChangeSet,
  emptySyncNotebook,
  readSyncNote,
  type SyncNotebook,
} from '../src/lib/format/syncFolder';
import { writeSyncNote } from '../src/lib/format/syncNoteWriter';

const parityDir = process.env.SYNC_PARITY_DIR;
const SYNC_SUFFIX = '.sync';
/** Large notebooks take several seconds to read twice. */
const NOTEBOOK_TIMEOUT_MS = 60_000;
/** A version-7 UUID starts with its Unix time in ms, as 12 hex digits. */
const UUID7_TIME_DIGITS = 12;

function filesBelow(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? filesBelow(path) : [path];
  });
}

interface Replayed {
  notebook: SyncNotebook;
  files: Map<string, Uint8Array>;
  note: Note;
  lastChangeMs: number;
}

/** The replayed notebook, its plain files, and the time of its last change set. */
function readSyncFolder(folder: string): Replayed {
  const notebookId = readdirSync(folder)
    .find((name) => name.endsWith('.png'))
    ?.slice(0, -4);
  if (!notebookId) throw new Error(`${folder}: no <notebookId>.png thumbnail`);
  const notebook = emptySyncNotebook(notebookId);
  const files = new Map<string, Uint8Array>();
  const changeSets: [string, string][] = [];
  for (const path of filesBelow(folder)) {
    const below = relative(folder, path);
    if (below.startsWith('inc/')) changeSets.push([below.split('/').pop()!.slice(0, -4), path]);
    else files.set(below, readFileSync(path));
  }
  changeSets.sort(([first], [second]) => (first < second ? -1 : 1));
  for (const [id, path] of changeSets) applyChangeSet(notebook, id, readFileSync(path));
  const lastId = changeSets.at(-1)![0];
  const lastChangeMs = parseInt(lastId.replace('-', '').slice(0, UUID7_TIME_DIGITS), 16);
  return { notebook, files, note: readSyncNote(notebook, files, 'From sync'), lastChangeMs };
}

/** Objects edited after `cutoffMs` in either copy: they are in the backup but not uploaded yet. */
function editedAfter(cutoffMs: number, ...copies: PageObject[][]): Set<string> {
  return new Set(
    copies
      .flat()
      .filter((object) => object.modifiedMs > cutoffMs)
      .map((object) => object.uuid),
  );
}

/**
 * The live objects a page shows, without what the two copies store differently: backups renumber
 * the points file ID, and resources are compared by what the app reads of them.
 */
function liveObjects(objects: PageObject[], skipped: Set<string>): Map<string, unknown> {
  return new Map(
    objects
      .filter((object) => !object.deleted && !skipped.has(object.uuid))
      .map((object) => {
        const resource = object.resource && {
          relativePath: object.resource.relativePath,
          title: object.resource.title || undefined,
          audioDuration: object.resource.audioDuration,
        };
        // A curved shape's middle control point holds a time-like value that differs between
        // the copies; shapes are drawn from the positions, which match.
        const points =
          object.kind === ObjectKind.Shape
            ? object.points?.map((point) => ({ ...point, timeMs: 0 }))
            : object.points;
        const shown = { ...object, points, resource, pointsFileId: null };
        return [object.uuid, shown] as const;
      }),
  );
}

/** Every object as the page shows it, deleted ones included; points files are named anew. */
function allObjects(note: Note): Map<string, unknown> {
  return new Map(
    note.pages.flatMap((page) =>
      page.objects.map((object) => [object.uuid, { ...object, pointsFileId: null }] as const),
    ),
  );
}

/** The backup's members, below its root, unwrapped when an export wrapper holds it. */
function backupMember(data: Uint8Array, root: string, path: string): Uint8Array | null {
  let archive = unzipSync(data);
  const inner = Object.keys(archive).find((name) => !name.includes('/') && name.endsWith('.note'));
  if (archive.extraInfo && inner) archive = unzipSync(archive[inner]);
  return archive[`${root}/${path}`] ?? null;
}

describe.skipIf(!parityDir)('sync folder parity with backups', () => {
  const names = parityDir
    ? readdirSync(parityDir)
        .filter((name) => name.endsWith(SYNC_SUFFIX))
        .map((name) => name.slice(0, -SYNC_SUFFIX.length))
    : [];
  for (const name of names) {
    it(
      name,
      (context) => {
        let backup: Note;
        try {
          backup = readNote(readFileSync(join(parityDir!, `${name}.note`)));
        } catch (error) {
          // Parity needs a backup SN Studio can read; reading backups is tested elsewhere.
          if (error instanceof FormatError) context.skip(`backup unreadable: ${error.message}`);
          throw error;
        }
        const { note, lastChangeMs } = readSyncFolder(join(parityDir!, `${name}${SYNC_SUFFIX}`));
        expect(new Set(note.pages.map((page) => page.uuid))).toEqual(
          new Set(backup.pages.map((page) => page.uuid)),
        );
        const backupPages = new Map(backup.pages.map((page) => [page.uuid, page]));
        for (const page of note.pages) {
          const expected = backupPages.get(page.uuid)!;
          expect(page.pdf, page.uuid).toEqual(expected.pdf);
          expect(page.template, page.uuid).toEqual(expected.template);
          const skipped = editedAfter(lastChangeMs, page.objects, expected.objects);
          expect(liveObjects(page.objects, skipped), page.uuid).toEqual(
            liveObjects(expected.objects, skipped),
          );
        }
      },
      NOTEBOOK_TIMEOUT_MS,
    );
  }

  for (const name of names) {
    it(
      `${name} written as .note`,
      () => {
        const replayed = readSyncFolder(join(parityDir!, `${name}${SYNC_SUFFIX}`));
        const backupBytes = readFileSync(join(parityDir!, `${name}.note`));
        const noteInfo = backupMember(backupBytes, replayed.notebook.id, 'note/pb/note_info');
        const extra = backupMember(backupBytes, replayed.notebook.id, 'extra/pb/extra');
        // One backup does not decode (see above); its library records are still usable.
        let backupOrder: string[] | null = null;
        try {
          backupOrder = readNote(backupBytes).pages.map((page) => page.uuid);
        } catch (error) {
          if (!(error instanceof FormatError)) throw error;
        }
        const libraries = noteInfo ? [{ noteInfo, extra }, null] : [null];
        for (const library of libraries) {
          const written = readNote(
            writeSyncNote(replayed.notebook, replayed.files, {
              title: 'Written',
              library,
              nowMs: 1,
            }),
          );
          expect(written.title).toBe('Written');
          expect(written.uuid).toBe(replayed.notebook.id);
          const pages = new Map(written.pages.map((page) => [page.uuid, page]));
          for (const page of replayed.note.pages) {
            const read = pages.get(page.uuid)!;
            expect(read.pdf, page.uuid).toEqual(page.pdf);
            expect(read.template, page.uuid).toEqual(page.template);
            if (!library)
              expect([read.width, read.height, read.colorTheme]).toEqual([
                page.width,
                page.height,
                page.colorTheme,
              ]);
          }
          expect(allObjects(written)).toEqual(allObjects(replayed.note));
          expect(written.notebookObjects.length).toBe(replayed.note.notebookObjects.length);
          const order = written.pages.map((page) => page.uuid);
          const expectedOrder = library
            ? (backupOrder ?? order)
            : replayed.note.pages.map((page) => page.uuid);
          expect(order.filter((id) => expectedOrder.includes(id))).toEqual(
            expectedOrder.filter((id) => order.includes(id)),
          );
        }
      },
      NOTEBOOK_TIMEOUT_MS,
    );
  }
});
