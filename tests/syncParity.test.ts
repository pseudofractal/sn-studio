/**
 * Parity of sync-folder replay with `.note` backups on real notebooks. Both are private, so they
 * are not in the repository: set SYNC_PARITY_DIR to a folder holding, for each notebook,
 * `<name>.note` (a backup) and `<name>.sync/` (its sync document folder, with only the change sets
 * made before the backup under `inc/`). Skipped otherwise.
 *
 * What a page shows is compared: its live objects with their points, its PDF page and template.
 * Page order, size and theme come from the tablet's library in a backup and from page records in
 * the sync folder, which can differ (see `syncFolder.ts`), so they are not compared.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FormatError } from '../src/lib/format/protobuf';
import { ObjectKind, readNote, type Note, type PageObject } from '../src/lib/format/note';
import { applyChangeSet, emptySyncNotebook, readSyncNote } from '../src/lib/format/syncFolder';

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

/** The replayed notebook and the time of its last change set. */
function readSyncFolder(folder: string): { note: Note; lastChangeMs: number } {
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
  return { note: readSyncNote(notebook, files, 'From sync'), lastChangeMs };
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
        const backupPages = new Map(backup.pages.map((page) => [page.uuid, page]));
        expect(new Set(note.pages.map((page) => page.uuid))).toEqual(new Set(backupPages.keys()));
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
});
