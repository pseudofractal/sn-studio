/**
 * Reading a notebook from StarNote's Google Drive sync folder, as a viewer that follows it live.
 *
 * The tablet keeps `sync/v1/<accountId>/document/<notebookId>/` per notebook: plain files
 * (`template/`, `resource/`, a thumbnail) overwritten in place, and an append-only log of change
 * sets, `inc/<yyyy-mm>/<changeSetId>.zip`. A change set holds one folder, `<changeSetId>/`, with
 *
 * - `shape/<pageId>#<chunkId>.zip`: a zip holding one object list (as in a `.note`), with only the
 *   objects added or changed since the last upload. A page with more than 1,000 of them is split
 *   over several chunks. Objects filed under the notebook's own ID belong to no page.
 * - `docData/<kind>/<recordId>`: the document record (one bare message) or page, table of
 *   contents, resource and sort records (repeated field 1), as in a `.note`'s `virtual/` folder.
 *
 * Every object and record replaces the earlier one with the same ID (field 1); nothing is ever
 * removed, and erased objects come back flagged deleted. Applying change sets in ID order, and the
 * chunks of one in chunk ID order, gives exactly the objects of a `.note` backup made at the same
 * time. Field 3 (modified ms) of a repeated object never goes back, so a change set that arrives
 * late (the tablet was offline) still lands right: a record never replaces a newer one.
 *
 * The folder lacks what the tablet keeps in its library: the notebook's title, its folder, its page
 * list and each page's laid-out size and theme. Pages are ordered by their record's insert position
 * (field 4), which matches the tablet for most notebooks but goes stale for some pages moved by
 * hand; sizes and themes come from the page records.
 */
import { unzipSync } from 'fflate';
import { FormatMarkers } from './formatVersion';
import {
  assembleNote,
  type InkPoint,
  type Note,
  type PageInfo,
  type PageObject,
  parsePageObject,
  recordPageInfo,
} from './note';
import {
  FormatError,
  type Fields,
  float32Field,
  intField,
  parseMessage,
  textField,
} from './protobuf';
import { splitRepeatedMessages } from './protobufEdit';

const RECORD_KINDS = ['doc', 'page', 'toc', 'resource', 'sort'] as const;
export type SyncRecordKind = (typeof RECORD_KINDS)[number];

const ID_FIELD = 1;
const MODIFIED_FIELD = 3;
const PAGE_POSITION_FIELD = 4;
const CREATED_FIELD = 2;
/** 1 on a dark page, absent on a light one. */
const PAGE_DARK_FIELD = 14;
const DARK_THEME = 1;
const LIGHT_THEME = 0;
const EMBEDDED_POINTS_FIELD = 25;
const RESOURCE_PATH_FIELD = 8;
/** Big-endian f32 x, f32 y, u16 pressure, u8 tilt x, u8 tilt y, u32 ms: pressure comes first. */
const SYNC_POINT_RECORD_BYTES = 16;
const OBJECT_CHUNK_FOLDER = 'shape/';
const RECORD_FOLDER = 'docData/';
const TEMPLATE_FILE = /^template\/([0-9a-f-]+)\.template_json$/;
/** Template pictures sit beside the templates; templates name them below `note/templateRes/`. */
const TEMPLATE_PICTURE = /^template\/([^/]+\.(?:webp|svg|png|jpe?g))$/i;
export const TEMPLATE_PICTURE_FOLDER = 'note/templateRes/';

/** A notebook replayed from its change sets so far. Update it with `applyChangeSet`. */
export interface SyncNotebook {
  id: string;
  /** Object records by page ID, then object ID, in the order they first appeared. */
  objects: Map<string, Map<string, Fields>>;
  records: Map<SyncRecordKind, Map<string, Fields>>;
  appliedChangeSets: Set<string>;
  /** Decoded objects of pages unchanged since they were last decoded. */
  decodedPages: Map<string, PageObject[]>;
  /**
   * Each object decoded from the record it was decoded from. An object whose record did not change
   * keeps its identity, so the page view redraws only what changed.
   */
  decodedObjects: WeakMap<Fields, PageObject>;
  markers: FormatMarkers;
  /** The bytes each object and record was parsed from, for writing them out again. */
  encoded: WeakMap<Fields, Uint8Array>;
}

/** What one change set touched. */
export interface SyncChange {
  /** Pages (or the notebook's own ID) whose objects changed. */
  pages: Set<string>;
  /** Objects added or changed, so their cached geometry can be dropped. */
  objects: Set<string>;
  /** Record kinds that changed; a `doc` change alone usually means the tablet opened or scrolled. */
  records: Set<SyncRecordKind>;
}

export function emptySyncNotebook(id: string): SyncNotebook {
  return {
    id,
    objects: new Map(),
    records: new Map(RECORD_KINDS.map((kind) => [kind, new Map()])),
    appliedChangeSets: new Set(),
    decodedPages: new Map(),
    decodedObjects: new WeakMap(),
    markers: new FormatMarkers(),
    encoded: new WeakMap(),
  };
}

/** Parse a message and remember the bytes it came from (see `SyncNotebook.encoded`). */
function parseKept(notebook: SyncNotebook, bytes: Uint8Array): Fields {
  const fields = parseMessage(bytes);
  notebook.encoded.set(fields, bytes);
  return fields;
}

/** The bytes `fields` were parsed from. */
export function encodedRecord(notebook: SyncNotebook, fields: Fields): Uint8Array {
  const bytes = notebook.encoded.get(fields);
  if (!bytes) throw new FormatError(`record ${textField(fields, ID_FIELD)} has no stored bytes`);
  return bytes;
}

function recordId(fields: Fields, where: string): string {
  const id = textField(fields, ID_FIELD);
  if (!id) throw new FormatError(`${where}: record without an ID (field 1)`);
  return id;
}

/** Store `fields` unless the stored record with its ID is newer. Returns whether it was stored. */
function upsert(target: Map<string, Fields>, fields: Fields, where: string): boolean {
  const id = recordId(fields, where);
  const stored = target.get(id);
  const storedModified = stored && intField(stored, MODIFIED_FIELD);
  const incomingModified = intField(fields, MODIFIED_FIELD);
  const isOlder =
    storedModified !== undefined &&
    incomingModified !== undefined &&
    incomingModified < storedModified;
  if (isOlder) return false;
  target.set(id, fields);
  return true;
}

/**
 * Store an object record (see `upsert`). The app re-sends an object it moved or recoloured without
 * its points (field 25); they are in the object's own coordinates, so the points of the version it
 * replaces still apply and are kept, whichever version arrives first.
 */
function upsertObject(
  notebook: SyncNotebook,
  page: Map<string, Fields>,
  fields: Fields,
  where: string,
): boolean {
  const id = recordId(fields, where);
  const previous = page.get(id);
  const stored = upsert(page, fields, where);
  const kept = page.get(id)!;
  const other = stored ? previous : fields;
  const pointsToCarry = !kept.has(EMBEDDED_POINTS_FIELD) && other?.get(EMBEDDED_POINTS_FIELD);
  if (!pointsToCarry) return stored;
  const withPoints = new Map(kept).set(EMBEDDED_POINTS_FIELD, pointsToCarry);
  // The stored bytes lack the points, which are written apart from the record anyway.
  notebook.encoded.set(withPoints, encodedRecord(notebook, kept));
  page.set(id, withPoints);
  return true;
}

function singleMember(zip: Uint8Array, name: string): Uint8Array {
  const members = Object.entries(unzipSync(zip)).filter(([member]) => !member.endsWith('/'));
  if (members.length !== 1) throw new FormatError(`${name}: expected one object list`);
  return members[0][1];
}

function isRecordKind(kind: string): kind is SyncRecordKind {
  return (RECORD_KINDS as readonly string[]).includes(kind);
}

/**
 * Apply one change set (`inc/<yyyy-mm>/<changeSetId>.zip`). Applying the same one again changes
 * nothing. Throws FormatError when its layout is not the known one.
 */
export function applyChangeSet(
  notebook: SyncNotebook,
  changeSetId: string,
  data: Uint8Array,
): SyncChange {
  const change: SyncChange = { pages: new Set(), objects: new Set(), records: new Set() };
  if (notebook.appliedChangeSets.has(changeSetId)) return change;
  const prefix = `${changeSetId}/`;
  const members = Object.entries(unzipSync(data)).filter(([name]) => !name.endsWith('/'));
  const chunks: { pageId: string; chunkId: string; name: string; bytes: Uint8Array }[] = [];
  const recordFiles: { kind: SyncRecordKind; name: string; bytes: Uint8Array }[] = [];
  for (const [name, bytes] of members) {
    if (!name.startsWith(prefix)) throw new FormatError(`${name}: outside ${prefix}`);
    const path = name.slice(prefix.length);
    if (path.startsWith(OBJECT_CHUNK_FOLDER) && path.endsWith('.zip')) {
      const [pageId, chunkId] = path.slice(OBJECT_CHUNK_FOLDER.length, -'.zip'.length).split('#');
      if (!pageId || !chunkId) throw new FormatError(`${name}: not <page>#<chunk>.zip`);
      chunks.push({ pageId, chunkId, name, bytes });
    } else if (path.startsWith(RECORD_FOLDER)) {
      const kind = path.slice(RECORD_FOLDER.length).split('/')[0];
      if (!isRecordKind(kind)) throw new FormatError(`${name}: unknown record kind ${kind}`);
      recordFiles.push({ kind, name, bytes });
    } else {
      throw new FormatError(`${name}: unknown change set member`);
    }
  }

  chunks.sort((first, second) => (first.chunkId < second.chunkId ? -1 : 1));
  for (const chunk of chunks) {
    let page = notebook.objects.get(chunk.pageId);
    if (!page) notebook.objects.set(chunk.pageId, (page = new Map()));
    for (const message of splitRepeatedMessages(singleMember(chunk.bytes, chunk.name))) {
      const fields = parseKept(notebook, message);
      if (!upsertObject(notebook, page, fields, chunk.name)) continue;
      change.pages.add(chunk.pageId);
      change.objects.add(recordId(fields, chunk.name));
    }
  }
  for (const { kind, name, bytes } of recordFiles) {
    // The document record is one bare message; the other kinds repeat field 1.
    const messages = kind === 'doc' ? [bytes] : splitRepeatedMessages(bytes);
    for (const fields of messages.map((message) => parseKept(notebook, message))) {
      if (upsert(notebook.records.get(kind)!, fields, name)) change.records.add(kind);
    }
  }
  // Pictures find their file through the resource records, so a change there can touch any page.
  if (change.records.has('resource')) {
    notebook.decodedPages.clear();
    notebook.decodedObjects = new WeakMap();
  }
  for (const pageId of change.pages) notebook.decodedPages.delete(pageId);
  notebook.appliedChangeSets.add(changeSetId);
  return change;
}

/** A stroke's points as the sync folder embeds them in object field 25. */
export function embeddedPoints(fields: Fields): InkPoint[] | null {
  const data = fields.get(EMBEDDED_POINTS_FIELD)?.[0];
  if (data === undefined) return null;
  if (!(data instanceof Uint8Array) || data.length % SYNC_POINT_RECORD_BYTES !== 0) {
    throw new FormatError(`points of ${textField(fields, ID_FIELD)} are not whole records`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const points: InkPoint[] = [];
  for (let at = 0; at < data.length; at += SYNC_POINT_RECORD_BYTES) {
    points.push({
      x: view.getFloat32(at),
      y: view.getFloat32(at + 4),
      tiltX: view.getUint8(at + 10),
      tiltY: view.getUint8(at + 11),
      pressure: view.getUint16(at + 8),
      timeMs: view.getUint32(at + 12),
    });
  }
  return points;
}

/**
 * An object's resource names only its resource record (`uniqueId`); the record holds the file's
 * path below `resource/data/` (field 8), which a `.note` keeps in the object itself.
 */
function withResourcePath(object: PageObject, resources: Map<string, Fields>): void {
  const uniqueId = object.resource?.uniqueId;
  const record = uniqueId === undefined ? undefined : resources.get(uniqueId);
  const relativePath = record && textField(record, RESOURCE_PATH_FIELD);
  if (relativePath) object.resource = { ...object.resource, relativePath };
}

function decodedObjects(notebook: SyncNotebook, pageId: string): PageObject[] {
  const cached = notebook.decodedPages.get(pageId);
  if (cached) return cached;
  const resources = notebook.records.get('resource')!;
  const decoded = [...notebook.objects.get(pageId)!.values()].map((fields) => {
    const known = notebook.decodedObjects.get(fields);
    if (known) return known;
    const object = parsePageObject(fields, notebook.markers);
    object.points = embeddedPoints(fields);
    withResourcePath(object, resources);
    notebook.decodedObjects.set(fields, object);
    return object;
  });
  notebook.decodedPages.set(pageId, decoded);
  return decoded;
}

/** Pages by insert position (field 4), then creation time and ID, so equal positions stay put. */
export function pageOrder(pages: Map<string, Fields>): string[] {
  const keyed = [...pages].map(([id, fields]) => ({
    id,
    position: float32Field(fields, PAGE_POSITION_FIELD) ?? 0,
    created: intField(fields, CREATED_FIELD) ?? 0,
  }));
  keyed.sort(
    (first, second) =>
      first.position - second.position ||
      first.created - second.created ||
      (first.id < second.id ? -1 : 1),
  );
  return keyed.map((page) => page.id);
}

/**
 * Each page's size and theme from its record. The tablet keeps a page's theme in its library
 * (`note_info`), which the folder lacks; field 14 agrees with it on 725 of 737 pages the tablet had
 * laid out, and 10 of the other 12 are placeholder entries with a screen-sized page.
 */
export function pageInfoMap(pages: Map<string, Fields>): Record<string, PageInfo> {
  return Object.fromEntries(
    [...pages].map(([id, record]) => {
      const theme = intField(record, PAGE_DARK_FIELD) === 1 ? DARK_THEME : LIGHT_THEME;
      return [id, recordPageInfo(id, record, theme)];
    }),
  );
}

/** The notebook's one document record. It has an ID of its own, not the notebook's. */
export function documentRecordOf(notebook: SyncNotebook): Fields {
  const documentRecords = [...notebook.records.get('doc')!.values()];
  if (documentRecords.length !== 1) {
    throw new FormatError(`expected one document record, found ${documentRecords.length}`);
  }
  return documentRecords[0];
}

/**
 * Where a `.note` keeps a file of the notebook's folder: templates and their pictures move, other
 * files keep their path. Null for files a `.note` does not hold, such as Drive's "<id>(1)" copies
 * of templates.
 */
export function notePathOf(path: string): string | null {
  const template = TEMPLATE_FILE.exec(path);
  if (template) return `template/json/${template[1]}.template_json`;
  const picture = TEMPLATE_PICTURE.exec(path);
  if (picture) return TEMPLATE_PICTURE_FOLDER + picture[1];
  return path.startsWith('template/') ? null : path;
}

/**
 * The notebook as a `Note`. `files` are the document folder's plain files by path below it
 * (`template/…`, `resource/…`); templates are filed where a `.note` keeps them. The folder holds
 * no title, so the caller supplies one. Pages unchanged since the last call are not decoded again.
 */
export function readSyncNote(
  notebook: SyncNotebook,
  files: Map<string, Uint8Array>,
  title: string,
): Note {
  const documentRecord = documentRecordOf(notebook);
  const noteFiles = new Map<string, Uint8Array>();
  for (const [path, bytes] of files) {
    const notePath = notePathOf(path);
    if (notePath) noteFiles.set(notePath, bytes);
  }
  const objectsByPage = new Map(
    [...notebook.objects.keys()].map((pageId) => [pageId, decodedObjects(notebook, pageId)]),
  );
  const virtualPages = notebook.records.get('page')!;
  return assembleNote({
    root: notebook.id,
    uuid: notebook.id,
    title,
    createdMs: intField(documentRecord, CREATED_FIELD) ?? 0,
    modifiedMs: intField(documentRecord, MODIFIED_FIELD) ?? 0,
    pageOrder: pageOrder(virtualPages),
    pageInfoMap: pageInfoMap(virtualPages),
    objectsByPage,
    virtualPages,
    documentRecord,
    files: noteFiles,
    markers: notebook.markers,
  });
}
