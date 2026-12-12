/**
 * Unzips notebooks in a worker (`noteArchive.worker.ts`), so opening a large one does not freeze
 * the page. A file whose layout is not the known one rejects with a `FormatError`, as `unpackNote`
 * throws it.
 */
import type { UnpackedNote } from './noteArchive';
import type { UnpackRequest, UnpackResponse } from './noteArchive.worker';
import { FormatError } from './protobuf';

/** Stop the unpack worker once it sits idle so its unzip heap is returned to the OS. */
const IDLE_TERMINATE_MS = 2_000;

export type UnpackSource = Blob | Uint8Array | { url: string };

interface Pending {
  resolve: (unpacked: UnpackedNote) => void;
  reject: (error: Error) => void;
}

let worker: Worker | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let nextRequest = 1;
const pending = new Map<number, Pending>();

function cancelIdleTermination(): void {
  if (idleTimer !== null) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function scheduleIdleTermination(): void {
  cancelIdleTermination();
  if (pending.size > 0 || !worker) return;
  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (pending.size > 0 || !worker) return;
    worker.terminate();
    worker = null;
  }, IDLE_TERMINATE_MS);
}

function settle(response: UnpackResponse): void {
  const request = pending.get(response.id);
  pending.delete(response.id);
  scheduleIdleTermination();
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
  cancelIdleTermination();
  for (const request of pending.values()) request.reject(error);
  pending.clear();
  failed.terminate();
  if (worker === failed) worker = null;
}

/** The worker, started on first use and terminated once idle. */
function unpackWorker(): Worker {
  cancelIdleTermination();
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
export function unpackNoteInWorker(source: UnpackSource): Promise<UnpackedNote> {
  const id = nextRequest++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const active = unpackWorker();
    if (source instanceof Uint8Array) {
      const request: UnpackRequest = { id, bytes: source };
      const transferable =
        source.byteOffset === 0 && source.byteLength === source.buffer.byteLength
          ? [source.buffer as ArrayBuffer]
          : [];
      active.postMessage(request, transferable);
      return;
    }
    const request: UnpackRequest = 'url' in source ? { id, url: source.url } : { id, file: source };
    active.postMessage(request);
  });
}
