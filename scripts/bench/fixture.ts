/**
 * Deterministic synthetic notebook and sync-folder fixtures for repeatable benchmarks.
 * Contains no private user data and produces byte-identical archives on every run.
 */
import { zipSync, type Zippable } from 'fflate';
import { LineStyle, ObjectKind } from '../../src/lib/format/note';
import {
  bytesField,
  fixedFloat32Field,
  int32Field,
  joinRepeatedMessages,
  varintField,
} from '../../src/lib/format/protobufEdit';

const utf8 = new TextEncoder();

const PAGE_WIDTH = 2100;
const PAGE_HEIGHT = 2970;
const DOCUMENT_ID = 'b3000000-0000-4000-8000-000000000001';
const DOCUMENT_RECORD_ID = 'd0c00000000000000000000000000001';
const LAYER_ID = '1a700000-0000-4000-8000-000000000001';
const POINTS_FILE_ID = '00100000-0000-4000-8000-000000000001';
const TEMPLATE_ID = '7e000000-0000-4000-8000-000000000001';

const PALETTE = [
  0xff1e1e2e, // dark ink
  0xff1e66f5, // blue
  0xffd20f39, // red
  0xff40a02b, // green
  0xff8839ef, // purple
];
const HIGHLIGHTER_PALETTE = [0x66f9e2af, 0x6689b4fa, 0x66a6e3a1];

const CALLIGRAPHY_BRUSH = JSON.stringify({
  maxPressure: 4096,
  displayScale: 1,
  dpi: 160,
  smoothLevel: 0.2,
  brushShape: 1,
});
const CIRCLE_BRUSH = JSON.stringify({
  maxPressure: 4096,
  displayScale: 1,
  dpi: 160,
  smoothLevel: 0.2,
  brushShape: 0,
});
const PRESSURE_BRUSH = JSON.stringify({
  maxPressure: 4096,
  displayScale: 1,
  dpi: 160,
  smoothLevel: 0.2,
});

const TEMPLATE_JSON = JSON.stringify({
  version: 1,
  spacing: 49.82,
  isEnableFill: true,
  properties: {
    layoutType: 'LayoutDotted',
    radius: 1.5,
    fillAttr: { color: 0xffffffff, enableColor: true },
    strokeAttr: { color: 0x61000000, colorTransformMode: 1 },
    pageMargins: { pagePaddingRect: { left: 36.5, top: 36.5, right: 36.5, bottom: 36.5 } },
  },
});

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

function concat(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const part of parts) total += part.length;
  const output = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    output.set(part, at);
    at += part.length;
  }
  return output;
}

function uuidFor(prefix: string, pageIndex: number, itemIndex: number): string {
  const p = pageIndex.toString(16).padStart(4, '0');
  const i = itemIndex.toString(16).padStart(12, '0');
  return `${prefix}-${p}-4000-8000-${i}`;
}

interface RawPoint {
  x: number;
  y: number;
  pressure: number;
  timeMs: number;
}

function generateStrokePoints(
  rand: () => number,
  originX: number,
  originY: number,
  count: number,
  spanX: number,
  spanY: number,
): RawPoint[] {
  const points: RawPoint[] = [];
  const phase = rand() * Math.PI * 2;
  const freq = 1.5 + rand() * 3.5;
  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : 0;
    const x = originX + t * spanX + Math.sin(t * Math.PI * freq + phase) * spanY * 0.25;
    const y = originY + Math.sin(t * Math.PI * freq * 1.3 + phase) * spanY;
    const pressure = Math.round(1200 + 2400 * Math.sin(t * Math.PI));
    points.push({ x, y, pressure: Math.max(400, pressure), timeMs: i * 8 });
  }
  return points;
}

function boundsOf(points: RawPoint[], pad: number) {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const p of points) {
    if (p.x < left) left = p.x;
    if (p.x > right) right = p.x;
    if (p.y < top) top = p.y;
    if (p.y > bottom) bottom = p.y;
  }
  return { left: left - pad, top: top - pad, right: right + pad, bottom: bottom + pad };
}

function encodePointsFile(segments: [uuid: string, points: RawPoint[]][]): Uint8Array {
  const HEADER_BYTES = 76;
  const RECORD_BYTES = 16;
  const INDEX_ENTRY_BYTES = 44;
  let payloadTotal = 0;
  const segmentBytes = segments.map(([, pts]) => {
    const size = 4 + pts.length * RECORD_BYTES;
    payloadTotal += size;
    return size;
  });
  const indexStart = HEADER_BYTES + payloadTotal;
  const data = new Uint8Array(indexStart + segments.length * INDEX_ENTRY_BYTES + 4);
  const view = new DataView(data.buffer);
  view.setUint32(0, 1);
  let offset = HEADER_BYTES;
  for (let s = 0; s < segments.length; s++) {
    const [uuid, pts] = segments[s];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const at = offset + 4 + i * RECORD_BYTES;
      view.setFloat32(at, p.x);
      view.setFloat32(at + 4, p.y);
      view.setUint16(at + 10, p.pressure);
      view.setUint32(at + 12, p.timeMs);
    }
    const entry = indexStart + s * INDEX_ENTRY_BYTES;
    data.set(utf8.encode(uuid), entry);
    view.setUint32(entry + 36, offset);
    view.setUint32(entry + 40, segmentBytes[s]);
    offset += segmentBytes[s];
  }
  view.setUint32(data.length - 4, indexStart);
  return data;
}

function encodeEmbeddedPoints(points: RawPoint[]): Uint8Array {
  const data = new Uint8Array(points.length * 16);
  const view = new DataView(data.buffer);
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const at = i * 16;
    view.setFloat32(at, p.x);
    view.setFloat32(at + 4, p.y);
    view.setUint16(at + 8, p.pressure);
    view.setUint8(at + 10, 0);
    view.setUint8(at + 11, 0);
    view.setUint32(at + 12, p.timeMs);
  }
  return bytesField(25, data);
}

interface BuiltObject {
  uuid: string;
  noteMessage: Uint8Array;
  syncMessage: Uint8Array;
  points: RawPoint[] | null;
}

function buildPageObjects(
  pageIndex: number,
  objectsPerPage: number,
  rand: () => number,
): BuiltObject[] {
  const result: BuiltObject[] = [];
  const baseMs = 1_700_000_000_000 + pageIndex * 1_000_000;

  for (let i = 0; i < objectsPerPage; i++) {
    const uuid = uuidFor('c0000000', pageIndex, i);
    const createdMs = BigInt(baseMs + i * 500);
    const modifiedMs = BigInt(baseMs + i * 500 + 100);
    const row = Math.floor(i / 6);
    const col = i % 6;
    const ox = 110 + col * 310 + rand() * 30;
    const oy = 120 + (row % 24) * 110 + rand() * 20;

    // Mix of pen kinds, shapes, and text boxes representative of real handwritten notes.
    const slot = i % 50;
    if (slot === 49) {
      // Text box
      const textBounds = { left: ox, top: oy, right: ox + 420, bottom: oy + 90 };
      const styleJson = JSON.stringify({
        alignType: 0,
        textSize: 36,
        textSpacing: 1.2,
        textWidth: 420,
      });
      const text = `Section ${pageIndex + 1}.${i}: synthetic benchmark heading text`;
      const baseFields = [
        bytesField(1, utf8.encode(uuid)),
        varintField(2, createdMs),
        varintField(3, modifiedMs),
        int32Field(4, PALETTE[i % PALETTE.length]),
        bytesField(7, utf8.encode(JSON.stringify(textBounds))),
        bytesField(9, utf8.encode(styleJson)),
        bytesField(10, utf8.encode(text)),
        varintField(12, BigInt(ObjectKind.Text)),
      ];
      const msg = concat(baseFields);
      result.push({ uuid, noteMessage: msg, syncMessage: msg, points: null });
      continue;
    }

    if (slot === 48) {
      // Rectangle shape
      const rect = { left: ox, top: oy, right: ox + 260, bottom: oy + 140 };
      const fc = JSON.stringify({
        version: 1,
        features: [
          {
            version: 1,
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [rect.left, rect.top],
                  [rect.right, rect.top],
                ],
                [
                  [rect.right, rect.top],
                  [rect.right, rect.bottom],
                ],
                [
                  [rect.right, rect.bottom],
                  [rect.left, rect.bottom],
                ],
                [
                  [rect.left, rect.bottom],
                  [rect.left, rect.top],
                ],
              ],
            },
            properties: {
              fillAttr: { color: 0x3389b4fa, enableColor: true },
              strokeAttr: { color: PALETTE[1] },
            },
          },
        ],
      });
      const extraJson = JSON.stringify({ featureCollection: fc });
      const msg = concat([
        bytesField(1, utf8.encode(uuid)),
        varintField(2, createdMs),
        varintField(3, modifiedMs),
        int32Field(4, PALETTE[1]),
        fixedFloat32Field(5, 5.0),
        bytesField(7, utf8.encode(JSON.stringify(rect))),
        varintField(12, BigInt(ObjectKind.Shape)),
        bytesField(20, utf8.encode(extraJson)),
      ]);
      result.push({ uuid, noteMessage: msg, syncMessage: msg, points: null });
      continue;
    }

    let kind: number;
    let brushJson: string;
    let width: number;
    let argb: number;
    let lineStyle: number = LineStyle.Solid;
    let pointCount: number;

    if (slot < 20) {
      kind = ObjectKind.Calligraphy;
      brushJson = CALLIGRAPHY_BRUSH;
      width = 6.5;
      argb = PALETTE[i % PALETTE.length];
      pointCount = 42;
    } else if (slot < 32) {
      kind = ObjectKind.Ballpoint;
      brushJson = CIRCLE_BRUSH;
      width = 4.2;
      argb = PALETTE[i % PALETTE.length];
      pointCount = 36;
    } else if (slot < 40) {
      kind = ObjectKind.Fountain;
      brushJson = PRESSURE_BRUSH;
      width = 5.5;
      argb = PALETTE[i % PALETTE.length];
      pointCount = 35;
    } else if (slot < 44) {
      kind = ObjectKind.Pencil;
      brushJson = PRESSURE_BRUSH;
      width = 5.0;
      argb = PALETTE[0];
      pointCount = 30;
    } else if (slot < 47) {
      kind = ObjectKind.Highlighter;
      brushJson = PRESSURE_BRUSH;
      width = 36.0;
      argb = HIGHLIGHTER_PALETTE[i % HIGHLIGHTER_PALETTE.length];
      pointCount = 24;
    } else {
      kind = ObjectKind.Ballpoint;
      brushJson = CIRCLE_BRUSH;
      width = 4.2;
      argb = PALETTE[2];
      lineStyle = slot === 47 ? LineStyle.Dashed : LineStyle.Dotted;
      pointCount = 24;
    }

    const pts = generateStrokePoints(rand, ox, oy, pointCount, 240 + rand() * 80, 32 + rand() * 24);
    const bounds = boundsOf(pts, width);
    const common: Uint8Array[] = [
      bytesField(1, utf8.encode(uuid)),
      varintField(2, createdMs),
      varintField(3, modifiedMs),
      int32Field(4, argb),
      fixedFloat32Field(5, width),
      bytesField(7, utf8.encode(JSON.stringify(bounds))),
      bytesField(11, utf8.encode(brushJson)),
      varintField(12, BigInt(kind)),
    ];
    if (lineStyle !== LineStyle.Solid) {
      common.push(bytesField(17, utf8.encode(JSON.stringify({ lineStyle: { type: lineStyle } }))));
    }

    const noteMessage = concat([...common, bytesField(16, utf8.encode(POINTS_FILE_ID))]);
    const syncMessage = concat([...common, encodeEmbeddedPoints(pts)]);
    result.push({ uuid, noteMessage, syncMessage, points: pts });
  }

  return result;
}

export interface BenchmarkFixture {
  noteBytes: Uint8Array;
  syncChangeSets: { id: string; bytes: Uint8Array }[];
  syncFiles: Map<string, Uint8Array>;
  pageCount: number;
  objectCount: number;
  pointCount: number;
}

export function buildBenchmarkFixture(
  options: { pages?: number; objectsPerPage?: number; seed?: number } = {},
): BenchmarkFixture {
  const pageCount = options.pages ?? 12;
  const objectsPerPage = options.objectsPerPage ?? 150;
  const rand = seededRandom(options.seed ?? 0x57a9_b34c);

  const pageIds: string[] = [];
  const pageInfoMap: Record<string, { colorTheme: number; height: number; width: number }> = {};
  const noteEntries: Zippable = {
    [`${DOCUMENT_ID}/`]: new Uint8Array(),
    [`${DOCUMENT_ID}/template/json/${TEMPLATE_ID}.template_json`]: utf8.encode(TEMPLATE_JSON),
  };
  const syncFiles = new Map<string, Uint8Array>([
    [`template/${TEMPLATE_ID}.template_json`, utf8.encode(TEMPLATE_JSON)],
  ]);
  const syncChangeSets: { id: string; bytes: Uint8Array }[] = [];

  const docRecord = concat([
    bytesField(1, utf8.encode(DOCUMENT_RECORD_ID)),
    varintField(2, 1_700_000_000_000n),
    varintField(3, 1_700_000_001_000n),
    bytesField(9, utf8.encode(JSON.stringify({ colorTheme: 0 }))),
  ]);

  let totalObjects = 0;
  let totalPoints = 0;
  const virtualPageMessages: Uint8Array[] = [];

  for (let p = 0; p < pageCount; p++) {
    const pageId = uuidFor('aaaa0000', p, 1);
    pageIds.push(pageId);
    pageInfoMap[pageId] = { colorTheme: 0, height: PAGE_HEIGHT, width: PAGE_WIDTH };

    const built = buildPageObjects(p, objectsPerPage, rand);
    totalObjects += built.length;
    const segments: [string, RawPoint[]][] = [];
    for (const item of built) {
      if (item.points) {
        segments.push([item.uuid, item.points]);
        totalPoints += item.points.length;
      }
    }

    const shapePayload = joinRepeatedMessages(built.map((item) => item.noteMessage));
    noteEntries[`${DOCUMENT_ID}/shape/${pageId}#${LAYER_ID}#1.zip`] = [
      zipSync({ [`${pageId}#${LAYER_ID}`]: shapePayload }),
      { level: 0 },
    ];
    noteEntries[`${DOCUMENT_ID}/point/${pageId}/${pageId}#${POINTS_FILE_ID}#points`] =
      encodePointsFile(segments);

    const pageRecord = concat([
      bytesField(1, utf8.encode(pageId)),
      varintField(2, BigInt(1_700_000_000_000 + p * 1000)),
      varintField(3, BigInt(1_700_000_000_500 + p * 1000)),
      fixedFloat32Field(4, p + 1),
      bytesField(
        6,
        utf8.encode(JSON.stringify({ bottom: PAGE_HEIGHT, left: 0, right: PAGE_WIDTH, top: 0 })),
      ),
      bytesField(9, utf8.encode('geo_layout')),
      bytesField(11, utf8.encode(TEMPLATE_ID)),
    ]);
    virtualPageMessages.push(pageRecord);

    // One sync change set per page (with doc record in the first change set).
    const csId = uuidFor('01900000', p, p + 1);
    const syncShapePayload = joinRepeatedMessages(built.map((item) => item.syncMessage));
    const csEntries: Zippable = {
      [`${csId}/shape/${pageId}#${LAYER_ID}.zip`]: [
        zipSync({ [`${pageId}#${LAYER_ID}`]: syncShapePayload }),
        { level: 0 },
      ],
      [`${csId}/docData/page/${pageId}`]: joinRepeatedMessages([pageRecord]),
    };
    if (p === 0) {
      csEntries[`${csId}/docData/doc/${DOCUMENT_RECORD_ID}`] = docRecord;
    }
    syncChangeSets.push({ id: csId, bytes: zipSync(csEntries) });
  }

  noteEntries[`${DOCUMENT_ID}/virtual/page/pages`] = joinRepeatedMessages(virtualPageMessages);
  noteEntries[`${DOCUMENT_ID}/note/pb/note_info`] = joinRepeatedMessages([
    concat([
      bytesField(1, utf8.encode(DOCUMENT_ID)),
      varintField(2, 1_700_000_000_000n),
      varintField(3, 1_700_000_001_000n),
      bytesField(6, utf8.encode('Synthetic Benchmark')),
      bytesField(12, utf8.encode(JSON.stringify({ pageInfoMap }))),
      bytesField(20, utf8.encode(JSON.stringify({ pageNameList: pageIds }))),
    ]),
  ]);

  return {
    noteBytes: zipSync(noteEntries),
    syncChangeSets,
    syncFiles,
    pageCount,
    objectCount: totalObjects,
    pointCount: totalPoints,
  };
}
