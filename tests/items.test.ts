/**
 * Text boxes, tables, tags, tape and overflow pieces: decoding from synthetic notes, rich text,
 * line layout and the draw operations the scene makes of them.
 */
import { describe, expect, it } from 'vitest';
import { bytesField } from '../src/lib/format/protobufEdit';
import {
  IDENTITY,
  ObjectKind,
  paintOrder,
  readNote,
  TapeShape,
  type Page,
  type PageObject,
} from '../src/lib/format/note';
import { parseRichText, plainParagraphs } from '../src/lib/format/richText';
import { flatRings } from '../src/lib/geometry/objects';
import { HATCH_LINE_WIDTH, tapeHatch, tapeOutline } from '../src/lib/geometry/tapes';
import { outlinePieces } from '../src/lib/geometry/polygons';
import { layoutText, type MeasureEm, type TextOp } from '../src/lib/render/text';
import {
  clearUserFonts,
  DEFAULT_FONT_METRICS,
  parseFontFile,
  registerUserFont,
} from '../src/lib/render/fonts';
import { buildScene, type FillOp, type PageScene } from '../src/lib/render/scene';
import { objectAt, objectsAt, objectsInLasso } from '../src/lib/render/hit';
import { defaultSettings } from '../src/lib/edit/settings';
import { noteFonts, recordings } from '../src/lib/edit/inventory';
import { attributesField, noteArchive, objectMessage, pointsFile, utf8 } from './noteFixture';

const DOC = 'd0c00000-0000-4000-8000-000000000002';
const PAGE_ONE = 'aa00000000000000000000000000000a';
const PAGE_TWO = 'bb00000000000000000000000000000b';
const TEXT = 'f0000000-0000-4000-8000-00000000000f';
const TAPE = 'e0000000-0000-4000-8000-00000000000e';
const PIECE = 'e1000000-0000-4000-8000-00000000000e';
const RECORDING = '23000000-0000-4000-8000-000000000023';
const TEXT_POINTS = 'f1000000-0000-4000-8000-000000000001';
const OLD_POINTS = 'f2000000-0000-4000-8000-000000000002';
const TAPE_POINTS = 'e2000000-0000-4000-8000-000000000002';

const BLACK = 0xff000000;
const TAPE_ARGB = 0xff90dedd;

function text(value: string): Uint8Array {
  return utf8.encode(value);
}

describe('rich text', () => {
  it('reads blocks, breaks, styles and alignment', () => {
    const paragraphs = parseRichText(
      '<version>1</version><div align="center"><b>Bold</b><br/>Test</div>' +
        '<div><i>Ita</i><u>lic</u> and <font face="Shrikhand.ttf" color="#ff0000">red</font></div>',
    );
    expect(paragraphs.map((paragraph) => paragraph.align)).toEqual(['center', 'center', null]);
    expect(paragraphs[0].runs).toMatchObject([{ text: 'Bold', bold: true }]);
    expect(paragraphs[1].runs).toMatchObject([{ text: 'Test', bold: false }]);
    expect(paragraphs[2].runs).toMatchObject([
      { text: 'Ita', italic: true, underline: false },
      { text: 'lic', italic: false, underline: true },
      { text: ' and ', face: null, argb: null },
      { text: 'red', face: 'Shrikhand.ttf', argb: 0xffff0000 },
    ]);
  });

  it('collapses whitespace as Android does and decodes entities', () => {
    const [paragraph] = parseRichText('<div>  A &amp;\n   B&nbsp;&#x43;  </div>');
    expect(paragraph.runs.map((run) => run.text).join('')).toBe('A & B C');
  });

  it('keeps empty lines of plain text', () => {
    const paragraphs = plainParagraphs('one\n\nthree\n');
    expect(paragraphs.map((paragraph) => paragraph.runs.map((run) => run.text))).toEqual([
      ['one'],
      [],
      ['three'],
    ]);
  });
});

/** Every character is half an em wide. */
const halfEm: MeasureEm = (value) => value.length * 0.5;

function textOp(paragraphs: TextOp['paragraphs'], overrides: Partial<TextOp> = {}): TextOp {
  return {
    kind: 'text',
    uuid: 'text',
    rect: { left: 0, top: 0, right: 100, bottom: 0 },
    size: 20,
    spacing: 1,
    vertical: 'top',
    layer: 'Text',
    paragraphs,
    ...overrides,
  };
}

function run(value: string) {
  return {
    text: value,
    font: { family: null, bold: false, italic: false },
    color: { r: 0, g: 0, b: 0, a: 1 },
    underline: false,
    strikethrough: false,
  };
}

describe('text layout', () => {
  const DEFAULT_TOP = 2163 / 2048;
  const DEFAULT_HEIGHT = (1900 + 500) / 2048;

  it('puts the first baseline at the padded font top and spaces lines by the multiplier', () => {
    const op = textOp(
      [
        { align: 'left', runs: [run('one')] },
        { align: 'left', runs: [run('two')] },
      ],
      { spacing: 1.5 },
    );
    const [first, second] = layoutText(op, halfEm);
    expect(first.baseline).toBeCloseTo(20 * DEFAULT_TOP);
    expect(second.baseline - first.baseline).toBeCloseTo(20 * DEFAULT_HEIGHT * 1.5);
  });

  it('wraps at spaces, splits long words and ignores trailing spaces when aligning', () => {
    // 10 units a character: "aaa bbb" is 70 wide, the box 100.
    const lines = layoutText(
      textOp([{ align: 'right', runs: [run('aaa bbb cccccccccccccc')] }]),
      halfEm,
    );
    expect(lines.map((line) => line.runs.map((placed) => placed.text).join(''))).toEqual([
      'aaa bbb',
      'cccccccccc',
      'cccc',
    ]);
    expect(lines[0].runs[0].x).toBeCloseTo(30);
    expect(lines[2].runs[0].x).toBeCloseTo(60);
  });

  it('centres tag labels in their box', () => {
    const op = textOp([{ align: 'center', runs: [run('ab')] }], {
      rect: { left: 0, top: 0, right: 100, bottom: 60 },
      vertical: 'middle',
    });
    const [line] = layoutText(op, halfEm);
    const ascent = (20 * 1900) / 2048;
    expect(line.baseline).toBeCloseTo(30 - (20 * DEFAULT_HEIGHT) / 2 + ascent);
    expect(line.runs[0].x).toBeCloseTo(40);
  });
});

function itemObject(overrides: Partial<PageObject>): PageObject {
  return {
    uuid: 'item',
    kind: ObjectKind.Tape,
    createdMs: 1,
    modifiedMs: 1,
    argb: TAPE_ARGB,
    width: 40,
    bounds: { left: 0, top: 0, right: 100, bottom: 100 },
    transform: IDENTITY,
    deleted: false,
    drawAtBottom: false,
    roundCorner: true,
    lineStyle: 0,
    brush: null,
    pointsFileId: null,
    featureCollection: null,
    resource: null,
    shapeFillArgb: null,
    text: null,
    table: null,
    tags: null,
    tape: null,
    excerpt: null,
    transcript: null,
    overflow: null,
    points: null,
    ...overrides,
  };
}

function inkPoints(points: [number, number][]) {
  return points.map(([x, y]) => ({ x, y, tiltX: 0, tiltY: 0, pressure: 1, timeMs: 0 }));
}

describe('tape outlines', () => {
  it('draws straight tape as a band of its width with round ends', () => {
    const tape = itemObject({
      tape: { shape: TapeShape.Straight, fillStyle: '' },
      points: inkPoints([
        [0, 0],
        [50, 0],
        [100, 0],
      ]),
    });
    const outline = tapeOutline(tape);
    expect(outline.polygons).toEqual([]);
    expect(outline.chains).toEqual([
      {
        points: [
          [0, 0],
          [100, 0],
        ],
        radii: [20, 20],
      },
    ]);
  });

  it('hatches tape with thin lines at 45 degrees, cut to the tape', () => {
    const tape = itemObject({
      tape: { shape: TapeShape.Rectangle, fillStyle: '' },
      points: inkPoints([
        [0, 0],
        [100, 50],
      ]),
    });
    const body = outlinePieces(tapeOutline(tape));
    const lines = tapeHatch(tape, body);
    // Lines x + y = 15.8·√2·k for k = 0…6 cross the rectangle; k = 0 only clips its corner.
    expect(lines).toHaveLength(7);
    for (const ring of lines) {
      const across = ring.map(({ x, y }) => (x + y) / Math.SQRT2);
      const centre = (Math.min(...across) + Math.max(...across)) / 2;
      for (const { x, y } of ring) {
        expect(x).toBeGreaterThanOrEqual(-1e-3);
        expect(x).toBeLessThanOrEqual(100 + 1e-3);
        expect(y).toBeGreaterThanOrEqual(-1e-3);
        expect(y).toBeLessThanOrEqual(50 + 1e-3);
      }
      if (Math.max(...across) - Math.min(...across) > 1.9) {
        expect(Math.max(...across) - Math.min(...across)).toBeCloseTo(HATCH_LINE_WIDTH, 2);
        expect(centre / 15.8).toBeCloseTo(Math.round(centre / 15.8), 2);
      }
    }
  });

  it('paints tape above ink written after it', () => {
    const tape = itemObject({ uuid: 'tape', createdMs: 1 });
    const ink = itemObject({ uuid: 'ink', kind: ObjectKind.Ballpoint, createdMs: 2 });
    const bottom = itemObject({ uuid: 'bottom', kind: ObjectKind.Sticker, drawAtBottom: true });
    expect(paintOrder(page([tape, ink, bottom]), false).map((object) => object.uuid)).toEqual([
      'bottom',
      'ink',
      'tape',
    ]);
  });

  it('draws the hatch over the tape in a lighter shade of its colour', () => {
    const tape = itemObject({ uuid: 'tape', tape: { shape: TapeShape.Rectangle, fillStyle: '' } });
    const rings = flatRings(new Float32Array([0, 0, 10, 0, 10, 10]), new Uint32Array([3]));
    const geometry = new Map([['tape', { uuid: 'tape', stroke: rings, fills: [], hatch: rings }]]);
    const scene = buildScene(page([tape]), defaultSettings(), new Set(), geometry);
    const [body, hatch] = scene.ops.filter((op): op is FillOp => op.kind === 'fill');
    expect(body.color).toEqual({ r: 0x90, g: 0xde, b: 0xdd, a: 1 });
    // Measured on the app's screen as #CEFDFD, to within the screenshot's antialiasing.
    const measured = { r: 0xce, g: 0xfd, b: 0xfd };
    const SCREENSHOT_TOLERANCE = 3;
    for (const channel of ['r', 'g', 'b'] as const) {
      expect(Math.abs(hatch.color[channel] - measured[channel])).toBeLessThanOrEqual(
        SCREENSHOT_TOLERANCE,
      );
    }
  });

  it('draws rectangle tape between two corners, moved by the transform', () => {
    const tape = itemObject({
      tape: { shape: TapeShape.Rectangle, fillStyle: '' },
      transform: { ...IDENTITY, c: 10, f: 5 },
      points: inkPoints([
        [0, 0],
        [50, 30],
      ]),
    });
    expect(tapeOutline(tape).polygons[0]).toEqual([
      [10, 5],
      [60, 5],
      [60, 35],
      [10, 35],
    ]);
  });

  it('refuses a tape shape it does not know', () => {
    const tape = itemObject({
      tape: { shape: 99, fillStyle: '' },
      points: inkPoints([
        [0, 0],
        [1, 1],
      ]),
    });
    expect(() => tapeOutline(tape)).toThrow(/unsupported tape shape 99/);
  });
});

function page(objects: PageObject[]): Page {
  return {
    uuid: 'page',
    number: 1,
    width: 2100,
    height: 2970,
    colorTheme: 0,
    template: null,
    pdf: null,
    objects,
  };
}

describe('item draw operations', () => {
  it('shades header cells and draws the grid inside the bounds', () => {
    const table = itemObject({
      uuid: 'table',
      kind: ObjectKind.Table,
      argb: BLACK,
      bounds: { left: 0, top: 0, right: 202, bottom: 102 },
      table: {
        rowHeights: [50, 50],
        columnWidths: [100, 100],
        cells: [0, 1].flatMap((row) =>
          [0, 1].map((column) => ({
            row,
            column,
            rowSpan: 1,
            columnSpan: 1,
            merged: false,
            fillArgb: 0xfff9d950,
          })),
        ),
        strokeArgb: BLACK,
        strokeWidth: 2,
        headerRow: true,
        headerColumn: false,
      },
    });
    const scene = buildScene(page([table]), defaultSettings(), new Set(), new Map());
    const fills = scene.ops.filter((op): op is FillOp => op.kind === 'fill');
    // Header row, body row, grid.
    expect(fills).toHaveLength(3);
    const [header, body, grid] = fills;
    expect(header.color.r).toBeCloseTo(0xf9 * 0.816);
    expect(body.color).toEqual({ r: 0xf9, g: 0xd9, b: 0x50, a: 1 });
    expect([...header.rings.coords.slice(0, 2)]).toEqual([1, 1]);
    expect(grid.color).toEqual({ r: 0, g: 0, b: 0, a: 1 });
  });

  it('draws a tag as a tinted pill with a darker centred label', () => {
    const tag = itemObject({
      uuid: 'tag',
      kind: ObjectKind.Tag,
      bounds: { left: 20, top: 20, right: 220, bottom: 80 },
      tags: [{ text: 'Test', argb: 0xff3c8ce7 }],
    });
    const scene = buildScene(page([tag]), defaultSettings(), new Set(), new Map());
    const [pill, label] = scene.ops.filter((op) => op.kind !== 'background');
    if (pill.kind !== 'fill') throw new Error('no chip');
    // The round ends reach the box's left and right edges.
    const xs = [...pill.rings.coords].filter((_, index) => index % 2 === 0);
    expect(Math.min(...xs)).toBeCloseTo(20);
    expect(Math.max(...xs)).toBeCloseTo(220);
    expect(label.kind).toBe('text');
    if (label.kind !== 'text') return;
    expect(label.rect).toEqual({ left: 20, top: 20, right: 220, bottom: 80 });
    expect(label.size).toBeCloseTo(60 * 0.54);
    expect(label.paragraphs[0].runs[0].text).toBe('# Test');
  });

  it('outlines an excerpt with evenly spaced dots, one on every corner', () => {
    const excerpt = itemObject({
      uuid: 'excerpt',
      kind: ObjectKind.Excerpt,
      excerpt: { argb: 0xfff85cdb, note: '', rects: [{ left: 0, top: 0, right: 120, bottom: 60 }] },
    });
    const scene = buildScene(page([excerpt]), defaultSettings(), new Set(), new Map());
    const [dots] = scene.ops.filter((op): op is FillOp => op.kind === 'fill');
    // Dots every 12 units: 10 along each long side and 5 along each short one.
    expect(dots.rings.lengths).toHaveLength(30);
    const centres = [...dots.rings.lengths.keys()].map((index) => {
      const at = index * 8;
      return [dots.rings.coords[at] + 2, dots.rings.coords[at + 1] + 2].join(',');
    });
    expect(centres).toEqual(expect.arrayContaining(['0,0', '120,0', '120,60', '0,60', '12,0']));
  });

  it('draws text boxes in the default font and reports custom font files', () => {
    const box = itemObject({
      uuid: 'box',
      kind: ObjectKind.Text,
      argb: BLACK,
      text: {
        style: { textSize: 30, fontFace: '/data/app/font/Unknown Sans.ttf' },
        plainText: 'Hi',
        html: '<div>Hi <font face="CustomFont.ttf"><b>there</b></font></div>',
      },
    });
    const scene = buildScene(page([box]), defaultSettings(), new Set(), new Map());
    const op = scene.ops.find((candidate) => candidate.kind === 'text');
    if (op?.kind !== 'text') throw new Error('no text operation');
    expect(op.size).toBe(30);
    expect(op.paragraphs[0].runs.map((styled) => styled.font)).toEqual([
      { family: null, bold: false, italic: false },
      // A font file has one style, so <b> does not make it bold.
      { family: null, bold: false, italic: false },
    ]);
    expect(scene.missingFonts).toEqual(['Unknown Sans', 'CustomFont']);
  });

  it('uses user-supplied fonts when registered and lists custom note fonts', () => {
    const box = itemObject({
      uuid: 'box',
      kind: ObjectKind.Text,
      argb: BLACK,
      text: {
        style: { textSize: 30, fontFace: '/data/app/font/Unknown Sans.ttf' },
        plainText: 'Hi',
        html: '<div>Hi <font face="CustomFont.ttf"><b>there</b></font></div>',
      },
    });
    expect(noteFonts([{ ...readNote(noteArchive(DOC, [])), pages: [page([box])] }])).toEqual([
      { key: 'customfont', name: 'CustomFont' },
      { key: 'unknownsans', name: 'Unknown Sans' },
    ]);

    registerUserFont({
      key: 'customfont',
      name: 'CustomFont',
      fileName: 'CustomFont.ttf',
      cssFamily: 'SN Studio User customfont 1',
      metrics: DEFAULT_FONT_METRICS,
      bytes: new Uint8Array(0),
      subsetInPdf: true,
    });
    try {
      const scene = buildScene(page([box]), defaultSettings(), new Set(), new Map());
      const op = scene.ops.find((candidate) => candidate.kind === 'text');
      if (op?.kind !== 'text') throw new Error('no text operation');
      expect(op.paragraphs[0].runs.map((styled) => styled.font)).toEqual([
        { family: null, bold: false, italic: false },
        { family: 'customfont', bold: false, italic: false },
      ]);
      expect(scene.missingFonts).toEqual(['Unknown Sans']);
    } finally {
      clearUserFonts();
    }
  });
});

function syntheticTtf(options: { familyName: string; oddGlyph: boolean }): Uint8Array {
  const head = new Uint8Array(54);
  const headView = new DataView(head.buffer);
  headView.setUint16(18, 1000); // unitsPerEm
  headView.setInt16(38, -250); // yMin
  headView.setInt16(42, 950); // yMax
  headView.setInt16(50, 0); // short loca

  const hhea = new Uint8Array(36);
  const hheaView = new DataView(hhea.buffer);
  hheaView.setInt16(4, 800); // ascent
  hheaView.setInt16(6, -200); // descent

  const post = new Uint8Array(12);
  const postView = new DataView(post.buffer);
  postView.setInt16(8, -100); // underlinePosition
  postView.setInt16(10, 50); // underlineThickness

  const maxp = new Uint8Array(6);
  new DataView(maxp.buffer).setUint16(4, 1); // 1 glyph

  headView.setInt16(50, 1); // long loca
  const longLoca = new Uint8Array(8);
  new DataView(longLoca.buffer).setUint32(4, options.oddGlyph ? 5 : 4);

  const encodedName = new Uint8Array(options.familyName.length * 2);
  const nameChars = new DataView(encodedName.buffer);
  for (let i = 0; i < options.familyName.length; i++) {
    nameChars.setUint16(i * 2, options.familyName.charCodeAt(i));
  }
  const name = new Uint8Array(18 + encodedName.length);
  const nameView = new DataView(name.buffer);
  nameView.setUint16(2, 1); // count
  nameView.setUint16(4, 18); // stringOffset
  nameView.setUint16(6, 3); // platformID Windows
  nameView.setUint16(12, 1); // nameID Font Family
  nameView.setUint16(14, encodedName.length);
  nameView.setUint16(16, 0);
  name.set(encodedName, 18);

  const entries: [string, Uint8Array][] = [
    ['head', head],
    ['hhea', hhea],
    ['loca', longLoca],
    ['maxp', maxp],
    ['name', name],
    ['post', post],
  ];
  const headerSize = 12 + entries.length * 16;
  const totalSize = headerSize + entries.reduce((sum, [, data]) => sum + data.length, 0);
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x00010000);
  view.setUint16(4, entries.length);
  let cursor = headerSize;
  entries.forEach(([tag, data], index) => {
    const rec = 12 + index * 16;
    for (let i = 0; i < 4; i++) out[rec + i] = tag.charCodeAt(i);
    view.setUint32(rec + 8, cursor);
    view.setUint32(rec + 12, data.length);
    out.set(data, cursor);
    cursor += data.length;
  });
  return out;
}

describe('parseFontFile', () => {
  it('reads family name, vertical metrics and PDF subset safety', () => {
    const evenFont = parseFontFile(syntheticTtf({ familyName: 'My Note Font', oddGlyph: false }));
    expect(evenFont.familyName).toBe('My Note Font');
    expect(evenFont.metrics.ascent).toBeCloseTo(0.8);
    expect(evenFont.metrics.descent).toBeCloseTo(0.2);
    expect(evenFont.metrics.top).toBeCloseTo(0.95);
    expect(evenFont.metrics.bottom).toBeCloseTo(0.25);
    expect(evenFont.metrics.underlineThickness).toBeCloseTo(0.05);
    expect(evenFont.subsetInPdf).toBe(true);

    const oddFont = parseFontFile(syntheticTtf({ familyName: 'Odd Glyphs', oddGlyph: true }));
    expect(oddFont.subsetInPdf).toBe(false);
  });

  it('rejects non-font data', () => {
    expect(() => parseFontFile(new Uint8Array([1, 2, 3, 4]))).toThrow();
    expect(() => parseFontFile(new Uint8Array(32))).toThrow(/not a \.ttf or \.otf/);
  });
});

describe('hit testing', () => {
  const sampleScene: PageScene = {
    width: 1000,
    height: 1000,
    viewport: { left: 0, top: 0, right: 1000, bottom: 1000 },
    missingFonts: [],
    ops: [
      {
        kind: 'picture',
        path: 'bottom.png',
        rect: { left: 50, top: 50, right: 300, bottom: 300 },
        role: 'image',
        uuid: 'bottom-pic',
      },
      {
        kind: 'text',
        uuid: 'middle-text',
        rect: { left: 100, top: 100, right: 250, bottom: 250 },
        size: 20,
        spacing: 1,
        vertical: 'top',
        layer: 'Text',
        paragraphs: [],
      },
      {
        kind: 'picture',
        path: 'top.png',
        rect: { left: 150, top: 150, right: 400, bottom: 400 },
        role: 'image',
        uuid: 'top-pic',
      },
    ],
  };

  it('lists stacked objects from topmost to bottommost under a point', () => {
    expect(objectsAt(sampleScene, 200, 200, 4)).toEqual(['top-pic', 'middle-text', 'bottom-pic']);
    expect(objectAt(sampleScene, 200, 200, 4)).toBe('top-pic');
    expect(objectsAt(sampleScene, 75, 75, 4)).toEqual(['bottom-pic']);
    expect(objectsAt(sampleScene, 500, 500, 4)).toEqual([]);
  });

  it('selects objects inside a rectangular or freeform lasso', () => {
    const rect: [number, number][] = [
      [140, 140],
      [280, 140],
      [280, 280],
      [140, 280],
    ];
    // Centres: bottom-pic (175, 175), middle-text (175, 175), top-pic (275, 275) — all inside.
    expect([...objectsInLasso(sampleScene, rect)].sort()).toEqual([
      'bottom-pic',
      'middle-text',
      'top-pic',
    ]);
    const smaller: [number, number][] = [
      [140, 140],
      [220, 140],
      [220, 220],
      [140, 220],
    ];
    expect([...objectsInLasso(sampleScene, smaller)].sort()).toEqual(['bottom-pic', 'middle-text']);
  });
});

describe('decoding items', () => {
  const textBox = objectMessage(TEXT, ObjectKind.Text, BLACK, [
    bytesField(9, text('{"alignType":2,"textSize":36.666668,"textWidth":400.0}')),
    bytesField(10, text('Bold\nTest')),
    bytesField(22, text('<div align="center"><b>Bold</b><br/>Test</div>')),
    bytesField(16, text(TEXT_POINTS)),
  ]);
  const tape = objectMessage(TAPE, ObjectKind.Tape, TAPE_ARGB, [
    attributesField({ KEY_NEW_SUB_SHAPE_TYPE: TapeShape.Straight, KEY_TAPE_FILL_STYLE: '' }),
    bytesField(16, text(TAPE_POINTS)),
  ]);
  const piece = objectMessage(PIECE, ObjectKind.Overflow, TAPE_ARGB, [
    bytesField(
      26,
      text(
        JSON.stringify({
          shapeReferenceBean: {
            isValid: true,
            matrixValues: [1, 0, 0, 0, 1, -2970, 0, 0, 1],
            pageId: PAGE_ONE,
            shapeId: TAPE,
          },
        }),
      ),
    ),
  ]);
  const recording = objectMessage(RECORDING, ObjectKind.Recording, BLACK, [
    bytesField(14, text('{"title":"Memo","audioDuration":61000,"relativePath":"memo.mp3"}')),
    bytesField(
      20,
      text(JSON.stringify({ aiInfoBean: { sourceList: [{ content: 'Hello there' }] } })),
    ),
  ]);

  function sample() {
    return readNote(
      noteArchive(
        DOC,
        [
          {
            id: PAGE_ONE,
            objects: [textBox, tape],
            points: {
              // The text box's own file, and an older copy it left behind elsewhere.
              [TEXT_POINTS]: pointsFile([
                [
                  TEXT,
                  [
                    [0, 0],
                    [400, 100],
                  ],
                ],
              ]),
              [OLD_POINTS]: pointsFile([
                [
                  TEXT,
                  [
                    [5, 5],
                    [9, 9],
                  ],
                ],
              ]),
              [TAPE_POINTS]: pointsFile([
                [
                  TAPE,
                  [
                    [100, 2900],
                    [300, 2900],
                  ],
                ],
              ]),
            },
          },
          { id: PAGE_TWO, objects: [piece] },
        ],
        [recording],
      ),
    );
  }

  it('reads text boxes and prefers the points file the object names', () => {
    const note = sample();
    const box = note.pages[0].objects.find((object) => object.uuid === TEXT)!;
    expect(box.text).toMatchObject({
      style: { alignType: 2, textWidth: 400 },
      plainText: 'Bold\nTest',
    });
    expect(box.points!.map((point) => [point.x, point.y])).toEqual([
      [0, 0],
      [400, 100],
    ]);
  });

  it('turns an overflow record into a moved copy of its source', () => {
    const note = sample();
    const moved = note.pages[1].objects[0];
    expect(moved.uuid).toBe(PIECE);
    expect(moved.kind).toBe(ObjectKind.Tape);
    expect(moved.overflow).toMatchObject({ pageId: PAGE_ONE, objectId: TAPE });
    expect(tapeOutline(moved).chains[0].points[0]).toEqual([100, 2900 - 2970]);
  });

  it('keeps notebook-level recordings apart from the pages', () => {
    const note = sample();
    expect(note.pages).toHaveLength(2);
    expect(note.notebookObjects.map((object) => object.uuid)).toEqual([RECORDING]);
    expect(recordings(note)).toMatchObject([
      { title: 'Memo', durationMs: 61000, transcript: 'Hello there' },
    ]);
  });
});
