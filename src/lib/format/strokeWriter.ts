/**
 * Encode strokes written in SN Studio the way the app stores its own: one object record in the
 * page's shape list and the points in a points file under `point/<pageId>/`.
 *
 * The record holds the fields every pen stroke in the sample notes has, in the app's order:
 * 1 uuid, 2 created, 3 modified, 4 colour, 5 width, 7 bounds, 8 transform, 11 brush, 12 kind,
 * 16 points file, 17 line style, 18 layer, 24 attributes.
 */
import {
  ObjectKind,
  POINT_RECORD_BYTES,
  POINTS_HEADER_BYTES,
  POINTS_INDEX_ENTRY_BYTES,
  SEGMENT_PREFIX_BYTES,
  SUPPORTED_POINTS_VERSION,
  UUID_BYTES,
  type PageObject,
} from './note';
import { bytesField, fixedFloat32Field, int32Field, varintField } from './protobufEdit';

/** `KEY_SHAPE_VERSION` of every object record in the sample notes. */
export const WRITTEN_SHAPE_VERSION = 2;
/** The transform of a stroke whose points are in page units, as the app writes it. */
const IDENTITY_TRANSFORM_JSON = '{"isEmpty":false,"values":[1.0,0.0,0.0,0.0,1.0,0.0,0.0,0.0,1.0]}';
const SOLID_LINE_JSON = '{"lineStyle":{"phase":0.0,"type":0}}';
/** Page ids are 32 hex digits, padded with spaces to a UUID's length in the header. */
const ID_PADDING = ' ';

const utf8 = new TextEncoder();

function text(value: string): Uint8Array {
  return utf8.encode(value);
}

/**
 * Field 24. Pens carry only the shape version; highlighters also carry the attributes every
 * highlighter in the samples has, under the other ink (`KEY_BOTTOM`).
 */
function attributesJson(object: PageObject): string {
  const map: Record<string, unknown> = { KEY_SHAPE_VERSION: WRITTEN_SHAPE_VERSION };
  if (object.kind === ObjectKind.Highlighter) {
    Object.assign(map, {
      KEY_ROUND_CORNER: object.roundCorner,
      KEY_AXIS_ALIGNED_DRAW: false,
      KEY_BOTTOM: true,
      KEY_NEW_SUB_SHAPE_TYPE: -1,
      KEY_UNDER_CONTENT: false,
    });
  }
  return JSON.stringify({ a: map, repo: map });
}

function boundsJson(object: PageObject): string {
  const { left, top, right, bottom } = object.bounds;
  return JSON.stringify({ bottom, empty: false, left, right, stability: 0, top });
}

/** The object record of a stroke written here, in page units with the identity transform. */
export function encodeStrokeRecord(
  object: PageObject,
  pointsFileId: string,
  layerId: string,
): Uint8Array {
  const isIdentity =
    object.transform.a === 1 &&
    object.transform.b === 0 &&
    object.transform.c === 0 &&
    object.transform.d === 0 &&
    object.transform.e === 1 &&
    object.transform.f === 0;
  if (!isIdentity) throw new Error(`stroke ${object.uuid} is not in page units`);
  if (!object.brush) throw new Error(`stroke ${object.uuid} has no brush record`);
  const fields = [
    bytesField(1, text(object.uuid)),
    varintField(2, BigInt(object.createdMs)),
    varintField(3, BigInt(object.modifiedMs)),
    int32Field(4, object.argb),
    fixedFloat32Field(5, object.width),
    bytesField(7, text(boundsJson(object))),
    bytesField(8, text(IDENTITY_TRANSFORM_JSON)),
    bytesField(11, text(JSON.stringify(object.brush))),
    varintField(12, BigInt(object.kind)),
    bytesField(16, text(pointsFileId)),
    bytesField(17, text(SOLID_LINE_JSON)),
    bytesField(18, text(layerId)),
    bytesField(24, text(attributesJson(object))),
  ];
  const output = new Uint8Array(fields.reduce((sum, field) => sum + field.length, 0));
  let at = 0;
  for (const field of fields) {
    output.set(field, at);
    at += field.length;
  }
  return output;
}

function writeId(view: DataView, at: number, id: string): void {
  const padded = id.padEnd(UUID_BYTES, ID_PADDING);
  if (padded.length !== UUID_BYTES || !/^[\x20-\x7e]+$/.test(padded)) {
    throw new Error(`id ${id} does not fit the points file`);
  }
  for (let index = 0; index < UUID_BYTES; index++)
    view.setUint8(at + index, padded.charCodeAt(index));
}

/**
 * A points file holding the strokes' segments: the header (version, page id, file id), each
 * segment (a zero prefix, then big-endian records), and the index of segments with its offset in
 * the last four bytes.
 */
export function encodePointsFile(
  pageId: string,
  pointsFileId: string,
  strokes: readonly Pick<PageObject, 'uuid' | 'points'>[],
): Uint8Array {
  const segmentLengths = strokes.map(
    (stroke) => SEGMENT_PREFIX_BYTES + (stroke.points?.length ?? 0) * POINT_RECORD_BYTES,
  );
  const indexStart = POINTS_HEADER_BYTES + segmentLengths.reduce((sum, length) => sum + length, 0);
  const total = indexStart + strokes.length * POINTS_INDEX_ENTRY_BYTES + 4;
  const data = new Uint8Array(total);
  const view = new DataView(data.buffer);
  view.setUint32(0, SUPPORTED_POINTS_VERSION);
  writeId(view, 4, pageId);
  writeId(view, 4 + UUID_BYTES, pointsFileId);

  let offset = POINTS_HEADER_BYTES;
  let entry = indexStart;
  strokes.forEach((stroke, index) => {
    view.setUint32(offset, 0);
    let at = offset + SEGMENT_PREFIX_BYTES;
    for (const point of stroke.points ?? []) {
      view.setFloat32(at, point.x);
      view.setFloat32(at + 4, point.y);
      view.setUint8(at + 8, point.tiltX);
      view.setUint8(at + 9, point.tiltY);
      view.setUint16(at + 10, point.pressure);
      view.setUint32(at + 12, point.timeMs);
      at += POINT_RECORD_BYTES;
    }
    writeId(view, entry, stroke.uuid);
    view.setUint32(entry + UUID_BYTES, offset);
    view.setUint32(entry + UUID_BYTES + 4, segmentLengths[index]);
    offset += segmentLengths[index];
    entry += POINTS_INDEX_ENTRY_BYTES;
  });
  view.setUint32(total - 4, indexStart);
  return data;
}
