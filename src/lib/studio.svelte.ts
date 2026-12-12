/**
 * Application state: open notes, the page list (order and inclusion), view settings, manual
 * removals with undo, and saved presets. Notes are immutable and large, so they are held as raw
 * (non-proxied) state.
 */
/* eslint-disable svelte/prefer-svelte-reactivity --
   removal sets are immutable values: each change builds a new Set and replaces it in $state.raw. */
import {
  FormatError,
  ObjectKind,
  readUnpackedNote,
  type Note,
  type Page,
  type PageObject,
} from './format/note';
import { unpackNoteInWorker } from './format/unpackInWorker';
import { describeChanges, KNOWN_APP_VERSION } from './format/formatVersion';
import { defaultSettings, normaliseSettings, type ViewSettings } from './edit/settings';
import {
  clampPenWidthMm,
  defaultPenFor,
  noteInkColours,
  normaliseInkColours,
  normalisePen,
  normalisePenMemory,
  steppedWidth,
  switchPen,
  type PenChoice,
  type PenMemory,
} from './edit/drawing';
import { GeometryService } from './geometry/service';
import type { OpenNote } from './render/scene';
import { pdfPages } from './render/pdfPages';
import { forgetPictures } from './render/pipeline';
import { APP_SLUG } from './brand';
import type { NotebookOrigin } from './desktop/types';
import { migrateLegacyStorage } from './storageMigration';
import { BUILT_IN_THEMES, parseTheme, themeToToml, type Theme } from './edit/themes';
import { defaultPrintSettings, normalisePrintSettings, type PrintSettings } from './print/layout';
import {
  normaliseLayoutPreferences,
  resolveLayout,
  type LayoutPreferences,
  type PanelName,
  type PanelWidths,
} from './layout';

export interface PageRef {
  noteKey: string;
  pageIndex: number;
  included: boolean;
}

export type Tool = 'pan' | 'pen' | 'erase' | 'select';
export type SelectMode = 'click' | 'lasso' | 'rectangle';
export type Workspace = 'edit' | 'print';
export type SidePanelSection = 'colour' | 'pens' | 'page' | 'write' | 'export' | 'info';

/**
 * One step of the undo history: objects erased here, a stroke written here, or a change to the
 * page list (pages deleted, restored or moved), kept as the list before and after.
 */
type Change =
  | { kind: 'erase'; noteKey: string; uuids: string[] }
  | { kind: 'draw'; noteKey: string; pageIndex: number; stroke: PageObject }
  | { kind: 'pages'; before: PageRef[]; after: PageRef[] };

/** Identifies a page in the page list: its note and its index in that note. */
export function pageKey(ref: PageRef): string {
  return `${ref.noteKey}/${ref.pageIndex}`;
}

/** The history without a closed note: its changes go, and its pages leave page list changes. */
function withoutNote(stack: Change[], noteKey: string): Change[] {
  return stack.flatMap((change): Change[] => {
    if (change.kind !== 'pages') return change.noteKey === noteKey ? [] : [change];
    const before = change.before.filter((ref) => ref.noteKey !== noteKey);
    const after = change.after.filter((ref) => ref.noteKey !== noteKey);
    const isSame = before.length === after.length && before.every((ref, i) => ref === after[i]);
    return isSame ? [] : [{ kind: 'pages', before, after }];
  });
}

const PRESETS_STORAGE_KEY = `${APP_SLUG}.presets`;
const PRINT_STORAGE_KEY = `${APP_SLUG}.print`;
const THEMES_STORAGE_KEY = `${APP_SLUG}.themes`;
const LAYOUT_STORAGE_KEY = `${APP_SLUG}.layout`;
const PEN_STORAGE_KEY = `${APP_SLUG}.pen`;
const PEN_MEMORY_STORAGE_KEY = `${APP_SLUG}.pens`;
const WRITING_STORAGE_KEY = `${APP_SLUG}.writing`;
const INK_COLOURS_STORAGE_KEY = `${APP_SLUG}.inkColours`;
const PAGE_VIEW_STORAGE_KEY = `${APP_SLUG}.pageView`;

// Storage can be unavailable (private windows, blocked site data). Reads then fall back to
// defaults and the data lasts for this session only.
function readStored(key: string): unknown {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
}

function readStoredPresets(): Record<string, ViewSettings> {
  const parsed = readStored(PRESETS_STORAGE_KEY);
  if (typeof parsed !== 'object' || parsed === null) return {};
  const presets: Record<string, ViewSettings> = {};
  for (const [name, value] of Object.entries(parsed)) {
    try {
      presets[name] = normaliseSettings(value);
    } catch {
      // A damaged preset is dropped; the others still load.
    }
  }
  return presets;
}

/** Custom themes are stored as their TOML text; unreadable ones are skipped. */
function readStoredThemes(): Theme[] {
  const parsed = readStored(THEMES_STORAGE_KEY);
  if (!Array.isArray(parsed)) return [];
  return parsed.flatMap((text) => {
    try {
      return [parseTheme(String(text))];
    } catch {
      return [];
    }
  });
}

let nextNoteNumber = 1;

/** Resolves once the browser has painted the state as it is now. */
function afterNextPaint(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
}

export class Studio {
  notes = $state.raw<OpenNote[]>([]);
  pages = $state<PageRef[]>([]);
  currentPage = $state(0);
  settings = $state<ViewSettings>(defaultSettings());
  /** Serialised settings shared by page views and thumbnails so it is computed once per change. */
  settingsKey = $derived(JSON.stringify(this.settings));
  /** noteKey -> removed object uuids */
  removed = $state.raw<Record<string, ReadonlySet<string>>>({});
  tool = $state<Tool>('pan');
  /** How the Select tool picks objects on the page. */
  selectMode = $state<SelectMode>('click');
  /** The pen new strokes are written with. */
  pen = $state<PenChoice>(normalisePen(readStored(PEN_STORAGE_KEY)));
  /** Whether a pen was ever chosen (and stored) here. */
  private hasChosenPen = readStored(PEN_STORAGE_KEY) !== null;
  /** The colour and width each pen had when last used. */
  private penMemory = $state.raw<PenMemory>(normalisePenMemory(readStored(PEN_MEMORY_STORAGE_KEY)));
  /** With the pen, fingers write too instead of moving the page. */
  fingerWrites = $state(
    (readStored(WRITING_STORAGE_KEY) as { fingerWrites?: unknown } | null)?.fingerWrites === true,
  );
  /**
   * Whether the page view shows every page in one scrolling column (the default) instead of one
   * page at a time. The current page is then the one showing the most of itself.
   */
  continuousScroll = $state(
    (readStored(PAGE_VIEW_STORAGE_KEY) as { continuousScroll?: unknown } | null)
      ?.continuousScroll !== false,
  );
  /** Your own pen colours as `0xRRGGBB`, offered for every pen beside the note's colours. */
  inkColours = $state.raw<number[]>(normaliseInkColours(readStored(INK_COLOURS_STORAGE_KEY)));
  /** noteKey -> uuids of strokes written here; they are new objects when the note is saved. */
  drawn = $state.raw<Record<string, ReadonlySet<string>>>({});
  /** Objects selected on the page, waiting for removal or clearing. */
  selection = $state.raw<ReadonlySet<string>>(new Set());
  /** Whether the replay dialog is open; it replays the current page. */
  isReplayOpen = $state(false);
  /** Pages picked in the page list (`pageKey`s), which its menu acts on. */
  pageSelection = $state.raw<ReadonlySet<string>>(new Set());
  messages = $state<{ kind: 'error' | 'info'; text: string }[]>([]);
  presets = $state<Record<string, ViewSettings>>(readStoredPresets());
  workspace = $state<Workspace>('edit');
  print = $state<PrintSettings>(normalisePrintSettings(readStored(PRINT_STORAGE_KEY)));
  customThemes = $state.raw<Theme[]>(readStoredThemes());
  /** The open section of the side panel; null when it is folded away. */
  sidePanelSection = $state<SidePanelSection | null>('colour');
  layoutPreferences = $state<LayoutPreferences>(
    normaliseLayoutPreferences(readStored(LAYOUT_STORAGE_KEY)),
  );
  /** Kept up to date by the app shell. */
  windowWidth = $state(typeof window === 'undefined' ? 1280 : window.innerWidth);
  /**
   * noteKey -> edits made (each write, erase, undo and redo counts one). Saving records the count
   * it saved, so unsaved edits can be told apart.
   */
  revisions = $state.raw<Record<string, number>>({});
  private savedRevisions = $state.raw<Record<string, number>>({});
  private undoStack = $state.raw<Change[]>([]);
  private redoStack = $state.raw<Change[]>([]);
  /** The notebook names of each open in progress (see `showOpening`). */
  private openings = $state.raw<readonly string[][]>([]);
  readonly geometry = new GeometryService();

  /** Names of the notebooks being opened; the app shows a loading screen while there are any. */
  get openingFileNames(): string[] {
    return this.openings.flat();
  }

  /**
   * Run `task`, which opens the notebooks named `fileNames`, with the loading screen up. The task
   * starts once the screen is painted, because reading a large note holds up the page for a while.
   */
  async showOpening<T>(fileNames: string[], task: () => Promise<T>): Promise<T> {
    const opening = [...fileNames];
    this.openings = [...this.openings, opening];
    try {
      await afterNextPaint();
      return await task();
    } finally {
      this.openings = this.openings.filter((other) => other !== opening);
    }
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  note(noteKey: string): OpenNote | undefined {
    return this.notes.find((note) => note.key === noteKey);
  }

  /** "Page 3", or "notes.note · p3" when several notes are open. */
  pageLabel(ref: PageRef): string {
    const found = this.pageOf(ref);
    const number = found?.page.number ?? ref.pageIndex + 1;
    return this.notes.length > 1 ? `${found?.open.fileName ?? ''} · p${number}` : `Page ${number}`;
  }

  pageOf(ref: PageRef): { open: OpenNote; page: Page } | null {
    const open = this.note(ref.noteKey);
    const page = open?.note.pages[ref.pageIndex];
    return open && page ? { open, page } : null;
  }

  get current(): { ref: PageRef; open: OpenNote; page: Page } | null {
    const ref = this.pages[this.currentPage];
    if (!ref) return null;
    const found = this.pageOf(ref);
    return found ? { ref, ...found } : null;
  }

  removedFor(noteKey: string): ReadonlySet<string> {
    return this.removed[noteKey] ?? new Set();
  }

  report(kind: 'error' | 'info', text: string): void {
    this.messages = [...this.messages, { kind, text }];
  }

  dismiss(index: number): void {
    this.messages = this.messages.filter((_, i) => i !== index);
  }

  /** Open `.note` files; returns the notes that opened. Problems are reported as messages. */
  async open(
    files: Iterable<
      | { file: File; origin: NotebookOrigin }
      | { url: string; fileName: string; origin: NotebookOrigin }
    >,
  ): Promise<OpenNote[]> {
    const opened: OpenNote[] = [];
    for (const source of files) {
      const fileName = 'url' in source ? source.fileName : source.file.name;
      try {
        const unpacked = await unpackNoteInWorker(
          'url' in source ? { url: source.url } : source.file,
        );
        const note = readUnpackedNote(unpacked);
        if (note.format.changed.length) {
          const saving = note.format.canSave
            ? ''
            : ' Saving it back to .note is turned off so the notebook is not damaged.';
          this.report(
            'info',
            `${fileName} was saved by a StarNote newer than ${KNOWN_APP_VERSION} (new: ${describeChanges(note.format)}). It is shown as well as possible; see Info for details.${saving}`,
          );
        }
        const key = `note${nextNoteNumber++}`;
        // URL-backed notes re-read from disk only to save, so the raw archive is never pinned in RAM.
        const noteFile =
          'url' in source
            ? async () => {
                const response = await fetch(source.url);
                if (!response.ok) throw new Error(`${fileName} could not be read`);
                return new Uint8Array(await response.arrayBuffer());
              }
            : async () => new Uint8Array(await source.file.arrayBuffer());
        const open: OpenNote = { key, fileName, note, noteFile, origin: source.origin };
        this.addNote(open);
        opened.push(open);
      } catch (error) {
        const reason =
          error instanceof FormatError
            ? `it does not match the known .note layout (${error.message})`
            : (error as Error).message;
        this.report('error', `Could not open ${fileName}: ${reason}`);
      }
    }
    return opened;
  }

  /** Add an opened note's pages to the page list; the first note opened is shown at its start. */
  private addNote(open: OpenNote): void {
    this.notes = [...this.notes, open];
    const firstNewPage = this.pages.length;
    this.pages.push(
      ...open.note.pages.map((_, pageIndex) => ({ noteKey: open.key, pageIndex, included: true })),
    );
    if (this.notes.length === 1) this.currentPage = firstNewPage;
  }

  /**
   * Show a notebook read from a StarNote sync folder. `updateSynced` replaces it as the folder
   * changes; `noteFile` writes it as a `.note` as it is then.
   */
  openSynced(
    fileName: string,
    note: Note,
    notebookId: string,
    noteFile: () => Promise<Uint8Array>,
  ): OpenNote {
    const open: OpenNote = {
      key: `note${nextNoteNumber++}`,
      fileName,
      note,
      noteFile,
      origin: { kind: 'sync', notebookId },
    };
    this.addNote(open);
    return open;
  }

  /**
   * Replace a synced note with its newer state from the folder. `changedObjects` are the objects
   * the folder added or changed. Strokes written here stay on their pages, pages keep whether they
   * are included, and the page in view stays in view.
   */
  updateSynced(noteKey: string, note: Note, changedObjects: ReadonlySet<string>): void {
    const open = this.note(noteKey);
    if (!open) return;
    const drawn = this.drawnFor(noteKey);
    const writtenByPage = new Map(
      open.note.pages.map((page) => [
        page.uuid,
        page.objects.filter((object) => drawn.has(object.uuid)),
      ]),
    );
    const next: Note = {
      ...note,
      pages: note.pages.map((page) => {
        const written = writtenByPage.get(page.uuid) ?? [];
        return written.length ? { ...page, objects: [...page.objects, ...written] } : page;
      }),
    };
    const stillThere = new Set(note.pages.map((page) => page.uuid));
    const hiddenCount = [...writtenByPage]
      .filter(([pageUuid]) => !stillThere.has(pageUuid))
      .reduce((sum, [, written]) => sum + written.length, 0);
    this.reportHiddenStrokes(open.fileName, hiddenCount);
    this.geometry.forgetObjects(noteKey, changedObjects);
    this.notes = this.notes.map((other) =>
      other.key === noteKey ? { ...open, note: next } : other,
    );
    const pageIds = (pages: Page[]) => pages.map((page) => page.uuid).join();
    if (pageIds(open.note.pages) !== pageIds(next.pages))
      this.relistPages(noteKey, open.note, next);
  }

  /** Rebuild a note's part of the page list after its pages were added to or moved. */
  private relistPages(noteKey: string, before: Note, after: Note): void {
    const ownRefs = this.pages.filter((ref) => ref.noteKey === noteKey);
    const included = new Map(
      ownRefs.map((ref) => [before.pages[ref.pageIndex]?.uuid, ref.included] as const),
    );
    const currentRef = this.pages[this.currentPage];
    const currentPageId =
      currentRef?.noteKey === noteKey ? before.pages[currentRef.pageIndex]?.uuid : undefined;
    const firstOwn = this.pages.findIndex((ref) => ref.noteKey === noteKey);
    const others = this.pages.filter((ref) => ref.noteKey !== noteKey);
    const insertAt =
      firstOwn < 0
        ? others.length
        : this.pages.slice(0, firstOwn).filter((ref) => ref.noteKey !== noteKey).length;
    const fresh = after.pages.map((page, pageIndex) => ({
      noteKey,
      pageIndex,
      included: included.get(page.uuid) ?? true,
    }));
    this.pages = [...others.slice(0, insertAt), ...fresh, ...others.slice(insertAt)];
    // The page that was in view, found again: by its UUID if it was this note's, else as is.
    const shownPage = (): number => {
      if (currentPageId !== undefined) {
        return insertAt + after.pages.findIndex((page) => page.uuid === currentPageId);
      }
      return currentRef ? this.pages.indexOf(currentRef) : 0;
    };
    this.currentPage = Math.max(0, Math.min(shownPage(), this.pages.length - 1));
    // Undo steps name pages by their index, which may now point elsewhere.
    this.undoStack = withoutNote(this.undoStack, noteKey);
    this.redoStack = withoutNote(this.redoStack, noteKey);
    this.pageSelection = new Set(
      [...this.pageSelection].filter((key) => !key.startsWith(`${noteKey}/`)),
    );
  }

  close(noteKey: string): void {
    const currentRef = this.pages[this.currentPage];
    this.notes = this.notes.filter((note) => note.key !== noteKey);
    this.pages = this.pages.filter((ref) => ref.noteKey !== noteKey);
    const remaining = { ...this.removed };
    delete remaining[noteKey];
    this.removed = remaining;
    const remainingDrawn = { ...this.drawn };
    delete remainingDrawn[noteKey];
    this.drawn = remainingDrawn;
    const revisions = { ...this.revisions };
    delete revisions[noteKey];
    this.revisions = revisions;
    const savedRevisions = { ...this.savedRevisions };
    delete savedRevisions[noteKey];
    this.savedRevisions = savedRevisions;
    this.undoStack = withoutNote(this.undoStack, noteKey);
    this.redoStack = withoutNote(this.redoStack, noteKey);
    this.pageSelection = new Set(
      [...this.pageSelection].filter((key) => !key.startsWith(`${noteKey}/`)),
    );
    this.geometry.forget(noteKey);
    pdfPages.forget(noteKey);
    forgetPictures(noteKey);
    const stillOpen = currentRef ? this.pages.indexOf(currentRef) : -1;
    this.currentPage = Math.max(0, Math.min(stillOpen, this.pages.length - 1));
  }

  movePage(from: number, to: number): void {
    if (to < 0 || to >= this.pages.length || from === to) return;
    const next = [...this.pages];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    this.changePages(next);
  }

  /** Move the pages with these keys, in their current order, to the start or end of the list. */
  movePagesTo(keys: ReadonlySet<string>, end: 'top' | 'bottom'): void {
    const moving = this.pages.filter((ref) => keys.has(pageKey(ref)));
    const staying = this.pages.filter((ref) => !keys.has(pageKey(ref)));
    this.changePages(end === 'top' ? [...moving, ...staying] : [...staying, ...moving]);
  }

  /**
   * Take pages out of the view, the exports and printing. The notebook keeps them: they are still
   * in a saved `.note`. Undo brings them back. At least one page always stays; returns false when
   * nothing was deleted for that reason.
   */
  deletePages(keys: ReadonlySet<string>): boolean {
    const remaining = this.pages.filter((ref) => !keys.has(pageKey(ref)));
    if (remaining.length === 0 || remaining.length === this.pages.length) return false;
    this.changePages(remaining);
    return true;
  }

  /** How many of the note's pages are deleted from the page list. */
  deletedPageCount(noteKey: string): number {
    const open = this.note(noteKey);
    if (!open) return 0;
    const shown = this.pages.filter((ref) => ref.noteKey === noteKey).length;
    return open.note.pages.length - shown;
  }

  /** Put the note's deleted pages back, each after the page before it in the notebook. */
  restoreDeletedPages(noteKey: string): void {
    const open = this.note(noteKey);
    if (!open || this.deletedPageCount(noteKey) === 0) return;
    const next = [...this.pages];
    open.note.pages.forEach((_, pageIndex) => {
      const isShown = next.some((ref) => ref.noteKey === noteKey && ref.pageIndex === pageIndex);
      if (isShown) return;
      const restored: PageRef = { noteKey, pageIndex, included: true };
      let previous = -1;
      next.forEach((ref, position) => {
        if (ref.noteKey === noteKey && ref.pageIndex < pageIndex) previous = position;
      });
      const firstOfNote = next.findIndex((ref) => ref.noteKey === noteKey);
      const position = previous >= 0 ? previous + 1 : firstOfNote >= 0 ? firstOfNote : next.length;
      next.splice(position, 0, restored);
    });
    this.changePages(next);
  }

  /** Make a page list change that undo can take back. */
  private changePages(next: PageRef[]): void {
    this.record({ kind: 'pages', before: [...this.pages], after: next });
  }

  /** Show a page list, keeping the current page if it is still there. */
  private setPages(next: PageRef[]): void {
    const current = this.pages[this.currentPage];
    const previousPosition = this.currentPage;
    this.pages = next;
    const position = current ? this.pages.indexOf(current) : -1;
    this.currentPage =
      position >= 0 ? position : Math.max(0, Math.min(previousPosition, this.pages.length - 1));
    const shown = new Set(this.pages.map(pageKey));
    this.pageSelection = new Set([...this.pageSelection].filter((key) => shown.has(key)));
  }

  remove(noteKey: string, objects: PageObject[]): void {
    const uuids = objects.map((object) => object.uuid);
    if (uuids.length === 0) return;
    this.record({ kind: 'erase', noteKey, uuids });
    this.selection = new Set();
  }

  /** Say so when strokes written here are not shown because their page is not in the notebook. */
  private reportHiddenStrokes(fileName: string, count: number): void {
    if (count === 0) return;
    const strokes = count === 1 ? '1 stroke' : `${count} strokes`;
    this.report(
      'info',
      `${strokes} written here in ${fileName} belong to a page the notebook no longer has, so they are not shown. They stay in the journal and come back with the page the next time the notebook opens.`,
    );
  }

  /**
   * Bring back edits kept in the notebook's journal: objects erased and strokes written, each on
   * its page by UUID. They count as edits the `.note` file does not hold, but cannot be undone.
   */
  restoreEdits(
    noteKey: string,
    removed: Iterable<string>,
    strokes: { pageUuid: string; stroke: PageObject }[],
  ): void {
    const open = this.note(noteKey);
    if (!open) return;
    const pageIds = new Set(open.note.pages.map((page) => page.uuid));
    const kept = strokes.filter(({ pageUuid }) => pageIds.has(pageUuid));
    this.reportHiddenStrokes(open.fileName, strokes.length - kept.length);
    const strokesByPage = Map.groupBy(kept, ({ pageUuid }) => pageUuid);
    const pages = open.note.pages.map((page) => {
      const added = strokesByPage.get(page.uuid);
      return added
        ? { ...page, objects: [...page.objects, ...added.map(({ stroke }) => stroke)] }
        : page;
    });
    this.notes = this.notes.map((other) =>
      other.key === noteKey ? { ...other, note: { ...other.note, pages } } : other,
    );
    this.removed = {
      ...this.removed,
      [noteKey]: new Set([...this.removedFor(noteKey), ...removed]),
    };
    const drawnUuids = kept.map(({ stroke }) => stroke.uuid);
    this.drawn = { ...this.drawn, [noteKey]: new Set([...this.drawnFor(noteKey), ...drawnUuids]) };
    this.bumpRevision(noteKey);
  }

  drawnFor(noteKey: string): ReadonlySet<string> {
    return this.drawn[noteKey] ?? new Set();
  }

  /** Add a stroke written here to a page. The note is replaced, so every view and export sees it. */
  addStroke(noteKey: string, pageIndex: number, stroke: PageObject): void {
    this.record({ kind: 'draw', noteKey, pageIndex, stroke });
  }

  /** Make a new change; it can be undone, and what was undone before can no longer be redone. */
  private record(change: Change): void {
    this.apply(change);
    this.undoStack = [...this.undoStack, change];
    this.redoStack = [];
  }

  /** When a stroke was last written, erased, undone or redone (Unix milliseconds). */
  lastEditMs = 0;

  private bumpRevision(noteKey: string): void {
    this.revisions = { ...this.revisions, [noteKey]: (this.revisions[noteKey] ?? 0) + 1 };
    this.lastEditMs = Date.now();
  }

  /** Record that the note was saved as it was at `revision` (default: as it is now). */
  markSaved(noteKey: string, revision = this.revisions[noteKey] ?? 0): void {
    this.savedRevisions = { ...this.savedRevisions, [noteKey]: revision };
  }

  /** Whether the note has edits made here that no saved file holds. */
  hasUnsavedEdits(noteKey: string): boolean {
    return (this.revisions[noteKey] ?? 0) !== (this.savedRevisions[noteKey] ?? 0);
  }

  get hasAnyUnsavedEdits(): boolean {
    return this.notes.some((open) => this.hasUnsavedEdits(open.key));
  }

  private apply(change: Change): void {
    if (change.kind === 'pages') {
      this.setPages(change.after);
      return;
    }
    this.bumpRevision(change.noteKey);
    if (change.kind === 'erase') {
      const next = new Set(this.removedFor(change.noteKey));
      for (const uuid of change.uuids) next.add(uuid);
      this.removed = { ...this.removed, [change.noteKey]: next };
      return;
    }
    const { noteKey, pageIndex, stroke } = change;
    this.replacePageObjects(noteKey, pageIndex, (objects) => [...objects, stroke]);
    this.drawn = { ...this.drawn, [noteKey]: new Set([...this.drawnFor(noteKey), stroke.uuid]) };
  }

  private revert(change: Change): void {
    if (change.kind === 'pages') {
      this.setPages(change.before);
      return;
    }
    this.bumpRevision(change.noteKey);
    if (change.kind === 'erase') {
      const next = new Set(this.removedFor(change.noteKey));
      for (const uuid of change.uuids) next.delete(uuid);
      this.removed = { ...this.removed, [change.noteKey]: next };
      return;
    }
    const { noteKey, pageIndex, stroke } = change;
    this.replacePageObjects(noteKey, pageIndex, (objects) =>
      objects.filter((object) => object.uuid !== stroke.uuid),
    );
    const drawn = new Set(this.drawnFor(noteKey));
    drawn.delete(stroke.uuid);
    this.drawn = { ...this.drawn, [noteKey]: drawn };
  }

  private replacePageObjects(
    noteKey: string,
    pageIndex: number,
    edit: (objects: PageObject[]) => PageObject[],
  ): void {
    this.notes = this.notes.map((open) => {
      if (open.key !== noteKey) return open;
      const pages = open.note.pages.map((page, index) =>
        index === pageIndex ? { ...page, objects: edit(page.objects) } : page,
      );
      return { ...open, note: { ...open.note, pages } };
    });
  }

  undo(): void {
    const last = this.undoStack[this.undoStack.length - 1];
    if (!last) return;
    this.revert(last);
    this.undoStack = this.undoStack.slice(0, -1);
    this.redoStack = [...this.redoStack, last];
  }

  redo(): void {
    const next = this.redoStack[this.redoStack.length - 1];
    if (!next) return;
    this.apply(next);
    this.redoStack = this.redoStack.slice(0, -1);
    this.undoStack = [...this.undoStack, next];
  }

  /** Bring back everything erased here. Strokes written here stay. */
  restoreAll(): void {
    for (const noteKey of Object.keys(this.removed)) {
      if (this.removed[noteKey].size) this.bumpRevision(noteKey);
    }
    this.removed = {};
    this.undoStack = this.undoStack.filter((change) => change.kind !== 'erase');
    this.redoStack = this.redoStack.filter((change) => change.kind !== 'erase');
  }

  get drawnCount(): number {
    return Object.values(this.drawn).reduce((sum, set) => sum + set.size, 0);
  }

  // Pen ---------------------------------------------------------------------

  /** The pen `kind` as it would write if taken up now. */
  penFor(kind: number): PenChoice {
    if (kind === this.pen.kind) return this.pen;
    return this.penMemory[kind] ?? this.freshPen(kind);
  }

  /** A pen not used before writes in the open note's most used ink of its kind. */
  private freshPen(kind: number): PenChoice {
    const note = this.current?.open.note;
    const isHighlighter = kind === ObjectKind.Highlighter;
    const noteColour = note ? noteInkColours(note, isHighlighter, 1, false)[0] : undefined;
    return defaultPenFor(kind, noteColour);
  }

  /**
   * Before any pen was chosen here, the first one takes the note's most used ink instead of black,
   * which may not even show on a dark page.
   */
  adoptNoteInk(): void {
    if (this.hasChosenPen) return;
    this.pen = this.freshPen(this.pen.kind);
  }

  /** Take up another pen with the colour and width it had last time. */
  choosePen(kind: number): void {
    const { pen, memory } = switchPen(
      $state.snapshot(this.pen),
      this.penMemory,
      this.freshPen(kind),
    );
    this.pen = pen;
    this.penMemory = memory;
    this.storePen();
  }

  choosePenColour(rgb: number): void {
    this.pen = { ...this.pen, rgb };
    this.storePen();
  }

  choosePenWidth(widthMm: number): void {
    if (!Number.isFinite(widthMm)) return;
    this.pen = { ...this.pen, widthMm: clampPenWidthMm(widthMm) };
    this.storePen();
  }

  /** One width step up (1) or down (-1), as with the bracket keys. */
  stepPenWidth(direction: 1 | -1): void {
    this.choosePenWidth(steppedWidth(this.pen.widthMm, direction));
  }

  setFingerWrites(fingerWrites: boolean): void {
    this.fingerWrites = fingerWrites;
    this.store(WRITING_STORAGE_KEY, { fingerWrites });
  }

  setContinuousScroll(continuousScroll: boolean): void {
    this.continuousScroll = continuousScroll;
    this.store(PAGE_VIEW_STORAGE_KEY, { continuousScroll });
  }

  /**
   * Add colours to your pen colours; those already there keep their place. Returns how many were
   * new, which is fewer than asked when the palette is full.
   */
  addInkColours(colours: number[]): number {
    const merged = normaliseInkColours([...this.inkColours, ...colours]);
    const addedCount = merged.length - this.inkColours.length;
    this.setInkColours(merged);
    return addedCount;
  }

  removeInkColour(rgb: number): void {
    this.setInkColours(this.inkColours.filter((colour) => colour !== rgb));
  }

  clearInkColours(): void {
    this.setInkColours([]);
  }

  private setInkColours(colours: number[]): void {
    this.inkColours = colours;
    this.store(INK_COLOURS_STORAGE_KEY, colours);
  }

  /** Remember the pen, and every pen's colour and width, for the next visit. */
  private storePen(): void {
    this.hasChosenPen = true;
    const pen = $state.snapshot(this.pen);
    this.penMemory = { ...this.penMemory, [pen.kind]: pen };
    this.store(PEN_STORAGE_KEY, pen);
    this.store(PEN_MEMORY_STORAGE_KEY, this.penMemory);
  }

  get removedCount(): number {
    return Object.values(this.removed).reduce((sum, set) => sum + set.size, 0);
  }

  // Print -------------------------------------------------------------------

  /** Remember the print settings for the next visit. */
  storePrintSettings(): void {
    this.store(PRINT_STORAGE_KEY, $state.snapshot(this.print));
  }

  resetPrintSettings(): void {
    this.print = defaultPrintSettings();
  }

  // Layout ------------------------------------------------------------------

  get panelWidths(): PanelWidths {
    return resolveLayout(this.windowWidth, this.layoutPreferences);
  }

  /** Resize a panel, limited to what the window allows. Call `storeLayout` when done. */
  resizePanel(panel: PanelName, width: number): void {
    const wanted = { ...this.layoutPreferences, [panel]: width };
    if (panel === 'sidePanel') wanted.sidePanelExpanded = false;
    // Store the width the window allows, so dragging back responds at once.
    wanted[panel] = resolveLayout(this.windowWidth, wanted)[panel];
    this.layoutPreferences = wanted;
  }

  /** Back to the window-relative default width. */
  resetPanel(panel: PanelName): void {
    this.layoutPreferences = { ...this.layoutPreferences, [panel]: null, sidePanelExpanded: false };
    this.storeLayout();
  }

  toggleSidePanelExpanded(): void {
    this.layoutPreferences.sidePanelExpanded = !this.layoutPreferences.sidePanelExpanded;
    this.storeLayout();
  }

  storeLayout(): void {
    this.store(LAYOUT_STORAGE_KEY, $state.snapshot(this.layoutPreferences));
  }

  // Themes ------------------------------------------------------------------

  get themes(): Theme[] {
    return [...BUILT_IN_THEMES, ...this.customThemes];
  }

  /** Add a custom theme, replacing one with the same name. */
  saveTheme(theme: Theme): void {
    const others = this.customThemes.filter((existing) => existing.id !== theme.id);
    this.customThemes = [...others, theme];
    this.storeThemes();
  }

  deleteTheme(id: string): void {
    this.customThemes = this.customThemes.filter((theme) => theme.id !== id);
    this.storeThemes();
  }

  private storeThemes(): void {
    this.store(THEMES_STORAGE_KEY, this.customThemes.map(themeToToml));
  }

  private store(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      this.report('info', 'This browser is not keeping data; changes last for this session.');
    }
  }

  // Presets -----------------------------------------------------------------

  private persistPresets(): void {
    this.store(PRESETS_STORAGE_KEY, $state.snapshot(this.presets));
  }

  savePreset(name: string): void {
    this.presets[name] = $state.snapshot(this.settings);
    this.persistPresets();
  }

  applyPreset(name: string): void {
    const preset = this.presets[name];
    if (preset) this.settings = normaliseSettings($state.snapshot(preset));
  }

  deletePreset(name: string): void {
    delete this.presets[name];
    this.persistPresets();
  }

  importPresets(json: string): void {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    for (const [name, value] of Object.entries(parsed)) {
      this.presets[name] = normaliseSettings(value);
    }
    this.persistPresets();
  }

  resetSettings(): void {
    this.settings = defaultSettings();
  }
}

// Settings saved under the app's old name are copied before the studio first reads storage.
try {
  migrateLegacyStorage(localStorage);
} catch (error) {
  console.warn('Could not carry over settings saved under the old app name:', error);
}

export const studio = new Studio();
