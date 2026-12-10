/**
 * Unzips notebooks in a worker (`noteArchive.worker.ts`), so opening a large one does not freeze
 * the page. A file whose layout is not the known one rejects with a `FormatError`, as `unpackNote`
 * throws it.
 */
import type { UnpackedNote } from './noteArchive';
import type { UnpackRequest, UnpackResponse } from './noteArchive.worker';
import { FormatError } from './protobuf';

interface Pending {
  resolve: (unpacked: UnpackedNote) => void;
  reject: (error: Error) => void;
}

let worker: Worker | null = null;
let nextRequest = 1;
const pending = new Map<number, Pending>();

function settle(response: UnpackResponse): void {
  const request = pending.get(response.id);
  pending.delete(response.id);
  if (!request) return;
  if ('unpacked' in response) {
    request.resolve(response.unpacked);
    return;
  }
  const { message, isFormatError } = response.failure;
  request.reject(isFormatError ? new FormatError(message) : new Error(message));
}

/** Reject every waiting request and drop the worker; the next notebook starts a fresh one. */
function failAll(failed: Worker, error: Error): void {
  for (const request of pending.values()) request.reject(error);
  pending.clear();
  failed.terminate();
  if (worker === failed) worker = null;
}

/** The worker, started on first use and kept for the next notebook. */
function unpackWorker(): Worker {
  if (worker) return worker;
  const started = new Worker(new URL('./noteArchive.worker.ts', import.meta.url), {
    type: 'module',
  });
  started.onmessage = (event: MessageEvent<UnpackResponse>) => settle(event.data);
  started.onerror = (event) => {
    // A worker that cannot load reports a plain event without a message.
    const reason = event.message || 'it could not start';
    failAll(started, new Error(`the unzipping worker failed: ${reason}`));
  };
  // A reply that cannot be read names no request, so every waiting notebook fails.
  started.onmessageerror = () =>
    failAll(started, new Error('the unzipped notebook could not be passed back from the worker'));
  worker = started;
  return started;
}

/** Unzip a `.note` file off the main thread; see `unpackNote`. */
export function unpackNoteInWorker(file: Blob): Promise<UnpackedNote> {
  const id = nextRequest++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const request: UnpackRequest = { id, file };
    unpackWorker().postMessage(request);
  });
}
