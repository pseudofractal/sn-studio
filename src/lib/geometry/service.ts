/**
 * A small pool of geometry workers with a cache. Geometry depends only on the object, the width
 * scale and the quality, so results are cached under that key and reused across colour, filter and
 * print changes.
 */
import type { PageObject } from '../format/note';
import type { GeometryRequest, GeometryResponse } from './geometry.worker';
import type { GeometryFailure, GeometryQuality, ObjectGeometry } from './objects';

const MAX_WORKERS = 4;
/** Objects per request: small enough to spread work, large enough to amortise messaging. */
const OBJECTS_PER_REQUEST = 40;

interface Pending {
  resolve: (response: GeometryResponse) => void;
  reject: (error: Error) => void;
}

export interface GeometryBatch {
  geometry: Map<string, ObjectGeometry>;
  failures: GeometryFailure[];
}

export class GeometryService {
  private workers: Worker[] = [];
  private readonly maxWorkers: number;
  private nextWorker = 0;
  private nextRequest = 1;
  private pending = new Map<number, Pending>();
  private cache = new Map<string, ObjectGeometry>();
  private failures = new Map<string, GeometryFailure>();

  constructor() {
    const available = typeof navigator === 'undefined' ? 2 : navigator.hardwareConcurrency || 2;
    this.maxWorkers = Math.max(1, Math.min(MAX_WORKERS, available - 1));
  }

  /** Spawn geometry workers lazily on first use so startup does not pay for idle worker isolates. */
  private ensureWorkers(needed: number): void {
    const target = Math.min(this.maxWorkers, Math.max(1, needed));
    while (this.workers.length < target) {
      const worker = new Worker(new URL('./geometry.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (event: MessageEvent<GeometryResponse>) => {
        const pending = this.pending.get(event.data.id);
        this.pending.delete(event.data.id);
        pending?.resolve(event.data);
      };
      worker.onerror = (event) => {
        const error = new Error(`geometry worker failed: ${event.message}`);
        for (const pending of this.pending.values()) pending.reject(error);
        this.pending.clear();
      };
      this.workers.push(worker);
    }
  }

  private key(noteKey: string, uuid: string, widthScale: number, quality: GeometryQuality) {
    return `${noteKey}/${uuid}@${widthScale}/${quality}`;
  }

  private request(objects: PageObject[], widthScale: number, quality: GeometryQuality) {
    this.ensureWorkers(1);
    const id = this.nextRequest++;
    const worker = this.workers[this.nextWorker];
    this.nextWorker = (this.nextWorker + 1) % this.workers.length;
    return new Promise<GeometryResponse>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const message: GeometryRequest = { id, objects, widthScale, quality };
      worker.postMessage(message);
    });
  }

  /**
   * Geometry for the objects, computing what is not cached. `onProgress` receives the fraction of
   * objects done. Failures are returned, not thrown, so one odd object does not hide a page.
   */
  async geometry(
    noteKey: string,
    objects: PageObject[],
    widthScale: number,
    quality: GeometryQuality,
    onProgress?: (fraction: number) => void,
  ): Promise<GeometryBatch> {
    const keys = objects.map((object) => this.key(noteKey, object.uuid, widthScale, quality));
    const missing = objects.filter(
      (_, index) => !this.cache.has(keys[index]) && !this.failures.has(keys[index]),
    );
    let done = objects.length - missing.length;
    onProgress?.(objects.length ? done / objects.length : 1);
    const chunks: PageObject[][] = [];
    for (let start = 0; start < missing.length; start += OBJECTS_PER_REQUEST) {
      chunks.push(missing.slice(start, start + OBJECTS_PER_REQUEST));
    }
    if (chunks.length > 0) this.ensureWorkers(chunks.length);
    await Promise.all(
      chunks.map(async (chunk) => {
        const response = await this.request(chunk, widthScale, quality);
        for (const result of response.results) {
          this.cache.set(this.key(noteKey, result.uuid, widthScale, quality), result);
        }
        for (const failure of response.failures) {
          this.failures.set(this.key(noteKey, failure.uuid, widthScale, quality), failure);
        }
        done += chunk.length;
        onProgress?.(done / objects.length);
      }),
    );
    const geometry = new Map<string, ObjectGeometry>();
    const failures: GeometryFailure[] = [];
    objects.forEach((object, index) => {
      const cached = this.cache.get(keys[index]);
      if (cached) geometry.set(object.uuid, cached);
      const failure = this.failures.get(keys[index]);
      if (failure) failures.push(failure);
    });
    return { geometry, failures };
  }

  /**
   * Keep geometry computed elsewhere (a stroke drawn on screen, outlined as it was written), so the
   * page can show it without waiting for a worker.
   */
  remember(
    noteKey: string,
    geometry: ObjectGeometry,
    widthScale: number,
    quality: GeometryQuality,
  ): void {
    this.cache.set(this.key(noteKey, geometry.uuid, widthScale, quality), geometry);
  }

  /** Forget what was computed for these objects of a note, because they changed. */
  forgetObjects(noteKey: string, uuids: ReadonlySet<string>): void {
    if (!uuids.size) return;
    const prefix = `${noteKey}/`;
    for (const map of [this.cache, this.failures] as Map<string, unknown>[]) {
      for (const key of [...map.keys()]) {
        if (!key.startsWith(prefix)) continue;
        if (uuids.has(key.slice(prefix.length, key.lastIndexOf('@')))) map.delete(key);
      }
    }
  }

  /** Forget everything computed for a note (when it is closed). */
  forget(noteKey: string): void {
    for (const map of [this.cache, this.failures] as Map<string, unknown>[]) {
      for (const key of [...map.keys()]) if (key.startsWith(`${noteKey}/`)) map.delete(key);
    }
  }
}
