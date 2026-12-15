/**
 * A small pool of geometry workers with a cache. Geometry depends only on the object, the width
 * scale and the quality, so results are cached under that key and reused across colour, filter and
 * print changes.
 */
import { IDENTITY, type Affine, type PageObject } from '../format/note';
import type { GeometryRequest, GeometryResponse } from './geometry.worker';
import type { FlatRings, GeometryFailure, GeometryQuality, ObjectGeometry } from './objects';

/**
 * Workers for exports, which the user waits on: halving them made a 78-page PDF export about 40%
 * slower with no lower peak memory.
 */
const MAX_WORKERS = 4;
/** Workers for on-screen geometry, fewer to keep memory low while reading. */
const ON_SCREEN_WORKERS = 2;
/** Objects per request: small enough to spread work, large enough to amortise messaging. */
const OBJECTS_PER_REQUEST = 40;
/**
 * Maximum typed-array bytes held in the on-screen (`pieces`) geometry cache before the least
 * recently used objects are dropped. `union` export geometry is never retained in this cache.
 */
export const GEOMETRY_CACHE_MAX_BYTES = 16 * 1024 * 1024;
/** Stop idle geometry workers after this pause so their isolates return memory to the OS. */
const IDLE_TERMINATE_MS = 8_000;
/** Separates an object's UUID from its transform in a cache key; UUIDs never hold it. */
const TRANSFORM_MARK = '~';

interface Pending {
  resolve: (response: GeometryResponse) => void;
  reject: (error: Error) => void;
}

interface CacheEntry {
  value: ObjectGeometry;
  bytes: number;
}

export interface GeometryBatch {
  geometry: Map<string, ObjectGeometry>;
  failures: GeometryFailure[];
}

function flatRingsBytes(rings: FlatRings): number {
  return rings.coords.byteLength + rings.lengths.byteLength;
}

function geometryBytes(geometry: ObjectGeometry): number {
  let bytes = flatRingsBytes(geometry.stroke);
  for (const fill of geometry.fills) bytes += flatRingsBytes(fill.rings);
  if (geometry.hatch) bytes += flatRingsBytes(geometry.hatch);
  return bytes;
}

export class GeometryService {
  private workers: Worker[] = [];
  private readonly maxWorkers: number;
  private readonly maxCacheBytes: number;
  private readonly idleTerminateMs: number;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private nextWorker = 0;
  private nextRequest = 1;
  private pending = new Map<number, Pending>();
  private cache = new Map<string, CacheEntry>();
  private cacheBytes = 0;
  private failures = new Map<string, GeometryFailure>();

  constructor(options: { maxCacheBytes?: number; idleTerminateMs?: number } = {}) {
    const available = typeof navigator === 'undefined' ? 2 : navigator.hardwareConcurrency || 2;
    this.maxWorkers = Math.max(1, Math.min(MAX_WORKERS, available - 1));
    this.maxCacheBytes = options.maxCacheBytes ?? GEOMETRY_CACHE_MAX_BYTES;
    this.idleTerminateMs = options.idleTerminateMs ?? IDLE_TERMINATE_MS;
  }

  private cancelIdleTermination(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private scheduleIdleTermination(): void {
    this.cancelIdleTermination();
    if (this.pending.size > 0 || this.workers.length === 0) return;
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      if (this.pending.size === 0) this.terminateWorkers();
    }, this.idleTerminateMs);
  }

  /** Terminate every worker isolate and clear the pool; the next request spawns fresh ones. */
  terminateWorkers(): void {
    this.cancelIdleTermination();
    for (const worker of this.workers) worker.terminate();
    this.workers = [];
    this.nextWorker = 0;
  }

  /** Spawn geometry workers lazily on first use so startup does not pay for idle worker isolates. */
  private ensureWorkers(needed: number): void {
    this.cancelIdleTermination();
    const target = Math.min(this.maxWorkers, Math.max(1, needed));
    while (this.workers.length < target) {
      const worker = new Worker(new URL('./geometry.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (event: MessageEvent<GeometryResponse>) => {
        const pending = this.pending.get(event.data.id);
        this.pending.delete(event.data.id);
        this.scheduleIdleTermination();
        pending?.resolve(event.data);
      };
      worker.onerror = (event) => {
        const error = new Error(`geometry worker failed: ${event.message}`);
        for (const pending of this.pending.values()) pending.reject(error);
        this.pending.clear();
        this.terminateWorkers();
      };
      this.workers.push(worker);
    }
  }

  /**
   * Geometry is in page space, so an object moved or resized by an edit (see `edit/layers.ts`)
   * has its own: the key carries the transform unless it is the identity. The Drive copy and the
   * edited notebook then share the outlines of every object the edits leave alone.
   */
  private key(
    noteKey: string,
    uuid: string,
    widthScale: number,
    quality: GeometryQuality,
    transform: Affine = IDENTITY,
  ) {
    const { a, b, c, d, e, f } = transform;
    const isIdentity = a === 1 && b === 0 && c === 0 && d === 0 && e === 1 && f === 0;
    const placement = isIdentity ? '' : `${TRANSFORM_MARK}${[a, b, c, d, e, f].join(',')}`;
    return `${noteKey}/${uuid}${placement}@${widthScale}/${quality}`;
  }

  /** The object UUID a cache key names. */
  private keyUuid(key: string, prefix: string): string {
    const rest = key.slice(prefix.length, key.lastIndexOf('@'));
    const mark = rest.indexOf(TRANSFORM_MARK);
    return mark < 0 ? rest : rest.slice(0, mark);
  }

  private getCached(key: string): ObjectGeometry | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    // Promote on hit so eviction drops the least recently used objects first.
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry.value;
  }

  private setCached(key: string, value: ObjectGeometry): void {
    const previous = this.cache.get(key);
    if (previous) {
      this.cacheBytes -= previous.bytes;
      this.cache.delete(key);
    }
    const bytes = geometryBytes(value);
    this.cache.set(key, { value, bytes });
    this.cacheBytes += bytes;
    for (const [oldestKey, oldest] of this.cache) {
      if (this.cacheBytes <= this.maxCacheBytes || this.cache.size <= 1) break;
      this.cache.delete(oldestKey);
      this.cacheBytes -= oldest.bytes;
    }
  }

  private deleteCached(key: string): void {
    const entry = this.cache.get(key);
    if (!entry) return;
    this.cacheBytes -= entry.bytes;
    this.cache.delete(key);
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
    const cacheable = quality === 'pieces';
    const geometry = new Map<string, ObjectGeometry>();
    const failuresByUuid = new Map<string, GeometryFailure>();
    const missing: PageObject[] = [];
    for (const object of objects) {
      if (cacheable) {
        const key = this.key(noteKey, object.uuid, widthScale, quality, object.transform);
        const cached = this.getCached(key);
        if (cached) {
          geometry.set(object.uuid, cached);
          continue;
        }
        const failure = this.failures.get(key);
        if (failure) {
          failuresByUuid.set(object.uuid, failure);
          continue;
        }
      }
      missing.push(object);
    }
    const transforms = new Map(missing.map((object) => [object.uuid, object.transform]));
    const keyOf = (uuid: string) =>
      this.key(noteKey, uuid, widthScale, quality, transforms.get(uuid));
    let done = objects.length - missing.length;
    onProgress?.(objects.length ? done / objects.length : 1);
    const chunks: PageObject[][] = [];
    for (let start = 0; start < missing.length; start += OBJECTS_PER_REQUEST) {
      chunks.push(missing.slice(start, start + OBJECTS_PER_REQUEST));
    }
    const workerLimit = cacheable ? ON_SCREEN_WORKERS : this.maxWorkers;
    if (chunks.length > 0) this.ensureWorkers(Math.min(chunks.length, workerLimit));
    await Promise.all(
      chunks.map(async (chunk) => {
        const response = await this.request(chunk, widthScale, quality);
        for (const result of response.results) {
          geometry.set(result.uuid, result);
          if (cacheable) this.setCached(keyOf(result.uuid), result);
        }
        for (const failure of response.failures) {
          failuresByUuid.set(failure.uuid, failure);
          if (cacheable) this.failures.set(keyOf(failure.uuid), failure);
        }
        done += chunk.length;
        onProgress?.(done / objects.length);
      }),
    );
    const failures: GeometryFailure[] = [];
    for (const object of objects) {
      const failure = failuresByUuid.get(object.uuid);
      if (failure) failures.push(failure);
    }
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
    if (quality !== 'pieces') return;
    this.setCached(this.key(noteKey, geometry.uuid, widthScale, quality), geometry);
  }

  /** Forget what was computed for these objects of a note, because they changed. */
  forgetObjects(noteKey: string, uuids: ReadonlySet<string>): void {
    if (!uuids.size) return;
    const prefix = `${noteKey}/`;
    for (const key of [...this.cache.keys()]) {
      if (!key.startsWith(prefix)) continue;
      if (uuids.has(this.keyUuid(key, prefix))) this.deleteCached(key);
    }
    for (const key of [...this.failures.keys()]) {
      if (!key.startsWith(prefix)) continue;
      if (uuids.has(this.keyUuid(key, prefix))) this.failures.delete(key);
    }
  }

  /** Forget everything computed for a note (when it is closed). */
  forget(noteKey: string): void {
    const prefix = `${noteKey}/`;
    for (const key of [...this.cache.keys()]) {
      if (key.startsWith(prefix)) this.deleteCached(key);
    }
    for (const key of [...this.failures.keys()]) {
      if (key.startsWith(prefix)) this.failures.delete(key);
    }
    if (this.cache.size === 0 && this.pending.size === 0) this.terminateWorkers();
  }
}
