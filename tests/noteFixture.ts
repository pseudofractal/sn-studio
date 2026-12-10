/**
 * Building blocks for small synthetic `.note` files: object records, points files and the archive
 * around them. Real notes are private and stay out of the repository.
 */
import { zipSync } from 'fflate';
import {
  bytesField,
  int32Field,
  joinRepeatedMessages,
  varintField,
} from '../src/lib/format/protobufEdit';

export const utf8 = new TextEncoder();

export function float32Field(number: number, value: number): Uint8Array {
  const bytes = new Uint8Array(5);
  bytes[0] = (number << 3) | 5;
  new DataView(bytes.buffer).setFloat32(1, value, true);
  return bytes;
}

export function concat(parts: Uint8Array[]): Uint8Array {
  const output = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    output.set(part, at);
    at += part.length;
  }
  return output;
}

/** An object record with the fields every object has, then `extra`. Bounds are 0–100. */
export function objectMessage(
  uuid: string,
  kind: number,
  argb: number,
  extra: Uint8Array[] = [],
): Uint8Array {
  return concat([
    bytesField(1, utf8.encode(uuid)),
    varintField(2, 1000n),
    varintField(3, 2000n),
    int32Field(4, argb),
    float32Field(5, 4.135),
    bytesField(7, utf8.encode('{"bottom":100.0,"left":0.0,"right":100.0,"top":0.0}')),
    varintField(12, BigInt(kind)),
    ...extra,
  ]);
}

/** Field 24 as the app writes it: the same attribute map twice. */
export function attributesField(repo: Record<string, unknown>): Uint8Array {
  return bytesField(24, utf8.encode(JSON.stringify({ a: repo, repo })));
}

export const PRESSURE = 2000;

/** Big-endian points file holding one segment of `[x, y]` points per object UUID. */
export function pointsFile(segments: [uuid: string, points: [number, number][]][]): Uint8Array {
  const HEADER_BYTES = 76;
  const RECORD_BYTES = 16;
  const INDEX_ENTRY_BYTES = 44;
  const segmentBytes = segments.map(([, points]) => 4 + points.length * RECORD_BYTES);
  const indexStart = HEADER_BYTES + segmentBytes.reduce((sum, bytes) => sum + bytes, 0);
  const data = new Uint8Array(indexStart + segments.length * INDEX_ENTRY_BYTES + 4);
  const view = new DataView(data.buffer);
  view.setUint32(0, 1);
  let offset = HEADER_BYTES;
  segments.forEach(([uuid, points], index) => {
    points.forEach(([x, y], point) => {
      const at = offset + 4 + point * RECORD_BYTES;
      view.setFloat32(at, x);
      view.setFloat32(at + 4, y);
      view.setUint16(at + 10, PRESSURE);
      view.setUint32(at + 12, point * 8);
    });
    const entry = indexStart + index * INDEX_ENTRY_BYTES;
    data.set(utf8.encode(uuid), entry);
    view.setUint32(entry + 36, offset);
    view.setUint32(entry + 40, segmentBytes[index]);
    offset += segmentBytes[index];
  });
  view.setUint32(data.length - 4, indexStart);
  return data;
}

export interface FixturePage {
  id: string;
  /** Object records, stored in one shape list for the page. */
  objects: Uint8Array[];
  /** Points files by points-file id. */
  points?: Record<string, Uint8Array>;
  /** False for a page the app has not opened yet: it is left out of `pageInfoMap`. */
  opened?: boolean;
}

/**
 * A note archive of blank light pages, 2100 × 2970, in the given order. `notebookObjects` are filed
 * under the document ID, as the app files voice recordings.
 */
export function noteArchive(
  documentId: string,
  pages: FixturePage[],
  notebookObjects: Uint8Array[] = [],
  /** More `note_info` fields, such as format markers. */
  noteInfoFields: Uint8Array[] = [],
): Uint8Array {
  const pageInfoMap = Object.fromEntries(
    pages
      .filter((page) => page.opened !== false)
      .map((page) => [page.id, { colorTheme: 0, height: 2970, width: 2100 }]),
  );
  const noteInfo = joinRepeatedMessages([
    concat([
      bytesField(1, utf8.encode(documentId)),
      varintField(2, 1000n),
      varintField(3, 2000n),
      bytesField(6, utf8.encode('Synthetic')),
      bytesField(12, utf8.encode(JSON.stringify({ pageInfoMap }))),
      bytesField(20, utf8.encode(JSON.stringify({ pageNameList: pages.map((page) => page.id) }))),
      ...noteInfoFields,
    ]),
  ]);
  const layer = '1a700000-0000-4000-8000-000000000001';
  const entries: Parameters<typeof zipSync>[0] = {
    [`${documentId}/`]: new Uint8Array(),
    [`${documentId}/note/pb/note_info`]: noteInfo,
  };
  const shapeLists = notebookObjects.length
    ? [...pages, { id: documentId, objects: notebookObjects }]
    : pages;
  for (const page of shapeLists) {
    entries[`${documentId}/shape/${page.id}#${layer}#1.zip`] = [
      zipSync({ [`${page.id}#${layer}`]: joinRepeatedMessages(page.objects) }),
      { level: 0 },
    ];
    for (const [fileId, points] of Object.entries(('points' in page && page.points) || {})) {
      entries[`${documentId}/point/${page.id}/${page.id}#${fileId}#points`] = points;
    }
  }
  return zipSync(entries);
}
