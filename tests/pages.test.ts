/**
 * Deleting, restoring and moving pages in the page list, with undo. Pages leave the view and the
 * exports only; the notebooks are not changed.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { noteArchive } from './noteFixture';

// The studio starts geometry workers, which tests do not need.
class StubWorker {
  onmessage: unknown = null;
  onerror: unknown = null;
  postMessage(): void {}
  terminate(): void {}
}
vi.stubGlobal('Worker', StubWorker);
// The app unzips notebooks in a worker; the tests unzip them here.
vi.mock('../src/lib/format/unpackInWorker', async () => {
  const { unpackNote } = await import('../src/lib/format/noteArchive');
  return {
    unpackNoteInWorker: async (file: Blob) => unpackNote(new Uint8Array(await file.arrayBuffer())),
  };
});
const { studio, pageKey } = await import('../src/lib/studio.svelte');

async function openNote(id: string, pageCount: number): Promise<string> {
  const pages = Array.from({ length: pageCount }, (_, index) => ({
    id: `${id}-page-${index + 1}`,
    objects: [],
  }));
  const bytes = new Uint8Array(noteArchive(id, pages));
  const file = new File([bytes], `${id}.note`);
  const [open] = await studio.open([{ file, origin: { kind: 'file', path: file.name } }]);
  return open.key;
}

/** The page list as `note:page number` labels. */
function order(): string[] {
  return studio.pages.map((ref) => `${studio.note(ref.noteKey)?.fileName}:${ref.pageIndex + 1}`);
}

function keysOf(...positions: number[]): Set<string> {
  return new Set(positions.map((position) => pageKey(studio.pages[position])));
}

beforeEach(() => {
  for (const open of [...studio.notes]) studio.close(open.key);
});

describe('page list', () => {
  it('deletes pages from the list only, and undo and redo bring them back and remove them', async () => {
    const noteKey = await openNote('a', 4);
    studio.currentPage = 3;
    expect(studio.deletePages(keysOf(1, 2))).toBe(true);
    expect(order()).toEqual(['a.note:1', 'a.note:4']);
    expect(studio.deletedPageCount(noteKey)).toBe(2);
    expect(studio.note(noteKey)?.note.pages).toHaveLength(4);
    // The page shown before stays shown.
    expect(studio.currentPage).toBe(1);
    studio.undo();
    expect(order()).toEqual(['a.note:1', 'a.note:2', 'a.note:3', 'a.note:4']);
    expect(studio.currentPage).toBe(3);
    studio.redo();
    expect(order()).toEqual(['a.note:1', 'a.note:4']);
  });

  it('keeps at least one page', async () => {
    await openNote('a', 2);
    expect(studio.deletePages(keysOf(0, 1))).toBe(false);
    expect(order()).toHaveLength(2);
  });

  it('restores deleted pages after the page before them in the notebook', async () => {
    const noteKey = await openNote('a', 5);
    studio.deletePages(keysOf(1, 3));
    studio.movePagesTo(keysOf(2), 'top');
    expect(order()).toEqual(['a.note:5', 'a.note:1', 'a.note:3']);
    studio.restoreDeletedPages(noteKey);
    expect(order()).toEqual(['a.note:5', 'a.note:1', 'a.note:2', 'a.note:3', 'a.note:4']);
    expect(studio.deletedPageCount(noteKey)).toBe(0);
  });

  it('moves picked pages to the top or bottom in their order, undoably', async () => {
    await openNote('a', 4);
    studio.movePagesTo(keysOf(1, 3), 'bottom');
    expect(order()).toEqual(['a.note:1', 'a.note:3', 'a.note:2', 'a.note:4']);
    studio.movePage(0, 2);
    expect(order()).toEqual(['a.note:3', 'a.note:2', 'a.note:1', 'a.note:4']);
    studio.undo();
    studio.undo();
    expect(order()).toEqual(['a.note:1', 'a.note:2', 'a.note:3', 'a.note:4']);
  });

  it('forgets a closed notebook in the page history', async () => {
    await openNote('a', 2);
    const second = await openNote('b', 2);
    studio.deletePages(keysOf(0, 3));
    expect(order()).toEqual(['a.note:2', 'b.note:1']);
    studio.close(second);
    expect(order()).toEqual(['a.note:2']);
    studio.undo();
    expect(order()).toEqual(['a.note:1', 'a.note:2']);
    expect(studio.canUndo).toBe(false);
  });
});
