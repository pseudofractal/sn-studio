/**
 * Field-level edits of schema-less protobuf messages. Fields that are not edited keep their exact
 * bytes and order, so a message the app wrote changes only where an edit asks it to.
 */
import { FormatError, readVarint } from './protobuf';

const WIRE_VARINT = 0;
const WIRE_FIXED64 = 1;
const WIRE_BYTES = 2;
const WIRE_FIXED32 = 5;
const FIXED64_BYTES = 8;
const FIXED32_BYTES = 4;
const VARINT_PAYLOAD_BITS = 7n;
const VARINT_PAYLOAD_MASK = 0x7fn;
const VARINT_CONTINUATION = 0x80;
const REPEATED_MESSAGE_FIELD = 1;
const REPEATED_MESSAGE_KEY = (REPEATED_MESSAGE_FIELD << 3) | WIRE_BYTES;

export function encodeVarint(value: bigint): Uint8Array {
  if (value < 0n) throw new RangeError('varints encode unsigned values; sign-extend first');
  const bytes: number[] = [];
  let rest = value;
  do {
    const payload = Number(rest & VARINT_PAYLOAD_MASK);
    rest >>= VARINT_PAYLOAD_BITS;
    bytes.push(rest > 0n ? payload | VARINT_CONTINUATION : payload);
  } while (rest > 0n);
  return Uint8Array.from(bytes);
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

function fieldKey(number: number, wire: number): Uint8Array {
  return encodeVarint(BigInt((number << 3) | wire));
}

/** A whole encoded varint field, key included. */
export function varintField(number: number, value: bigint): Uint8Array {
  return concat([fieldKey(number, WIRE_VARINT), encodeVarint(value)]);
}

/**
 * Colours are int32 values, which protobuf writes as sign-extended 64-bit varints (ten bytes for
 * a negative value, as every opaque ARGB colour is).
 */
export function int32Field(number: number, value: number): Uint8Array {
  return varintField(number, BigInt.asUintN(64, BigInt(value | 0)));
}

/** A whole encoded 32-bit float field (little-endian fixed32), key included. */
export function fixedFloat32Field(number: number, value: number): Uint8Array {
  const payload = new Uint8Array(FIXED32_BYTES);
  new DataView(payload.buffer).setFloat32(0, value, true);
  return concat([fieldKey(number, WIRE_FIXED32), payload]);
}

/** A whole encoded length-delimited field, key included. */
export function bytesField(number: number, value: Uint8Array): Uint8Array {
  return concat([fieldKey(number, WIRE_BYTES), encodeVarint(BigInt(value.length)), value]);
}

interface RawField {
  number: number;
  /** The field's bytes, key included. */
  bytes: Uint8Array;
}

function splitFields(message: Uint8Array): RawField[] {
  const fields: RawField[] = [];
  let position = 0;
  while (position < message.length) {
    const start = position;
    const [key, afterKey] = readVarint(message, position);
    const number = Number(key >> 3n);
    const wire = Number(key & 7n);
    position = afterKey;
    if (wire === WIRE_VARINT) [, position] = readVarint(message, position);
    else if (wire === WIRE_FIXED64) position += FIXED64_BYTES;
    else if (wire === WIRE_FIXED32) position += FIXED32_BYTES;
    else if (wire === WIRE_BYTES) {
      const [length, afterLength] = readVarint(message, position);
      position = afterLength + Number(length);
    } else throw new FormatError(`unsupported protobuf wire type ${wire} in field ${number}`);
    if (position > message.length) {
      throw new FormatError(`field ${number} runs past the end of its message`);
    }
    fields.push({ number, bytes: message.subarray(start, position) });
  }
  return fields;
}

/**
 * Replace single-valued fields. `replacements` maps a field number to its new encoded field (from
 * `varintField`, `int32Field` or `bytesField`). A field that is present is replaced where it
 * stands; a missing one is appended, which protobuf readers accept in any order.
 */
export function replaceFields(
  message: Uint8Array,
  replacements: ReadonlyMap<number, Uint8Array>,
): Uint8Array {
  const fields = splitFields(message);
  for (const number of replacements.keys()) {
    const count = fields.filter((field) => field.number === number).length;
    if (count > 1) throw new FormatError(`field ${number} repeats ${count} times; cannot replace`);
  }
  const parts = fields.map((field) => replacements.get(field.number) ?? field.bytes);
  const present = new Set(fields.map((field) => field.number));
  for (const [number, encoded] of replacements) if (!present.has(number)) parts.push(encoded);
  return concat(parts);
}

/** `message` without any value of the given fields; the others keep their bytes and order. */
export function removeFields(message: Uint8Array, numbers: ReadonlySet<number>): Uint8Array {
  return concat(
    splitFields(message)
      .filter((field) => !numbers.has(field.number))
      .map((field) => field.bytes),
  );
}

/** The payloads of a file made of repeated field-1 messages (note_info, shape lists). */
export function splitRepeatedMessages(data: Uint8Array): Uint8Array[] {
  return splitFields(data).map((field) => {
    if (field.bytes[0] !== REPEATED_MESSAGE_KEY) {
      throw new FormatError(`expected repeated field 1 messages, found field ${field.number}`);
    }
    // The key of field 1 with wire type 2 is a single byte; the length follows it.
    const [, payloadStart] = readVarint(field.bytes, 1);
    return field.bytes.subarray(payloadStart);
  });
}

export function joinRepeatedMessages(messages: Uint8Array[]): Uint8Array {
  return concat(messages.map((message) => bytesField(REPEATED_MESSAGE_FIELD, message)));
}
