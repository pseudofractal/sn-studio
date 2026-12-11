/**
 * Writing a notebook replayed from the StarNote sync folder (see `syncFolder.ts`) as a `.note`
 * file, laid out as the app's own backups are. The edit writer (`noteWriter.ts`) then saves edits
 * into it exactly as it does for a backup.
 *
 * The folder lacks the notebook's library record (`note/pb/note_info`: title, page list, page
 * sizes) and its `extra` record. They are taken from the newest backup of the same notebook when
 * there is one, with the page list and sizes brought up to date; otherwise a minimal record is
 * written, which SN Studio reads but which the app has never been seen to import.
 *
 * Objects keep their bytes as the folder holds them, except that their points move from field 25
 * into a points file and fields 16 and 18 name that file and the object's list, as in a backup.
 */
import { zipSync, type Zippable } from 'fflate';
import type { FormatMarkerId } from './formatVersion';
import type { PageInfo } from './note';
import { FormatError, parseRepeatedMessages, type Fields } from './protobuf';
import {
  bytesField,
  joinRepeatedMessages,
  removeFields,
  replaceFields,
  splitRepeatedMessages,
  varintField,
} from './protobufEdit';
import { encodePointsFile } from './strokeWriter';
import {
  documentRecordOf,
  embeddedPoints,
  encodedRecord,
  notePathOf,
  pageInfoMap,
  pageOrder,
  type SyncNotebook,
} from './syncFolder';

/** Records the app keeps in its library, not in the sync folder. */
export interface LibraryRecords {
  /** `note/pb/note_info`: the notebook's record, then its folder's. */
  noteInfo: Uint8Array;
  /** `extra/pb/extra`, when the backup has one. */
  extra: Uint8Array | null;
}

export interface SyncNoteOptions {
  title: string;
  /** From the newest backup of this notebook, or null when there is none. */
  library: LibraryRecords | null;
  nowMs: number;
  /** Names the new shape lists, points files and record files. */
  newId?: () => string;
}

const NOTE_INFO = {
  id: 1,
  created: 2,
  modified: 3,
  title: 6,
  canvas: 12,
  marker: 16,
  pageList: 20,
} as const;
/** `note_info` field 16 and `extra` field 1 in every backup seen; see `formatVersion.ts`. */
const NOTEBOOK_RECORD_MARKER = 5n;
const EXTRA_MARKER_FIELD = 1;
const EXTRA_RECORD_MARKER = 1n;
const EXTRA_NOTEBOOK_ID_FIELD = 4;
const DOCUMENT = { created: 2, modified: 3 } as const;
/** Current page, zoom and scroll: the sync folder has them, backups do not. */
const DOCUMENT_VIEW_FIELDS: ReadonlySet<number> = new Set([4, 5, 6, 7]);
const OBJECT = { uuid: 1, resource: 14, pointsFile: 16, list: 18, embeddedPoints: 25 } as const;
/** A resource record's file path below `resource/data/`. */
const RESOURCE_PATH_FIELD = 8;
/** Files that are compressed already are stored, so saving does not compress them again. */
const STORED_EXTENSION = /\.(?:pdf|png|jpe?g|webp|mp3|m4a|zip)$/i;

/**
 * Markers of the `.note` container, which a notebook replayed from the sync folder does not have:
 * a written file is checked against the replay without them (see `verifyEditedNote`).
 */
export const CONTAINER_MARKERS: ReadonlySet<FormatMarkerId> = new Set([
  'wrapper',
  'pointsFile',
  'notebookRecord',
  'extraRecord',
]);

const utf8 = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

function text(value: string): Uint8Array {
  return utf8.encode(value);
}

function jsonText(fields: Fields, number: number): Record<string, unknown> {
  const value = fields.get(number)?.[0];
  if (!(value instanceof Uint8Array)) return {};
  return JSON.parse(utf8Decoder.decode(value)) as Record<string, unknown>;
}

/**
 * The page list: the backup's order for the pages it has, and each later page after the page its
 * insert position (field 4) puts it after.
 */
function pageList(backupOrder: readonly string[], recordOrder: readonly string[]): string[] {
  const present = new Set(recordOrder);
  const order = backupOrder.filter((id) => present.has(id));
  const listed = new Set(order);
  recordOrder.forEach((id, index) => {
    if (listed.has(id)) return;
    const previous = recordOrder.slice(0, index).findLast((other) => listed.has(other));
    order.splice(previous === undefined ? 0 : order.indexOf(previous) + 1, 0, id);
    listed.add(id);
  });
  return order;
}

interface Layout {
  order: string[];
  /** `pageInfoMap` entries: the backup's as it wrote them, or sizes from the page records. */
  infoMap: Record<string, unknown>;
}

function layout(notebook: SyncNotebook, backupInfo: Fields | null): Layout {
  const pages = notebook.records.get('page')!;
  const fromRecords: Record<string, PageInfo> = pageInfoMap(pages);
  const canvas = backupInfo ? jsonText(backupInfo, NOTE_INFO.canvas) : {};
  const backupMap = (canvas.pageInfoMap ?? {}) as Record<string, Record<string, unknown>>;
  const backupOrder = backupInfo
    ? ((jsonText(backupInfo, NOTE_INFO.pageList).pageNameList ?? []) as string[])
    : [];
  const order = pageList(backupOrder, pageOrder(pages));
  // A new page copies the layer settings the backup gives its other pages.
  const sample = Object.values(backupMap)[0] ?? {};
  const infoMap = Object.fromEntries(
    order.map((id) => [id, backupMap[id] ?? { ...sample, ...fromRecords[id] }]),
  );
  return { order, infoMap };
}

function noteInfoRecord(
  notebook: SyncNotebook,
  backupInfo: Fields | null,
  backupBytes: Uint8Array | null,
  title: string,
  { order, infoMap }: Layout,
): Uint8Array {
  const documentRecord = documentRecordOf(notebook);
  const created = documentRecord.get(DOCUMENT.created)?.[0];
  const modified = documentRecord.get(DOCUMENT.modified)?.[0];
  const canvas = { ...(backupInfo ? jsonText(backupInfo, NOTE_INFO.canvas) : {}) };
  canvas.pageInfoMap = infoMap;
  const pages = { ...(backupInfo ? jsonText(backupInfo, NOTE_INFO.pageList) : {}) };
  pages.pageNameList = order;
  const replacements = new Map<number, Uint8Array>([
    [NOTE_INFO.title, bytesField(NOTE_INFO.title, text(title))],
    [NOTE_INFO.canvas, bytesField(NOTE_INFO.canvas, text(JSON.stringify(canvas)))],
    [NOTE_INFO.pageList, bytesField(NOTE_INFO.pageList, text(JSON.stringify(pages)))],
  ]);
  if (typeof modified === 'bigint') {
    replacements.set(NOTE_INFO.modified, varintField(NOTE_INFO.modified, modified));
  }
  if (backupBytes) {
    const [own, ...others] = splitRepeatedMessages(backupBytes);
    return joinRepeatedMessages([replaceFields(own, replacements), ...others]);
  }
  const minimal = [
    bytesField(NOTE_INFO.id, text(notebook.id)),
    ...(typeof created === 'bigint' ? [varintField(NOTE_INFO.created, created)] : []),
    ...[NOTE_INFO.modified, NOTE_INFO.title, NOTE_INFO.canvas]
      .map((number) => replacements.get(number))
      .filter((field) => field !== undefined),
    varintField(NOTE_INFO.marker, NOTEBOOK_RECORD_MARKER),
    replacements.get(NOTE_INFO.pageList)!,
  ];
  return joinRepeatedMessages([concat(minimal)]);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const output = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    output.set(part, at);
    at += part.length;
  }
  return output;
}

/**
 * Field 14 with the resource's file path, which a `.note` keeps in the object and the sync folder
 * only in the resource record the object names; null when there is nothing to add.
 */
function resourceWithPath(fields: Fields, resources: Map<string, Fields>): Uint8Array | null {
  const resource = jsonText(fields, OBJECT.resource);
  if (typeof resource.uniqueId !== 'string' || resource.relativePath) return null;
  const record = resources.get(resource.uniqueId);
  const path = record?.get(RESOURCE_PATH_FIELD)?.[0];
  if (!(path instanceof Uint8Array)) return null;
  const withPath = { ...resource, relativePath: utf8Decoder.decode(path) };
  return bytesField(OBJECT.resource, text(JSON.stringify(withPath)));
}

/** One page's objects as a shape list, and its points file when any object has points. */
function pageObjects(
  notebook: SyncNotebook,
  pageId: string,
  objects: Iterable<Fields>,
  nowMs: number,
  newId: () => string,
): Record<string, Uint8Array> {
  const listId = newId();
  const pointsFileId = newId();
  const strokes: { uuid: string; points: ReturnType<typeof embeddedPoints> }[] = [];
  const records = [...objects].map((fields) => {
    const points = embeddedPoints(fields);
    const replacements = new Map<number, Uint8Array>([
      [OBJECT.list, bytesField(OBJECT.list, text(listId))],
    ]);
    const resource = resourceWithPath(fields, notebook.records.get('resource')!);
    if (resource) replacements.set(OBJECT.resource, resource);
    if (points) {
      const uuid = fields.get(OBJECT.uuid)?.[0];
      if (!(uuid instanceof Uint8Array)) throw new FormatError(`an object on ${pageId} has no ID`);
      strokes.push({ uuid: utf8Decoder.decode(uuid), points });
      replacements.set(OBJECT.pointsFile, bytesField(OBJECT.pointsFile, text(pointsFileId)));
    }
    const withoutPoints = removeFields(
      encodedRecord(notebook, fields),
      new Set([OBJECT.embeddedPoints]),
    );
    return replaceFields(withoutPoints, replacements);
  });
  const listName = `${pageId}#${listId}#${nowMs}`;
  const members: Record<string, Uint8Array> = {
    [`shape/${listName}.zip`]: zipSync({ [listName]: joinRepeatedMessages(records) }),
  };
  if (strokes.length) {
    members[`point/${pageId}/${pageId}#${pointsFileId}#points`] = encodePointsFile(
      pageId,
      pointsFileId,
      strokes,
    );
  }
  return members;
}

/** Records of one kind as one file of repeated messages, or nothing when there are none. */
function recordFile(notebook: SyncNotebook, records: Map<string, Fields>): Uint8Array | null {
  if (!records.size) return null;
  return joinRepeatedMessages(
    [...records.values()].map((fields) => encodedRecord(notebook, fields)),
  );
}

/**
 * The notebook as a `.note` file. `files` are the notebook folder's plain files by path below it,
 * with the cover pictures its templates name under `note/coverRes/` and its thumbnail as
 * `<notebookId>.png`. Throws FormatError when the replayed records do not fit together.
 */
export function writeSyncNote(
  notebook: SyncNotebook,
  files: ReadonlyMap<string, Uint8Array>,
  { title, library, nowMs, newId = () => crypto.randomUUID() }: SyncNoteOptions,
): Uint8Array {
  const root = notebook.id;
  const backupInfo = library ? parseRepeatedMessages(library.noteInfo)[0] : null;
  if (backupInfo) {
    const id = backupInfo.get(NOTE_INFO.id)?.[0];
    const backupId = id instanceof Uint8Array ? utf8Decoder.decode(id) : undefined;
    if (backupId !== root) throw new FormatError(`the backup is of notebook ${backupId}`);
  }
  const members: Record<string, Uint8Array> = {};
  members['note/pb/note_info'] = noteInfoRecord(
    notebook,
    backupInfo,
    library?.noteInfo ?? null,
    title,
    layout(notebook, backupInfo),
  );
  members['extra/pb/extra'] =
    library?.extra ??
    concat([
      varintField(EXTRA_MARKER_FIELD, EXTRA_RECORD_MARKER),
      bytesField(EXTRA_NOTEBOOK_ID_FIELD, text(root)),
    ]);
  members[`virtual/doc/pb/${root}`] = removeFields(
    encodedRecord(notebook, documentRecordOf(notebook)),
    DOCUMENT_VIEW_FIELDS,
  );
  const pages = recordFile(notebook, notebook.records.get('page')!);
  if (pages) members[`virtual/page/pb/${newId()}`] = pages;
  const contents = recordFile(notebook, notebook.records.get('toc')!);
  if (contents) members[`toc/pb/${newId()}`] = contents;
  const resources = recordFile(notebook, notebook.records.get('resource')!);
  if (resources) members[`resource/pb/${newId()}#${nowMs}`] = resources;
  for (const [pageId, objects] of notebook.objects) {
    Object.assign(members, pageObjects(notebook, pageId, objects.values(), nowMs, newId));
  }
  for (const [path, bytes] of files) {
    const notePath = notePathOf(path);
    if (!notePath) continue;
    members[notePath] = bytes;
    // Backups keep a second copy of each template below `document/<notebookId>/`.
    if (notePath.startsWith('template/json/')) members[`document/${root}/${notePath}`] = bytes;
  }

  const archive: Zippable = {};
  for (const [path, bytes] of Object.entries(members)) {
    archive[`${root}/${path}`] = STORED_EXTENSION.test(path) ? [bytes, { level: 0 }] : bytes;
  }
  return zipSync(archive);
}
