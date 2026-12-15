/**
 * Decoder for `.note` notebook files.
 *
 * A `.note` file is a zip archive rooted at `<documentId>/`; newer app versions wrap it in an
 * export zip. The decoder builds a plain object model, Note -> Page -> PageObject, in page units:
 * the page is `width` x `height` (2100 x 2970 for A4, 0.1 mm per unit), x grows right and y grows
 * down. Every object stores local geometry plus an affine transform. This is a port of the
 * reference Python decoder; its FORMAT.md documents the evidence for each layout rule.
 */
import {
  FormatError,
  type Fields,
  float32Field,
  intField,
  jsonField,
  parseMessage,
  parseRepeatedMessages,
  requireField,
  textField,
  uint32Field,
} from './protobuf';
import { FormatMarkers, textBoxVersion, type FormatReport } from './formatVersion';
import { unpackNote, type UnpackedNote } from './noteArchive';

export { FormatError };

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Row-major [a b c; d e f; 0 0 1]: x' = a·x + b·y + c, y' = d·x + e·y + f. */
export interface Affine {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export type Point = readonly [number, number];

export interface InkPoint {
  x: number;
  y: number;
  tiltX: number;
  tiltY: number;
  pressure: number;
  /** Milliseconds since the stroke's first point. */
  timeMs: number;
}

/**
 * Field 12. Pen names come from the labelled calibration page of a sample note; the other kinds
 * from a sample page that labels one of each.
 */
export const ObjectKind = {
  Ballpoint: 2,
  Fountain: 5,
  Highlighter: 15,
  Text: 16,
  Image: 19,
  /** A voice recording: an audio file with no place on the page. */
  Recording: 23,
  Sticker: 35,
  Tape: 39,
  Shape: 40,
  Excerpt: 41,
  Tag: 45,
  Pencil: 46,
  Calligraphy: 47,
  SoftPaint: 49,
  /** The part of an object on a neighbouring page that reaches onto this page. */
  Overflow: 2000,
  Table: 406657105,
} as const;
export type ObjectKind = (typeof ObjectKind)[keyof typeof ObjectKind];

export const PEN_KINDS: ReadonlySet<number> = new Set([
  ObjectKind.Ballpoint,
  ObjectKind.Fountain,
  ObjectKind.Highlighter,
  ObjectKind.Pencil,
  ObjectKind.Calligraphy,
  ObjectKind.SoftPaint,
]);

/** `KEY_NEW_SUB_SHAPE_TYPE` of a tape, matched to the tapes of a labelled sample page. */
export const TapeShape = { Rectangle: 1, Straight: 7, Freeform: 36 } as const;

/** Field 17 `lineStyle.type`. Only the type is stored, not the dash lengths. */
export const LineStyle = { Solid: 0, Dashed: 1, Dotted: 2 } as const;
export type LineStyle = (typeof LineStyle)[keyof typeof LineStyle];

/** The pen-engine settings recorded with a stroke (field 11), as far as rendering uses them. */
export interface Brush {
  maxPressure?: number;
  displayScale?: number;
  dpi?: number;
  smoothLevel?: number;
  brushShape?: number;
  [key: string]: unknown;
}

/** A feature's dash pattern, in local units. Type 0 is solid, 1 dashed and 2 dotted. */
export interface ShapeLineStyle {
  type: number;
  dashLineIntervals?: number[];
  phase?: number;
}

export interface ShapeFeature {
  /** Format marker; see `formatVersion.ts`. */
  version?: number;
  /** A feature kept for the shape's frame but not drawn. */
  isHidden?: boolean;
  geometry: {
    type: string;
    coordinates: unknown;
    drawStartArrow?: boolean;
    drawEndArrow?: boolean;
  };
  properties?: {
    subType?: string;
    fillAttr?: { color: number; enableColor?: boolean };
    strokeAttr?: { color: number };
    lineStyle?: ShapeLineStyle;
    /** Wave lines: wavelength and amplitude in local units, and the phase along the line. */
    waveAttr?: { wavyLength: number; wavyPeak: number; wavyOffset?: number };
  };
}

export interface FeatureCollection {
  /** Format marker; see `formatVersion.ts`. */
  version?: number;
  features?: ShapeFeature[];
}

/** Field 9 of a text box: its layout and default style. Sizes are in local units. */
export interface TextStyle {
  /** 0 left, 1 right, 2 centre. */
  alignType?: number;
  /** The app's font file, e.g. `.../files/app/font/Roboto.ttf`; `.../Default font` is the system font. */
  fontFace?: string;
  isTextBold?: boolean;
  isTextItalic?: boolean;
  isTextUnderline?: boolean;
  isVertical?: boolean;
  textSize: number;
  /** Line spacing multiplier. */
  textSpacing?: number;
  /** The width text wraps at. */
  textWidth?: number;
  textHeight?: number;
}

export interface TextBox {
  style: TextStyle;
  /** Field 10: the text without formatting. */
  plainText: string;
  /** Field 22: the formatted text as HTML (bold, italic, underline, font, alignment). */
  html: string | null;
}

/** One cell of a table. Cells hidden by a merge carry `merged` and no span of their own. */
export interface TableCell {
  row: number;
  column: number;
  rowSpan: number;
  columnSpan: number;
  merged: boolean;
  /** ARGB, or null for a cell without fill. */
  fillArgb: number | null;
}

/** `KEY_TABLE_INFO`: sizes in local units. */
export interface Table {
  rowHeights: number[];
  columnWidths: number[];
  cells: TableCell[];
  strokeArgb: number;
  strokeWidth: number;
  /**
   * The app's "header row" and "header column", shaded darker. The sample has both on, so which of
   * `colTitleEnable` and `rowTitleEnable` is which is inferred from the names.
   */
  headerRow: boolean;
  headerColumn: boolean;
}

export interface TagLabel {
  text: string;
  argb: number;
}

export interface Tape {
  /** `TapeShape`. */
  shape: number;
  /** `KEY_TAPE_FILL_STYLE`; empty for plain tape. */
  fillStyle: string;
}

export interface Excerpt {
  argb: number;
  note: string;
  /** The excerpted areas in page units. */
  rects: Rect[];
}

/** A link from an object to a file under `resource/data/` (picture, sticker or recording). */
export interface Resource {
  /** The resource record's ID; a synced object names its file only through it. */
  uniqueId?: string;
  relativePath?: string;
  /** Recordings: the name shown in the app. */
  title?: string;
  /** Recordings: length in milliseconds. */
  audioDuration?: number;
}

/** Where an overflow piece comes from: an object on another page, moved by `matrix`. */
export interface OverflowSource {
  pageId: string;
  objectId: string;
  matrix: Affine;
}

export interface Template {
  /** Format marker; see `formatVersion.ts`. */
  version?: number;
  spacing: number;
  isEnableFill?: boolean;
  properties: {
    layoutType?: string;
    radius: number;
    fillAttr: { color: number; enableColor: boolean };
    strokeAttr: { color: number; colorTransformMode?: number };
    pageMargins: { pagePaddingRect: Rect };
    imageAttr?: { relativePath: string };
  };
}

/**
 * One record of a page's object list. Shapes and images also carry a point segment that
 * duplicates their geometry and is not drawn. `deleted` is field 15: the app keeps erased objects
 * in the list with this flag set. `roundCorner` false is the highlighter's "Sharp" tip. The
 * kind-specific fields are null for other kinds.
 */
export interface PageObject {
  uuid: string;
  kind: number;
  createdMs: number;
  modifiedMs: number;
  argb: number;
  /** Stroke width in local units; `pageWidth()` converts it to page units. 0 when not stored. */
  width: number;
  /** Page-space bounding box. */
  bounds: Rect;
  transform: Affine;
  deleted: boolean;
  drawAtBottom: boolean;
  roundCorner: boolean;
  lineStyle: number;
  brush: Brush | null;
  /** Field 16: the points file (`point/<page>/<page>#<id>#points`) holding the segment. */
  pointsFileId: string | null;
  featureCollection: FeatureCollection | null;
  resource: Resource | null;
  shapeFillArgb: number | null;
  points: InkPoint[] | null;
  text: TextBox | null;
  table: Table | null;
  tags: TagLabel[] | null;
  tape: Tape | null;
  excerpt: Excerpt | null;
  /** Recordings: the app's transcript, when it made one. */
  transcript: string | null;
  /** Overflow pieces: the object they show. Set by `readNote`, which also copies its content. */
  overflow: OverflowSource | null;
}

/** A page that shows a page of a PDF the notebook holds (StarNote's PDF import). */
export interface PdfPageRef {
  /** Archive member relative to the document root, e.g. `resource/content/<name>.pdf`. */
  path: string;
  /** Zero-based page of that PDF. */
  pageIndex: number;
}

export interface Page {
  uuid: string;
  number: number;
  width: number;
  height: number;
  /** 1 is the dark theme. */
  colorTheme: number;
  template: Template | null;
  /** The PDF page under the ink, or null for a page of plain paper. */
  pdf: PdfPageRef | null;
  objects: PageObject[];
}

export interface Note {
  uuid: string;
  title: string;
  createdMs: number;
  modifiedMs: number;
  pages: Page[];
  /** Objects filed under the notebook rather than a page (voice recordings). */
  notebookObjects: PageObject[];
  /** Archive members relative to the document root, e.g. `resource/data/<name>.jpg`. */
  files: Map<string, Uint8Array>;
  /** The format markers the file carries, compared with the known app version. */
  format: FormatReport;
}

export const IDENTITY: Affine = { a: 1, b: 0, c: 0, d: 0, e: 1, f: 0 };

export function applyAffine(transform: Affine, x: number, y: number): [number, number] {
  return [
    transform.a * x + transform.b * y + transform.c,
    transform.d * x + transform.e * y + transform.f,
  ];
}

/**
 * Maps a local stroke width to page units: the mean of the scale factors along the local x and y
 * axes. Measured on an app export, a rectangle stretched 1.94 x 2.89 draws its outline
 * width x (1.94 + 2.89) / 2 wide; the geometric mean would be visibly thinner.
 */
export function strokeScale(transform: Affine): number {
  return (Math.hypot(transform.a, transform.d) + Math.hypot(transform.b, transform.e)) / 2;
}

export function pageWidth(object: PageObject): number {
  return object.width * strokeScale(object.transform);
}

export function pagePoints(object: PageObject): Point[] {
  if (!object.points) return [];
  return object.points.map((point) => applyAffine(object.transform, point.x, point.y));
}

/** Layers of the page, bottom first: bottom-flagged objects, everything else, then tape. */
function paintLayer(object: PageObject): number {
  if (object.drawAtBottom) return 0;
  // The app keeps tape above all other content so it hides what it covers, even ink written
  // after the tape was placed (seen on the sample page).
  return object.kind === ObjectKind.Tape ? 2 : 1;
}

/** Objects in paint order: by layer (see `paintLayer`), then by creation time. */
export function paintOrder(page: Page, includeDeleted: boolean): PageObject[] {
  const chosen = page.objects.filter((object) => includeDeleted || !object.deleted);
  return chosen.sort(
    (first, second) => paintLayer(first) - paintLayer(second) || first.createdMs - second.createdMs,
  );
}

// ---------------------------------------------------------------------------
// Points files: point/<pageId>/<pageId>#<pointsDocId>#points
// ---------------------------------------------------------------------------

export const POINTS_HEADER_BYTES = 76; // u32 version, 36-byte page id, 36-byte points-doc id
export const POINTS_INDEX_ENTRY_BYTES = 44; // 36-byte object UUID, u32 offset, u32 length
export const UUID_BYTES = 36;
export const POINT_RECORD_BYTES = 16; // big-endian f32 x, f32 y, u8 tilt x, u8 tilt y, u16 pressure, u32 ms
export const SEGMENT_PREFIX_BYTES = 4;
export const SUPPORTED_POINTS_VERSION = 1;

const ascii = new TextDecoder('ascii');

/** {object UUID: local-space points}, located through the file's trailing segment index. */
export function readPointsFile(data: Uint8Array, name: string): Map<string, InkPoint[]> {
  if (data.length < POINTS_HEADER_BYTES + 4) throw new FormatError(`${name}: too short`);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const version = view.getUint32(0);
  if (version !== SUPPORTED_POINTS_VERSION) {
    throw new FormatError(
      `${name}: points-file version ${version} is newer than SN Studio knows (${SUPPORTED_POINTS_VERSION})`,
    );
  }
  const indexEnd = data.length - 4;
  const indexStart = view.getUint32(indexEnd);
  const indexFits =
    indexStart >= POINTS_HEADER_BYTES &&
    indexStart <= indexEnd &&
    (indexEnd - indexStart) % POINTS_INDEX_ENTRY_BYTES === 0;
  if (!indexFits) throw new FormatError(`${name}: index start ${indexStart} does not fit`);

  const segments = new Map<string, InkPoint[]>();
  let nextExpectedOffset = POINTS_HEADER_BYTES;
  for (let entry = indexStart; entry < indexEnd; entry += POINTS_INDEX_ENTRY_BYTES) {
    const uuid = ascii.decode(data.subarray(entry, entry + UUID_BYTES));
    const offset = view.getUint32(entry + UUID_BYTES);
    const length = view.getUint32(entry + UUID_BYTES + 4);
    const payload = length - SEGMENT_PREFIX_BYTES;
    const contiguous =
      offset === nextExpectedOffset &&
      offset + length <= indexStart &&
      payload % POINT_RECORD_BYTES === 0;
    if (!contiguous) {
      throw new FormatError(`${name}: segment ${uuid} breaks the contiguous layout`);
    }
    if (view.getUint32(offset) !== 0) throw new FormatError(`${name}: segment ${uuid} prefix`);
    if (segments.has(uuid)) throw new FormatError(`${name}: segment ${uuid} appears twice`);
    const points: InkPoint[] = [];
    for (let record = 0; record < payload / POINT_RECORD_BYTES; record++) {
      const at = offset + SEGMENT_PREFIX_BYTES + record * POINT_RECORD_BYTES;
      points.push({
        x: view.getFloat32(at),
        y: view.getFloat32(at + 4),
        tiltX: view.getUint8(at + 8),
        tiltY: view.getUint8(at + 9),
        pressure: view.getUint16(at + 10),
        timeMs: view.getUint32(at + 12),
      });
    }
    segments.set(uuid, points);
    nextExpectedOffset = offset + length;
  }
  if (nextExpectedOffset !== indexStart) {
    throw new FormatError(`${name}: unindexed bytes before the index`);
  }
  return segments;
}

// ---------------------------------------------------------------------------
// Page objects: shape/<pageId>#<layerDocId>#<timestamp>.zip
// ---------------------------------------------------------------------------

function parseAffine(data: { values: number[] } | undefined): Affine {
  if (data === undefined) return { ...IDENTITY };
  const values = data.values;
  const isAffine = values.length === 9 && values[6] === 0 && values[7] === 0 && values[8] === 1;
  if (!isAffine) throw new FormatError(`transform is not affine: ${values.join(', ')}`);
  const [a, b, c, d, e, f] = values;
  return { a, b, c, d, e, f };
}

function parseRect(data: Rect): Rect {
  return { left: data.left, top: data.top, right: data.right, bottom: data.bottom };
}

/** Field 24: `{"a": {...}, "repo": {...}}`; both maps hold the same keys and `repo` is read. */
type ObjectAttributes = Record<string, unknown>;

function attributeJson<T>(attributes: ObjectAttributes, key: string, uuid: string): T | null {
  const value = attributes[key];
  if (value === undefined) return null;
  if (typeof value !== 'string') throw new FormatError(`${key} of ${uuid} is not JSON text`);
  return JSON.parse(value) as T;
}

interface TableJson {
  cells: {
    startRow: number;
    startCol: number;
    rowSpan?: number;
    colSpan?: number;
    isMerged?: boolean;
    fillColor?: number;
    fillColorEnable?: boolean;
  }[][];
  rowHeights: number[];
  colWidths: number[];
  tableAttr: {
    strokeColor: number;
    strokeWidth: number;
    colTitleEnable?: boolean;
    rowTitleEnable?: boolean;
  };
}

function parseTable(json: TableJson, uuid: string): Table {
  const { rowHeights, colWidths, tableAttr } = json;
  const fits = Array.isArray(rowHeights) && Array.isArray(colWidths) && Array.isArray(json.cells);
  if (!fits || rowHeights.length === 0 || colWidths.length === 0) {
    throw new FormatError(`table ${uuid} has no rows or columns`);
  }
  const cells = json.cells.flat().map((cell) => {
    const inside =
      cell.startRow >= 0 &&
      cell.startRow < rowHeights.length &&
      cell.startCol >= 0 &&
      cell.startCol < colWidths.length;
    if (!inside) throw new FormatError(`table ${uuid} has a cell outside its grid`);
    return {
      row: cell.startRow,
      column: cell.startCol,
      rowSpan: Math.max(1, Math.min(cell.rowSpan ?? 1, rowHeights.length - cell.startRow)),
      columnSpan: Math.max(1, Math.min(cell.colSpan ?? 1, colWidths.length - cell.startCol)),
      merged: cell.isMerged ?? false,
      fillArgb: cell.fillColorEnable && cell.fillColor !== undefined ? cell.fillColor >>> 0 : null,
    };
  });
  return {
    rowHeights,
    columnWidths: colWidths,
    cells,
    strokeArgb: tableAttr.strokeColor >>> 0,
    strokeWidth: tableAttr.strokeWidth,
    headerRow: tableAttr.colTitleEnable ?? false,
    headerColumn: tableAttr.rowTitleEnable ?? false,
  };
}

interface TagListJson {
  tagList?: { content?: string; style?: { color?: number } }[];
}

function parseTags(json: TagListJson): TagLabel[] {
  return (json.tagList ?? []).map((tag) => ({
    text: tag.content ?? '',
    argb: (tag.style?.color ?? 0) >>> 0,
  }));
}

interface ExcerptJson {
  color?: number;
  note?: string;
  rectList?: Rect[];
}

interface TranscriptJson {
  aiInfoBean?: { sourceList?: { content?: string }[] };
}

function parseTranscript(json: TranscriptJson | undefined): string | null {
  const parts = json?.aiInfoBean?.sourceList?.map((source) => source.content ?? '') ?? [];
  const text = parts.join(' ').trim();
  return text || null;
}

interface ReferenceJson {
  shapeReferenceBean?: {
    isValid?: boolean;
    matrixValues?: number[];
    pageId?: string;
    shapeId?: string;
  };
}

function parseOverflowSource(json: ReferenceJson | undefined): OverflowSource | null {
  const reference = json?.shapeReferenceBean;
  if (!reference?.isValid || !reference.pageId || !reference.shapeId) return null;
  return {
    pageId: reference.pageId,
    objectId: reference.shapeId,
    matrix: parseAffine({ values: reference.matrixValues ?? [] }),
  };
}

/** Field 5 is the stroke width; kinds that draw no stroke (text, tags, recordings) omit it. */
function strokeWidth(fields: Fields, kind: number, uuid: string): number {
  const width = float32Field(fields, 5);
  const needsWidth = PEN_KINDS.has(kind) || kind === ObjectKind.Shape || kind === ObjectKind.Tape;
  if (width === undefined && needsWidth) throw new FormatError(`missing width of ${uuid}`);
  return width ?? 0;
}

/** Record the format markers an object carries. */
function recordObjectMarkers(
  object: PageObject,
  attributes: ObjectAttributes,
  markers: FormatMarkers,
) {
  markers.record('objectKind', object.kind);
  if (attributes.KEY_SHAPE_VERSION !== undefined) {
    markers.record('shapeAttributes', String(attributes.KEY_SHAPE_VERSION));
  }
  const collection = object.featureCollection;
  if (collection?.version !== undefined) markers.record('shapeData', collection.version);
  for (const feature of collection?.features ?? []) {
    if (feature.version !== undefined) markers.record('shapeFeature', feature.version);
  }
  const textVersion = object.text?.html ? textBoxVersion(object.text.html) : null;
  if (textVersion) markers.record('textBox', textVersion);
}

/** Decode one object record; `markers` collects its format markers when given. */
export function parsePageObject(fields: Fields, markers?: FormatMarkers): PageObject {
  const attributes = jsonField<{ repo?: ObjectAttributes }>(fields, 24)?.repo ?? {};
  const extra = jsonField<{ featureCollection?: string } & TranscriptJson>(fields, 20);
  const lineStyle = jsonField<{ lineStyle?: { type?: number } }>(fields, 17)?.lineStyle ?? {};
  const uuid = requireField(textField(fields, 1), 'object uuid (field 1)');
  const kind = requireField(intField(fields, 12), `kind of ${uuid}`);
  const tableJson = attributeJson<TableJson>(attributes, 'KEY_TABLE_INFO', uuid);
  const excerptJson = attributeJson<ExcerptJson>(attributes, 'KEY_EXCERPT_INFO', uuid);
  const textStyle = kind === ObjectKind.Text ? jsonField<TextStyle>(fields, 9) : undefined;
  const object: PageObject = {
    uuid,
    kind,
    createdMs: requireField(intField(fields, 2), `creation time of ${uuid}`),
    modifiedMs: requireField(intField(fields, 3), `modification time of ${uuid}`),
    argb: requireField(uint32Field(fields, 4), `colour of ${uuid}`),
    width: strokeWidth(fields, kind, uuid),
    bounds: parseRect(requireField(jsonField<Rect>(fields, 7), `bounds of ${uuid}`)),
    transform: parseAffine(jsonField<{ values: number[] }>(fields, 8)),
    deleted: intField(fields, 15) === 1,
    drawAtBottom: Boolean(attributes.KEY_BOTTOM ?? false),
    roundCorner: Boolean(attributes.KEY_ROUND_CORNER ?? true),
    lineStyle: lineStyle.type ?? LineStyle.Solid,
    brush: jsonField<Brush>(fields, 11) ?? null,
    pointsFileId: textField(fields, 16) ?? null,
    featureCollection: extra?.featureCollection
      ? (JSON.parse(extra.featureCollection) as FeatureCollection)
      : null,
    resource: jsonField<Resource>(fields, 14) ?? null,
    shapeFillArgb: uint32Field(fields, 23) ?? null,
    points: null,
    text: textStyle
      ? {
          style: textStyle,
          plainText: textField(fields, 10) ?? '',
          html: textField(fields, 22) ?? null,
        }
      : null,
    table: kind === ObjectKind.Table && tableJson ? parseTable(tableJson, uuid) : null,
    tags: kind === ObjectKind.Tag ? parseTags(jsonField<TagListJson>(fields, 10) ?? {}) : null,
    tape:
      kind === ObjectKind.Tape
        ? {
            shape: Number(attributes.KEY_NEW_SUB_SHAPE_TYPE ?? -1),
            fillStyle: String(attributes.KEY_TAPE_FILL_STYLE ?? ''),
          }
        : null,
    excerpt:
      kind === ObjectKind.Excerpt && excerptJson
        ? {
            argb: (excerptJson.color ?? 0) >>> 0,
            note: excerptJson.note ?? '',
            rects: (excerptJson.rectList ?? []).map(parseRect),
          }
        : null,
    transcript: kind === ObjectKind.Recording ? parseTranscript(extra) : null,
    overflow:
      kind === ObjectKind.Overflow
        ? parseOverflowSource(jsonField<ReferenceJson>(fields, 26))
        : null,
  };
  if (markers) recordObjectMarkers(object, attributes, markers);
  return object;
}

// ---------------------------------------------------------------------------
// Archive and document model
// ---------------------------------------------------------------------------

function membersUnder(files: Map<string, Uint8Array>, prefix: string): string[] {
  return [...files.keys()].filter((name) => name.startsWith(prefix)).sort();
}

/** When a shape list was written, from `shape/<pageId>#<listId>#<ms>.zip`. */
function shapeListMs(member: string): number {
  return Number(
    member
      .split('#')
      .pop()!
      .replace(/\.zip$/i, ''),
  );
}

/**
 * Every page's objects, in list order. Erasing a stroke can write a newer copy of it, marked
 * deleted, into a newer list while the older list keeps the live copy; only the newest copy of
 * each object (latest modification, then latest list) is kept, where it stands in its list.
 */
function readPageObjects(
  objectLists: Map<string, Uint8Array>,
  markers: FormatMarkers,
): Map<string, PageObject[]> {
  const lists = [...objectLists.keys()].sort().map((member) => ({
    pageId: member.split('/').pop()!.split('#')[0],
    listMs: shapeListMs(member),
    objects: parseRepeatedMessages(objectLists.get(member)!).map((fields) =>
      parsePageObject(fields, markers),
    ),
  }));
  const newest = new Map<string, { object: PageObject; listMs: number }>();
  for (const { listMs, objects } of lists) {
    for (const object of objects) {
      const known = newest.get(object.uuid);
      const isNewer =
        !known ||
        object.modifiedMs > known.object.modifiedMs ||
        (object.modifiedMs === known.object.modifiedMs && listMs >= known.listMs);
      if (isNewer) newest.set(object.uuid, { object, listMs });
    }
  }
  const objectsByPage = new Map<string, PageObject[]>();
  for (const { pageId, objects } of lists) {
    let list = objectsByPage.get(pageId);
    if (!list) objectsByPage.set(pageId, (list = []));
    for (const object of objects) {
      if (newest.get(object.uuid)!.object === object) list.push(object);
    }
  }
  return objectsByPage;
}

function samePoints(first: InkPoint[], second: InkPoint[]): boolean {
  return (
    first.length === second.length &&
    first.every((point, index) => {
      const other = second[index];
      return (
        point.x === other.x &&
        point.y === other.y &&
        point.tiltX === other.tiltX &&
        point.tiltY === other.tiltY &&
        point.pressure === other.pressure &&
        point.timeMs === other.timeMs
      );
    })
  );
}

/** Segment copies of each object, by points file (`<pageId>#<pointsFileId>`). */
type SegmentCopies = Map<string, Map<string, InkPoint[]>>;

function readSegments(files: Map<string, Uint8Array>, markers: FormatMarkers): SegmentCopies {
  const copies: SegmentCopies = new Map();
  for (const member of membersUnder(files, 'point/')) {
    const data = files.get(member)!;
    if (data.length >= 4) {
      markers.record('pointsFile', new DataView(data.buffer, data.byteOffset, 4).getUint32(0));
    }
    const fileKey = member.split('/').pop()!.split('#').slice(0, 2).join('#');
    for (const [uuid, points] of readPointsFile(data, member)) {
      let byFile = copies.get(uuid);
      if (!byFile) copies.set(uuid, (byFile = new Map()));
      byFile.set(fileKey, points);
    }
  }
  return copies;
}

/**
 * An object's points. The app can leave copies of a segment in several points files, and they
 * can differ (a text box moved after it was written keeps an old copy). A live object names its
 * own file in field 16, so that copy is used; otherwise the copies must agree. An erased stroke
 * that names no file and has differing copies (seen after erasing part of a stroke) takes the
 * longest, the stroke as first written; erased strokes are drawn only when asked for.
 */
function objectSegment(
  object: PageObject,
  pageId: string,
  copies: SegmentCopies,
): InkPoint[] | null {
  const byFile = copies.get(object.uuid);
  if (!byFile) return null;
  const own = object.pointsFileId ? byFile.get(`${pageId}#${object.pointsFileId}`) : undefined;
  if (own) return own;
  const [first, ...others] = byFile.values();
  if (!others.some((points) => !samePoints(first, points))) return first;
  if (!object.deleted) throw new FormatError(`object ${object.uuid} has conflicting segments`);
  return [first, ...others].reduce((longest, points) =>
    points.length > longest.length ? points : longest,
  );
}

/** `outer` after `inner`: the affine that applies `inner` first. */
export function composeAffine(outer: Affine, inner: Affine): Affine {
  return {
    a: outer.a * inner.a + outer.b * inner.d,
    b: outer.a * inner.b + outer.b * inner.e,
    c: outer.a * inner.c + outer.b * inner.f + outer.c,
    d: outer.d * inner.a + outer.e * inner.d,
    e: outer.d * inner.b + outer.e * inner.e,
    f: outer.d * inner.c + outer.e * inner.f + outer.f,
  };
}

/** `rect` moved by `matrix`, which may translate and scale but not rotate or shear. */
export function moveRect(rect: Rect, matrix: Affine): Rect {
  const [left, top] = applyAffine(matrix, rect.left, rect.top);
  const [right, bottom] = applyAffine(matrix, rect.right, rect.bottom);
  return {
    left: Math.min(left, right),
    top: Math.min(top, bottom),
    right: Math.max(left, right),
    bottom: Math.max(top, bottom),
  };
}

/**
 * An overflow record shows part of an object whose page is a neighbour (a tape drawn across the
 * page break, for example). It becomes a copy of that object moved onto this page, keeping its own
 * identity, times, bounds and deleted flag; it is also hidden when the object itself is erased.
 */
function overflowPiece(record: PageObject, source: PageObject): PageObject {
  const matrix = record.overflow!.matrix;
  return {
    ...source,
    uuid: record.uuid,
    createdMs: record.createdMs,
    modifiedMs: record.modifiedMs,
    bounds: record.bounds,
    transform: composeAffine(matrix, source.transform),
    deleted: record.deleted || source.deleted,
    pointsFileId: record.pointsFileId,
    excerpt: source.excerpt && {
      ...source.excerpt,
      rects: source.excerpt.rects.map((rect) => moveRect(rect, matrix)),
    },
    overflow: record.overflow,
  };
}

/** Replace each overflow record whose source object exists with a drawable copy of it. */
function resolveOverflow(objectsByPage: Map<string, PageObject[]>): void {
  const objectsById = new Map(
    [...objectsByPage.values()].flat().map((object) => [object.uuid, object] as const),
  );
  for (const [pageId, objects] of objectsByPage) {
    const resolved = objects.map((object) => {
      const source = object.overflow && objectsById.get(object.overflow.objectId);
      const isValidSource = source && source.kind !== ObjectKind.Overflow;
      return isValidSource ? overflowPiece(object, source) : object;
    });
    objectsByPage.set(pageId, resolved);
  }
}

export interface PageInfo {
  width: number;
  height: number;
  colorTheme: number;
}

/** Rect coordinates within this of a whole unit are taken as that unit when rounding up. */
const RECT_ROUNDING_TOLERANCE = 1e-3;

/** A rect side as `pageInfoMap` stores it: rounded up to whole units (2198.166 becomes 2199). */
function wholeUnits(length: number): number {
  return Math.ceil(length - RECT_ROUNDING_TOLERANCE);
}

/**
 * A page's size and theme from its virtual page record, in `pageInfoMap`'s units. Field 6 is the
 * page rect in page units. Field 8 equals it on plain pages, but on a page imported from a PDF it
 * is the PDF page's size in points, so it is only a fallback for records without field 6.
 */
export function recordPageInfo(pageId: string, record: Fields, colorTheme: number): PageInfo {
  const rect = requireField(
    jsonField<Rect>(record, 6) ?? jsonField<Rect>(record, 8),
    `page rect of ${pageId}`,
  );
  return {
    width: wholeUnits(rect.right - rect.left),
    height: wholeUnits(rect.bottom - rect.top),
    colorTheme,
  };
}

/**
 * `pageInfoMap` is the primary source of a page's size and theme. A page the app has created but
 * not yet opened can be absent from it; its size then comes from the virtual page record (see
 * `recordPageInfo`) and its theme from the document default.
 */
function pageGeometry(
  pageId: string,
  pageInfoMap: Record<string, PageInfo>,
  virtualPages: Map<string, Fields>,
  documentSettings: { colorTheme?: number },
): PageInfo {
  const pageInfo = pageInfoMap[pageId];
  if (pageInfo) return pageInfo;
  const record = virtualPages.get(pageId);
  if (!record || documentSettings.colorTheme === undefined) {
    throw new FormatError(`page ${pageId} has no size or theme`);
  }
  return recordPageInfo(pageId, record, documentSettings.colorTheme);
}

function readVirtualPages(files: Map<string, Uint8Array>): Map<string, Fields> {
  const records = new Map<string, Fields>();
  for (const member of membersUnder(files, 'virtual/page/pb/')) {
    for (const fields of parseRepeatedMessages(files.get(member)!)) {
      records.set(requireField(textField(fields, 1), `${member} page id`), fields);
    }
  }
  return records;
}

/** The virtual page record's content type (field 9) for a page imported from a PDF. */
const PDF_PAGE_CONTENT = 'import_pdf';

/**
 * The PDF page a virtual page record shows. Field 10 names the PDF from the archive root
 * (`document/<notebook id>/resource/content/<name>.pdf`) and field 11 holds the page's position in
 * it as JSON (`pageIndex`, zero-based).
 */
function pdfPageOf(record: Fields | undefined, root: string): PdfPageRef | null {
  if (!record || textField(record, 9) !== PDF_PAGE_CONTENT) return null;
  const pageId = textField(record, 1) ?? 'a PDF page';
  const storedPath = requireField(textField(record, 10), `PDF path of ${pageId}`);
  const reference = requireField(
    jsonField<{ pageIndex?: number }>(record, 11),
    `PDF page reference of ${pageId}`,
  );
  const pageIndex = reference.pageIndex;
  if (typeof pageIndex !== 'number' || !Number.isInteger(pageIndex) || pageIndex < 0) {
    throw new FormatError(`PDF page reference of ${pageId} has no page index`);
  }
  const rootPrefix = `document/${root}/`;
  const path = storedPath.startsWith(rootPrefix) ? storedPath.slice(rootPrefix.length) : storedPath;
  return { path, pageIndex };
}

function readJson<T>(bytes: Uint8Array): T {
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

/** Decode a `.note` file. Throws FormatError when the layout differs from the known format. */
export function readNote(data: Uint8Array): Note {
  return readUnpackedNote(unpackNote(data));
}

/**
 * The name of the library folder a backup's notebook sits in, from the second `note_info` record
 * (the folder's own record); null for a notebook at the top of the library.
 */
export function libraryFolderTitle(files: Map<string, Uint8Array>): string | null {
  const noteInfoBytes = files.get('note/pb/note_info');
  return noteInfoBytes ? libraryFolderOf(noteInfoBytes) : null;
}

/** The library folder named by a notebook's `note/pb/note_info`; see `libraryFolderTitle`. */
export function libraryFolderOf(noteInfoBytes: Uint8Array): string | null {
  const folderRecord = parseRepeatedMessages(noteInfoBytes)[1];
  const title = folderRecord ? textField(folderRecord, 6)?.trim() : undefined;
  return title || null;
}

/**
 * Archive folders consumed completely during decoding and never read while rendering or exporting
 * (saving edits re-reads the original `.note` archive). Dropping them frees raw stroke points and
 * protobuf records as soon as the note opens.
 */
const DECODE_ONLY_PREFIXES = ['shape/', 'point/', 'virtual/', 'note/pb/', 'extra/', 'document/'];

function retainedNoteFiles(files: Map<string, Uint8Array>): Map<string, Uint8Array> {
  const kept = new Map<string, Uint8Array>();
  for (const [path, bytes] of files) {
    if (DECODE_ONLY_PREFIXES.some((prefix) => path.startsWith(prefix))) continue;
    kept.set(path, bytes);
  }
  return kept;
}

/** Decode a `.note` file that `unpackNote` has unzipped; see `readNote`. */
export function readUnpackedNote({ root, files, objectLists, wrapper }: UnpackedNote): Note {
  const markers = new FormatMarkers();
  markers.record('wrapper', wrapper);
  const noteInfoBytes = files.get('note/pb/note_info');
  if (!noteInfoBytes) throw new FormatError('missing note/pb/note_info');
  const info = parseRepeatedMessages(noteInfoBytes)[0];
  recordNotebookMarkers(info, files, markers);
  const canvas = requireField(
    jsonField<{ pageInfoMap: Record<string, PageInfo> }>(info, 12),
    'canvas settings (note_info field 12)',
  );
  const pageOrder = requireField(
    jsonField<{ pageNameList: string[] }>(info, 20),
    'page list (note_info field 20)',
  ).pageNameList;

  const objectsByPage = readPageObjects(objectLists, markers);
  const segments = readSegments(files, markers);
  const uuidSet = new Set([...objectsByPage.values()].flat().map((object) => object.uuid));
  const orphanCount = [...segments.keys()].filter((uuid) => !uuidSet.has(uuid)).length;
  if (orphanCount) throw new FormatError(`${orphanCount} point segments belong to no object`);
  for (const [pageId, objects] of objectsByPage) {
    for (const object of objects) object.points = objectSegment(object, pageId, segments);
  }
  const documentSettingsBytes = files.get(`virtual/doc/pb/${root}`);
  return assembleNote({
    root,
    uuid: requireField(textField(info, 1), 'note uuid'),
    title: textField(info, 6) ?? 'Untitled',
    createdMs: intField(info, 2) ?? 0,
    modifiedMs: intField(info, 3) ?? 0,
    pageOrder,
    pageInfoMap: canvas.pageInfoMap,
    objectsByPage,
    virtualPages: readVirtualPages(files),
    documentRecord: documentSettingsBytes ? parseMessage(documentSettingsBytes) : null,
    files: retainedNoteFiles(files),
    markers,
  });
}

/** What `assembleNote` needs: read from a `.note` archive, or replayed from a sync folder. */
export interface NoteParts {
  /** The notebook's ID; its own objects (voice recordings) are filed under it. */
  root: string;
  uuid: string;
  title: string;
  createdMs: number;
  modifiedMs: number;
  /** Page IDs in reading order. */
  pageOrder: string[];
  /** Page sizes and themes from `note_info`; a page missing here falls back to its page record. */
  pageInfoMap: Record<string, PageInfo>;
  /** Each page's objects with their points attached, by page ID. */
  objectsByPage: Map<string, PageObject[]>;
  /** Virtual page records by page ID. */
  virtualPages: Map<string, Fields>;
  /** The document record (`virtual/doc/pb/<root>`), when there is one. */
  documentRecord: Fields | null;
  /** Members relative to the root; templates at `template/json/<pageId>.template_json`. */
  files: Map<string, Uint8Array>;
  markers: FormatMarkers;
}

/** Build the document model from its parts. Throws FormatError when they do not fit together. */
export function assembleNote(parts: NoteParts): Note {
  const { root, pageOrder, objectsByPage, virtualPages, documentRecord, files, markers } = parts;
  resolveOverflow(objectsByPage);
  // Voice recordings belong to the notebook, not a page: their list is filed under its ID.
  const notebookObjects = objectsByPage.get(root) ?? [];
  objectsByPage.delete(root);
  const unknownPages = [...objectsByPage.keys()].filter((id) => !pageOrder.includes(id));
  if (unknownPages.length) {
    throw new FormatError(`objects reference pages missing from the page list`);
  }

  const documentSettings = documentRecord
    ? (jsonField<{ colorTheme?: number }>(documentRecord, 9) ?? {})
    : {};
  const layoutVersion = documentRecord
    ? jsonField<{ version?: number }>(documentRecord, 10)?.version
    : undefined;
  if (layoutVersion !== undefined) markers.record('documentLayout', layoutVersion);
  const pages = pageOrder.map((pageId, index): Page => {
    const geometry = pageGeometry(pageId, parts.pageInfoMap, virtualPages, documentSettings);
    const templateBytes = files.get(`template/json/${pageId}.template_json`);
    const template = templateBytes?.length ? readJson<Template>(templateBytes) : null;
    if (template?.version !== undefined) markers.record('template', template.version);
    return {
      uuid: pageId,
      number: index + 1,
      width: geometry.width,
      height: geometry.height,
      colorTheme: geometry.colorTheme,
      template,
      pdf: pdfPageOf(virtualPages.get(pageId), root),
      objects: objectsByPage.get(pageId) ?? [],
    };
  });
  return {
    uuid: parts.uuid,
    title: parts.title,
    createdMs: parts.createdMs,
    modifiedMs: parts.modifiedMs,
    pages,
    notebookObjects,
    files,
    format: markers.report(Object.values(ObjectKind)),
  };
}

/** Markers in the notebook record (`note_info`) and the `extra` record. */
function recordNotebookMarkers(
  info: Fields,
  files: Map<string, Uint8Array>,
  markers: FormatMarkers,
): void {
  const notebookMarker = intField(info, 16);
  if (notebookMarker !== undefined) markers.record('notebookRecord', notebookMarker);
  const extraBytes = files.get('extra/pb/extra');
  const extraMarker = extraBytes ? intField(parseMessage(extraBytes), 1) : undefined;
  if (extraMarker !== undefined) markers.record('extraRecord', extraMarker);
}
