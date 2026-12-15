/**
 * Opening and closing notebooks, from wherever they come: `.note` files chosen, dropped or on the
 * recent shelf, and notebooks in the StarNote sync folder. Every notebook takes the same path
 * once read: it opens in the studio, its edit journal is replayed onto it, and the recent shelf
 * remembers it with the page it was left on and a picture of that page.
 */
import {
  desktop,
  type LocalFile,
  type NotebookOrigin,
  type RecentNotebook,
  type RecentPage,
} from './desktop/api';
// The sync library opens its notebooks through this module too; neither uses the other while
// loading, so the import cycle is safe.
import { syncLibrary } from './desktop/syncLibrary.svelte';
import type { Note } from './format/note';
import { journal } from './journal.svelte';
import type { OpenNote } from './render/scene';
import { studio } from './studio.svelte';

/** Wide enough for the start page's large picture of the notebook opened last. */
const COVER_WIDTH_PX = 480;
const PAGE_UNITS_PER_INCH = 254;
/** Covers are drawn a moment after opening, once the page itself is on screen. */
const COVER_DELAY_MS = 1_500;
/** The page a notebook was left on is kept once the reader stays on it this long. */
const PLACE_SETTLE_MS = 2_000;

type RecentEntry = Omit<RecentNotebook, 'coverUrl' | 'isMissing'>;

function recentId(open: OpenNote): string {
  if (open.note.uuid) return open.note.uuid;
  return open.origin.kind === 'file' ? open.origin.path : open.origin.notebookId;
}

/** StarNote's backups end their names in the time they were made: `_2026-12-11_09_05_03`. */
const BACKUP_STAMP = /_\d{4}-\d{2}-\d{2}_\d{2}_\d{2}_\d{2}$/;

/** The notebook's name, without `.note` or the time a backup was made. */
export function notebookName(open: OpenNote): string {
  return open.fileName.replace(/\.note$/i, '').replace(BACKUP_STAMP, '');
}

function recentEntry(open: OpenNote): RecentEntry {
  return {
    id: recentId(open),
    origin: open.origin,
    title: notebookName(open),
    pageCount: open.note.pages.length,
    openedAt: Date.now(),
  };
}

/** Show the page the notebook was left on; returns its index, or 0 when the page is gone. */
function reopenAt(open: OpenNote, place: RecentPage): number {
  const pageIndex = open.note.pages.findIndex((page) => page.uuid === place.uuid);
  if (pageIndex < 0) return 0;
  studio.showPage(open.key, place.uuid);
  return pageIndex;
}

async function drawCover(open: OpenNote, pageIndex: number): Promise<Uint8Array | null> {
  const page = open.note.pages[pageIndex];
  if (!page || !studio.note(open.key)) return null;
  const dpi = COVER_WIDTH_PX / (page.width / PAGE_UNITS_PER_INCH);
  const { exportPages } = await import('./export');
  const result = await exportPages(
    studio.geometry,
    [{ open, pageIndex, removed: studio.removedFor(open.key) }],
    $state.snapshot(studio.settings),
    { format: 'png', dpi, svgLayers: false, baseName: 'cover' },
    () => undefined,
  );
  return new Uint8Array(await result.blob.arrayBuffer());
}

class Notebooks {
  /** The recent shelf, most recently opened first. */
  recent = $state.raw<RecentNotebook[]>([]);

  /** Read the recent shelf; call once at start. */
  async load(): Promise<void> {
    this.recent = await desktop().recentNotebooks();
  }

  /** Ask for `.note` files and open them. */
  async choose(): Promise<void> {
    await this.openLocal(await desktop().chooseNotes());
  }

  /** Open `.note` files the system asked to open. */
  async openRequested(files: LocalFile[]): Promise<void> {
    await this.openLocal(files);
  }

  /** Open `.note` files dropped on the window; returns the files that were not notes. */
  async openDropped(files: File[]): Promise<File[]> {
    const others: File[] = [];
    const notes: LocalFile[] = [];
    for (const file of files) {
      const local = /\.note$/i.test(file.name) ? await desktop().droppedNote(file) : null;
      if (local) notes.push(local);
      else others.push(file);
    }
    await this.openLocal(notes);
    return others;
  }

  async openRecent(entry: RecentNotebook): Promise<void> {
    if (entry.origin.kind === 'sync') {
      await syncLibrary.openById(entry.origin.notebookId, entry.title);
      return;
    }
    const local = await desktop().noteFile(entry.origin.path);
    if (!local) {
      studio.report('error', `${entry.title} is no longer at ${entry.origin.path}.`);
      this.recent = await desktop().forgetNotebook(entry.id);
      return;
    }
    await this.openLocal([local]);
  }

  private async openLocal(files: LocalFile[]): Promise<void> {
    // A file open already is shown again rather than opened twice.
    const openAt = (path: string) =>
      studio.notes.find((open) => open.origin.kind === 'file' && open.origin.path === path);
    const fresh = files.filter((file) => !openAt(file.path));
    const shownAgain = files.findLast((file) => openAt(file.path));
    if (shownAgain && !fresh.length) studio.showNote(openAt(shownAgain.path)!.key);
    if (!fresh.length) return;
    const opened = await studio.showOpening(
      fresh.map((file) => file.name),
      () =>
        studio.open(
          fresh.map((local) => ({
            url: local.url,
            fileName: local.name,
            origin: { kind: 'file', path: local.path } satisfies NotebookOrigin,
          })),
        ),
    );
    for (const open of opened) await this.adopt(open);
  }

  /** Show a notebook read from the sync folder; it then takes the same path as a file. */
  async openSynced(
    fileName: string,
    note: Note,
    notebookId: string,
    noteFile: () => Promise<Uint8Array>,
  ): Promise<OpenNote> {
    const open = studio.openSynced(fileName, note, notebookId, noteFile);
    await this.adopt(open);
    return open;
  }

  /** Replay the notebook's journal and remember it on the recent shelf. */
  private async adopt(open: OpenNote): Promise<void> {
    this.adopting.add(open.key);
    try {
      await this.restore(open);
    } finally {
      this.adopting.delete(open.key);
    }
  }

  private async restore(open: OpenNote): Promise<void> {
    try {
      await journal.attach(open);
    } catch (error) {
      studio.report(
        'error',
        `${open.fileName}: kept edits could not be read, so new edits are not kept either: ${(error as Error).message}`,
      );
    }
    const previous = this.recent.find((notebook) => notebook.id === recentId(open));
    const entry: RecentEntry = { ...recentEntry(open), lastPage: previous?.lastPage };
    this.recent = await desktop().rememberNotebook(entry, null);
    const pageIndex = previous?.lastPage ? reopenAt(open, previous.lastPage) : 0;
    setTimeout(() => {
      const save = () => void this.rememberPlace(open.key, pageIndex);
      if (typeof requestIdleCallback === 'function') requestIdleCallback(save, { timeout: 5_000 });
      else save();
    }, COVER_DELAY_MS);
  }

  /** Notebooks still opening: their first page shows before the page they were left on. */
  private adopting = new Set<string>();
  private placeTimer: ReturnType<typeof setTimeout> | undefined;

  /** The reader is on this page; keep it as the notebook's place once they stay a moment. */
  notePlace(noteKey: string, pageIndex: number): void {
    clearTimeout(this.placeTimer);
    if (this.adopting.has(noteKey)) return;
    this.placeTimer = setTimeout(
      () => void this.rememberPlace(noteKey, pageIndex),
      PLACE_SETTLE_MS,
    );
  }

  /** Keep the page a notebook is on, with a picture of it, at the front of the recent shelf. */
  private async rememberPlace(noteKey: string, pageIndex: number): Promise<void> {
    const open = studio.note(noteKey);
    const page = open?.note.pages[pageIndex];
    if (!open || !page) return;
    const entry: RecentEntry = {
      ...recentEntry(open),
      lastPage: { uuid: page.uuid, number: pageIndex + 1 },
    };
    try {
      const cover = await drawCover(open, pageIndex);
      this.recent = await desktop().rememberNotebook(entry, cover);
    } catch (error) {
      // The shelf works without a cover; say why it is missing.
      console.warn(`No cover for ${open.fileName}:`, error);
      this.recent = await desktop().rememberNotebook(entry, null);
    }
  }

  /**
   * Write the notebook with its edits as a whole `.note` into the save folder, named like
   * StarNote's backups. Returns where it went and what the file could not hold.
   */
  async saveCopy(noteKey: string): Promise<{ path: string; problems: string[] }> {
    const open = studio.note(noteKey);
    if (!open) throw new Error('the notebook is no longer open');
    const revision = studio.revisions[noteKey] ?? 0;
    const { exportNoteFiles } = await import('./export');
    const result = await exportNoteFiles(
      [studio.editedSource(open)],
      $state.snapshot(studio.settings),
      { baseName: notebookName(open), deleteHidden: false },
    );
    const bytes = new Uint8Array(await result.blob.arrayBuffer());
    const path = await desktop().saveNoteCopy(notebookName(open), bytes);
    studio.markSaved(noteKey, revision);
    return { path, problems: result.problems };
  }

  /** Close a notebook once its waiting edits are written. */
  async close(noteKey: string): Promise<void> {
    await journal.flush();
    studio.close(noteKey);
    syncLibrary.close(noteKey);
    await journal.detach(noteKey);
  }

  async forget(id: string): Promise<void> {
    this.recent = await desktop().forgetNotebook(id);
  }

  async forgetAll(): Promise<void> {
    this.recent = await desktop().forgetAllNotebooks();
  }
}

export const notebooks = new Notebooks();
