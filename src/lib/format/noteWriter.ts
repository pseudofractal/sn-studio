/**
 * Write a `.note` file back with edits applied, so a notebook changed here can be opened in the
 * note app again.
 *
 * The writer edits the original archive in place: only the shape lists and templates that hold an
 * edited object or page are rewritten, and inside them only the edited fields change. Removing an
 * object sets its deleted flag (field 15), the same flag the app's eraser sets, so its points stay
 * in the file as they do after an erase in the app.
 *
 * Colours are written where the object stores them: field 4 for every object, the feature JSON of
 * shapes, and the table JSON (`KEY_TABLE_INFO`, kept twice in field 24) of tables.
 *
 * Strokes written in SN Studio are added as new records at the end of the page's newest shape
 * list (a page without one gets a new list), with their points in a new points file of their own.
 */
import { zipSync } from 'fflate';
import {
  ObjectKind,
  readNote,
  SUPPORTED_POINTS_VERSION,
  type Affine,
  type PageObject,
  type Rect,
  type Template,
} from './note';
import type { FormatMarkerId } from './formatVersion';
import { encodePointsFile, encodeStrokeRecord, WRITTEN_SHAPE_VERSION } from './strokeWriter';
import { FormatError, parseMessage, textField, uint32Field, type Fields } from './protobuf';
import {
  bytesField,
  int32Field,
  joinRepeatedMessages,
  replaceFields,
  splitRepeatedMessages,
  varintField,
} from './protobufEdit';
import { replaceJsonValues, type JsonReplacement } from './jsonEdit';
import { listZip, patchZip, type ZipAddition } from './zipPatch';

export interface ObjectEdit {
  /** Mark the object deleted, as the app's eraser does. */
  delete?: boolean;
  /**
   * Replace the main colour: field 4, which is the ink of strokes and text, the outline of shapes
   * and tables and the colour of tape. A shape's feature outlines and a table's border colour that
   * equal `from` change with it. ARGB.
   */
  ink?: { from: number; to: number };
  /** Replace shape and table cell fill colours, old ARGB to new ARGB. */
  fills?: ReadonlyMap<number, number>;
  /** Move or resize: the new transform (field 8) and page-space bounds (field 7). */
  place?: { transform: Affine; bounds: Rect };
}

export interface PageEdit {
  /** The page colour, written to the template's fill. ARGB. */
  pageArgb?: number;
  /**
   * The dot colour, written as a fixed colour. The app otherwise derives the dots from the page
   * theme (`colorTransformMode` 1); mode 0 draws the stored colour as it is, as shapes use it.
   */
  gridArgb?: number;
}

/** A stroke written in SN Studio, to be added to a page. */
export interface AddedStroke {
  pageId: string;
  /** A pen stroke in page units (identity transform) with its final colour. */
  object: PageObject;
}

export interface NoteEditPlan {
  /** By object UUID. */
  objects: ReadonlyMap<string, ObjectEdit>;
  /** By page UUID. */
  pages: ReadonlyMap<string, PageEdit>;
  added?: readonly AddedStroke[];
}

const FIELD = {
  uuid: 1,
  modifiedMs: 3,
  argb: 4,
  bounds: 7,
  transform: 8,
  deleted: 15,
  kind: 12,
  extra: 20,
  shapeFillArgb: 23,
  attributes: 24,
} as const;
/** The two maps of field 24; the app keeps the same keys in both. */
const ATTRIBUTE_MAPS = ['a', 'repo'] as const;
const TABLE_INFO_KEY = 'KEY_TABLE_INFO';
const DELETED = 1n;
/** Grid colour drawn as stored, not adapted to the page theme. */
const FIXED_COLOR_TRANSFORM = 0;
const EXPORT_WRAPPER_INFO = 'extraInfo';

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

/** Colours are stored as signed int32 in JSON, as Java writes them. */
function signed(argb: number): number {
  return argb | 0;
}

/** Whether the page colour of this template can be written. */
export function canWritePageColor(template: Template): boolean {
  return template.properties?.fillAttr !== undefined;
}

/** Whether the dot colour of this template can be written. */
export function canWriteGridColor(template: Template): boolean {
  const stroke = template.properties?.strokeAttr;
  return stroke !== undefined && stroke.colorTransformMode !== undefined;
}

interface FeatureJson {
  properties?: {
    fillAttr?: { color: number; enableColor?: boolean };
    strokeAttr?: { color: number };
  };
}

/** Field 20 holds JSON whose `featureCollection` is itself JSON text. */
function editFeatureColours(extraText: string, edit: ObjectEdit): string {
  const extra = JSON.parse(extraText) as { featureCollection?: unknown };
  if (typeof extra.featureCollection !== 'string') return extraText;
  const collectionText = extra.featureCollection;
  const features = (JSON.parse(collectionText) as { features?: FeatureJson[] }).features ?? [];
  const replacements: JsonReplacement[] = [];
  features.forEach((feature, index) => {
    const properties = feature.properties;
    const stroke = properties?.strokeAttr;
    if (edit.ink && stroke && stroke.color >>> 0 === edit.ink.from) {
      const path = ['features', index, 'properties', 'strokeAttr', 'color'];
      replacements.push({ path, value: signed(edit.ink.to) });
    }
    const fill = properties?.fillAttr;
    const newFill = fill?.enableColor ? edit.fills?.get(fill.color >>> 0) : undefined;
    if (newFill !== undefined) {
      const path = ['features', index, 'properties', 'fillAttr', 'color'];
      replacements.push({ path, value: signed(newFill) });
    }
  });
  if (replacements.length === 0) return extraText;
  const editedCollection = replaceJsonValues(collectionText, replacements);
  return replaceJsonValues(extraText, [{ path: ['featureCollection'], value: editedCollection }]);
}

interface TableJson {
  cells?: { fillColor?: number; fillColorEnable?: boolean }[][];
  tableAttr?: { strokeColor?: number; fillColor?: number; fillColorEnable?: boolean };
}

/** The border and enabled fill colours of one `KEY_TABLE_INFO` document. */
function editTableInfo(infoText: string, edit: ObjectEdit): string {
  const table = JSON.parse(infoText) as TableJson;
  const replacements: JsonReplacement[] = [];
  const replaceFill = (
    owner: { fillColor?: number; fillColorEnable?: boolean } | undefined,
    path: (string | number)[],
  ) => {
    if (!owner?.fillColorEnable || owner.fillColor === undefined) return;
    const newFill = edit.fills?.get(owner.fillColor >>> 0);
    if (newFill !== undefined) replacements.push({ path, value: signed(newFill) });
  };
  (table.cells ?? []).forEach((row, rowIndex) =>
    row.forEach((cell, columnIndex) =>
      replaceFill(cell, ['cells', rowIndex, columnIndex, 'fillColor']),
    ),
  );
  replaceFill(table.tableAttr, ['tableAttr', 'fillColor']);
  const stroke = table.tableAttr?.strokeColor;
  if (edit.ink && stroke !== undefined && stroke >>> 0 === edit.ink.from) {
    replacements.push({ path: ['tableAttr', 'strokeColor'], value: signed(edit.ink.to) });
  }
  return replacements.length ? replaceJsonValues(infoText, replacements) : infoText;
}

/** Field 24 with the table JSON edited in each map that holds it. */
function editTableColours(attributesText: string, edit: ObjectEdit): string {
  const attributes = JSON.parse(attributesText) as Record<string, Record<string, unknown>>;
  const replacements: JsonReplacement[] = [];
  for (const map of ATTRIBUTE_MAPS) {
    const infoText = attributes[map]?.[TABLE_INFO_KEY];
    if (typeof infoText !== 'string') continue;
    const edited = editTableInfo(infoText, edit);
    if (edited !== infoText) replacements.push({ path: [map, TABLE_INFO_KEY], value: edited });
  }
  return replacements.length ? replaceJsonValues(attributesText, replacements) : attributesText;
}

const RECT_SIDES = ['left', 'top', 'right', 'bottom'] as const;

/** The transform's values as field 8 lists them: a 3×3 matrix, row by row. */
function affineValues({ a, b, c, d, e, f }: Affine): number[] {
  return [a, b, c, d, e, f, 0, 0, 1];
}

/** Fields 7 and 8 with the new bounds and transform, edited in place where they are stored. */
function placeFields(
  fields: Fields,
  place: NonNullable<ObjectEdit['place']>,
): [number, Uint8Array][] {
  const boundsText = textField(fields, FIELD.bounds);
  if (boundsText === undefined) throw new FormatError('object has no bounds to move');
  const bounds = replaceJsonValues(
    boundsText,
    RECT_SIDES.map((side) => ({ path: [side], value: place.bounds[side] })),
  );
  const values = affineValues(place.transform);
  const transformText = textField(fields, FIELD.transform);
  const transform =
    transformText === undefined
      ? JSON.stringify({ isEmpty: false, values })
      : replaceJsonValues(
          transformText,
          values.map((value, index) => ({ path: ['values', index], value })),
        );
  return [
    [FIELD.bounds, bytesField(FIELD.bounds, utf8Encoder.encode(bounds))],
    [FIELD.transform, bytesField(FIELD.transform, utf8Encoder.encode(transform))],
  ];
}

function editObject(message: Uint8Array, edit: ObjectEdit, nowMs: number): Uint8Array {
  const fields = parseMessage(message);
  // The app's eraser updates the modification time, so every edit here does too.
  const replacements = new Map<number, Uint8Array>([
    [FIELD.modifiedMs, varintField(FIELD.modifiedMs, BigInt(nowMs))],
  ]);
  if (edit.delete) replacements.set(FIELD.deleted, varintField(FIELD.deleted, DELETED));
  if (edit.ink) replacements.set(FIELD.argb, int32Field(FIELD.argb, edit.ink.to));
  if (edit.place)
    for (const [number, bytes] of placeFields(fields, edit.place)) replacements.set(number, bytes);
  const storedFill = uint32Field(fields, FIELD.shapeFillArgb);
  const newStoredFill = storedFill === undefined ? undefined : edit.fills?.get(storedFill);
  if (newStoredFill !== undefined) {
    replacements.set(FIELD.shapeFillArgb, int32Field(FIELD.shapeFillArgb, newStoredFill));
  }
  const extraText = textField(fields, FIELD.extra);
  if (extraText !== undefined && (edit.ink || edit.fills)) {
    const edited = editFeatureColours(extraText, edit);
    if (edited !== extraText) {
      replacements.set(FIELD.extra, bytesField(FIELD.extra, utf8Encoder.encode(edited)));
    }
  }
  const isTable = uint32Field(fields, FIELD.kind) === ObjectKind.Table;
  const attributesText = isTable ? textField(fields, FIELD.attributes) : undefined;
  if (attributesText !== undefined && (edit.ink || edit.fills)) {
    const edited = editTableColours(attributesText, edit);
    if (edited !== attributesText) {
      replacements.set(FIELD.attributes, bytesField(FIELD.attributes, utf8Encoder.encode(edited)));
    }
  }
  return replaceFields(message, replacements);
}

/**
 * The edited shape-list zip with `appended` records added at the end, or null when nothing in it
 * changes.
 */
function editShapeList(
  shapeZip: Uint8Array,
  name: string,
  objects: ReadonlyMap<string, ObjectEdit>,
  appended: readonly Uint8Array[],
  nowMs: number,
  applied: Set<string>,
): Uint8Array | null {
  const files = listZip(shapeZip).filter((file) => !file.name.endsWith('/'));
  if (files.length !== 1) throw new FormatError(`${name}: expected one object list`);
  let changed = appended.length > 0;
  const messages = splitRepeatedMessages(files[0].read()).map((message) => {
    const uuid = textField(parseMessage(message), FIELD.uuid);
    const edit = uuid === undefined ? undefined : objects.get(uuid);
    if (uuid === undefined || edit === undefined) return message;
    applied.add(uuid);
    changed = true;
    return editObject(message, edit, nowMs);
  });
  if (!changed) return null;
  const payload = joinRepeatedMessages([...messages, ...appended]);
  return patchZip(shapeZip, new Map([[files[0].name, payload]]));
}

/** Shape lists are `shape/<pageId>#<layerId>#<timestamp>.zip`. */
const SHAPE_LIST_PATH = /(?:^|\/)shape\/([^/#]+)#([^/#]+)#(\d+)\.zip$/;

interface ShapeListName {
  pageId: string;
  layerId: string;
  timestamp: number;
}

function shapeListName(name: string): ShapeListName | null {
  const match = SHAPE_LIST_PATH.exec(name);
  return match ? { pageId: match[1], layerId: match[2], timestamp: Number(match[3]) } : null;
}

/** Group added strokes by page, in the order they were written. */
function strokesByPage(added: readonly AddedStroke[]): Map<string, PageObject[]> {
  const byPage = new Map<string, PageObject[]>();
  for (const { pageId, object } of added) {
    byPage.set(pageId, [...(byPage.get(pageId) ?? []), object]);
  }
  return byPage;
}

/** Directory entries `folders` that the archive lacks, when it records directories at all. */
function missingFolders(
  names: ReadonlySet<string>,
  folders: string[],
  modified: Date,
): ZipAddition[] {
  const recordsFolders = [...names].some((name) => name.endsWith('/'));
  if (!recordsFolders) return [];
  return folders
    .filter((folder) => !names.has(folder))
    .map((folder) => ({ name: folder, contents: new Uint8Array(0), modified }));
}

function editTemplate(text: string, edit: PageEdit, name: string): string {
  const template = JSON.parse(text) as Template;
  const replacements: JsonReplacement[] = [];
  if (edit.pageArgb !== undefined) {
    if (!canWritePageColor(template)) throw new FormatError(`${name}: no page colour to replace`);
    replacements.push({ path: ['properties', 'fillAttr', 'color'], value: signed(edit.pageArgb) });
    // Older templates decide with a top-level `isEnableFill`, newer ones with `enableColor`.
    if (template.properties.fillAttr.enableColor === false) {
      replacements.push({ path: ['properties', 'fillAttr', 'enableColor'], value: true });
    }
    if (template.isEnableFill === false) {
      replacements.push({ path: ['isEnableFill'], value: true });
    }
  }
  if (edit.gridArgb !== undefined) {
    if (!canWriteGridColor(template)) throw new FormatError(`${name}: no dot colour to replace`);
    replacements.push({
      path: ['properties', 'strokeAttr', 'color'],
      value: signed(edit.gridArgb),
    });
    replacements.push({
      path: ['properties', 'strokeAttr', 'colorTransformMode'],
      value: FIXED_COLOR_TRANSFORM,
    });
  }
  return replacements.length ? replaceJsonValues(text, replacements) : text;
}

/** Template files are `template/json/<pageId>.template_json`, with a copy under `document/`. */
const TEMPLATE_PATH = /(?:^|\/)template\/json\/([^/]+)\.template_json$/;
const UNDO_HISTORY_PREFIX = 'stash/';

/** Apply the plan to an unwrapped note archive (rooted at `<documentId>/`). */
function editNoteArchive(
  archive: Uint8Array,
  plan: NoteEditPlan,
  nowMs: number,
  newId: () => string,
): Uint8Array {
  const replacements = new Map<string, Uint8Array>();
  const additions: ZipAddition[] = [];
  const applied = new Set<string>();
  const listing = listZip(archive);
  const names = new Set(listing.map((file) => file.name));
  const root = listing[0]?.name.split('/')[0] ?? '';
  const modified = new Date(nowMs);

  // Each page's new strokes go to its newest shape list, in a points file of their own.
  const strokes = strokesByPage(plan.added ?? []);
  const appendTo = new Map<string, Uint8Array[]>();
  // Names are tracked as entries are added, so a folder two pages need is added once.
  const add = (...entries: ZipAddition[]) => {
    additions.push(...entries);
    for (const entry of entries) names.add(entry.name);
  };
  for (const [pageId, pageStrokes] of strokes) {
    const pointsFileId = newId();
    const pointsFolder = `${root}/point/${pageId}/`;
    add(...missingFolders(names, [`${root}/point/`, pointsFolder], modified));
    add({
      name: `${pointsFolder}${pageId}#${pointsFileId}#points`,
      contents: encodePointsFile(pageId, pointsFileId, pageStrokes),
      modified,
    });
    // Only the live lists under `shape/`; `stash/shape/` holds the app's undo history.
    const newest = listing
      .filter((file) => file.name.startsWith(`${root}/shape/`))
      .map((file) => ({ file, parsed: shapeListName(file.name) }))
      .filter(({ parsed }) => parsed?.pageId === pageId)
      .sort((first, second) => second.parsed!.timestamp - first.parsed!.timestamp)[0];
    const layerId = newest?.parsed?.layerId ?? newId();
    const records = pageStrokes.map((stroke) => encodeStrokeRecord(stroke, pointsFileId, layerId));
    if (newest) {
      appendTo.set(newest.file.name, records);
      continue;
    }
    const listName = `${pageId}#${layerId}#${nowMs}`;
    add(...missingFolders(names, [`${root}/shape/`], modified));
    add({
      name: `${root}/shape/${listName}.zip`,
      contents: zipSync({ [listName]: joinRepeatedMessages(records) }),
      modified,
    });
  }

  for (const file of listing) {
    if (file.name.endsWith('/')) continue;
    const relative = file.name.slice(file.name.indexOf('/') + 1);
    if (relative.startsWith(UNDO_HISTORY_PREFIX)) continue;
    const appended = appendTo.get(file.name) ?? [];
    if (relative.startsWith('shape/') && (plan.objects.size || appended.length)) {
      const edited = editShapeList(file.read(), file.name, plan.objects, appended, nowMs, applied);
      if (edited) replacements.set(file.name, edited);
      continue;
    }
    const pageId = TEMPLATE_PATH.exec(relative)?.[1];
    const pageEdit = pageId === undefined ? undefined : plan.pages.get(pageId);
    if (pageEdit) {
      const text = utf8Decoder.decode(file.read());
      replacements.set(file.name, utf8Encoder.encode(editTemplate(text, pageEdit, file.name)));
    }
  }
  const missing = [...plan.objects.keys()].filter((uuid) => !applied.has(uuid));
  if (missing.length) {
    throw new FormatError(`${missing.length} edited objects were not found in the note`);
  }
  const hasChanges = replacements.size > 0 || additions.length > 0;
  return hasChanges ? patchZip(archive, replacements, additions) : archive;
}

/**
 * The note file `source` with `plan` applied. Newer exports wrap the note in an outer zip; the
 * wrapper and its other entries are kept. `nowMs` becomes the modification time of every edited
 * object. `newId` names new points files and shape lists.
 */
export function writeEditedNote(
  source: Uint8Array,
  plan: NoteEditPlan,
  nowMs: number,
  newId: () => string = () => crypto.randomUUID(),
): Uint8Array {
  const hasEdits = plan.objects.size > 0 || plan.pages.size > 0 || (plan.added?.length ?? 0) > 0;
  if (!hasEdits) return source;
  const outer = listZip(source);
  if (!outer.some((file) => file.name === EXPORT_WRAPPER_INFO)) {
    return editNoteArchive(source, plan, nowMs, newId);
  }
  const innerNotes = outer.filter(
    (file) => !file.name.includes('/') && file.name.endsWith('.note'),
  );
  if (innerNotes.length !== 1) {
    throw new FormatError(`export wrapper should hold one .note, found ${innerNotes.length}`);
  }
  const inner = innerNotes[0];
  const editedInner = editNoteArchive(inner.read(), plan, nowMs, newId);
  return patchZip(source, new Map([[inner.name, editedInner]]));
}

/** Marker values the records the writer adds carry, which a file may not have had before. */
function introducedMarkers(added: readonly AddedStroke[]): Map<string, string[]> {
  if (added.length === 0) return new Map();
  return new Map([
    ['objectKind', added.map(({ object }) => String(object.kind))],
    ['shapeAttributes', [String(WRITTEN_SHAPE_VERSION)]],
    ['pointsFile', [String(SUPPORTED_POINTS_VERSION)]],
  ]);
}

/**
 * What differs between a stroke read back and the one written, with its numbers rounded as the
 * file stores them, or null when nothing does.
 */
function strokeDifference(read: PageObject, written: PageObject): string | null {
  const points = read.points ?? [];
  const writtenPoints = written.points ?? [];
  if (points.length !== writtenPoints.length) {
    return `${points.length} points instead of ${writtenPoints.length}`;
  }
  const differentPoint = points.findIndex((point, index) => {
    const expected = writtenPoints[index];
    return (
      point.x !== Math.fround(expected.x) ||
      point.y !== Math.fround(expected.y) ||
      point.pressure !== expected.pressure ||
      point.timeMs !== expected.timeMs ||
      point.tiltX !== expected.tiltX ||
      point.tiltY !== expected.tiltY
    );
  });
  if (differentPoint >= 0) return `point ${differentPoint}`;
  const fields: [string, unknown, unknown][] = [
    ['kind', read.kind, written.kind],
    ['colour', read.argb, written.argb],
    ['width', read.width, Math.fround(written.width)],
    ['creation time', read.createdMs, written.createdMs],
    ['layering', read.drawAtBottom, written.drawAtBottom],
    ['deletion', read.deleted, false],
  ];
  const different = fields.find(([, value, expected]) => value !== expected);
  return different
    ? `${different[0]} ${String(different[1])} instead of ${String(different[2])}`
    : null;
}

/**
 * Read the written file back and confirm the edits are there and nothing else was lost. Throws
 * when the file does not decode or differs from what the plan asked for. `original` is the note
 * as read from the source file, without strokes written here. Markers in `unchecked` are left out
 * of the comparison: those of the container, which a note replayed from the sync folder lacks.
 */
export function verifyEditedNote(
  original: ReturnType<typeof readNote>,
  written: Uint8Array,
  plan: NoteEditPlan,
  unchecked: ReadonlySet<FormatMarkerId> = new Set(),
): void {
  const reread = readNote(written);
  const fail = (message: string): never => {
    throw new FormatError(`the written note failed its check: ${message}`);
  };
  if (reread.uuid !== original.uuid) fail('the note ID changed');
  const added = plan.added ?? [];
  const introduced = introducedMarkers(added);
  const markerValues = (note: ReturnType<typeof readNote>, extra: Map<string, string[]>) =>
    note.format.markers
      .filter((marker) => !unchecked.has(marker.id))
      .map((marker) => {
        const values = new Set([...marker.values, ...(extra.get(marker.id) ?? [])]);
        return `${marker.id}=${[...values].sort().join(',')}`;
      });
  const expectedMarkers = markerValues(original, introduced);
  const changedMarkers = markerValues(reread, new Map()).filter(
    (value, index) => value !== expectedMarkers[index],
  );
  if (changedMarkers.length) fail(`format markers changed: ${changedMarkers.join('; ')}`);
  const unknownUnchecked = reread.format.changed.filter((marker) => unchecked.has(marker.id));
  if (unknownUnchecked.length) {
    fail(`unknown ${unknownUnchecked.map((marker) => marker.label.toLowerCase()).join(', ')}`);
  }
  if (reread.pages.length !== original.pages.length) fail('the page count changed');
  const byUuid = (note: ReturnType<typeof readNote>) =>
    new Map(note.pages.flatMap((page) => page.objects).map((object) => [object.uuid, object]));
  const objects = byUuid(reread);
  const originals = byUuid(original);
  const originalCount = original.pages.reduce((sum, page) => sum + page.objects.length, 0);
  if (objects.size !== originalCount + added.length) fail('the object count changed');
  for (const { pageId, object } of added) {
    const page = reread.pages.find((candidate) => candidate.uuid === pageId);
    const read = page?.objects.find((candidate) => candidate.uuid === object.uuid);
    if (!read) fail(`new stroke ${object.uuid} is missing from its page`);
    const difference = strokeDifference(read!, object);
    if (difference) fail(`new stroke ${object.uuid} reads back differently: ${difference}`);
  }
  for (const [uuid, edit] of plan.objects) {
    const object = objects.get(uuid) ?? fail(`object ${uuid} is missing`);
    if (edit.delete && !object.deleted) fail(`object ${uuid} is not marked deleted`);
    if (edit.ink && object.argb !== edit.ink.to) fail(`object ${uuid} has the wrong colour`);
    if (edit.place) {
      const isPlaced =
        affineValues(object.transform).every(
          (value, index) => value === affineValues(edit.place!.transform)[index],
        ) && RECT_SIDES.every((side) => object.bounds[side] === edit.place!.bounds[side]);
      if (!isPlaced) fail(`object ${uuid} is not where it was moved`);
    }
    const table = object.table;
    const originalTable = originals.get(uuid)?.table;
    if (!table || !originalTable) continue;
    const strokeArgb =
      edit.ink?.from === originalTable.strokeArgb ? edit.ink.to : originalTable.strokeArgb;
    if (table.strokeArgb !== strokeArgb) fail(`table ${uuid} has the wrong border colour`);
    const fillsMatch = originalTable.cells.every((cell, index) => {
      const expected =
        cell.fillArgb === null ? null : (edit.fills?.get(cell.fillArgb) ?? cell.fillArgb);
      return table.cells[index]?.fillArgb === expected;
    });
    if (!fillsMatch) fail(`table ${uuid} has the wrong cell colours`);
  }
}
