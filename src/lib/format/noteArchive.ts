/**
 * Unzipping a `.note` file: the archive, the export wrapper newer app versions add, and the object
 * list zipped inside each `shape/` member. It is kept apart from the decoder (`note.ts`) so that a
 * worker can unzip without loading the decoder; see `unpackInWorker.ts`.
 */
import { unzipSync } from 'fflate';
import { FormatError } from './protobuf';

const EXPORT_WRAPPER_INFO = 'extraInfo';
/** Members under this folder each hold a zip with one page's object list. */
const OBJECT_LIST_FOLDER = 'shape/';

export interface UnpackedNote {
  /** The folder every member sits in: the notebook's ID. */
  root: string;
  /** Archive members by their path below `root`. */
  files: Map<string, Uint8Array>;
  /** The object list each `shape/` member holds, unzipped, by the member's path. */
  objectLists: Map<string, Uint8Array>;
  /** The export wrapper's version: 'none' without a wrapper, 'missing' when it names none. */
  wrapper: number | 'none' | 'missing';
}

function withoutDirectories(entries: Record<string, Uint8Array>): Map<string, Uint8Array> {
  return new Map(Object.entries(entries).filter(([name]) => !name.endsWith('/')));
}

/**
 * Newer app versions export a wrapper zip holding `extraInfo` (`{"version": 2}`), the real note as
 * `<title>.note`, and shelf-cover metadata that rendering does not need. A wrapper of another
 * version is read the same way while its layout still fits; the decoder reports the version.
 */
function openArchive(data: Uint8Array): {
  archive: Map<string, Uint8Array>;
  wrapper: UnpackedNote['wrapper'];
} {
  const archive = withoutDirectories(unzipSync(data));
  const wrapperInfo = archive.get(EXPORT_WRAPPER_INFO);
  if (!wrapperInfo) return { archive, wrapper: 'none' };
  const version = (JSON.parse(new TextDecoder().decode(wrapperInfo)) as { version?: number })
    .version;
  const innerNotes = [...archive.keys()].filter(
    (name) => !name.includes('/') && name.endsWith('.note'),
  );
  if (innerNotes.length !== 1) {
    throw new FormatError(`export wrapper should hold one .note, found ${innerNotes.length}`);
  }
  const innerBytes = archive.get(innerNotes[0])!;
  archive.clear();
  const inner = withoutDirectories(unzipSync(innerBytes));
  return { archive: inner, wrapper: version ?? 'missing' };
}

function documentRoot(archive: Map<string, Uint8Array>): string {
  const roots = new Set([...archive.keys()].map((name) => name.split('/')[0]));
  if (roots.size !== 1) throw new FormatError(`expected one document folder, found ${roots.size}`);
  return [...roots][0];
}

/** Unzip a `.note` file. Throws FormatError when the archive's layout is not the known one. */
export function unpackNote(data: Uint8Array): UnpackedNote {
  const { archive, wrapper } = openArchive(data);
  const root = documentRoot(archive);
  const files = new Map(
    [...archive].map(([name, bytes]) => [name.slice(root.length + 1), bytes] as const),
  );
  const objectLists = new Map<string, Uint8Array>();
  for (const [name, bytes] of files) {
    if (!name.startsWith(OBJECT_LIST_FOLDER)) continue;
    const inner = withoutDirectories(unzipSync(bytes));
    if (inner.size !== 1) throw new FormatError(`${name}: expected one object list`);
    objectLists.set(name, [...inner.values()][0]);
    // Drop the zipped copy once unzipped so it is neither held twice nor sent across threads.
    files.delete(name);
  }
  return { root, files, objectLists, wrapper };
}

/** The buffers holding an unpacked note's bytes, so it can be transferred to another thread. */
export function unpackedBuffers(unpacked: UnpackedNote): ArrayBuffer[] {
  const buffers = new Set<ArrayBuffer>();
  for (const bytes of [...unpacked.files.values(), ...unpacked.objectLists.values()]) {
    buffers.add(bytes.buffer as ArrayBuffer);
  }
  return [...buffers];
}
