/**
 * Format markers: a notebook from the known StarNote version is recognised and can be saved; a
 * marker with a new value is reported, and saving is refused where the writer depends on it.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ObjectKind, readNote } from '../src/lib/format/note';
import { bytesField, varintField } from '../src/lib/format/protobufEdit';
import { textBoxVersion } from '../src/lib/format/formatVersion';
import { exportNoteFiles } from '../src/lib/export';
import { defaultSettings } from '../src/lib/edit/settings';
import { attributesField, noteArchive, objectMessage, pointsFile, utf8 } from './noteFixture';

const FILE_ORIGIN = { kind: 'file', path: 'Synthetic.note' } as const;

const DOC = 'd0c00000-0000-4000-8000-000000000003';
const PAGE = 'cc00000000000000000000000000000c';
const PEN = 'a0000000-0000-4000-8000-0000000000a1';
const TEXT = 'f0000000-0000-4000-8000-0000000000f1';
const POINTS = 'b0000000-0000-4000-8000-0000000000b1';
const BLACK = 0xff000000;

interface Variant {
  shapeVersion?: number;
  textVersion?: string;
  extraKind?: number;
  pointsVersion?: number;
  notebookMarker?: number;
}

function sampleNote(variant: Variant = {}): Uint8Array {
  const points = pointsFile([
    [
      PEN,
      [
        [0, 0],
        [10, 10],
      ],
    ],
  ]);
  if (variant.pointsVersion !== undefined) {
    new DataView(points.buffer).setUint32(0, variant.pointsVersion);
  }
  const objects = [
    objectMessage(PEN, ObjectKind.Ballpoint, BLACK, [
      attributesField({ KEY_SHAPE_VERSION: variant.shapeVersion ?? 2 }),
    ]),
    objectMessage(TEXT, ObjectKind.Text, BLACK, [
      bytesField(9, utf8.encode('{"textSize":30.0}')),
      bytesField(
        22,
        utf8.encode(
          `<version data-client="android" data-version="${variant.textVersion ?? '2'}"></version><div>Hi</div>`,
        ),
      ),
    ]),
  ];
  if (variant.extraKind !== undefined) {
    objects.push(objectMessage('e0000000-0000-4000-8000-0000000000e1', variant.extraKind, BLACK));
  }
  return noteArchive(
    DOC,
    [{ id: PAGE, objects, points: { [POINTS]: points } }],
    [],
    [varintField(16, BigInt(variant.notebookMarker ?? 5))],
  );
}

function wrapped(inner: Uint8Array, version: number): Uint8Array {
  return zipSync({
    extraInfo: utf8.encode(JSON.stringify({ version })),
    'Sample.note': [inner, { level: 0 }],
  });
}

function saveAsNote(source: Uint8Array) {
  const open = {
    key: 'a',
    fileName: 'Sample.note',
    note: readNote(source),
    noteFile: async () => source,
    origin: FILE_ORIGIN,
  };
  return exportNoteFiles([{ open, removed: new Set([PEN]) }], defaultSettings(), {
    baseName: 'sample',
    deleteHidden: false,
  });
}

describe('format markers', () => {
  it('recognises the known format and saves it', async () => {
    const { format } = readNote(wrapped(sampleNote(), 2));
    expect(format.changed).toEqual([]);
    expect(format.canSave).toBe(true);
    const values = Object.fromEntries(format.markers.map((marker) => [marker.id, marker.values]));
    expect(values).toMatchObject({
      wrapper: ['2'],
      pointsFile: ['1'],
      notebookRecord: ['5'],
      shapeAttributes: ['2'],
      textBox: ['android 2'],
      objectKind: [String(ObjectKind.Ballpoint), String(ObjectKind.Text)],
    });
    expect((await saveAsNote(wrapped(sampleNote(), 2))).summary.deleted).toBe(1);
  });

  it('records an export without the wrapper as "none"', () => {
    const { format } = readNote(sampleNote());
    expect(format.markers.find((marker) => marker.id === 'wrapper')!.values).toEqual(['none']);
    expect(format.canSave).toBe(true);
  });

  it.each([
    ['a new wrapper version', wrapped(sampleNote(), 3), 'wrapper', '3'],
    ['new object attributes', sampleNote({ shapeVersion: 3 }), 'shapeAttributes', '3'],
    ['a new notebook record', sampleNote({ notebookMarker: 6 }), 'notebookRecord', '6'],
  ])('opens a note with %s but refuses to save it', async (_, source, id, value) => {
    const { format } = readNote(source);
    expect(format.changed.map((marker) => [marker.id, marker.unknownValues])).toEqual([
      [id, [value]],
    ]);
    expect(format.canSave).toBe(false);
    await expect(saveAsNote(source)).rejects.toThrow(/turned off/);
  });

  it.each([
    ['a new text box version', sampleNote({ textVersion: '3' }), 'textBox', 'android 3'],
    ['a new object kind', sampleNote({ extraKind: 999 }), 'objectKind', '999'],
  ])('reports %s and still saves, leaving those parts unchanged', async (_, source, id, value) => {
    const { format } = readNote(source);
    expect(format.changed.map((marker) => [marker.id, marker.unknownValues])).toEqual([
      [id, [value]],
    ]);
    expect(format.canSave).toBe(true);
    expect((await saveAsNote(source)).summary.deleted).toBe(1);
  });

  it('explains a points file it cannot read', () => {
    expect(() => readNote(sampleNote({ pointsVersion: 2 }))).toThrow(
      /points-file version 2 is newer than SN Studio knows/,
    );
  });

  it('reads the text box version tag', () => {
    expect(textBoxVersion('<version data-client="android" data-version="2"></version>')).toBe(
      'android 2',
    );
    expect(textBoxVersion('<div>no tag</div>')).toBeNull();
  });
});

const parityDir = process.env.NOTE_PARITY_DIR;
const realNotes = parityDir ? readdirSync(parityDir).filter((name) => name.endsWith('.note')) : [];

describe.skipIf(realNotes.length === 0)('format markers of real notes', () => {
  it.each(realNotes)('%s is in the known format', (name) => {
    const { format } = readNote(new Uint8Array(readFileSync(join(parityDir!, name))));
    expect(format.changed).toEqual([]);
  });
});
