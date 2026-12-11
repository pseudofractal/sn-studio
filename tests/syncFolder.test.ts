/**
 * Replaying a notebook from synthetic sync-folder change sets (see `syncFolder.ts`). Real sync
 * folders are private; `syncParity.test.ts` compares them with backups when one is available.
 */
import { unzipSync, zipSync } from 'fflate';
import { readNote } from '../src/lib/format/note';
import { verifyEditedNote, writeEditedNote } from '../src/lib/format/noteWriter';
import { describe, expect, it } from 'vitest';
import { FormatError } from '../src/lib/format/protobuf';
import {
  bytesField,
  fixedFloat32Field,
  int32Field,
  joinRepeatedMessages,
  varintField,
} from '../src/lib/format/protobufEdit';
import {
  applyChangeSet,
  emptySyncNotebook,
  readSyncNote,
  type SyncNotebook,
} from '../src/lib/format/syncFolder';
import { CONTAINER_MARKERS, writeSyncNote } from '../src/lib/format/syncNoteWriter';
import { concat, utf8 } from './noteFixture';

const NOTEBOOK = '0a000000-0000-4000-8000-000000000001';
// The document record has an ID of its own, not the notebook's.
const DOCUMENT_RECORD = 'd0c00000000000000000000000000001';
const PAGE_A = 'aaaa0000000000000000000000000001';
const PAGE_B = 'bbbb0000000000000000000000000002';
const STROKE = 'c0000000-0000-4000-8000-000000000001';
const OTHER_STROKE = 'c0000000-0000-4000-8000-000000000002';
const PEN_KIND = 2;
const BLACK = 0xff000000;
const RED = 0xffff0000;

/** A pen stroke record modified at `modified` ms (field 3), with `extra` fields after it. */
function object(
  uuid: string,
  modified: number,
  argb = BLACK,
  extra: Uint8Array[] = [],
): Uint8Array {
  return concat([
    bytesField(1, utf8.encode(uuid)),
    varintField(2, 1000n),
    varintField(3, BigInt(modified)),
    int32Field(4, argb),
    fixedFloat32Field(5, 4.135),
    bytesField(7, utf8.encode('{"bottom":100.0,"left":0.0,"right":100.0,"top":0.0}')),
    varintField(12, BigInt(PEN_KIND)),
    ...extra,
  ]);
}

/** Field 25 as the sync folder writes it: big-endian x, y, pressure, tilt x, tilt y, ms. */
function embeddedPoints(points: [x: number, y: number, pressure: number, tilt: number][]) {
  const data = new Uint8Array(points.length * 16);
  const view = new DataView(data.buffer);
  points.forEach(([x, y, pressure, tilt], index) => {
    const at = index * 16;
    view.setFloat32(at, x);
    view.setFloat32(at + 4, y);
    view.setUint16(at + 8, pressure);
    view.setUint8(at + 10, tilt);
    view.setUint8(at + 11, tilt + 1);
    view.setUint32(at + 12, index * 8);
  });
  return bytesField(25, data);
}

function documentRecord(modified: number): Uint8Array {
  return concat([
    bytesField(1, utf8.encode(DOCUMENT_RECORD)),
    varintField(2, 1000n),
    varintField(3, BigInt(modified)),
    bytesField(9, utf8.encode(JSON.stringify({ colorTheme: 0 }))),
  ]);
}

/** A page record; `dark` sets field 14, which marks a dark page. */
function pageRecord(id: string, position: number, dark = false): Uint8Array {
  return concat([
    bytesField(1, utf8.encode(id)),
    varintField(2, 1000n),
    varintField(3, 2000n),
    fixedFloat32Field(4, position),
    bytesField(6, utf8.encode('{"bottom":2970.0,"left":0.0,"right":2100.0,"top":0.0}')),
    bytesField(9, utf8.encode('geo_layout')),
    ...(dark ? [varintField(14, 1n)] : []),
  ]);
}

interface ChangeSetParts {
  /** Object chunks as [page ID, chunk ID, object records]. */
  chunks?: [string, string, Uint8Array[]][];
  doc?: Uint8Array;
  pages?: Uint8Array[];
}

function changeSet(id: string, { chunks = [], doc, pages }: ChangeSetParts): Uint8Array {
  const entries: Parameters<typeof zipSync>[0] = { [`${id}/`]: new Uint8Array() };
  for (const [pageId, chunkId, objects] of chunks) {
    const name = `${pageId}#${chunkId}`;
    entries[`${id}/shape/${name}.zip`] = zipSync({ [name]: joinRepeatedMessages(objects) });
  }
  if (doc) entries[`${id}/docData/doc/${id}-doc`] = doc;
  if (pages) entries[`${id}/docData/page/${id}-page`] = joinRepeatedMessages(pages);
  return zipSync(entries);
}

function startedNotebook(): SyncNotebook {
  const notebook = emptySyncNotebook(NOTEBOOK);
  applyChangeSet(
    notebook,
    '01a00000-0000-7000-8000-000000000001',
    changeSet('01a00000-0000-7000-8000-000000000001', {
      doc: documentRecord(2000),
      pages: [pageRecord(PAGE_B, 2, true), pageRecord(PAGE_A, 1)],
    }),
  );
  return notebook;
}

describe('sync folder replay', () => {
  it('orders pages by insert position and decodes embedded points', () => {
    const notebook = startedNotebook();
    const id = '01a00000-0000-7000-8000-000000000002';
    const stroke = object(STROKE, 3000, BLACK, [embeddedPoints([[10, 20, 1500, 30]])]);
    applyChangeSet(notebook, id, changeSet(id, { chunks: [[PAGE_A, 'c1', [stroke]]] }));

    const note = readSyncNote(notebook, new Map(), 'Lecture');
    expect(note.title).toBe('Lecture');
    expect(note.pages.map((page) => page.uuid)).toEqual([PAGE_A, PAGE_B]);
    expect(note.pages[0]).toMatchObject({ width: 2100, height: 2970, colorTheme: 0 });
    // Page B is dark in a light notebook: each page's record sets its own theme.
    expect(note.pages[1].colorTheme).toBe(1);
    expect(note.pages[0].objects[0].points).toEqual([
      { x: 10, y: 20, pressure: 1500, tiltX: 30, tiltY: 31, timeMs: 0 },
    ]);
  });

  it('keeps the newest version of an object whatever order change sets arrive in', () => {
    const later = '01a00000-0000-7000-8000-000000000003';
    const earlier = '01a00000-0000-7000-8000-000000000002';
    const notebook = startedNotebook();
    applyChangeSet(
      notebook,
      later,
      changeSet(later, { chunks: [[PAGE_A, 'c', [object(STROKE, 5000, RED)]]] }),
    );
    const lateArrival = applyChangeSet(
      notebook,
      earlier,
      changeSet(earlier, { chunks: [[PAGE_A, 'c', [object(STROKE, 4000, BLACK)]]] }),
    );
    expect(lateArrival.pages.size).toBe(0);
    expect(readSyncNote(notebook, new Map(), '').pages[0].objects[0].argb).toBe(RED);
  });

  it('applies the chunks of one change set in chunk order and reports what changed', () => {
    const notebook = startedNotebook();
    const id = '01a00000-0000-7000-8000-000000000002';
    const change = applyChangeSet(
      notebook,
      id,
      changeSet(id, {
        chunks: [
          [PAGE_A, '01a2', [object(STROKE, 3000, RED)]],
          [PAGE_A, '01a1', [object(STROKE, 3000, BLACK), object(OTHER_STROKE, 3000)]],
        ],
      }),
    );
    expect([...change.pages]).toEqual([PAGE_A]);
    expect(change.objects).toEqual(new Set([STROKE, OTHER_STROKE]));
    expect(change.records.size).toBe(0);
    const objects = readSyncNote(notebook, new Map(), '').pages[0].objects;
    expect(objects.map((item) => [item.uuid, item.argb])).toEqual([
      [STROKE, RED],
      [OTHER_STROKE, BLACK],
    ]);
    expect(applyChangeSet(notebook, id, new Uint8Array()).pages.size).toBe(0);
  });

  it('keeps unchanged objects identical, so views redraw only what changed', () => {
    const notebook = startedNotebook();
    const first = '01a00000-0000-7000-8000-000000000002';
    const second = '01a00000-0000-7000-8000-000000000003';
    applyChangeSet(
      notebook,
      first,
      changeSet(first, { chunks: [[PAGE_A, 'c', [object(STROKE, 3000)]]] }),
    );
    const before = readSyncNote(notebook, new Map(), '').pages[0].objects[0];
    const added = object(OTHER_STROKE, 4000);
    applyChangeSet(notebook, second, changeSet(second, { chunks: [[PAGE_A, 'c', [added]]] }));
    const after = readSyncNote(notebook, new Map(), '').pages[0].objects;
    expect(after[0]).toBe(before);
    expect(after.map((item) => item.uuid)).toEqual([STROKE, OTHER_STROKE]);
  });

  it('keeps erased objects flagged deleted', () => {
    const notebook = startedNotebook();
    const erased = object(STROKE, 4000, BLACK, [varintField(15, 1n)]);
    const id = '01a00000-0000-7000-8000-000000000002';
    applyChangeSet(notebook, id, changeSet(id, { chunks: [[PAGE_B, 'c', [erased]]] }));
    expect(readSyncNote(notebook, new Map(), '').pages[1].objects[0].deleted).toBe(true);
  });

  it('files templates where a .note keeps them and skips Drive duplicates', () => {
    const template = utf8.encode('{"version":2}');
    const files = new Map([
      [`template/${PAGE_A}.template_json`, template],
      [`template/${PAGE_B}(1).template_json`, template],
    ]);
    const note = readSyncNote(startedNotebook(), files, '');
    expect(note.pages[0].template).toEqual({ version: 2 });
    expect(note.pages[1].template).toBeNull();
    expect(note.files.has(`template/json/${PAGE_A}.template_json`)).toBe(true);
  });

  it('rejects change sets with members it does not know', () => {
    const id = '01a00000-0000-7000-8000-000000000002';
    const unknownKind = zipSync({ [`${id}/docData/layer/x`]: new Uint8Array([1]) });
    expect(() => applyChangeSet(startedNotebook(), id, unknownKind)).toThrow(FormatError);
    const outside = zipSync({ [`other/docData/doc/x`]: documentRecord(1) });
    expect(() => applyChangeSet(startedNotebook(), id, outside)).toThrow(FormatError);
  });
});

describe('sync folder written as .note', () => {
  function writtenNotebook(): SyncNotebook {
    const notebook = startedNotebook();
    const id = '01a00000-0000-7000-8000-000000000002';
    const stroke = object(STROKE, 3000, BLACK, [embeddedPoints([[10, 20, 1500, 30]])]);
    const picture = object(OTHER_STROKE, 3000, BLACK, [
      bytesField(14, utf8.encode('{"uniqueId":"r1","title":""}')),
    ]);
    const resource = concat([
      bytesField(1, utf8.encode('r1')),
      varintField(3, 3000n),
      bytesField(8, utf8.encode('/photo.png')),
    ]);
    const entries: Parameters<typeof zipSync>[0] = {
      [`${id}/shape/${PAGE_A}#c.zip`]: zipSync({
        [`${PAGE_A}#c`]: joinRepeatedMessages([stroke, picture]),
      }),
      [`${id}/docData/resource/r`]: joinRepeatedMessages([resource]),
    };
    applyChangeSet(notebook, id, zipSync(entries));
    return notebook;
  }

  const files = new Map([
    [`template/${PAGE_A}.template_json`, utf8.encode('{"version":2}')],
    ['template/cover_pet.webp', new Uint8Array([1, 2, 3])],
  ]);

  it('reads back as the replayed notebook, with points and picture paths in place', () => {
    const notebook = writtenNotebook();
    const replayed = readSyncNote(notebook, files, 'Lecture');
    const written = writeSyncNote(notebook, files, { title: 'Lecture', library: null, nowMs: 1 });
    const note = readNote(written);
    expect(note.uuid).toBe(NOTEBOOK);
    expect(note.title).toBe('Lecture');
    expect(note.pages.map((page) => page.uuid)).toEqual([PAGE_A, PAGE_B]);
    const withoutFile = (objects: (typeof note.pages)[0]['objects']) =>
      objects.map((item) => ({ ...item, pointsFileId: null }));
    expect(withoutFile(note.pages[0].objects)).toEqual(withoutFile(replayed.pages[0].objects));
    expect(note.pages[0].objects[1].resource?.relativePath).toBe('/photo.png');
    expect(note.pages[0].template).toEqual({ version: 2 });
    expect(note.files.get('note/templateRes/cover_pet.webp')).toEqual(new Uint8Array([1, 2, 3]));
    const members = Object.keys(unzipSync(written));
    expect(members).toContain(
      `${NOTEBOOK}/document/${NOTEBOOK}/template/json/${PAGE_A}.template_json`,
    );
  });

  it('keeps the backup page order and puts newer pages after their neighbour', () => {
    const PAGE_C = 'cccc0000000000000000000000000003';
    const notebook = writtenNotebook();
    const id = '01a00000-0000-7000-8000-000000000003';
    applyChangeSet(notebook, id, changeSet(id, { pages: [pageRecord(PAGE_C, 1.5)] }));
    // The backup lists B before A; C was added after the backup, just after A.
    const backupInfo = joinRepeatedMessages([
      concat([
        bytesField(1, utf8.encode(NOTEBOOK)),
        bytesField(6, utf8.encode('Old title')),
        bytesField(12, utf8.encode('{"pageInfoMap":{}}')),
        varintField(16, 5n),
        bytesField(20, utf8.encode(JSON.stringify({ pageNameList: [PAGE_B, PAGE_A] }))),
      ]),
      bytesField(6, utf8.encode('Folder')),
    ]);
    const written = writeSyncNote(notebook, files, {
      title: 'New title',
      library: { noteInfo: backupInfo, extra: null },
      nowMs: 1,
    });
    const note = readNote(written);
    expect(note.title).toBe('New title');
    expect(note.pages.map((page) => page.uuid)).toEqual([PAGE_B, PAGE_A, PAGE_C]);
  });

  it('takes edits like any other .note', () => {
    const notebook = writtenNotebook();
    const source = writeSyncNote(notebook, files, { title: 'Lecture', library: null, nowMs: 1 });
    const plan = { objects: new Map([[STROKE, { delete: true }]]), pages: new Map() };
    const edited = writeEditedNote(source, plan, 5000);
    verifyEditedNote(readSyncNote(notebook, files, 'Lecture'), edited, plan, CONTAINER_MARKERS);
    expect(readNote(edited).pages[0].objects[0].deleted).toBe(true);
  });

  it('refuses library records of another notebook', () => {
    const noteInfo = joinRepeatedMessages([bytesField(1, utf8.encode('someone-else'))]);
    expect(() =>
      writeSyncNote(writtenNotebook(), files, {
        title: '',
        library: { noteInfo, extra: null },
        nowMs: 1,
      }),
    ).toThrow(FormatError);
  });
});
