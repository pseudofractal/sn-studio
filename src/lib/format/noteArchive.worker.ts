/// <reference lib="webworker" />
/**
 * Unzips notebooks off the main thread: a large notebook takes a few hundred milliseconds to
 * unzip, which would freeze the page. The bytes are transferred back, not copied.
 */
import { unpackNote, unpackedBuffers, type UnpackedNote } from './noteArchive';
import { FormatError } from './protobuf';

export interface UnpackRequest {
  id: number;
  file: Blob;
}

export type UnpackResponse =
  | { id: number; unpacked: UnpackedNote }
  | { id: number; failure: { message: string; isFormatError: boolean } };

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = async (event: MessageEvent<UnpackRequest>) => {
  const { id, file } = event.data;
  try {
    const unpacked = unpackNote(new Uint8Array(await file.arrayBuffer()));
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
