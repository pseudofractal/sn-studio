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
import {
  inkFamilyOf,
  normaliseBarInks,
  normaliseBarWidths,
  startingInks,
  startingWidths,
  withAddedSlot,
  withoutSlot,
  withSlot,
  type BarInks,
  type BarWidths,
} from './edit/penBar';
import { GeometryService } from './geometry/service';
import {
  composeLayers,
  type Composition,
  type EditLayer,
  type Layer,
  type LayerConflict,
} from './edit/layers';
import { uuid7 } from './journalEntries';
import type { EditMark } from './edit/editHistory';
import type { Affine } from './format/note';
import type { OpenNote } from './render/scene';
import { notebookText } from './reading/notebookText.svelte';
import { pdfPages } from './render/pdfPages';
import { forgetPictures } from './render/pipeline';
import { APP_SLUG } from './brand';
import type { NotebookOrigin } from './desktop/types';
import { migrateLegacyStorage } from './storageMigration';
import { logDiagnostic } from './diagnostics';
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
/** What exports and printing take: the edits made here, or the notebook as StarNote left it. */
export type ExportEdits = 'edited' | 'drive';

/** A notebook as an export or print takes it. */
export interface ExportSource {
  open: OpenNote;
  removed: ReadonlySet<string>;
  drawn: ReadonlySet<string>;
  /** Objects moved, resized or recoloured here, as the notebook's file holds them. */
  edited: ReadonlyMap<string, PageObject>;
}

const NO_EDITS: ReadonlySet<string> = new Set();
const NO_EDITED_OBJECTS: ReadonlyMap<string, PageObject> = new Map();

export type SidePanelSection = 'colour' | 'pens' | 'page' | 'write' | 'edits' | 'export' | 'info';

/**
 * One step of the undo history: an edit layer of a note (see `edit/layers.ts`), named by its id,
 * or a change to a note's page list (pages deleted, restored or moved), kept as its list before
 * and after. `at` orders steps from the journal among the steps of this session.
 */
type Change =
  | { kind: 'layer'; noteKey: string; id: string; at: number }
  | { kind: 'pages'; noteKey: string; before: PageRef[]; after: PageRef[]; at: number };

/** An edit picked in the Edits panel: the page view scrolls to it and outlines it. */
export interface EditFocus {
  noteKey: string;
  pageIndex: number;
  marks: readonly EditMark[];
  /** Grows with each pick, so picking the same edit again scrolls to it again. */
  request: number;
}

/** Identifies a page in the page list: its note and its index in that note. */
export function pageKey(ref: PageRef): string {
  return `${ref.noteKey}/${ref.pageIndex}`;
}

/** A new layer's id and time. */
function newStamp(): { id: string; at: number } {
  const at = Date.now();
  return { id: uuid7(at), at };
}

/** Objects as an edit names them, with the version of each it was made on. */
function targetsOf(objects: readonly PageObject[]) {
  return objects.map((object) => ({ uuid: object.uuid, modifiedMs: object.modifiedMs }));
}

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  const rest = { ...record };
  delete rest[key];
  return rest;
}

/**
 * The history without a note's page list changes, and without its edits unless `keepsEdits` (its
 * page list was rebuilt, but its edits name pages by UUID and still hold).
 */
function withoutNote(stack: Change[], noteKey: string, keepsEdits = false): Change[] {
  return stack.filter((change) => {
    if (change.noteKey !== noteKey) return true;
    return change.kind === 'layer' && keepsEdits;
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
const BAR_INKS_STORAGE_KEY = `${APP_SLUG}.penBarInks`;
const BAR_WIDTHS_STORAGE_KEY = `${APP_SLUG}.penBarWidths`;
/** Widths this close, in millimetres, count as the same width. */
const WIDTH_MATCH_MM = 0.005;
const PAGE_VIEW_STORAGE_KEY = `${APP_SLUG}.pageView`;
const EXPORT_EDITS_STORAGE_KEY = `${APP_SLUG}.exportEdits`;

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
  /**
   * The open notebook on screen; each open notebook has a tab. Null only when none is open.
   * Notebooks not on screen stay open with their pages, place and edits.
   */
  activeNoteKey = $state<string | null>(null);
  /** Whether the start page is shown in front of the open notebooks. */
  isHomeShown = $state(false);
  /** Every open notebook's page list, one notebook after another. */
  private allPages = $state<PageRef[]>([]);
  /** Each open notebook's current page, as a position in its own page list. */
  private places = $state<Record<string, number>>({});
  /** The page list of the notebook on screen; positions in it are what `currentPage` counts. */
  pages = $derived(this.allPages.filter((ref) => ref.noteKey === this.activeNoteKey));
  /** The notebook on screen as a list: what panels, exports and printing work on. */
  shownNotes = $derived(this.notes.filter((open) => open.key === this.activeNoteKey));
  settings = $state<ViewSettings>(defaultSettings());
  /** Serialised settings shared by page views and thumbnails so it is computed once per change. */
  settingsKey = $derived(JSON.stringify(this.settings));
  /** noteKey -> removed object uuids */
  removed = $state.raw<Record<string, ReadonlySet<string>>>({});
  /** noteKey -> the notebook as StarNote left it, which edits never change. */
  private bases = $state.raw<Record<string, Note>>({});
  /** noteKey -> the edit layers stacked on the base, oldest first. */
  private layers = $state.raw<Record<string, readonly Layer[]>>({});
  /** noteKey -> the layers stacked on the base; `open.note` is its note. */
  private compositions = $state.raw<Record<string, Composition>>({});
  /** The edit picked in the Edits panel, if any. */
  editFocus = $state.raw<EditFocus | null>(null);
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
  /** The pen bar's inks: one set for ink pens, one for the highlighter. */
  barInks = $state.raw<BarInks>(normaliseBarInks(readStored(BAR_INKS_STORAGE_KEY)));
  /** The pen bar's widths by pen; a pen not listed uses `startingWidths`. */
  private barWidths = $state.raw<BarWidths>(normaliseBarWidths(readStored(BAR_WIDTHS_STORAGE_KEY)));
  /** noteKey -> uuids of strokes written here; they are new objects when the note is saved. */
  drawn = $state.raw<Record<string, ReadonlySet<string>>>({});
  /** What exports and printing take; remembered for next time. */
  exportEdits = $state<ExportEdits>(
    readStored(EXPORT_EDITS_STORAGE_KEY) === 'drive' ? 'drive' : 'edited',
  );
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
  sidePanelSection = $state<SidePanelSection | null>(null);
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

  /** The position of the page on screen in `pages`. */
  get currentPage(): number {
    return this.activeNoteKey === null ? 0 : (this.places[this.activeNoteKey] ?? 0);
  }

  set currentPage(position: number) {
    if (this.activeNoteKey !== null) this.places[this.activeNoteKey] = position;
  }

  /** Bring an open notebook to the screen, in front of the start page. */
  showNote(noteKey: string): void {
    if (!this.note(noteKey)) return;
    if (this.activeNoteKey !== noteKey) {
      this.selection = new Set();
      this.pageSelection = new Set();
    }
    this.activeNoteKey = noteKey;
    this.isHomeShown = false;
  }

  /** Show the start page; the open notebooks stay open behind it. */
  showHome(): void {
    this.isHomeShown = true;
  }

  /** Show the open notebook `steps` tabs along, wrapping around. */
  showNeighbour(steps: number): void {
    const count = this.notes.length;
    if (count === 0) return;
    const index = this.notes.findIndex((open) => open.key === this.activeNoteKey);
    const next = (((index + steps) % count) + count) % count;
    this.showNote(this.notes[next].key);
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

  /** "Page 3": the page's number in its notebook. */
  pageLabel(ref: PageRef): string {
    const number = this.pageOf(ref)?.page.number ?? ref.pageIndex + 1;
    return `Page ${number}`;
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
    if (kind === 'error') logDiagnostic('error', 'app', text);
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

  /** Add an opened note with its pages and show it at its first page. */
  private addNote(open: OpenNote): void {
    this.notes = [...this.notes, open];
    this.bases = { ...this.bases, [open.key]: open.note };
    this.compositions = { ...this.compositions, [open.key]: composeLayers(open.note, []) };
    this.allPages.push(
      ...open.note.pages.map((_, pageIndex) => ({ noteKey: open.key, pageIndex, included: true })),
    );
    this.places[open.key] = 0;
    this.showNote(open.key);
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
   * Replace a synced note's base with its newer state from the folder. `changedObjects` are the
   * objects the folder added or changed. The edits made here are stacked on it again, pages keep
   * whether they are included, and the page in view stays in view.
   */
  updateSynced(noteKey: string, note: Note, changedObjects: ReadonlySet<string>): void {
    const open = this.note(noteKey);
    if (!open) return;
    this.geometry.forgetObjects(noteKey, changedObjects);
    this.bases = { ...this.bases, [noteKey]: note };
    this.recompose(noteKey);
    const next = this.note(noteKey)!.note;
    const pageIds = (pages: Page[]) => pages.map((page) => page.uuid).join();
    if (pageIds(open.note.pages) !== pageIds(next.pages))
      this.relistPages(noteKey, open.note, next);
  }

  /** Rebuild a note's page list after its pages were added to or moved. */
  private relistPages(noteKey: string, before: Note, after: Note): void {
    const ownRefs = this.ownPages(noteKey);
    const included = new Map(
      ownRefs.map((ref) => [before.pages[ref.pageIndex]?.uuid, ref.included] as const),
    );
    const placeRef = ownRefs[this.places[noteKey] ?? 0];
    const placePageId = placeRef ? before.pages[placeRef.pageIndex]?.uuid : undefined;
    const fresh = after.pages.map((page, pageIndex) => ({
      noteKey,
      pageIndex,
      included: included.get(page.uuid) ?? true,
    }));
    this.allPages = this.withOwnPages(noteKey, fresh);
    // The page that was in view, found again by its UUID.
    const placeIndex = after.pages.findIndex((page) => page.uuid === placePageId);
    this.places[noteKey] = Math.max(0, Math.min(placeIndex, fresh.length - 1));
    // Page list steps name pages by their index, which may now point elsewhere.
    this.undoStack = withoutNote(this.undoStack, noteKey, true);
    this.redoStack = withoutNote(this.redoStack, noteKey, true);
    this.pageSelection = new Set(
      [...this.pageSelection].filter((key) => !key.startsWith(`${noteKey}/`)),
    );
  }

  /** A note's page list, in its order. */
  private ownPages(noteKey: string): PageRef[] {
    return this.allPages.filter((ref) => ref.noteKey === noteKey);
  }

  /** Every page list with the note's replaced by `refs`, where the note's list was. */
  private withOwnPages(noteKey: string, refs: PageRef[]): PageRef[] {
    const isOwn = (ref: PageRef) => ref.noteKey === noteKey;
    const firstOwn = this.allPages.findIndex(isOwn);
    const others = this.allPages.filter((ref) => !isOwn(ref));
    const insertAt =
      firstOwn < 0
        ? others.length
        : this.allPages.slice(0, firstOwn).filter((ref) => !isOwn(ref)).length;
    return [...others.slice(0, insertAt), ...refs, ...others.slice(insertAt)];
  }

  close(noteKey: string): void {
    const closedIndex = this.notes.findIndex((note) => note.key === noteKey);
    this.notes = this.notes.filter((note) => note.key !== noteKey);
    this.allPages = this.allPages.filter((ref) => ref.noteKey !== noteKey);
    delete this.places[noteKey];
    const remaining = { ...this.removed };
    delete remaining[noteKey];
    this.removed = remaining;
    const remainingDrawn = { ...this.drawn };
    delete remainingDrawn[noteKey];
    this.drawn = remainingDrawn;
    this.bases = withoutKey(this.bases, noteKey);
    this.layers = withoutKey(this.layers, noteKey);
    this.compositions = withoutKey(this.compositions, noteKey);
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
    notebookText.forget(noteKey);
    forgetPictures(noteKey);
    if (this.activeNoteKey !== noteKey) return;
    // The tab that took the closed one's place, else the one before it.
    const neighbour = this.notes[Math.min(closedIndex, this.notes.length - 1)];
    this.activeNoteKey = neighbour?.key ?? null;
    if (!neighbour) this.isHomeShown = false;
  }

  /** Move a page of the notebook on screen from position `from` to `to`. */
  movePage(from: number, to: number): void {
    if (to < 0 || to >= this.pages.length || from === to) return;
    const next = [...this.pages];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    this.changeShownPages(next);
  }

  /** Move the pages with these keys, in their current order, to the start or end of the list. */
  movePagesTo(keys: ReadonlySet<string>, end: 'top' | 'bottom'): void {
    const moving = this.pages.filter((ref) => keys.has(pageKey(ref)));
    const staying = this.pages.filter((ref) => !keys.has(pageKey(ref)));
    this.changeShownPages(end === 'top' ? [...moving, ...staying] : [...staying, ...moving]);
  }

  /**
   * Take pages out of the view, the exports and printing. The notebook keeps them: they are still
   * in a saved `.note`. Undo brings them back. At least one page always stays; returns false when
   * nothing was deleted for that reason.
   */
  deletePages(keys: ReadonlySet<string>): boolean {
    const remaining = this.pages.filter((ref) => !keys.has(pageKey(ref)));
    if (remaining.length === 0 || remaining.length === this.pages.length) return false;
    this.changeShownPages(remaining);
    return true;
  }

  /** How many of the note's pages are deleted from the page list. */
  deletedPageCount(noteKey: string): number {
    const open = this.note(noteKey);
    if (!open) return 0;
    return open.note.pages.length - this.ownPages(noteKey).length;
  }

  /** Put the note's deleted pages back, each after the page before it in the notebook. */
  restoreDeletedPages(noteKey: string): void {
    const open = this.note(noteKey);
    if (!open || this.deletedPageCount(noteKey) === 0) return;
    const next = this.ownPages(noteKey);
    open.note.pages.forEach((_, pageIndex) => {
      if (next.some((ref) => ref.pageIndex === pageIndex)) return;
      const previous = next.findLastIndex((ref) => ref.pageIndex < pageIndex);
      next.splice(previous + 1, 0, { noteKey, pageIndex, included: true });
    });
    this.changePages(noteKey, next);
  }

  /** Change the page list of the notebook on screen, undoably. */
  private changeShownPages(next: PageRef[]): void {
    if (this.activeNoteKey !== null) this.changePages(this.activeNoteKey, next);
  }

  /** Make a page list change that undo can take back. */
  private changePages(noteKey: string, next: PageRef[]): void {
    const before = this.ownPages(noteKey);
    this.setPages(noteKey, next);
    this.pushUndo({ kind: 'pages', noteKey, before, after: next, at: Date.now() });
  }

  /** Give a note this page list, keeping its current page if it is still there. */
  private setPages(noteKey: string, next: PageRef[]): void {
    const previousPosition = this.places[noteKey] ?? 0;
    const current = this.ownPages(noteKey)[previousPosition];
    this.allPages = this.withOwnPages(noteKey, next);
    const position = current ? next.indexOf(current) : -1;
    this.places[noteKey] =
      position >= 0 ? position : Math.max(0, Math.min(previousPosition, next.length - 1));
    const shown = new Set(this.allPages.map(pageKey));
    this.pageSelection = new Set([...this.pageSelection].filter((key) => shown.has(key)));
  }

  remove(noteKey: string, objects: PageObject[]): void {
    if (objects.length === 0) return;
    this.recordEdit(noteKey, { ...newStamp(), kind: 'erase', targets: targetsOf(objects) });
    this.selection = new Set();
  }

  /** Move or resize objects by `matrix`, a page-space affine (translate and scale only). */
  transformObjects(noteKey: string, objects: PageObject[], matrix: Affine): void {
    if (objects.length === 0) return;
    this.recordEdit(noteKey, {
      ...newStamp(),
      kind: 'transform',
      targets: targetsOf(objects),
      matrix,
    });
  }

  /** Give objects a new main colour, `0xRRGGBB`; each keeps its own alpha. */
  recolourObjects(noteKey: string, objects: PageObject[], rgb: number): void {
    if (objects.length === 0) return;
    this.recordEdit(noteKey, {
      ...newStamp(),
      kind: 'recolour',
      targets: targetsOf(objects),
      rgb,
    });
  }

  /**
   * Stack the layers kept in the notebook's journal on it, just after it opened. Its edits made
   * before can be undone and redone as if they were made now.
   */
  restoreLayers(noteKey: string, layers: readonly Layer[]): void {
    if (!this.bases[noteKey] || layers.length === 0) return;
    this.layers = { ...this.layers, [noteKey]: [...(this.layers[noteKey] ?? []), ...layers] };
    this.recompose(noteKey);
    this.bumpRevision(noteKey);
    const composition = this.compositions[noteKey];
    const steps = (edits: EditLayer[]): Change[] =>
      edits.map((edit) => ({ kind: 'layer', noteKey, id: edit.id, at: edit.at }));
    this.undoStack = [...steps(composition.undoable), ...this.undoStack].sort(
      (a, b) => a.at - b.at,
    );
    this.redoStack = [...steps(composition.redoable), ...this.redoStack];
  }

  /** The layers of a note, oldest first, for the journal to keep. */
  layersFor(noteKey: string): readonly Layer[] {
    return this.layers[noteKey] ?? [];
  }

  /** The notebook as StarNote left it, without the edits made here. */
  baseFor(noteKey: string): Note | undefined {
    return this.bases[noteKey];
  }

  /** Edits of a note that do not fit its base as it is now, and are not shown. */
  conflictsFor(noteKey: string): readonly LayerConflict[] {
    return this.compositions[noteKey]?.conflicts ?? [];
  }

  /** Base objects shown moved, resized or recoloured by edits made here. */
  changedFor(noteKey: string): ReadonlyMap<string, PageObject> {
    return this.compositions[noteKey]?.changed ?? new Map();
  }

  /** Show the note's page with this UUID, if its page list has it. */
  showPage(noteKey: string, pageUuid: string): void {
    const pageIndex = this.note(noteKey)?.note.pages.findIndex((page) => page.uuid === pageUuid);
    const position = this.ownPages(noteKey).findIndex((ref) => ref.pageIndex === pageIndex);
    if (position < 0) return;
    this.places[noteKey] = position;
    this.showNote(noteKey);
  }

  /** The note's edits stacked on its base: what is shown, and what conflicts. */
  compositionFor(noteKey: string): Composition | undefined {
    return this.compositions[noteKey];
  }

  /** Show the page an edit is on and ask the page view to scroll to `marks` and outline them. */
  focusEdit(noteKey: string, pageIndex: number, marks: readonly EditMark[]): void {
    const position = this.ownPages(noteKey).findIndex((ref) => ref.pageIndex === pageIndex);
    if (position < 0) return;
    this.places[noteKey] = position;
    this.showNote(noteKey);
    this.editFocus = { noteKey, pageIndex, marks, request: (this.editFocus?.request ?? 0) + 1 };
  }

  clearEditFocus(): void {
    this.editFocus = null;
  }

  get conflictCount(): number {
    return Object.values(this.compositions).reduce((sum, c) => sum + c.conflicts.length, 0);
  }

  /** Settle a conflict by discarding the edit for `uuid`, or entirely when null. */
  dropEdit(noteKey: string, editId: string, uuid: string | null): void {
    this.addLayer(noteKey, {
      ...newStamp(),
      kind: 'drop',
      op: editId,
      uuids: uuid === null ? null : [uuid],
    });
    if (uuid === null) this.forgetSteps(new Set([editId]));
  }

  /** Settle a conflict by applying the edit to the version of `object` the notebook has now. */
  reapplyEdit(noteKey: string, editId: string, object: PageObject): void {
    this.addLayer(noteKey, {
      ...newStamp(),
      kind: 'rebase',
      op: editId,
      targets: targetsOf([object]),
    });
  }

  drawnFor(noteKey: string): ReadonlySet<string> {
    return this.drawn[noteKey] ?? new Set();
  }

  /** Add a stroke written here to a page. The note is replaced, so every view and export sees it. */
  addStroke(noteKey: string, pageIndex: number, stroke: PageObject): void {
    const page = this.bases[noteKey]?.pages[pageIndex];
    if (!page) return;
    this.recordEdit(noteKey, { ...newStamp(), kind: 'draw', page: page.uuid, stroke });
  }

  /** Make a new edit; it can be undone, and what was undone before can no longer be redone. */
  private recordEdit(noteKey: string, edit: EditLayer): void {
    this.addLayer(noteKey, edit);
    this.pushUndo({ kind: 'layer', noteKey, id: edit.id, at: edit.at });
  }

  private pushUndo(change: Change): void {
    this.undoStack = [...this.undoStack, change];
    this.redoStack = [];
  }

  /** Stack one more layer on a note and show the result. */
  private addLayer(noteKey: string, layer: Layer): void {
    if (!this.bases[noteKey]) return;
    this.layers = { ...this.layers, [noteKey]: [...(this.layers[noteKey] ?? []), layer] };
    this.recompose(noteKey);
    this.bumpRevision(noteKey);
  }

  /** Stack a note's layers on its base again and show the result everywhere. */
  private recompose(noteKey: string): void {
    const base = this.bases[noteKey];
    if (!base) return;
    const previous = this.compositions[noteKey];
    const next = composeLayers(base, this.layers[noteKey] ?? []);
    this.compositions = { ...this.compositions, [noteKey]: next };
    if (previous) this.forgetEditedGeometry(noteKey, previous, next);
    this.notes = this.notes.map((open) =>
      open.key === noteKey ? { ...open, note: next.note } : open,
    );
    this.removed = { ...this.removed, [noteKey]: next.removed };
    this.drawn = { ...this.drawn, [noteKey]: next.drawn };
  }

  /** Cached outlines are kept per object UUID; drop those of objects now shown differently. */
  private forgetEditedGeometry(noteKey: string, previous: Composition, next: Composition): void {
    const shown = (composition: Composition, uuid: string) =>
      composition.changed.get(uuid) ?? composition.drawnObjects.get(uuid);
    const uuids = new Set([
      ...previous.changed.keys(),
      ...previous.drawnObjects.keys(),
      ...next.changed.keys(),
      ...next.drawnObjects.keys(),
    ]);
    const differing = [...uuids].filter((uuid) => shown(previous, uuid) !== shown(next, uuid));
    if (differing.length) this.geometry.forgetObjects(noteKey, new Set(differing));
  }

  /** Take steps of edits that are gone out of the undo and redo history. */
  private forgetSteps(editIds: ReadonlySet<string>): void {
    const keep = (change: Change) => change.kind !== 'layer' || !editIds.has(change.id);
    this.undoStack = this.undoStack.filter(keep);
    this.redoStack = this.redoStack.filter(keep);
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

  undo(): void {
    const last = this.undoStack[this.undoStack.length - 1];
    if (!last) return;
    this.undoStack = this.undoStack.slice(0, -1);
    this.redoStack = [...this.redoStack, last];
    this.showNote(last.noteKey);
    if (last.kind === 'pages') this.setPages(last.noteKey, last.before);
    else this.addLayer(last.noteKey, { ...newStamp(), kind: 'undo', op: last.id });
  }

  redo(): void {
    const next = this.redoStack[this.redoStack.length - 1];
    if (!next) return;
    this.redoStack = this.redoStack.slice(0, -1);
    this.undoStack = [...this.undoStack, next];
    this.showNote(next.noteKey);
    if (next.kind === 'pages') this.setPages(next.noteKey, next.after);
    else this.addLayer(next.noteKey, { ...newStamp(), kind: 'redo', op: next.id });
  }

  /** Bring back everything erased here, dropping the erases. Strokes written here stay. */
  restoreAll(): void {
    const dropped = new Set<string>();
    for (const noteKey of Object.keys(this.layers)) {
      if (!this.removedFor(noteKey).size) continue;
      const erases = this.layers[noteKey].filter((layer) => layer.kind === 'erase');
      const drops: Layer[] = erases.map((erase) => ({
        ...newStamp(),
        kind: 'drop',
        op: erase.id,
        uuids: null,
      }));
      this.layers = { ...this.layers, [noteKey]: [...this.layers[noteKey], ...drops] };
      this.recompose(noteKey);
      this.bumpRevision(noteKey);
      for (const erase of erases) dropped.add(erase.id);
    }
    this.forgetSteps(dropped);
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

  // Pen bar ------------------------------------------------------------------

  /** The inks the pen bar shows for the pen in hand. */
  get penBarInks(): number[] {
    return this.barInks[inkFamilyOf(this.pen.kind)];
  }

  /** The widths the pen bar shows for the pen in hand. */
  get penBarWidths(): number[] {
    return this.barWidths[this.pen.kind] ?? startingWidths(this.pen.kind);
  }

  /** Change the bar's ink at `index`. A pen writing in the old ink takes the new one. */
  setBarInk(index: number, rgb: number): void {
    const inks = this.penBarInks;
    const isInHand = inks[index] === this.pen.rgb;
    this.setPenBarInks(withSlot(inks, index, rgb));
    if (isInHand) this.choosePenColour(rgb);
  }

  /** Add an ink to the bar; returns its slot, or -1 when the bar is full. */
  addBarInk(rgb: number): number {
    const inks = this.penBarInks;
    const next = withAddedSlot(inks, rgb);
    if (next.length === inks.length) return -1;
    this.setPenBarInks(next);
    return next.length - 1;
  }

  removeBarInk(index: number): void {
    this.setPenBarInks(withoutSlot(this.penBarInks, index));
  }

  /** Replace the bar's inks for the pen in hand: a palette taken up, or one imported. */
  setPenBarInks(inks: number[]): void {
    if (inks.length === 0) return;
    this.barInks = { ...this.barInks, [inkFamilyOf(this.pen.kind)]: inks };
    this.store(BAR_INKS_STORAGE_KEY, this.barInks);
  }

  resetBarInks(): void {
    this.setPenBarInks(startingInks()[inkFamilyOf(this.pen.kind)]);
  }

  /** Change the bar's width at `index`. A pen writing at the old width takes the new one. */
  setBarWidth(index: number, widthMm: number): void {
    if (!Number.isFinite(widthMm)) return;
    const widths = this.penBarWidths;
    const isInHand = Math.abs(widths[index] - this.pen.widthMm) < WIDTH_MATCH_MM;
    const width = clampPenWidthMm(widthMm);
    this.setPenBarWidths(withSlot(widths, index, width));
    if (isInHand) this.choosePenWidth(width);
  }

  /** Add a width to the bar; returns its slot, or -1 when the bar is full. */
  addBarWidth(widthMm: number): number {
    const widths = this.penBarWidths;
    const next = withAddedSlot(widths, clampPenWidthMm(widthMm));
    if (next.length === widths.length) return -1;
    this.setPenBarWidths(next);
    return next.length - 1;
  }

  removeBarWidth(index: number): void {
    this.setPenBarWidths(withoutSlot(this.penBarWidths, index));
  }

  resetBarWidths(): void {
    const others = { ...this.barWidths };
    delete others[this.pen.kind];
    this.barWidths = others;
    this.store(BAR_WIDTHS_STORAGE_KEY, this.barWidths);
  }

  private setPenBarWidths(widths: number[]): void {
    this.barWidths = { ...this.barWidths, [this.pen.kind]: widths };
    this.store(BAR_WIDTHS_STORAGE_KEY, this.barWidths);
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
  setExportEdits(choice: ExportEdits): void {
    this.exportEdits = choice;
    this.store(EXPORT_EDITS_STORAGE_KEY, choice);
  }

  /**
   * A notebook as exports and printing take it now: with its edits, or as StarNote left it. Its
   * pages are the same either way, so page indexes hold for both.
   */
  exportSource(open: OpenNote): ExportSource {
    const base = this.bases[open.key];
    if (this.exportEdits === 'edited' || !base) return this.editedSource(open);
    return {
      open: { ...open, note: base },
      removed: NO_EDITS,
      drawn: NO_EDITS,
      edited: NO_EDITED_OBJECTS,
    };
  }

  /** A notebook with the edits made here, whatever exports are set to take. */
  editedSource(open: OpenNote): ExportSource {
    const base = this.bases[open.key];
    const changed = this.changedFor(open.key);
    const edited = new Map<string, PageObject>();
    if (base && changed.size) {
      for (const page of base.pages) {
        for (const object of page.objects) {
          if (changed.has(object.uuid)) edited.set(object.uuid, object);
        }
      }
    }
    return { open, removed: this.removedFor(open.key), drawn: this.drawnFor(open.key), edited };
  }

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
