/**
 * Replace the contents of some entries in a zip archive, or add entries, and copy every other byte
 * as it was.
 *
 * Rebuilding a whole archive would rewrite timestamps, permissions and compression choices the
 * note app may rely on. Here an unchanged entry keeps its local header, data and central
 * directory record exactly; a replaced entry keeps its name, extra fields, timestamps and
 * attributes and only gets new data, a new CRC and new sizes. Zip64 archives are not supported
 * (notes are far below 4 GB).
 */
import { deflateSync, inflateSync } from 'fflate';
import { FormatError } from './protobuf';

const LOCAL_HEADER_SIGNATURE = 0x04034b50;
const CENTRAL_HEADER_SIGNATURE = 0x02014b50;
const END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50;
const DATA_DESCRIPTOR_SIGNATURE = 0x08074b50;
const LOCAL_HEADER_BYTES = 30;
const CENTRAL_HEADER_BYTES = 46;
const END_OF_CENTRAL_DIRECTORY_BYTES = 22;
const MAX_COMMENT_BYTES = 0xffff;
const DATA_DESCRIPTOR_FLAG = 1 << 3;
const ZIP64_MARKER_32 = 0xffffffff;
const ZIP64_MARKER_16 = 0xffff;
const METHOD_STORED = 0;
const METHOD_DEFLATED = 8;

/** Offsets of fields inside the headers, from APPNOTE.txt sections 4.3.7 and 4.3.12. */
const LOCAL = {
  flags: 6,
  crc: 14,
  compressedSize: 18,
  size: 22,
  nameLength: 26,
  extraLength: 28,
};
const LOCAL_HEADER_FIELDS = { versionNeeded: 4, method: 8, time: 10, date: 12 };
const CENTRAL = {
  versionMadeBy: 4,
  versionNeeded: 6,
  flags: 8,
  method: 10,
  time: 12,
  date: 14,
  crc: 16,
  compressedSize: 20,
  size: 24,
  nameLength: 28,
  extraLength: 30,
  commentLength: 32,
  internalAttributes: 36,
  externalAttributes: 38,
  localOffset: 42,
};
const DOS_EPOCH_YEAR = 1980;

interface ZipEntry {
  name: string;
  method: number;
  flags: number;
  /** The central directory record, name, extra field and comment included. */
  central: Uint8Array;
  /** Local header, data and data descriptor. */
  local: Uint8Array;
  /** The compressed data inside `local`. */
  data: Uint8Array;
}

const CRC_TABLE = (() => {
  const CRC32_POLYNOMIAL = 0xedb88320;
  const table = new Uint32Array(256);
  for (let byte = 0; byte < 256; byte++) {
    let value = byte;
    for (let bit = 0; bit < 8; bit++) {
      value = value & 1 ? CRC32_POLYNOMIAL ^ (value >>> 1) : value >>> 1;
    }
    table[byte] = value >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function viewOf(data: Uint8Array): DataView {
  return new DataView(data.buffer, data.byteOffset, data.byteLength);
}

function findEndOfCentralDirectory(archive: Uint8Array): number {
  const view = viewOf(archive);
  const earliest = Math.max(0, archive.length - END_OF_CENTRAL_DIRECTORY_BYTES - MAX_COMMENT_BYTES);
  for (let at = archive.length - END_OF_CENTRAL_DIRECTORY_BYTES; at >= earliest; at--) {
    if (view.getUint32(at, true) === END_OF_CENTRAL_DIRECTORY_SIGNATURE) return at;
  }
  throw new FormatError('not a zip archive (no end of central directory)');
}

/** Where an entry's local data ends: after its data and, when flagged, its data descriptor. */
function localEnd(archive: Uint8Array, dataEnd: number, flags: number): number {
  if (!(flags & DATA_DESCRIPTOR_FLAG)) return dataEnd;
  const hasSignature = viewOf(archive).getUint32(dataEnd, true) === DATA_DESCRIPTOR_SIGNATURE;
  const CRC_AND_SIZES_BYTES = 12;
  const SIGNATURE_BYTES = 4;
  return dataEnd + CRC_AND_SIZES_BYTES + (hasSignature ? SIGNATURE_BYTES : 0);
}

function readEntries(archive: Uint8Array): { entries: ZipEntry[]; end: Uint8Array } {
  const view = viewOf(archive);
  const endAt = findEndOfCentralDirectory(archive);
  const entryCount = view.getUint16(endAt + 10, true);
  const directoryOffset = view.getUint32(endAt + 16, true);
  if (entryCount === ZIP64_MARKER_16 || directoryOffset === ZIP64_MARKER_32) {
    throw new FormatError('zip64 archives are not supported');
  }
  const decoder = new TextDecoder();
  const entries: ZipEntry[] = [];
  let at = directoryOffset;
  for (let index = 0; index < entryCount; index++) {
    if (view.getUint32(at, true) !== CENTRAL_HEADER_SIGNATURE) {
      throw new FormatError(`zip entry ${index} has no central directory record`);
    }
    const nameLength = view.getUint16(at + CENTRAL.nameLength, true);
    const centralLength =
      CENTRAL_HEADER_BYTES +
      nameLength +
      view.getUint16(at + CENTRAL.extraLength, true) +
      view.getUint16(at + CENTRAL.commentLength, true);
    const name = decoder.decode(
      archive.subarray(at + CENTRAL_HEADER_BYTES, at + CENTRAL_HEADER_BYTES + nameLength),
    );
    const flags = view.getUint16(at + CENTRAL.flags, true);
    const compressedSize = view.getUint32(at + CENTRAL.compressedSize, true);
    const localOffset = view.getUint32(at + CENTRAL.localOffset, true);
    if (compressedSize === ZIP64_MARKER_32 || localOffset === ZIP64_MARKER_32) {
      throw new FormatError(`${name}: zip64 entries are not supported`);
    }
    if (view.getUint32(localOffset, true) !== LOCAL_HEADER_SIGNATURE) {
      throw new FormatError(`${name}: local header not found`);
    }
    const localNameLength = view.getUint16(localOffset + LOCAL.nameLength, true);
    const localExtraLength = view.getUint16(localOffset + LOCAL.extraLength, true);
    const dataStart = localOffset + LOCAL_HEADER_BYTES + localNameLength + localExtraLength;
    const dataEnd = dataStart + compressedSize;
    entries.push({
      name,
      method: view.getUint16(at + CENTRAL.method, true),
      flags,
      central: archive.subarray(at, at + centralLength),
      local: archive.subarray(localOffset, localEnd(archive, dataEnd, flags)),
      data: archive.subarray(dataStart, dataEnd),
    });
    at += centralLength;
  }
  return { entries, end: archive.subarray(endAt) };
}

function decompress(entry: ZipEntry): Uint8Array {
  if (entry.method === METHOD_STORED) return entry.data;
  if (entry.method === METHOD_DEFLATED) return inflateSync(entry.data);
  throw new FormatError(`${entry.name}: unsupported compression method ${entry.method}`);
}

export interface ZipFile {
  name: string;
  /** Decompresses the entry. */
  read(): Uint8Array;
}

/** An archive's entries in central directory order, directories included (names end in `/`). */
export function listZip(archive: Uint8Array): ZipFile[] {
  return readEntries(archive).entries.map((entry) => ({
    name: entry.name,
    read: () => decompress(entry),
  }));
}

/** A replaced entry: same header fields, new data, no data descriptor. */
function replacedEntry(
  entry: ZipEntry,
  contents: Uint8Array,
): { local: Uint8Array; central: Uint8Array } {
  const data = entry.method === METHOD_STORED ? contents : deflateSync(contents);
  const crc = crc32(contents);
  const flags = entry.flags & ~DATA_DESCRIPTOR_FLAG;
  const headerLength = entry.data.byteOffset - entry.local.byteOffset;
  const local = new Uint8Array(headerLength + data.length);
  local.set(entry.local.subarray(0, headerLength));
  local.set(data, headerLength);
  const localView = viewOf(local);
  localView.setUint16(LOCAL.flags, flags, true);
  localView.setUint32(LOCAL.crc, crc, true);
  localView.setUint32(LOCAL.compressedSize, data.length, true);
  localView.setUint32(LOCAL.size, contents.length, true);

  const central = entry.central.slice();
  const centralView = viewOf(central);
  centralView.setUint16(CENTRAL.flags, flags, true);
  centralView.setUint32(CENTRAL.crc, crc, true);
  centralView.setUint32(CENTRAL.compressedSize, data.length, true);
  centralView.setUint32(CENTRAL.size, contents.length, true);
  return { local, central };
}

/**
 * MS-DOS date and time in local time: the date packs years since 1980, month and day; the time
 * packs hours, minutes and seconds / 2.
 */
function dosDateTime(when: Date): { date: number; time: number } {
  const year = Math.max(0, when.getFullYear() - DOS_EPOCH_YEAR);
  return {
    date: (year << 9) | ((when.getMonth() + 1) << 5) | when.getDate(),
    time: (when.getHours() << 11) | (when.getMinutes() << 5) | Math.floor(when.getSeconds() / 2),
  };
}

const isDirectory = (name: string) => name.endsWith('/');

function parentOf(name: string): string {
  const trimmed = isDirectory(name) ? name.slice(0, -1) : name;
  return trimmed.slice(0, trimmed.lastIndexOf('/') + 1);
}

/**
 * A new entry whose header fields (versions, compression, attributes) follow `template`, an entry
 * of the same type (file or directory) from the same archive.
 */
function addedEntry(
  template: ZipEntry,
  name: string,
  contents: Uint8Array,
  modified: Date,
): { local: Uint8Array; central: Uint8Array } {
  const nameBytes = new TextEncoder().encode(name);
  const method = isDirectory(name) ? METHOD_STORED : template.method;
  const data = method === METHOD_STORED ? contents : deflateSync(contents);
  const crc = crc32(contents);
  const flags = template.flags & ~DATA_DESCRIPTOR_FLAG;
  const { date, time } = dosDateTime(modified);
  const templateCentral = viewOf(template.central);

  const local = new Uint8Array(LOCAL_HEADER_BYTES + nameBytes.length + data.length);
  const localView = viewOf(local);
  localView.setUint32(0, LOCAL_HEADER_SIGNATURE, true);
  localView.setUint16(
    LOCAL_HEADER_FIELDS.versionNeeded,
    templateCentral.getUint16(CENTRAL.versionNeeded, true),
    true,
  );
  localView.setUint16(LOCAL.flags, flags, true);
  localView.setUint16(LOCAL_HEADER_FIELDS.method, method, true);
  localView.setUint16(LOCAL_HEADER_FIELDS.time, time, true);
  localView.setUint16(LOCAL_HEADER_FIELDS.date, date, true);
  localView.setUint32(LOCAL.crc, crc, true);
  localView.setUint32(LOCAL.compressedSize, data.length, true);
  localView.setUint32(LOCAL.size, contents.length, true);
  localView.setUint16(LOCAL.nameLength, nameBytes.length, true);
  local.set(nameBytes, LOCAL_HEADER_BYTES);
  local.set(data, LOCAL_HEADER_BYTES + nameBytes.length);

  const central = new Uint8Array(CENTRAL_HEADER_BYTES + nameBytes.length);
  const centralView = viewOf(central);
  centralView.setUint32(0, CENTRAL_HEADER_SIGNATURE, true);
  for (const field of [
    CENTRAL.versionMadeBy,
    CENTRAL.versionNeeded,
    CENTRAL.internalAttributes,
  ] as const) {
    centralView.setUint16(field, templateCentral.getUint16(field, true), true);
  }
  centralView.setUint32(
    CENTRAL.externalAttributes,
    templateCentral.getUint32(CENTRAL.externalAttributes, true),
    true,
  );
  centralView.setUint16(CENTRAL.flags, flags, true);
  centralView.setUint16(CENTRAL.method, method, true);
  centralView.setUint16(CENTRAL.time, time, true);
  centralView.setUint16(CENTRAL.date, date, true);
  centralView.setUint32(CENTRAL.crc, crc, true);
  centralView.setUint32(CENTRAL.compressedSize, data.length, true);
  centralView.setUint32(CENTRAL.size, contents.length, true);
  centralView.setUint16(CENTRAL.nameLength, nameBytes.length, true);
  central.set(nameBytes, CENTRAL_HEADER_BYTES);
  return { local, central };
}

/** An entry to add: its name, contents, and the time it is stamped with. */
export interface ZipAddition {
  name: string;
  contents: Uint8Array;
  modified: Date;
}

type Laid = { name: string; local: Uint8Array; central: Uint8Array };

function lastIndexUnder(laid: Laid[], folder: string): number {
  for (let index = laid.length - 1; index >= 0; index--) {
    if (laid[index].name.startsWith(folder)) return index;
  }
  return -1;
}

/**
 * Insert an added entry after the last entry of its folder (or of the nearest enclosing folder
 * that has entries), as the app groups a folder's files together.
 */
function insertAddition(laid: Laid[], entries: ZipEntry[], addition: ZipAddition): void {
  if (laid.some((entry) => entry.name === addition.name)) {
    throw new FormatError(`zip entry ${addition.name} already exists`);
  }
  const wantsDirectory = isDirectory(addition.name);
  const template =
    entries.find((entry) => isDirectory(entry.name) === wantsDirectory) ??
    (wantsDirectory ? undefined : entries[0]);
  if (!template) throw new FormatError(`no entry to model ${addition.name} on`);
  let folder = parentOf(addition.name);
  let position = lastIndexUnder(laid, folder);
  while (position < 0 && folder !== '') {
    folder = parentOf(folder);
    position = lastIndexUnder(laid, folder);
  }
  const { local, central } = addedEntry(
    template,
    addition.name,
    addition.contents,
    addition.modified,
  );
  const at = position < 0 ? laid.length : position + 1;
  laid.splice(at, 0, { name: addition.name, local, central });
}

/**
 * A copy of `archive` with the named entries' contents replaced and `additions` added. Every
 * replaced name must exist and no added name may. The archive is laid out again in central
 * directory order with no gaps; unchanged entries are copied byte for byte.
 */
export function patchZip(
  archive: Uint8Array,
  replacements: ReadonlyMap<string, Uint8Array>,
  additions: readonly ZipAddition[] = [],
): Uint8Array {
  const { entries, end } = readEntries(archive);
  const missing = [...replacements.keys()].filter(
    (name) => !entries.some((entry) => entry.name === name),
  );
  if (missing.length) throw new FormatError(`zip entries not found: ${missing.join(', ')}`);

  const laid: Laid[] = entries.map((entry) => {
    const contents = replacements.get(entry.name);
    const { local, central } =
      contents === undefined
        ? { local: entry.local, central: entry.central.slice() }
        : replacedEntry(entry, contents);
    return { name: entry.name, local, central };
  });
  for (const addition of additions) insertAddition(laid, entries, addition);

  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const { local, central } of laid) {
    viewOf(central).setUint32(CENTRAL.localOffset, offset, true);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const directoryOffset = offset;
  const directorySize = centrals.reduce((sum, central) => sum + central.length, 0);
  const newEnd = end.slice();
  const endView = viewOf(newEnd);
  const END_ENTRIES_ON_DISK = 8;
  const END_TOTAL_ENTRIES = 10;
  if (laid.length >= ZIP64_MARKER_16) throw new FormatError('too many zip entries');
  endView.setUint16(END_ENTRIES_ON_DISK, laid.length, true);
  endView.setUint16(END_TOTAL_ENTRIES, laid.length, true);
  endView.setUint32(12, directorySize, true);
  endView.setUint32(16, directoryOffset, true);

  const output = new Uint8Array(directoryOffset + directorySize + newEnd.length);
  let at = 0;
  for (const part of [...locals, ...centrals, newEnd]) {
    output.set(part, at);
    at += part.length;
  }
  return output;
}
