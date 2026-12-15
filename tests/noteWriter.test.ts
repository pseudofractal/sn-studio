/**
 * Writing edited notes back. A small synthetic note covers each kind of edit; real notes in
 * NOTE_PARITY_DIR (see parity.test.ts) are also edited and read back when available.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ObjectKind, readNote, type Note } from '../src/lib/format/note';
import {
  bytesField,
  int32Field,
  joinRepeatedMessages,
  replaceFields,
  splitRepeatedMessages,
  varintField,
} from '../src/lib/format/protobufEdit';
import { parseMessage, textField, uint32Field } from '../src/lib/format/protobuf';
import { replaceJsonValues } from '../src/lib/format/jsonEdit';
import { crc32, listZip, patchZip } from '../src/lib/format/zipPatch';
import { verifyEditedNote, writeEditedNote, type NoteEditPlan } from '../src/lib/format/noteWriter';
import { planNoteEdits } from '../src/lib/edit/noteEdits';
import { composeLayers } from '../src/lib/edit/layers';
import { defaultSettings, groupKey, type ViewSettings } from '../src/lib/edit/settings';
import { argbHex } from '../src/lib/edit/color';
import { exportNoteFiles } from '../src/lib/export';
import { isPenStroke, storedGridColor, storedPageColor } from '../src/lib/render/scene';
import { attributesField, concat, objectMessage, pointsFile, utf8 } from './noteFixture';

const FILE_ORIGIN = { kind: 'file', path: 'Synthetic.note' } as const;
const NOW_MS = 1_800_000_000_000;

const DOC = 'd0c00000-0000-4000-8000-000000000001';
const PAGE = 'aa00000000000000000000000000000a';
const LAYER = '1a700000-0000-4000-8000-000000000001';
const POINTS_DOC = 'b0000000-0000-4000-8000-000000000001';
const PEN_A = 'a0000000-0000-4000-8000-00000000000a';
const PEN_B = 'b0000000-0000-4000-8000-00000000000b';
const SHAPE = 'c0000000-0000-4000-8000-00000000000c';

const TABLE = 'd0000000-0000-4000-8000-00000000000d';
const TAPE = 'e0000000-0000-4000-8000-00000000000e';
const TEXT = 'f0000000-0000-4000-8000-00000000000f';
const TAG = '10000000-0000-4000-8000-000000000010';

const MOCHA_TEXT = 0xffcdd6f4;
const MOCHA_BLUE = 0xff89b4fa;
const MOCHA_BASE = 0xff1e1e2e;
const SHAPE_FILL = 0x802b4faf;
const TEMPLATE_DOT_ARGB = 0x61000000;

const FEATURES = JSON.stringify({
  features: [
    {
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [0.0, 0.0],
            [200.0, 0.0],
            [0.0, 200.0],
          ],
        ],
      },
      properties: {
        fillAttr: { color: SHAPE_FILL | 0, enableColor: true },
        strokeAttr: { color: MOCHA_BLUE | 0, colorTransformMode: 0, width: 1.9570012 },
      },
    },
  ],
});

/** Points of the two pens: three points each, the second pen 50 units lower. */
function penPoints(): Uint8Array {
  const segment = (row: number): [number, number][] =>
    [0, 1, 2].map((point) => [100 + point * 10, 100 + row * 50]);
  return pointsFile([
    [PEN_A, segment(0)],
    [PEN_B, segment(1)],
  ]);
}

const TEMPLATE_JSON =
  '{"isFillColorSupported":true,"properties":{"fillAttr":{"color":' +
  (MOCHA_BASE | 0) +
  ',"enableColor":true},"layoutType":"LayoutDotted","pageMargins":{"paddingLeft":60.0,' +
  '"pagePaddingRect":{"bottom":36.5,"left":36.5,"right":36.5,"top":36.5},"spacing":49.82},' +
  '"radius":1.5,"strokeAttr":{"color":' +
  TEMPLATE_DOT_ARGB +
  ',"colorTransformMode":1,"enableColor":true,"width":0.4500001}},"spacing":49.82,"version":2}';

/**
 * A one-page dark note: two pen strokes and a filled shape on a dotted Mocha page, followed by
 * `moreObjects`.
 */
function syntheticNote(moreObjects: Uint8Array[] = []): Uint8Array {
  const noteInfo = joinRepeatedMessages([
    concat([
      bytesField(1, utf8.encode(DOC)),
      varintField(2, 1000n),
      varintField(3, 2000n),
      bytesField(6, utf8.encode('Synthetic')),
      bytesField(
        12,
        utf8.encode(`{"pageInfoMap":{"${PAGE}":{"colorTheme":1,"height":2970,"width":2100}}}`),
      ),
      bytesField(20, utf8.encode(`{"pageNameList":["${PAGE}"]}`)),
    ]),
  ]);
  const shapeList = joinRepeatedMessages([
    objectMessage(PEN_A, ObjectKind.Ballpoint, MOCHA_TEXT),
    objectMessage(PEN_B, ObjectKind.Ballpoint, MOCHA_TEXT),
    objectMessage(SHAPE, ObjectKind.Shape, MOCHA_BLUE, [
      bytesField(20, utf8.encode(JSON.stringify({ featureCollection: FEATURES, textSize: 0.0 }))),
      int32Field(23, SHAPE_FILL),
    ]),
    ...moreObjects,
  ]);
  const template = utf8.encode(TEMPLATE_JSON);
  return zipSync({
    [`${DOC}/`]: new Uint8Array(),
    [`${DOC}/note/pb/note_info`]: noteInfo,
    [`${DOC}/template/json/${PAGE}.template_json`]: template,
    [`${DOC}/document/${DOC}/template/json/${PAGE}.template_json`]: template,
    [`${DOC}/shape/${PAGE}#${LAYER}#1.zip`]: [
      zipSync({ [`${PAGE}#${LAYER}`]: shapeList }),
      { level: 0 },
    ],
    [`${DOC}/point/${PAGE}/${PAGE}#${POINTS_DOC}#points`]: penPoints(),
  });
}

const TABLE_BORDER = 0xffdaa001;
const TABLE_FILL = 0xfff9d950;
const TAPE_COLOUR = 0xff90dedd;
const TAG_COLOUR = 0xff3c8ce7;

/** `KEY_TABLE_INFO` as the app writes it: two filled cells, an unfilled one, and float widths. */
const TABLE_INFO = JSON.stringify({
  cells: [
    [
      { colSpan: 1, fillColor: TABLE_FILL | 0, fillColorEnable: true, startCol: 0, startRow: 0 },
      { colSpan: 1, fillColor: TABLE_FILL | 0, fillColorEnable: true, startCol: 1, startRow: 0 },
      { colSpan: 1, fillColor: 0, fillColorEnable: false, startCol: 2, startRow: 0 },
    ],
  ],
  colWidths: [430, 430, 430],
  rowHeights: [316],
  tableAttr: {
    colTitleEnable: true,
    fillColor: TABLE_FILL | 0,
    fillColorEnable: true,
    strokeColor: TABLE_BORDER | 0,
    strokeWidth: 1.1814287,
  },
});

/** A table, a strip of tape, a text box with one coloured word, and a tag. */
function itemObjects(): Uint8Array[] {
  return [
    objectMessage(TABLE, ObjectKind.Table, TABLE_BORDER, [
      attributesField({ KEY_TABLE_INFO: TABLE_INFO }),
    ]),
    objectMessage(TAPE, ObjectKind.Tape, TAPE_COLOUR, [
      attributesField({ KEY_NEW_SUB_SHAPE_TYPE: 7, KEY_TAPE_FILL_STYLE: '' }),
    ]),
    objectMessage(TEXT, ObjectKind.Text, MOCHA_TEXT, [
      bytesField(9, utf8.encode('{"alignType":0,"textSize":36.666668,"textSpacing":1.0}')),
      bytesField(10, utf8.encode('Plain red')),
      bytesField(22, utf8.encode(`<div>Plain <font color="#e64553">red</font></div>`)),
    ]),
    objectMessage(TAG, ObjectKind.Tag, TAG_COLOUR, [
      bytesField(
        10,
        utf8.encode(
          JSON.stringify({ tagList: [{ content: 'Test', style: { color: TAG_COLOUR | 0 } }] }),
        ),
      ),
    ]),
  ];
}

function wrapped(inner: Uint8Array): Uint8Array {
  return zipSync({
    extraInfo: utf8.encode('{"version":2}'),
    'Synthetic.note': [inner, { level: 0 }],
    'userData/note/pb/cover': utf8.encode('cover data'),
  });
}

function objectByUuid(note: Note, uuid: string) {
  const found = note.pages.flatMap((page) => page.objects).find((object) => object.uuid === uuid);
  if (!found) throw new Error(`no object ${uuid}`);
  return found;
}

function settingsWith(remap: Record<string, string>): ViewSettings {
  const settings = defaultSettings();
  settings.color.remap = remap;
  return settings;
}

function write(
  source: Uint8Array,
  settings: ViewSettings,
  removed: string[],
  deleteHidden = false,
) {
  const original = readNote(source);
  const { plan, summary } = planNoteEdits(original, settings, new Set(removed), { deleteHidden });
  const written = writeEditedNote(source, plan, NOW_MS);
  verifyEditedNote(original, written, plan);
  return { written, reread: readNote(written), summary, plan };
}

/** Uncompressed contents by entry name. */
function contents(archive: Uint8Array): Map<string, Uint8Array> {
  return new Map(listZip(archive).map((file) => [file.name, file.read()]));
}

describe('zip patching', () => {
  it('copies an archive byte for byte when nothing is replaced', () => {
    const archive = syntheticNote();
    expect(patchZip(archive, new Map())).toEqual(archive);
  });

  it('replaces one entry and keeps the others readable and unchanged', () => {
    const archive = syntheticNote();
    const name = `${DOC}/note/pb/note_info`;
    const patched = patchZip(archive, new Map([[name, utf8.encode('new')]]));
    const before = unzipSync(archive);
    const after = unzipSync(patched);
    expect(new TextDecoder().decode(after[name])).toBe('new');
    for (const key of Object.keys(before))
      if (key !== name) expect(after[key]).toEqual(before[key]);
    expect(Object.keys(after)).toEqual(Object.keys(before));
  });

  it('computes the standard CRC-32', () => {
    expect(crc32(utf8.encode('123456789'))).toBe(0xcbf43926);
  });
});

describe('protobuf and JSON edits', () => {
  it('replaces fields in place, appends missing ones, and keeps the rest', () => {
    const message = objectMessage(PEN_A, ObjectKind.Ballpoint, MOCHA_TEXT);
    const edited = replaceFields(
      message,
      new Map([
        [4, int32Field(4, 0xff4c4f69)],
        [15, varintField(15, 1n)],
      ]),
    );
    const fields = parseMessage(edited);
    expect(uint32Field(fields, 4)).toBe(0xff4c4f69);
    expect(fields.get(15)).toEqual([1n]);
    expect(textField(fields, 1)).toBe(PEN_A);
    expect([...fields.keys()]).toEqual([1, 2, 3, 4, 5, 7, 12, 15]);
    expect(splitRepeatedMessages(joinRepeatedMessages([message, edited]))).toEqual([
      message,
      edited,
    ]);
  });

  it('edits JSON values without reformatting anything else', () => {
    const text = '{"a":{"b":60.0,"c":[1, 2.50]},"d":"x\\"y"}';
    expect(replaceJsonValues(text, [{ path: ['a', 'c', 1], value: -3 }])).toBe(
      '{"a":{"b":60.0,"c":[1, -3]},"d":"x\\"y"}',
    );
    expect(() => replaceJsonValues(text, [{ path: ['missing'], value: 1 }])).toThrow();
  });
});

describe('writing an edited note', () => {
  it('returns the same file when nothing changed', () => {
    const source = syntheticNote();
    const { written, summary } = write(source, defaultSettings(), []);
    expect(written).toBe(source);
    expect(summary).toEqual({
      added: 0,
      deleted: 0,

      moved: 0,
      recoloured: 0,
      pagesRecoloured: 0,
      pagesNotRecoloured: 0,
      objectsNotRecoloured: 0,
    });
  });

  it('writes objects moved, resized and recoloured here, and checks them', () => {
    const source = syntheticNote();
    const base = readNote(source);
    const shape = objectByUuid(base, SHAPE);
    const pen = objectByUuid(base, PEN_A);
    const moveAndDouble = { a: 2, b: 0, c: 30, d: 0, e: 2, f: -10 };
    const composed = composeLayers(base, [
      {
        id: 'm',
        at: 1,
        kind: 'transform',
        targets: [{ uuid: SHAPE, modifiedMs: shape.modifiedMs }],
        matrix: moveAndDouble,
      },
      {
        id: 'r',
        at: 2,
        kind: 'recolour',
        targets: [{ uuid: PEN_A, modifiedMs: pen.modifiedMs }],
        rgb: MOCHA_BLUE & 0xffffff,
      },
    ]);
    const inFile = new Map([
      [SHAPE, shape],
      [PEN_A, pen],
    ]);
    const { plan, summary } = planNoteEdits(
      composed.note,
      defaultSettings(),
      new Set(),
      { deleteHidden: false },
      new Set(),
      inFile,
    );
    expect(summary).toMatchObject({ moved: 1, recoloured: 1 });
    const written = writeEditedNote(source, plan, NOW_MS);
    verifyEditedNote(base, written, plan);
    const reread = readNote(written);
    const moved = objectByUuid(reread, SHAPE);
    expect(moved.transform).toEqual(objectByUuid(composed.note, SHAPE).transform);
    expect(moved.bounds).toEqual(objectByUuid(composed.note, SHAPE).bounds);
    expect(moved.modifiedMs).toBe(NOW_MS);
    expect(objectByUuid(reread, PEN_A).argb).toBe(MOCHA_BLUE);
    expect(objectByUuid(reread, PEN_A).transform).toEqual(pen.transform);
  });

  it('marks removed strokes deleted and leaves their points and the rest of the file alone', () => {
    const source = syntheticNote();
    const { written, reread, summary } = write(source, defaultSettings(), [PEN_B]);
    expect(summary.deleted).toBe(1);
    const removed = objectByUuid(reread, PEN_B);
    expect(removed.deleted).toBe(true);
    expect(removed.modifiedMs).toBe(NOW_MS);
    expect(removed.points).toHaveLength(3);
    expect(objectByUuid(reread, PEN_A).deleted).toBe(false);
    expect(objectByUuid(reread, PEN_A).modifiedMs).toBe(2000);

    const before = contents(source);
    const after = contents(written);
    expect([...after.keys()]).toEqual([...before.keys()]);
    const changed = [...after].filter(([name, bytes]) => !equalBytes(bytes, before.get(name)!));
    expect(changed.map(([name]) => name)).toEqual([`${DOC}/shape/${PAGE}#${LAYER}#1.zip`]);
  });

  it('writes ink, fill, page and dot colours as the editor shows them', () => {
    const source = syntheticNote();
    const settings = settingsWith({
      'ink:#cdd6f4': '#4c4f69',
      'ink:#89b4fa': '#1e66f5',
      'fill:#2b4faf': '#d20f39',
      'page:#1e1e2e': '#eff1f5',
      'grid:#ffffff': '#9ca0b0',
    });
    const { written, reread, summary } = write(source, settings, []);
    expect(summary).toEqual({
      added: 0,
      deleted: 0,

      moved: 0,
      recoloured: 3,
      pagesRecoloured: 1,
      pagesNotRecoloured: 0,
      objectsNotRecoloured: 0,
    });

    expect(argbHex(objectByUuid(reread, PEN_A).argb)).toBe('#FF4C4F69');
    const shape = objectByUuid(reread, SHAPE);
    expect(argbHex(shape.argb)).toBe('#FF1E66F5');
    // The alpha byte of the fill is kept; only the colour changes.
    expect(argbHex(shape.shapeFillArgb!)).toBe('#80D20F39');
    const feature = shape.featureCollection!.features![0].properties!;
    expect(argbHex(feature.fillAttr!.color >>> 0)).toBe('#80D20F39');
    expect(argbHex(feature.strokeAttr!.color >>> 0)).toBe('#FF1E66F5');

    const page = reread.pages[0];
    expect(argbHex(storedPageColor(page)!)).toBe('#FFEFF1F5');
    expect(argbHex(storedGridColor(page))).toBe('#FF9CA0B0');
    expect(page.template!.properties.strokeAttr.colorTransformMode).toBe(0);

    const after = contents(written);
    const decoder = new TextDecoder();
    for (const name of [
      `${DOC}/template/json/${PAGE}.template_json`,
      `${DOC}/document/${DOC}/template/json/${PAGE}.template_json`,
    ]) {
      const text = decoder.decode(after.get(name));
      expect(text).toContain('"paddingLeft":60.0');
      expect(text).toContain('"width":0.4500001');
      expect(text).toContain(`"color":${0xffeff1f5 | 0}`);
    }
  });

  it('writes table, tape and text box colours and reports the colours it keeps', () => {
    const source = syntheticNote(itemObjects());
    const settings = settingsWith({
      'ink:#daa001': '#40a02b',
      'fill:#f9d950': '#dc8a78',
      'fill:#90dedd': '#ea76cb',
      'ink:#cdd6f4': '#4c4f69',
      'ink:#e64553': '#d20f39',
      'fill:#3c8ce7': '#8839ef',
    });
    const { written, reread, summary } = write(source, settings, []);
    // Pens A and B, the table, the tape and the text box.
    expect(summary.recoloured).toBe(5);
    // The tag, and the text box's coloured word.
    expect(summary.objectsNotRecoloured).toBe(2);

    const table = objectByUuid(reread, TABLE);
    expect(argbHex(table.argb)).toBe('#FF40A02B');
    expect(argbHex(table.table!.strokeArgb)).toBe('#FF40A02B');
    expect(table.table!.cells.map((cell) => cell.fillArgb && argbHex(cell.fillArgb))).toEqual([
      '#FFDC8A78',
      '#FFDC8A78',
      null,
    ]);
    expect(argbHex(objectByUuid(reread, TAPE).argb)).toBe('#FFEA76CB');
    expect(argbHex(objectByUuid(reread, TEXT).argb)).toBe('#FF4C4F69');
    expect(objectByUuid(reread, TEXT).text!.html).toContain('#e64553');
    expect(argbHex(objectByUuid(reread, TAG).tags![0].argb)).toBe('#FF3C8CE7');

    // Both copies of the table JSON change, and only in the colours.
    const shapeList = contents(written).get(`${DOC}/shape/${PAGE}#${LAYER}#1.zip`)!;
    const list = [...contents(shapeList).values()][0];
    const tableMessage = splitRepeatedMessages(list)
      .map(parseMessage)
      .find((fields) => textField(fields, 1) === TABLE)!;
    const field24 = JSON.parse(textField(tableMessage, 24)!) as Record<
      string,
      Record<string, string>
    >;
    const expectedInfo = TABLE_INFO.replaceAll(`${TABLE_FILL | 0}`, `${0xffdc8a78 | 0}`).replace(
      `${TABLE_BORDER | 0}`,
      `${0xff40a02b | 0}`,
    );
    expect(field24.a.KEY_TABLE_INFO).toBe(expectedInfo);
    expect(field24.repo.KEY_TABLE_INFO).toBe(expectedInfo);
  });

  it('keeps ink on a dark page readable and pen strokes drawable after a remap', () => {
    const { reread } = write(syntheticNote(), settingsWith({ 'ink:#cdd6f4': '#f38ba8' }), []);
    expect(isPenStroke(objectByUuid(reread, PEN_A))).toBe(true);
    expect(argbHex(objectByUuid(reread, PEN_B).argb)).toBe('#FFF38BA8');
  });

  it('deletes what the filters hide only when asked', () => {
    const source = syntheticNote();
    const settings = defaultSettings();
    settings.hiddenGroups = [groupKey(objectByUuid(readNote(source), SHAPE))];
    expect(write(source, settings, []).summary.deleted).toBe(0);
    const { reread, summary } = write(source, settings, [], true);
    expect(summary.deleted).toBe(1);
    expect(objectByUuid(reread, SHAPE).deleted).toBe(true);
  });

  it('keeps the export wrapper and its other entries', () => {
    const source = wrapped(syntheticNote());
    const { written, reread } = write(source, defaultSettings(), [PEN_A]);
    expect(objectByUuid(reread, PEN_A).deleted).toBe(true);
    const after = contents(written);
    expect([...after.keys()]).toEqual(['extraInfo', 'Synthetic.note', 'userData/note/pb/cover']);
    expect(new TextDecoder().decode(after.get('userData/note/pb/cover'))).toBe('cover data');
  });

  it('refuses a plan naming an object the note does not have', () => {
    const plan: NoteEditPlan = {
      objects: new Map([['missing-object', { delete: true }]]),
      pages: new Map(),
    };
    expect(() => writeEditedNote(syntheticNote(), plan, NOW_MS)).toThrow(/not found/);
  });

  it('exports several notebooks as a zip with unique names', async () => {
    const source = syntheticNote();
    const open = (key: string) => ({
      open: {
        key,
        fileName: 'Synthetic.note',
        note: readNote(source),
        noteFile: async () => source,
        origin: FILE_ORIGIN,
      },
      removed: new Set([PEN_A]),
    });
    const result = await exportNoteFiles([open('a'), open('b')], defaultSettings(), {
      baseName: 'notes',
      deleteHidden: false,
    });
    expect(result.fileName).toBe('notes.zip');
    expect(result.summary.deleted).toBe(2);
    const files = unzipSync(new Uint8Array(await result.blob.arrayBuffer()));
    expect(Object.keys(files)).toEqual(['Synthetic.note', 'Synthetic (2).note']);
    expect(objectByUuid(readNote(files['Synthetic (2).note']), PEN_A).deleted).toBe(true);
  });
});

function equalBytes(first: Uint8Array, second: Uint8Array): boolean {
  return first.length === second.length && first.every((byte, index) => byte === second[index]);
}

const parityDir = process.env.NOTE_PARITY_DIR;
const realNotes = parityDir ? readdirSync(parityDir).filter((name) => name.endsWith('.note')) : [];

describe.skipIf(realNotes.length === 0)('writing real notes', () => {
  it.each(realNotes)('%s: removes strokes and recolours ink, changing nothing else', (name) => {
    const source = new Uint8Array(readFileSync(join(parityDir!, name)));
    const original = readNote(source);
    const live = original.pages.flatMap((page) => page.objects.filter((object) => !object.deleted));
    const strokes = live.filter(isPenStroke);
    const removed = strokes.slice(0, 5).map((object) => object.uuid);
    const ink = argbHex(strokes[strokes.length - 1].argb)
      .slice(3)
      .toLowerCase();
    const settings = settingsWith({ [`ink:#${ink}`]: '#123456' });

    const { written, reread, summary } = write(source, settings, removed);
    expect(summary.deleted).toBe(removed.length);
    expect(summary.recoloured).toBeGreaterThan(0);
    for (const uuid of removed) expect(objectByUuid(reread, uuid).deleted).toBe(true);
    // Everything else decodes exactly as before, points included.
    const edited = new Set(removed);
    for (const object of reread.pages.flatMap((page) => page.objects)) {
      const before = objectByUuid(original, object.uuid);
      if (edited.has(object.uuid) || object.argb !== before.argb) continue;
      expect(object).toEqual(before);
    }
    expect(reread.pages.map((page) => page.template)).toEqual(
      original.pages.map((page) => page.template),
    );
    expect(written.length).toBeGreaterThan(source.length * 0.9);
  });
});
