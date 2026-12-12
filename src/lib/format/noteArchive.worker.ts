/// <reference lib="webworker" />
/**
 * Unzips notebooks off the main thread: a large notebook takes a few hundred milliseconds to
 * unzip, which would freeze the page. The bytes are transferred back, not copied.
 */
import { unpackNote, unpackedBuffers, type UnpackedNote } from './noteArchive';
import { FormatError } from './protobuf';

export type UnpackRequest =
  { id: number; file: Blob } | { id: number; bytes: Uint8Array } | { id: number; url: string };

export type UnpackResponse =
  | { id: number; unpacked: UnpackedNote }
  | { id: number; failure: { message: string; isFormatError: boolean } };

const scope = self as unknown as DedicatedWorkerGlobalScope;

async function readRequestBytes(request: UnpackRequest): Promise<Uint8Array> {
  if ('bytes' in request) return request.bytes;
  if ('url' in request) {
    const response = await fetch(request.url);
    if (!response.ok) throw new Error(`could not be read (${response.status})`);
    return new Uint8Array(await response.arrayBuffer());
  }
  return new Uint8Array(await request.file.arrayBuffer());
}

scope.onmessage = async (event: MessageEvent<UnpackRequest>) => {
  const { id } = event.data;
  try {
    const unpacked = unpackNote(await readRequestBytes(event.data));
    const response: UnpackResponse = { id, unpacked };
    scope.postMessage(response, unpackedBuffers(unpacked));
  } catch (error) {
    const failure = {
      message: (error as Error).message,
      isFormatError: error instanceof FormatError,
    };
    const response: UnpackResponse = { id, failure };
    scope.postMessage(response);
  }
};
