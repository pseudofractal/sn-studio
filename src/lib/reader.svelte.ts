/**
 * How the open notebook is read: the side bar and its view, two pages side by side, dark pages,
 * full screen, the pen tools, and the search. The page view does the zooming and scrolling; it
 * hands its commands to `attach` so the toolbar can reach them.
 */
import { APP_SLUG } from './brand';
import type { SearchHit } from './reading/search';

/** What the side bar shows: page thumbnails, the PDF's contents, or search results. */
export type RailView = 'pages' | 'contents' | 'search';

/** How the Pages thumbnails are arranged: one large column, or two columns. */
export type PageColumns = 1 | 2;

/** The page view's commands for zooming and scrolling. */
export interface ViewCommands {
  /** Multiply the zoom by `factor` about the middle of the view. */
  zoomBy(factor: number): void;
  /** Show pages at their printed size. */
  actualSize(): void;
  fitPage(): void;
  fitWidth(): void;
  /** Scroll through all pages, or show one page at a time, keeping the current page. */
  setContinuousScroll(isContinuous: boolean): void;
}

interface StoredReading {
  isRailOpen: boolean;
  railView: RailView;
  pageColumns: PageColumns;
  twoPages: boolean;
  darkPages: boolean;
}

const READING_STORAGE_KEY = `${APP_SLUG}.reading`;
const RAIL_VIEWS: readonly RailView[] = ['pages', 'contents', 'search'];
/** Each zoom step multiplies or divides the zoom by this. */
export const ZOOM_STEP = 1.25;

function readStoredReading(): StoredReading {
  const defaults: StoredReading = {
    // Reading first: the side bar starts hidden so the pages take the full window.
    isRailOpen: false,
    railView: 'pages',
    pageColumns: 2,
    twoPages: false,
    darkPages: false,
  };
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(READING_STORAGE_KEY) ?? 'null');
    if (typeof parsed !== 'object' || parsed === null) return defaults;
    const stored = parsed as Partial<StoredReading>;
    return {
      isRailOpen: typeof stored.isRailOpen === 'boolean' ? stored.isRailOpen : defaults.isRailOpen,
      railView: RAIL_VIEWS.includes(stored.railView as RailView)
        ? (stored.railView as RailView)
        : defaults.railView,
      pageColumns: stored.pageColumns === 1 ? 1 : 2,
      twoPages: stored.twoPages === true,
      darkPages: stored.darkPages === true,
    };
  } catch {
    // Unreadable or unavailable storage: start with the defaults for this session.
    return defaults;
  }
}

class Reader {
  private stored = readStoredReading();
  isRailOpen = $state(this.stored.isRailOpen);
  railView = $state<RailView>(this.stored.railView);
  /** Thumbnails in the Pages side bar: one large column or two columns. */
  pageColumns = $state<PageColumns>(this.stored.pageColumns);
  /** Two pages side by side, like an open book; implies scrolling continuously. */
  twoPages = $state(this.stored.twoPages);
  /** Pages shown dark on screen; exports and printing are not affected. */
  darkPages = $state(this.stored.darkPages);
  isFullScreen = $state(false);
  isPenOpen = $state(false);
  /** The page view's zoom as a percentage of the printed size. */
  zoomPercent = $state(100);
  searchQuery = $state('');
  /** Hits of `searchQuery` in the notebook `searchNoteKey`. */
  searchHits = $state.raw<SearchHit[]>([]);
  searchNoteKey = $state<string | null>(null);
  /**
   * Set to ask the search field to take the focus; the field clears it once focused. A flag
   * rather than a counter, so a field that appears later (after full screen) does not take the
   * focus again, while one that appears with the request (opening the search) still does.
   */
  isSearchFocusWanted = $state(false);
  /** Set to ask the toolbar's page field to take the focus; the field clears it. */
  isPageFieldFocusWanted = $state(false);
  private view: ViewCommands | null = null;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('fullscreenchange', () => {
        this.isFullScreen = document.fullscreenElement !== null;
      });
    }
  }

  /** Hand over the page view's commands; returns a function that takes them back. */
  attach(commands: ViewCommands): () => void {
    this.view = commands;
    return () => {
      if (this.view === commands) this.view = null;
    };
  }

  zoomIn(): void {
    this.view?.zoomBy(ZOOM_STEP);
  }

  zoomOut(): void {
    this.view?.zoomBy(1 / ZOOM_STEP);
  }

  actualSize(): void {
    this.view?.actualSize();
  }

  fitPage(): void {
    this.view?.fitPage();
  }

  fitWidth(): void {
    this.view?.fitWidth();
  }

  toggleRail(): void {
    this.isRailOpen = !this.isRailOpen;
    this.store();
  }

  /** Open the side bar at `view`; asking again for the view on show closes the side bar. */
  showRailView(view: RailView): void {
    this.isRailOpen = !(this.isRailOpen && this.railView === view);
    this.railView = view;
    this.store();
  }

  /** Open the side bar's search and put the cursor in its field. */
  openSearch(): void {
    this.isRailOpen = true;
    this.railView = 'search';
    this.isSearchFocusWanted = true;
    this.store();
  }

  /** Put the cursor in the toolbar's page field, to type a page number or a heading. */
  focusPageField(): void {
    this.isPageFieldFocusWanted = true;
  }

  /** Search the notebook for `query` in the side bar. */
  searchFor(query: string): void {
    this.searchQuery = query;
    this.isRailOpen = true;
    this.railView = 'search';
    this.store();
  }

  /** Two pages side by side; they scroll continuously, so that is turned on with them. */
  setTwoPages(twoPages: boolean): void {
    this.twoPages = twoPages;
    if (twoPages) this.view?.setContinuousScroll(true);
    this.store();
  }

  /** One page at a time shows a single page, so it also ends two pages side by side. */
  setContinuousScroll(isContinuous: boolean): void {
    if (!isContinuous && this.twoPages) {
      this.twoPages = false;
      this.store();
    }
    this.view?.setContinuousScroll(isContinuous);
  }

  setDarkPages(darkPages: boolean): void {
    this.darkPages = darkPages;
    this.store();
  }

  setPageColumns(pageColumns: PageColumns): void {
    this.pageColumns = pageColumns;
    this.store();
  }

  async toggleFullScreen(): Promise<void> {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }

  private store(): void {
    const stored: StoredReading = {
      isRailOpen: this.isRailOpen,
      railView: this.railView,
      pageColumns: this.pageColumns,
      twoPages: this.twoPages,
      darkPages: this.darkPages,
    };
    try {
      localStorage.setItem(READING_STORAGE_KEY, JSON.stringify(stored));
    } catch (error) {
      console.warn('Could not keep the reading settings:', error);
    }
  }
}

export const reader = new Reader();
