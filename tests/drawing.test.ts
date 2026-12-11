/**
 * Writing strokes: pen choices and points, encoding them as the app stores its own, and saving
 * them into synthetic notes (and real notes in NOTE_PARITY_DIR when available).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  IDENTITY,
  ObjectKind,
  readNote,
  readPointsFile,
  type Brush,
  type InkPoint,
  type Note,
  type PageObject,
} from '../src/lib/format/note';
import { encodePointsFile, encodeStrokeRecord } from '../src/lib/format/strokeWriter';
import {
  verifyEditedNote,
  writeEditedNote,
  type AddedStroke,
  type NoteEditPlan,
} from '../src/lib/format/noteWriter';
import { listZip, patchZip } from '../src/lib/format/zipPatch';
import {
  brushFor,
  clampPenWidthMm,
  defaultPenFor,
  inkPoint,
  MAX_PEN_WIDTH_MM,
  MAX_SAVED_INK_COLOURS,
  MIN_PEN_WIDTH_MM,
  normaliseInkColours,
  normalisePen,
  normalisePenMemory,
  noteInkColours,
  parseInkColours,
  steppedWidth,
  strokeArgb,
  strokeObject,
  switchPen,
  type PenChoice,
} from '../src/lib/edit/drawing';
import { planNoteEdits } from '../src/lib/edit/noteEdits';
import { defaultSettings, PAGE_UNITS_PER_WIDTH_MM } from '../src/lib/edit/settings';
import { exportFileKind, exportNoteFiles } from '../src/lib/export';
import { isPenStroke } from '../src/lib/render/scene';
import { noteArchive, objectMessage, pointsFile, utf8 } from './noteFixture';

const FILE_ORIGIN = { kind: 'file', path: 'Synthetic.note' } as const;

const NOW_MS = 1_800_000_000_000;
const DOC = 'd0c00000-0000-4000-8000-000000000001';
const PAGE_1 = 'aa00000000000000000000000000000a';
const PAGE_2 = 'bb00000000000000000000000000000b';
const FIXTURE_LAYER = '1a700000-0000-4000-8000-000000000001';
const NEWER_LAYER = '2b800000-0000-4000-8000-000000000002';
const PEN = 'a0000000-0000-4000-8000-00000000000a';
const POINTS_DOC = 'b0000000-0000-4000-8000-000000000001';
const BLACK = 0xff000000;
const NOTE_BRUSH: Brush = { maxPressure: 32767, displayScale: 1.25, dpi: 300, smoothLevel: 0.2 };

function brushField(brush: Brush): Uint8Array {
  const json = utf8.encode(JSON.stringify(brush));
  return new Uint8Array([(11 << 3) | 2, json.length, ...json]);
}

/** A ballpoint stroke on `page`, with points and the brush record the app writes. */
function penPage(page: string) {
  return {
    id: page,
    objects: [objectMessage(PEN, ObjectKind.Ballpoint, BLACK, [brushField(NOTE_BRUSH)])],
    points: {
      [POINTS_DOC]: pointsFile([
        [
          PEN,
          [
            [100, 100],
            [200, 100],
          ],
        ],
      ]),
    },
  };
}

/** Ids handed out in order, as the writer asks for them. */
function sequentialIds(): () => string {
  let next = 0;
  return () => `9a000000-0000-4000-8000-${String(++next).padStart(12, '0')}`;
}

function samplePoints(count: number, row = 300): InkPoint[] {
  return Array.from({ length: count }, (_, index) => ({
    x: 300.25 + index * 7.1,
    y: row + Math.sin(index) * 12.3,
    tiltX: 33,
    tiltY: 12,
    pressure: 20000 + index * 50,
    timeMs: index * 11,
  }));
}

let strokeCount = 0;
function newStroke(pen: Partial<PenChoice> = {}, points = samplePoints(6)): PageObject {
  strokeCount++;
  return strokeObject({
    uuid: `5e000000-0000-4000-8000-${String(strokeCount).padStart(12, '0')}`,
    pen: { kind: ObjectKind.Ballpoint, rgb: 0x1e66f5, widthMm: 0.4, ...pen },
    brush: { ...NOTE_BRUSH },
    points,
    createdMs: NOW_MS - 10_000,
  });
}

/** Rebuild a zip from fflate's view of it, with `change` applied to the entries. */
function rezip(
  archive: Uint8Array,
  change: (entries: Record<string, Uint8Array>) => void,
): Uint8Array {
  const entries = unzipSync(archive);
  change(entries);
  return zipSync(entries);
}

function contents(archive: Uint8Array): Map<string, Uint8Array> {
  return new Map(listZip(archive).map((file) => [file.name, file.read()]));
}

function equalBytes(first: Uint8Array, second: Uint8Array): boolean {
  return first.length === second.length && first.every((byte, index) => byte === second[index]);
}

/** Write `added` into `source`, check the result as the app does, and read it back. */
function writeStrokes(source: Uint8Array, added: AddedStroke[]) {
  const plan: NoteEditPlan = { objects: new Map(), pages: new Map(), added };
  const written = writeEditedNote(source, plan, NOW_MS, sequentialIds());
  verifyEditedNote(readNote(source), written, plan);
  return { written, reread: readNote(written) };
}

function findObject(note: Note, uuid: string): PageObject | undefined {
  return note.pages.flatMap((page) => page.objects).find((object) => object.uuid === uuid);
}

describe('pen choices', () => {
  it('stores highlighter ink at half opacity and other pens opaque', () => {
    expect(strokeArgb({ kind: ObjectKind.Highlighter, rgb: 0xf9e2af, widthMm: 5 })).toBe(
      0x7ff9e2af,
    );
    expect(strokeArgb({ kind: ObjectKind.Fountain, rgb: 0x1e66f5, widthMm: 0.35 })).toBe(
      0xff1e66f5,
    );
  });

  it('brings stored choices back to a valid pen', () => {
    expect(normalisePen(null)).toEqual({ kind: ObjectKind.Ballpoint, rgb: 0, widthMm: 0.4 });
    expect(normalisePen({ kind: ObjectKind.Pencil, rgb: 0x12345678, widthMm: 99 })).toEqual({
      kind: ObjectKind.Pencil,
      rgb: 0x345678,
      widthMm: MAX_PEN_WIDTH_MM,
    });
    // An unknown pen falls back to the ballpoint; a missing width to the pen's own default.
    expect(normalisePen({ kind: ObjectKind.Tape, rgb: 0xff }).kind).toBe(ObjectKind.Ballpoint);
    expect(normalisePen({ kind: ObjectKind.Highlighter, rgb: 0 }).widthMm).toBe(5);
  });

  it('borrows the brush of the newest stroke of the same pen, else the screen of any stroke', () => {
    const object = (kind: number, createdMs: number, dpi: number): PageObject => ({
      ...newStroke(),
      kind,
      createdMs,
      brush: { ...NOTE_BRUSH, dpi },
    });
    const note = {
      pages: [
        {
          objects: [
            object(ObjectKind.Ballpoint, 1, 100),
            object(ObjectKind.Ballpoint, 3, 300),
            object(ObjectKind.Fountain, 5, 500),
          ],
        },
      ],
    } as unknown as Note;
    expect(brushFor(note, ObjectKind.Ballpoint).dpi).toBe(300);
    const pencil = brushFor(note, ObjectKind.Pencil);
    expect(pencil.dpi).toBe(500);
    expect(pencil.alphaFactor).toBe(1.025);
    expect(pencil.maxPressure).toBe(32767);
    const blank = brushFor({ pages: [] } as unknown as Note, ObjectKind.Ballpoint);
    expect(blank.dpi).toBe(228.178);
    expect(blank.alphaFactor).toBe(1);
  });

  it('gives each pen back the colour and width it had', () => {
    const ballpoint: PenChoice = { kind: ObjectKind.Ballpoint, rgb: 0x1e66f5, widthMm: 0.6 };
    const fresh = defaultPenFor(ObjectKind.Highlighter);
    expect(fresh).toEqual({ kind: ObjectKind.Highlighter, rgb: 0xffd60a, widthMm: 5 });
    const toHighlighter = switchPen(ballpoint, {}, fresh);
    expect(toHighlighter.pen).toEqual(fresh);
    const highlighter = { ...fresh, widthMm: 8 };
    const back = switchPen(
      highlighter,
      toHighlighter.memory,
      defaultPenFor(ObjectKind.Ballpoint, 0xcdd6f4),
    );
    expect(back.pen).toEqual(ballpoint);
    expect(back.memory[ObjectKind.Highlighter]).toEqual(highlighter);
    // A pen never used takes the colour offered for it.
    expect(defaultPenFor(ObjectKind.Fountain, 0xcdd6f4).rgb).toBe(0xcdd6f4);
  });

  it('reads stored pen memory, dropping pens that cannot write', () => {
    const memory = normalisePenMemory({
      [ObjectKind.Pencil]: { kind: ObjectKind.Pencil, rgb: 0x123456, widthMm: 0.8 },
      [ObjectKind.Tape]: { kind: ObjectKind.Tape, rgb: 0, widthMm: 1 },
      junk: 'not a pen',
    });
    expect(memory).toEqual({
      [ObjectKind.Pencil]: { kind: ObjectKind.Pencil, rgb: 0x123456, widthMm: 0.8 },
    });
    expect(normalisePenMemory('nonsense')).toEqual({});
  });

  it('steps the width by a quarter, at least 0.05 mm, within the limits', () => {
    expect(steppedWidth(0.4, 1)).toBe(0.5);
    expect(steppedWidth(0.5, -1)).toBe(0.4);
    expect(steppedWidth(0.1, 1)).toBe(0.15);
    expect(steppedWidth(MIN_PEN_WIDTH_MM, -1)).toBe(MIN_PEN_WIDTH_MM);
    expect(steppedWidth(MAX_PEN_WIDTH_MM, 1)).toBe(MAX_PEN_WIDTH_MM);
  });

  it('rounds and clamps pen widths to two decimal places', () => {
    expect(clampPenWidthMm(0.6000000000000001)).toBe(0.6);
    expect(clampPenWidthMm(0.354)).toBe(0.35);
    expect(clampPenWidthMm(0.01)).toBe(MIN_PEN_WIDTH_MM);
    expect(clampPenWidthMm(99)).toBe(MAX_PEN_WIDTH_MM);
    expect(
      normalisePen({ kind: ObjectKind.Ballpoint, rgb: 0, widthMm: 0.6000000000000001 }).widthMm,
    ).toBe(0.6);
  });

  it("offers the note's own ink first, highlighters apart from other pens", () => {
    const stroke = (kind: number, rgb: number, deleted = false): PageObject => ({
      ...newStroke(),
      kind,
      argb: (0xff000000 | rgb) >>> 0,
      deleted,
    });
    const note = {
      pages: [
        {
          objects: [
            stroke(ObjectKind.Fountain, 0x89b4fa),
            stroke(ObjectKind.Ballpoint, 0xcdd6f4),
            stroke(ObjectKind.Ballpoint, 0xcdd6f4),
            stroke(ObjectKind.Highlighter, 0xf9e2af),
            stroke(ObjectKind.Ballpoint, 0xff0000, true),
          ],
        },
      ],
    } as unknown as Note;
    expect(noteInkColours(note, false, 3)).toEqual([0xcdd6f4, 0x89b4fa, 0x000000]);
    expect(noteInkColours(note, true, 2)).toEqual([0xf9e2af, 0xffd60a]);
    expect(noteInkColours(note, true, 5, false)).toEqual([0xf9e2af]);
  });
});

describe('your pen colours', () => {
  it('reads hex codes from theme files, CSS and lists, in order and each once', () => {
    const toml = [
      'name = "Sea"',
      '# a comment, not a colour',
      '[colors]',
      'background = "#FDFDF8"',
      'text = "#202124"',
      'blue = "#1565c0"',
      'again = "#1565C0"',
    ].join('\n');
    expect(parseInkColours(toml)).toEqual([0xfdfdf8, 0x202124, 0x1565c0]);
    const json = '{"colors":[{"name":"red","hex":"#c62828"}],"accent":"#0af"}';
    expect(parseInkColours(json)).toEqual([0xc62828, 0x00aaff]);
    expect(parseInkColours('a { color: #11223380; border: #1234; }')).toEqual([0x112233]);
  });

  it('reads the rows of a GIMP palette', () => {
    const gpl = [
      'GIMP Palette',
      'Name: Inks',
      'Columns: 4',
      '#',
      '255   0   0\tRed',
      '  0 128 255 Sky',
      '300 0 0 Bad',
    ].join('\n');
    expect(parseInkColours(gpl)).toEqual([0xff0000, 0x0080ff]);
  });

  it('finds nothing in text without colours', () => {
    expect(parseInkColours('no colours # here, #ggg either')).toEqual([]);
  });

  it('keeps only valid, distinct stored colours, up to the limit', () => {
    expect(normaliseInkColours([0x112233, 0x112233, -1, 0x1000000, 1.5, '#fff', 0])).toEqual([
      0x112233, 0,
    ]);
    expect(normaliseInkColours('nope')).toEqual([]);
    const many = Array.from({ length: MAX_SAVED_INK_COLOURS + 5 }, (_, index) => index);
    expect(normaliseInkColours(many)).toHaveLength(MAX_SAVED_INK_COLOURS);
  });
});

describe('export files', () => {
  it('names the kind of file before the export runs', () => {
    expect(exportFileKind('pdf', 12).extension).toBe('pdf');
    expect(exportFileKind('png', 1).extension).toBe('png');
    expect(exportFileKind('png', 2).extension).toBe('zip');
    expect(exportFileKind('svg', 3).mime).toBe('application/zip');
    expect(exportFileKind('json', 4).extension).toBe('json');
    expect(exportFileKind('note', 1).extension).toBe('note');
    expect(exportFileKind('note', 2).extension).toBe('zip');
  });
});

describe('ink points', () => {
  const brush: Brush = { maxPressure: 32767 };
  const sample = { x: 10, y: 20, timeMs: 1015.6 };

  it('reaches full pressure at half of a stylus range and never starts at nothing', () => {
    const at = (pressure: number) =>
      inkPoint({ ...sample, pressure, pointerType: 'pen' }, 1000, brush).pressure;
    expect(at(0.25)).toBe(Math.round(0.5 * 32767));
    expect(at(0.5)).toBe(32767);
    expect(at(0.9)).toBe(32767);
    expect(at(0)).toBe(Math.round(0.1 * 32767));
  });

  it('writes at full pressure with a mouse and times points from the stroke start', () => {
    const point = inkPoint({ ...sample, pressure: 0.5, pointerType: 'mouse' }, 1000, brush);
    expect(point).toEqual({ x: 10, y: 20, tiltX: 33, tiltY: 12, pressure: 32767, timeMs: 16 });
    expect(inkPoint({ ...sample, pressure: 0, pointerType: 'touch' }, 2000, brush).timeMs).toBe(0);
  });

  it('builds a stroke in page units with its width and padded bounds', () => {
    const points = samplePoints(3);
    const stroke = newStroke({ kind: ObjectKind.Highlighter, rgb: 0xf9e2af, widthMm: 5 }, points);
    const width = 5 * PAGE_UNITS_PER_WIDTH_MM;
    expect(stroke.width).toBeCloseTo(width, 9);
    expect(stroke.argb).toBe(0x7ff9e2af);
    expect(stroke.transform).toEqual(IDENTITY);
    expect(stroke.drawAtBottom).toBe(true);
    expect(stroke.modifiedMs).toBe(stroke.createdMs + points[2].timeMs);
    const xs = points.map((point) => point.x);
    expect(stroke.bounds.left).toBeCloseTo(Math.min(...xs) - width / 2, 9);
    expect(stroke.bounds.right).toBeCloseTo(Math.max(...xs) + width / 2, 9);
    expect(isPenStroke(stroke)).toBe(true);
    expect(newStroke().drawAtBottom).toBe(false);
    expect(() => newStroke({}, [])).toThrow(/at least one point/);
  });
});

describe('encoding strokes', () => {
  it('writes a points file the reader reads back exactly', () => {
    const first = newStroke({}, samplePoints(4));
    const second = newStroke({}, samplePoints(9, 500));
    const data = encodePointsFile(PAGE_1, POINTS_DOC, [first, second]);
    const view = new DataView(data.buffer);
    expect(view.getUint32(0)).toBe(1);
    expect(new TextDecoder().decode(data.subarray(4, 40))).toBe(PAGE_1.padEnd(36, ' '));
    expect(new TextDecoder().decode(data.subarray(40, 76))).toBe(POINTS_DOC);
    const segments = readPointsFile(data, 'test');
    expect([...segments.keys()]).toEqual([first.uuid, second.uuid]);
    const rounded = (points: readonly InkPoint[]) =>
      points.map((point) => ({ ...point, x: Math.fround(point.x), y: Math.fround(point.y) }));
    expect(segments.get(first.uuid)).toEqual(rounded(first.points!));
    expect(segments.get(second.uuid)).toEqual(rounded(second.points!));
  });

  it('refuses strokes it cannot store as the app does', () => {
    const moved = { ...newStroke(), transform: { ...IDENTITY, c: 5 } };
    expect(() => encodeStrokeRecord(moved, POINTS_DOC, FIXTURE_LAYER)).toThrow(/page units/);
    const brushless = { ...newStroke(), brush: null };
    expect(() => encodeStrokeRecord(brushless, POINTS_DOC, FIXTURE_LAYER)).toThrow(/brush/);
  });
});

describe('adding zip entries', () => {
  const archive = zipSync({
    'root/': new Uint8Array(),
    'root/a/': new Uint8Array(),
    'root/a/one': utf8.encode('one'),
    'root/b': utf8.encode('b'),
  });
  const modified = new Date(2026, 11, 10, 12, 30, 44);

  it('puts new entries after their folder, stores folders, and stays readable', () => {
    const patched = patchZip(archive, new Map(), [
      { name: 'root/a/two', contents: utf8.encode('two'), modified },
      { name: 'root/c/', contents: new Uint8Array(), modified },
      { name: 'root/c/three', contents: utf8.encode('three'), modified },
    ]);
    expect(listZip(patched).map((file) => file.name)).toEqual([
      'root/',
      'root/a/',
      'root/a/one',
      'root/a/two',
      'root/b',
      'root/c/',
      'root/c/three',
    ]);
    // fflate checks the entry count and directory offsets of the end record.
    const files = unzipSync(patched);
    expect(Object.keys(files)).toHaveLength(7);
    expect(new TextDecoder().decode(files['root/c/three'])).toBe('three');
    expect(files['root/c/']).toHaveLength(0);
  });

  it('refuses to add a name the archive has', () => {
    const again = { name: 'root/b', contents: new Uint8Array(), modified };
    expect(() => patchZip(archive, new Map(), [again])).toThrow(/already exists/);
  });
});

describe('saving written strokes', () => {
  it('appends to the newest live shape list, with a points file of its own', () => {
    const newerList = `${DOC}/shape/${PAGE_1}#${NEWER_LAYER}#5.zip`;
    const stashList = `${DOC}/stash/shape/${PAGE_1}#${NEWER_LAYER}#9.zip`;
    const source = rezip(noteArchive(DOC, [penPage(PAGE_1)]), (entries) => {
      const emptyList = zipSync({ [`${PAGE_1}#${NEWER_LAYER}`]: new Uint8Array() });
      entries[newerList] = emptyList;
      // The undo history has a newer list; strokes must not go there.
      entries[stashList] = emptyList;
    });
    const highlight = newStroke({ kind: ObjectKind.Highlighter, rgb: 0xf9e2af, widthMm: 5 });
    const ink = newStroke();
    const { written, reread } = writeStrokes(source, [
      { pageId: PAGE_1, object: highlight },
      { pageId: PAGE_1, object: ink },
    ]);

    const before = contents(source);
    const after = contents(written);
    const pointsName = `${DOC}/point/${PAGE_1}/${PAGE_1}#9a000000-0000-4000-8000-000000000001#points`;
    const added = [...after.keys()].filter((name) => !before.has(name));
    expect(added).toEqual([`${DOC}/point/`, `${DOC}/point/${PAGE_1}/`, pointsName]);
    const changed = [...before.keys()].filter(
      (name) => !equalBytes(before.get(name)!, after.get(name)!),
    );
    expect(changed).toEqual([newerList]);

    const read = findObject(reread, highlight.uuid)!;
    expect(read.pointsFileId).toBe('9a000000-0000-4000-8000-000000000001');
    expect(read.argb).toBe(0x7ff9e2af);
    expect(read.drawAtBottom).toBe(true);
    expect(read.brush).toEqual(NOTE_BRUSH);
    expect(read.width).toBe(Math.fround(highlight.width));
    expect(read.bounds.right).toBeCloseTo(highlight.bounds.right, 9);
    expect(read.transform).toEqual(IDENTITY);
    expect(findObject(reread, ink.uuid)!.drawAtBottom).toBe(false);

    const list = [...contents(after.get(newerList)!).values()][0];
    expect(new TextDecoder().decode(list)).toContain(`"KEY_SHAPE_VERSION":2`);
    expect(new TextDecoder().decode(list)).toContain(NEWER_LAYER);
  });

  it('starts a shape list for a page that has none, adding each folder once', () => {
    const source = rezip(noteArchive(DOC, [penPage(PAGE_1), penPage(PAGE_2)]), (entries) => {
      delete entries[`${DOC}/shape/${PAGE_2}#${FIXTURE_LAYER}#1.zip`];
      delete entries[`${DOC}/point/${PAGE_2}/${PAGE_2}#${POINTS_DOC}#points`];
    });
    const onFirst = newStroke();
    const onSecond = newStroke({ kind: ObjectKind.Pencil });
    const { written, reread } = writeStrokes(source, [
      { pageId: PAGE_2, object: onSecond },
      { pageId: PAGE_1, object: onFirst },
    ]);
    const names = listZip(written).map((file) => file.name);
    expect(names.filter((name) => name === `${DOC}/point/`)).toHaveLength(1);
    // Page 2's points file takes the first id, its layer the second.
    const newList = `${DOC}/shape/${PAGE_2}#9a000000-0000-4000-8000-000000000002#${NOW_MS}.zip`;
    expect(names).toContain(newList);
    expect(names).toContain(`${DOC}/shape/`);
    expect(reread.pages[1].objects.map((object) => object.uuid)).toEqual([onSecond.uuid]);
    expect(reread.pages[0].objects.map((object) => object.uuid)).toEqual([PEN, onFirst.uuid]);
  });

  it('writes into the note inside an export wrapper', () => {
    const inner = noteArchive(DOC, [penPage(PAGE_1)]);
    const source = zipSync({
      extraInfo: utf8.encode('{"version":2}'),
      'Synthetic.note': [inner, { level: 0 }],
    });
    const stroke = newStroke();
    const { reread } = writeStrokes(source, [{ pageId: PAGE_1, object: stroke }]);
    expect(findObject(reread, stroke.uuid)?.points).toHaveLength(6);
  });

  it('saves strokes in the colour the editor shows, and not the ones erased', async () => {
    const source = noteArchive(DOC, [penPage(PAGE_1)]);
    const original = readNote(source);
    const kept = newStroke({ rgb: 0x1e66f5 });
    const erased = newStroke();
    const withStrokes: Note = {
      ...original,
      pages: original.pages.map((page) => ({
        ...page,
        objects: [...page.objects, kept, erased],
      })),
    };
    const settings = defaultSettings();
    settings.color.remap = { 'ink:#1e66f5': '#d20f39' };
    const drawn = new Set([kept.uuid, erased.uuid]);
    const { plan, summary } = planNoteEdits(
      withStrokes,
      settings,
      new Set([erased.uuid]),
      { deleteHidden: false },
      drawn,
    );
    expect(summary.added).toBe(1);
    expect(summary.deleted).toBe(0);
    expect(plan.added!.map(({ object }) => [object.uuid, object.argb])).toEqual([
      [kept.uuid, 0xffd20f39],
    ]);

    const result = await exportNoteFiles(
      [{ open: openNote(source, withStrokes), removed: new Set([erased.uuid]), drawn }],
      settings,
      { baseName: 'notes', deleteHidden: false },
      NOW_MS,
    );
    expect(result.summary.added).toBe(1);
    const saved = readNote(new Uint8Array(await result.blob.arrayBuffer()));
    expect(findObject(saved, kept.uuid)?.argb).toBe(0xffd20f39);
    expect(findObject(saved, erased.uuid)).toBeUndefined();
  });
});

function openNote(source: Uint8Array, note: Note) {
  const noteFile = async () => source;
  return { key: 'note', fileName: 'Synthetic.note', note, noteFile, origin: FILE_ORIGIN };
}

const parityDir = process.env.NOTE_PARITY_DIR;
const realNotes = parityDir ? readdirSync(parityDir).filter((name) => name.endsWith('.note')) : [];

describe.skipIf(realNotes.length === 0)('saving strokes into real notes', () => {
  it.each(realNotes)('%s: adds a stroke to each page and changes nothing else', (name) => {
    const source = new Uint8Array(readFileSync(join(parityDir!, name)));
    const original = readNote(source);
    const added = original.pages.map((page) => ({
      pageId: page.uuid,
      object: newStroke({ kind: ObjectKind.Fountain }),
    }));
    const { reread } = writeStrokes(source, added);
    for (const page of original.pages) {
      const readPage = reread.pages.find((candidate) => candidate.uuid === page.uuid)!;
      const kept = readPage.objects.filter((object) =>
        page.objects.some((before) => before.uuid === object.uuid),
      );
      expect(kept).toEqual(page.objects);
      expect(readPage.objects).toHaveLength(page.objects.length + 1);
    }
  });
});
