/**
 * Memory bounds and release paths: decode-only archive entries are dropped after decoding, and the
 * geometry service bounds its cache and terminates idle workers.
 */
import { zipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ObjectKind, readUnpackedNote, type PageObject } from '../src/lib/format/note';
import { unpackNote } from '../src/lib/format/noteArchive';
import type { GeometryRequest, GeometryResponse } from '../src/lib/geometry/geometry.worker';
import type { ObjectGeometry } from '../src/lib/geometry/objects';
import { GeometryService } from '../src/lib/geometry/service';
import { noteArchive, objectMessage, pointsFile, utf8 } from './noteFixture';

function fakeGeometry(uuid: string, floatCount: number): ObjectGeometry {
  return {
    uuid,
    stroke: {
      coords: new Float32Array(floatCount),
      lengths: new Uint32Array([floatCount / 2]),
      bounds: { left: 0, top: 0, right: 10, bottom: 10 },
    },
    fills: [],
  };
}

function fakeObject(uuid: string): PageObject {
  return {
    uuid,
    kind: ObjectKind.Ballpoint,
    deleted: false,
    createdMs: 1000,
    modifiedMs: 2000,
    argb: 0xff000000,
    width: 4,
    lineStyle: 0,
    roundCorner: false,
    drawAtBottom: false,
    pointsFileId: null,
    bounds: { left: 0, top: 0, right: 10, bottom: 10 },
    transform: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
    brush: null,
    featureCollection: null,
    resource: null,
    shapeFillArgb: null,
    text: null,
    table: null,
    tags: null,
    tape: null,
    excerpt: null,
    transcript: null,
    overflow: null,
    points: null,
  };
}

describe('archive buffer release', () => {
  it('drops shape zips during unpack and decode-only entries after decoding', () => {
    const docId = 'doc-mem';
    const pageId = 'page-1';
    const strokeId = '00000000-0000-0000-0000-000000000001';
    const base = noteArchive(docId, [
      {
        id: pageId,
        objects: [objectMessage(strokeId, ObjectKind.Ballpoint, 0xff000000)],
        points: {
          p1: pointsFile([
            [
              strokeId,
              [
                [0, 0],
                [10, 10],
              ],
            ],
          ]),
        },
      },
    ]);
    // Add runtime resources alongside extra decode-only files to verify what stays vs goes.
    const unpackedBase = unpackNote(base);
    expect([...unpackedBase.files.keys()].some((path) => path.startsWith('shape/'))).toBe(false);
    expect(unpackedBase.objectLists.size).toBe(1);

    const extraZip = zipSync({
      [`${docId}/note/pb/note_info`]: unpackedBase.files.get('note/pb/note_info')!,
      [`${docId}/point/${pageId}/${pageId}#p1#points`]: unpackedBase.files.get(
        `point/${pageId}/${pageId}#p1#points`,
      )!,
      [`${docId}/shape/${pageId}#1#1000.zip`]: zipSync({
        list: [...unpackedBase.objectLists.values()][0],
      }),
      [`${docId}/extra/pb/extra`]: new Uint8Array([8, 1]),
      [`${docId}/document/${pageId}.template_json`]: utf8.encode('{}'),
      [`${docId}/template/json/${pageId}.template_json`]: utf8.encode('{}'),
      [`${docId}/resource/img/photo.png`]: new Uint8Array([137, 80, 78, 71]),
      [`${docId}/note/templateRes/bg.png`]: new Uint8Array([1, 2, 3]),
      [`${docId}/note/coverRes/cover.png`]: new Uint8Array([4, 5, 6]),
    });

    const unpacked = unpackNote(extraZip);
    const note = readUnpackedNote(unpacked);

    expect(note.pages).toHaveLength(1);
    expect(note.pages[0].objects[0].points).toHaveLength(2);
    expect(note.files.has('resource/img/photo.png')).toBe(true);
    expect(note.files.has('note/templateRes/bg.png')).toBe(true);
    expect(note.files.has('note/coverRes/cover.png')).toBe(true);
    expect(note.files.has(`template/json/${pageId}.template_json`)).toBe(true);
    expect(note.files.has('note/pb/note_info')).toBe(false);
    expect(note.files.has(`point/${pageId}/${pageId}#p1#points`)).toBe(false);
    expect(note.files.has('extra/pb/extra')).toBe(false);
    expect(note.files.has(`document/${pageId}.template_json`)).toBe(false);
  });
});

describe('GeometryService memory management', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function installFakeWorkers(floatCountPerObject: number) {
    let created = 0;
    let terminated = 0;
    let requests = 0;
    class FakeWorker {
      onmessage: ((event: MessageEvent<GeometryResponse>) => void) | null = null;
      onerror: ((event: ErrorEvent) => void) | null = null;
      constructor() {
        created++;
      }
      postMessage(message: GeometryRequest): void {
        requests++;
        const results = message.objects.map((object) =>
          fakeGeometry(object.uuid, floatCountPerObject),
        );
        queueMicrotask(() => {
          this.onmessage?.({
            data: { id: message.id, results, failures: [] },
          } as unknown as MessageEvent<GeometryResponse>);
        });
      }
      terminate(): void {
        terminated++;
      }
    }
    vi.stubGlobal('Worker', FakeWorker);
    return {
      get created() {
        return created;
      },
      get terminated() {
        return terminated;
      },
      get requests() {
        return requests;
      },
    };
  }

  it('evicts least recently used pieces geometry past the byte cap and does not cache union', async () => {
    // Each object is 100 float32s (400 bytes) + 1 uint32 (4 bytes) = 404 bytes.
    const stats = installFakeWorkers(100);
    const service = new GeometryService({ maxCacheBytes: 900, idleTerminateMs: 60_000 });
    const a = fakeObject('a');
    const b = fakeObject('b');
    const c = fakeObject('c');

    await service.geometry('note1', [a, b], 1, 'pieces');
    expect(stats.requests).toBe(1);
    // Touch 'a' so 'b' becomes least recently used.
    await service.geometry('note1', [a], 1, 'pieces');
    expect(stats.requests).toBe(1);
    // Adding 'c' exceeds 900 bytes (3 * 404 = 1212), so 'b' is evicted while 'a' and 'c' stay.
    await service.geometry('note1', [c], 1, 'pieces');
    expect(stats.requests).toBe(2);

    await service.geometry('note1', [a], 1, 'pieces');
    expect(stats.requests).toBe(2);
    await service.geometry('note1', [b], 1, 'pieces');
    expect(stats.requests).toBe(3);

    // Union export geometry is returned without polluting the long-lived cache.
    const firstUnion = await service.geometry('note1', [a], 1, 'union');
    expect(firstUnion.geometry.has('a')).toBe(true);
    expect(stats.requests).toBe(4);
    await service.geometry('note1', [a], 1, 'union');
    expect(stats.requests).toBe(5);

    service.forget('note1');
  });

  it('uses two workers for on-screen geometry and up to four for exports', async () => {
    vi.stubGlobal('navigator', { hardwareConcurrency: 8 });
    const stats = installFakeWorkers(10);
    const service = new GeometryService({ idleTerminateMs: 60_000 });
    const manyObjects = (prefix: string) =>
      Array.from({ length: 400 }, (_, index) => fakeObject(`${prefix}${index}`));

    await service.geometry('note1', manyObjects('shown'), 1, 'pieces');
    expect(stats.created).toBe(2);

    await service.geometry('note1', manyObjects('exported'), 1, 'union');
    expect(stats.created).toBe(4);

    service.forget('note1');
  });

  it('terminates workers when the last note closes and after sitting idle', async () => {
    vi.useFakeTimers();
    const stats = installFakeWorkers(10);
    const service = new GeometryService({ idleTerminateMs: 500 });

    await service.geometry('note1', [fakeObject('a')], 1, 'pieces');
    expect(stats.created).toBe(1);
    expect(stats.terminated).toBe(0);

    // Closing the last open note frees workers immediately.
    service.forget('note1');
    expect(stats.terminated).toBe(1);

    // Next work spawns fresh workers, which terminate after the idle timeout.
    await service.geometry('note2', [fakeObject('b')], 1, 'pieces');
    expect(stats.created).toBe(2);
    expect(stats.terminated).toBe(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(stats.terminated).toBe(2);
  });
});
