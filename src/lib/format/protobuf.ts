/**
 * Schema-less protobuf wire-format reader. The note app stores page objects, page records and note
 * info as protobuf messages without a published schema, so fields are read by number.
 */

export class FormatError extends Error {
  /** The file does not match the layout this decoder was written against. */
  constructor(message: string) {
    super(message);
    this.name = 'FormatError';
  }
}

const WIRE_VARINT = 0;
const WIRE_FIXED64 = 1;
const WIRE_BYTES = 2;
const WIRE_FIXED32 = 5;
const VARINT_PAYLOAD_BITS = 7n;
const VARINT_CONTINUATION = 0x80;
const VARINT_PAYLOAD_MASK = 0x7f;
const REPEATED_MESSAGE_KEY = (1 << 3) | WIRE_BYTES;

/** A raw field value: varints as bigint (colours are sign-extended 64-bit), others as bytes. */
export type FieldValue = bigint | Uint8Array;
export type Fields = Map<number, FieldValue[]>;

export function readVarint(data: Uint8Array, start: number): [bigint, number] {
  let result = 0n;
  let shift = 0n;
  let position = start;
  for (;;) {
    if (position >= data.length) throw new FormatError('varint runs past the end of the buffer');
    const byte = data[position];
    position += 1;
    result |= BigInt(byte & VARINT_PAYLOAD_MASK) << shift;
    if (!(byte & VARINT_CONTINUATION)) return [result, position];
    shift += VARINT_PAYLOAD_BITS;
  }
}

/** Small varints (keys, lengths) as numbers without BigInt allocation on the common 32-bit path. */
function readSmallVarint(data: Uint8Array, start: number): [number, number] {
  let position = start;
  if (position >= data.length) throw new FormatError('varint runs past the end of the buffer');
  let byte = data[position++];
  if (!(byte & VARINT_CONTINUATION)) return [byte, position];
  let result = byte & VARINT_PAYLOAD_MASK;
  let shift = 7;
  for (; shift < 28; shift += 7) {
    if (position >= data.length) throw new FormatError('varint runs past the end of the buffer');
    byte = data[position++];
    result |= (byte & VARINT_PAYLOAD_MASK) << shift;
    if (!(byte & VARINT_CONTINUATION)) return [result >>> 0, position];
  }
  const [value, end] = readVarint(data, start);
  return [Number(value), end];
}

/** Map field number -> raw values, in file order. */
export function parseMessage(message: Uint8Array): Fields {
  const fields: Fields = new Map();
  const len = message.length;
  let position = 0;
  while (position < len) {
    // Fast inline varint for field key (almost always 1–2 bytes).
    let byte = message[position++];
    let key = byte & VARINT_PAYLOAD_MASK;
    if (byte & VARINT_CONTINUATION) {
      let shift = 7;
      for (;;) {
        if (position >= len) throw new FormatError('varint runs past the end of the buffer');
        if (shift >= 35) throw new FormatError('protobuf field key exceeds 32 bits');
        byte = message[position++];
        key |= (byte & VARINT_PAYLOAD_MASK) << shift;
        if (!(byte & VARINT_CONTINUATION)) break;
        shift += 7;
      }
      key >>>= 0;
    }
    const number = key >>> 3;
    const wire = key & 7;
    let value: FieldValue;
    if (wire === WIRE_VARINT) {
      [value, position] = readVarint(message, position);
    } else if (wire === WIRE_FIXED64 || wire === WIRE_FIXED32) {
      const size = wire === WIRE_FIXED64 ? 8 : 4;
      value = message.subarray(position, position + size);
      position += size;
    } else if (wire === WIRE_BYTES) {
      if (position >= len) throw new FormatError('varint runs past the end of the buffer');
      byte = message[position++];
      let length = byte & VARINT_PAYLOAD_MASK;
      if (byte & VARINT_CONTINUATION) {
        let shift = 7;
        for (;;) {
          if (position >= len) throw new FormatError('varint runs past the end of the buffer');
          if (shift >= 35) throw new FormatError('protobuf field length exceeds 32 bits');
          byte = message[position++];
          length |= (byte & VARINT_PAYLOAD_MASK) << shift;
          if (!(byte & VARINT_CONTINUATION)) break;
          shift += 7;
        }
        length >>>= 0;
      }
      value = message.subarray(position, position + length);
      position += length;
    } else {
      throw new FormatError(`unsupported protobuf wire type ${wire} in field ${number}`);
    }
    if (position > len) {
      throw new FormatError(`field ${number} runs past the end of its message`);
    }
    const existing = fields.get(number);
    if (existing) existing.push(value);
    else fields.set(number, [value]);
  }
  return fields;
}

/** Files such as note_info and the shape lists are a sequence of field-1 messages. */
export function parseRepeatedMessages(data: Uint8Array): Fields[] {
  const messages: Fields[] = [];
  const len = data.length;
  let position = 0;
  while (position < len) {
    let key: number;
    let length: number;
    [key, position] = readSmallVarint(data, position);
    if (key !== REPEATED_MESSAGE_KEY) {
      throw new FormatError(`expected repeated field 1 messages, found key ${key}`);
    }
    [length, position] = readSmallVarint(data, position);
    messages.push(parseMessage(data.subarray(position, position + length)));
    position += length;
  }
  return messages;
}

function single(fields: Fields, number: number): FieldValue | undefined {
  const values = fields.get(number);
  if (!values || values.length === 0) return undefined;
  if (values.length !== 1) {
    throw new FormatError(`field ${number} repeats ${values.length} times; expected one value`);
  }
  return values[0];
}

function expectBytes(value: FieldValue, number: number): Uint8Array {
  if (typeof value === 'bigint') throw new FormatError(`field ${number} is a varint, not bytes`);
  return value;
}

function expectVarint(value: FieldValue, number: number): bigint {
  if (typeof value !== 'bigint') throw new FormatError(`field ${number} is bytes, not a varint`);
  return value;
}

const utf8 = new TextDecoder('utf-8', { fatal: true });

export function textField(fields: Fields, number: number): string | undefined {
  const value = single(fields, number);
  return value === undefined ? undefined : utf8.decode(expectBytes(value, number));
}

export function jsonField<T>(fields: Fields, number: number): T | undefined {
  const text = textField(fields, number);
  return text === undefined ? undefined : (JSON.parse(text) as T);
}

export function intField(fields: Fields, number: number): number | undefined {
  const value = single(fields, number);
  return value === undefined ? undefined : Number(expectVarint(value, number));
}

/** Colours are int32 values encoded as sign-extended 64-bit varints; keep the low 32 bits. */
export function uint32Field(fields: Fields, number: number): number | undefined {
  const value = single(fields, number);
  return value === undefined ? undefined : Number(expectVarint(value, number) & 0xffffffffn);
}

const floatScratchBytes = new Uint8Array(4);
const floatScratchView = new DataView(floatScratchBytes.buffer);

export function float32Field(fields: Fields, number: number): number | undefined {
  const value = single(fields, number);
  if (value === undefined) return undefined;
  const bytes = expectBytes(value, number);
  if (bytes.length !== 4) throw new FormatError(`field ${number} is not a 32-bit float`);
  floatScratchBytes[0] = bytes[0];
  floatScratchBytes[1] = bytes[1];
  floatScratchBytes[2] = bytes[2];
  floatScratchBytes[3] = bytes[3];
  return floatScratchView.getFloat32(0, true);
}

export function requireField<T>(value: T | undefined, description: string): T {
  if (value === undefined) throw new FormatError(`missing ${description}`);
  return value;
}
