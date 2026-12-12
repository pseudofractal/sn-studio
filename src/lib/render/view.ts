/**
 * On-screen page drawing. Drawing every stroke of a page takes far longer than a frame, so the page
 * is rendered in tiles at the current zoom and scrolling only copies them:
 *
 * - Tiles are rendered a few per frame, nearest the middle of the view first, so the page stays
 *   responsive while a new page or zoom level fills in.
 * - Each tile draws only the operations that reach into it.
 * - While the zoom changes, the tiles of the last zoom level are shown rescaled; the caller asks for
 *   sharp tiles once the zoom settles. Until they are all drawn, the old level shows beneath them.
 * - An edit that touches a few objects (erasing, a new stroke) redraws only the area they cover.
 * - A tile is kept as a bitmap. The browser records canvas drawing and rasterizes it when the
 *   result is first used; taking the bitmap at once makes that cost count against the frame that
 *   draws the tile, not land on the frame that first shows it.
 * - A dense tile can take longer than a frame to draw, so a new tile is drawn in parts over several
 *   frames. Each part is sized from an estimate of its operations' cost, measured as tiles are
 *   drawn.
 * - Tiles stay until every page's tiles together pass `TILE_MEMORY_BYTES`; then the ones shown
 *   longest ago go first. Pages off screen can be drawn ahead (`prerender`), so scrolling or turning
 *   to them, and back, shows finished tiles.
 *
 * Each page has its own `PageRenderer`. The page view paints several of them into one canvas when
 * pages scroll continuously, so the caller clears the canvas, draws every page's paper first (a
 * sheet's shadow must not fall on a neighbour's ink), and the pages share a `FrameBudget`: every
 * page's visible tiles are painted before any page prepares tiles outside the view.
 */
import type { Point, Rect } from '../format/note';
import { drawOp, ringsPath, type PictureMap } from './canvas';
import { intersects, opBounds } from './bounds';
import type { DrawOp, PageScene } from './scene';

/** 100% zoom shows the page at its printed size: 96 CSS px per inch, 0.1 mm per page unit. */
export const CSS_PIXELS_PER_PAGE_UNIT = 96 / 25.4 / 10;
/** Tile edge in device pixels. */
const TILE_PIXELS = 512;
/** Rendering time per frame before the rest waits for the next frame (milliseconds). */
const FRAME_BUDGET_MS = 10;
/** Tiles prepared around the visible ones, in tiles on each side. */
const TILE_MARGIN = 1;
/** Memory every page's tiles may take together before the least recently shown are dropped. */
export const TILE_MEMORY_BYTES = 64 * 1024 * 1024;
/** Dropping tiles goes this far below `TILE_MEMORY_BYTES`, so it does not run for every new tile. */
const TILE_MEMORY_LOW_WATER = 0.9;
const BYTES_PER_PIXEL = 4;
/** Antialiasing reaches this far past an outline, in device pixels. */
const ANTIALIAS_PIXELS = 2;
/**
 * Tiles are rendered this many device pixels wider on each side and shown without that margin:
 * the browser antialiases a shape cut by a canvas edge slightly differently, which would show as
 * faint seams between tiles.
 */
const TILE_OVERLAP = 8;
/**
 * The drawing cost of an operation is estimated in work units: one per path vertex, plus one per
 * this many device pixels it covers. Rasterizing in software takes time in proportion to both.
 */
const PIXELS_PER_WORK_UNIT = 256;
/** Path vertices a dot of a dot grid comes to once its circle is flattened, roughly. */
const VERTICES_PER_DOT = 8;
/** Milliseconds per work unit until one is measured; on the slow side, so first parts are short. */
const INITIAL_MS_PER_WORK_UNIT = 0.001;
/**
 * Every part of a tile plans at least this much work, and smaller parts (the end of a tile) are not
 * measured: they take mostly fixed time, copying the tile. Planning at least this much keeps
 * parts measured even after a slow part (a garbage collection) raised the estimate.
 */
const MIN_PART_WORK_UNITS = 2000;
/** Share of a new measurement in the running estimate of milliseconds per work unit. */
const COST_LEARNING_RATE = 0.3;
const PAGE_SHADOW = 'rgb(0 0 0 / 0.35)';
const PAGE_SHADOW_BLUR = 16; // CSS pixels
const PAPER = '#fff';
const HIGHLIGHT = 'rgb(255 59 48)';
const HIGHLIGHT_WIDTH = 1.5; // CSS pixels
const LASSO_FILL = 'rgb(137 180 250 / 0.15)';
const LASSO_STROKE = 'rgb(30 102 245)';
const LASSO_DASH = [6, 4]; // CSS pixels
const LASSO_WIDTH = 1.5; // CSS pixels

/** Rendering time shared by every page painted in one frame. */
export interface FrameBudget {
  /** `performance.now()` when the frame started. */
  started: number;
  /** Whether a tile, or part of one, was drawn this frame; one always is, even past the budget. */
  renderedAny: boolean;
}

export function startFrameBudget(): FrameBudget {
  return { started: performance.now(), renderedAny: false };
}

/** The blank sheet with its shadow, in device pixels; pages are drawn on it. */
export function drawPaper(
  context: CanvasRenderingContext2D,
  origin: { x: number; y: number },
  size: { width: number; height: number },
  pixelRatio: number,
): void {
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.shadowColor = PAGE_SHADOW;
  context.shadowBlur = PAGE_SHADOW_BLUR * pixelRatio;
  context.fillStyle = PAPER;
  context.fillRect(origin.x, origin.y, size.width, size.height);
  context.shadowColor = 'transparent';
}

export interface ViewFrame {
  scene: PageScene;
  pictures: PictureMap;
  /** Device pixels per CSS pixel. */
  pixelRatio: number;
  /** Device pixels per page unit. */
  scale: number;
  /** Device pixel of the viewport's top-left corner. Whole numbers keep the copy sharp. */
  origin: { x: number; y: number };
  /** Objects outlined on top of the page (eraser hover, lasso selection). */
  highlighted: ReadonlySet<string>;
  /** The lasso being drawn, in page units. */
  lasso: readonly Point[];
  /** Drawn over the page after everything else, in page units (a stroke being written). */
  drawOverlay?: (context: CanvasRenderingContext2D) => void;
  budget: FrameBudget;
}

/** What drawing a page ahead of time needs: the page and its zoom, but no place on screen. */
export type PrerenderFrame = Pick<ViewFrame, 'scene' | 'pictures' | 'scale' | 'budget'>;

/**
 * How a new scene relates to the one shown before: another page or crop (`replace`), the same
 * page with other colours or filters (`restyle`, the old picture shows until the new one is
 * drawn), or the same page with some objects added, removed or changed (`objects`).
 */
export type SceneChange =
  { kind: 'replace' } | { kind: 'restyle' } | { kind: 'objects'; dirty: Rect[] };

interface Tile {
  /** The tile with `TILE_OVERLAP` pixels on every side. */
  image: ImageBitmap;
  /** Areas (page units) to draw again before the tile is shown. */
  dirty: Rect[];
  /** `FrameBudget.started` of the last frame that showed or prepared the tile. */
  lastUsed: number;
}

/** A new tile partly drawn: its scene's operations are drawn in order over several frames. */
interface TileJob {
  /** What the operations before `nextOp` drew. */
  drawn: ImageBitmap;
  /** Index in the scene's operations of the first one not drawn yet. */
  nextOp: number;
  /** How many operations reaching into the tile are drawn: where to resume in an edited scene. */
  drawnOps: number;
}

/** One zoom level of one scene: tiles keyed by "column,row". */
interface Level {
  scene: PageScene;
  scale: number;
  tiles: Map<string, Tile>;
  /** New tiles partly drawn, keyed like `tiles`. */
  jobs: Map<string, TileJob>;
}

/** Where a tile's canvas lies: its size and the page area it holds, overlap included. */
interface TileCanvasArea {
  canvasWidth: number;
  canvasHeight: number;
  area: Rect;
  /** The transform from page units to the tile canvas's pixels. */
  transform: [number, number, number, number, number, number];
}

interface TileRange {
  firstColumn: number;
  lastColumn: number;
  firstRow: number;
  lastRow: number;
}

function width(rect: Rect): number {
  return rect.right - rect.left;
}

function height(rect: Rect): number {
  return rect.bottom - rect.top;
}

/** The part of the page on screen, in page units, or null when the page is off screen. */
function visibleRect(frame: ViewFrame, canvasWidth: number, canvasHeight: number): Rect | null {
  const viewport = frame.scene.viewport;
  const rect = {
    left: Math.max(viewport.left, viewport.left - frame.origin.x / frame.scale),
    top: Math.max(viewport.top, viewport.top - frame.origin.y / frame.scale),
    right: Math.min(viewport.right, viewport.left + (canvasWidth - frame.origin.x) / frame.scale),
    bottom: Math.min(viewport.bottom, viewport.top + (canvasHeight - frame.origin.y) / frame.scale),
  };
  return rect.right > rect.left && rect.bottom > rect.top ? rect : null;
}

function levelPixels(level: Level): { width: number; height: number } {
  const viewport = level.scene.viewport;
  return {
    width: Math.max(1, Math.ceil(width(viewport) * level.scale)),
    height: Math.max(1, Math.ceil(height(viewport) * level.scale)),
  };
}

/** The tiles of `level` covering `rect` (page units), widened by `margin` tiles. */
function tileRange(level: Level, rect: Rect, margin: number): TileRange {
  const viewport = level.scene.viewport;
  const pixels = levelPixels(level);
  const lastColumn = Math.ceil(pixels.width / TILE_PIXELS) - 1;
  const lastRow = Math.ceil(pixels.height / TILE_PIXELS) - 1;
  const toColumn = (x: number) => Math.floor(((x - viewport.left) * level.scale) / TILE_PIXELS);
  const toRow = (y: number) => Math.floor(((y - viewport.top) * level.scale) / TILE_PIXELS);
  return {
    firstColumn: Math.max(0, toColumn(rect.left) - margin),
    lastColumn: Math.min(lastColumn, toColumn(rect.right) + margin),
    firstRow: Math.max(0, toRow(rect.top) - margin),
    lastRow: Math.min(lastRow, toRow(rect.bottom) + margin),
  };
}

/** Device-pixel rectangle of a tile within its level. */
function tilePixels(level: Level, column: number, row: number) {
  const pixels = levelPixels(level);
  const left = column * TILE_PIXELS;
  const top = row * TILE_PIXELS;
  return {
    left,
    top,
    width: Math.min(TILE_PIXELS, pixels.width - left),
    height: Math.min(TILE_PIXELS, pixels.height - top),
  };
}

/** The page area a device-pixel rectangle of `level` shows. */
function pixelsToPage(
  level: Level,
  pixels: { left: number; top: number; width: number; height: number },
): Rect {
  const viewport = level.scene.viewport;
  return {
    left: viewport.left + pixels.left / level.scale,
    top: viewport.top + pixels.top / level.scale,
    right: viewport.left + (pixels.left + pixels.width) / level.scale,
    bottom: viewport.top + (pixels.top + pixels.height) / level.scale,
  };
}

/** About how much memory a page's tiles take at `scale` device pixels per page unit. */
export function pageTileBytes(scene: PageScene, scale: number): number {
  const viewport = scene.viewport;
  return width(viewport) * scale * height(viewport) * scale * BYTES_PER_PIXEL;
}

/** Every tile is drawn on this canvas and then taken from it as a bitmap. */
let tileCanvas: OffscreenCanvas | null = null;

/** The tile canvas at the given size, cleared and with its drawing state reset. */
function tileContext(canvasWidth: number, canvasHeight: number): OffscreenCanvasRenderingContext2D {
  tileCanvas ??= new OffscreenCanvas(canvasWidth, canvasHeight);
  if (tileCanvas.width !== canvasWidth || tileCanvas.height !== canvasHeight) {
    tileCanvas.width = canvasWidth;
    tileCanvas.height = canvasHeight;
    return tileCanvas.getContext('2d')!;
  }
  const context = tileCanvas.getContext('2d')!;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvasWidth, canvasHeight);
  return context;
}

function tileCanvasArea(level: Level, column: number, row: number): TileCanvasArea {
  const pixels = tilePixels(level, column, row);
  const canvasWidth = pixels.width + 2 * TILE_OVERLAP;
  const canvasHeight = pixels.height + 2 * TILE_OVERLAP;
  const area = pixelsToPage(level, {
    left: pixels.left - TILE_OVERLAP,
    top: pixels.top - TILE_OVERLAP,
    width: canvasWidth,
    height: canvasHeight,
  });
  const { scene, scale } = level;
  const translateX = TILE_OVERLAP - pixels.left - scene.viewport.left * scale;
  const translateY = TILE_OVERLAP - pixels.top - scene.viewport.top * scale;
  return {
    canvasWidth,
    canvasHeight,
    area,
    transform: [scale, 0, 0, scale, translateX, translateY],
  };
}

/** Every level with tiles, across all pages, for dropping the least recently used tiles. */
const liveLevels = new Set<Level>();
/** Bytes of every tile in `liveLevels`. */
let tileBytes = 0;

function imageBytes(image: ImageBitmap): number {
  return image.width * image.height * BYTES_PER_PIXEL;
}

function storeTile(level: Level, key: string, tile: Tile): void {
  const previous = level.tiles.get(key);
  if (previous) {
    tileBytes -= imageBytes(previous.image);
    previous.image.close();
  }
  level.tiles.set(key, tile);
  tileBytes += imageBytes(tile.image);
  liveLevels.add(level);
}

function releaseTileCanvasIfIdle(): void {
  if (liveLevels.size > 0 || !tileCanvas) return;
  tileCanvas.width = 0;
  tileCanvas.height = 0;
  tileCanvas = null;
}

function dropTile(level: Level, key: string): void {
  const tile = level.tiles.get(key);
  if (!tile) return;
  tileBytes -= imageBytes(tile.image);
  tile.image.close();
  level.tiles.delete(key);
  if (level.tiles.size === 0) {
    liveLevels.delete(level);
    releaseTileCanvasIfIdle();
  }
}

/**
 * Drop the least recently used tiles of every page until they fit in memory again. Tiles used in
 * the frame that started at `frameStarted` stay: they are on screen or were just drawn.
 */
function trimTileMemory(frameStarted: number): void {
  if (tileBytes <= TILE_MEMORY_BYTES) return;
  const candidates: { level: Level; key: string; lastUsed: number }[] = [];
  for (const level of liveLevels) {
    for (const [key, tile] of level.tiles) {
      if (tile.lastUsed < frameStarted) candidates.push({ level, key, lastUsed: tile.lastUsed });
    }
  }
  candidates.sort((first, second) => first.lastUsed - second.lastUsed);
  const target = TILE_MEMORY_BYTES * TILE_MEMORY_LOW_WATER;
  for (const { level, key } of candidates) {
    if (tileBytes <= target) break;
    dropTile(level, key);
  }
}

/** Measured milliseconds per work unit on this device; see `PIXELS_PER_WORK_UNIT`. */
let msPerWorkUnit = INITIAL_MS_PER_WORK_UNIT;

function pathVertices(op: DrawOp): number {
  if (op.kind === 'fill') return op.rings.coords.length / 2;
  if (op.kind === 'dots') return (op.centres.length / 2) * VERTICES_PER_DOT;
  if (op.kind === 'lines') return op.segments.length / 2;
  return 0;
}

/** The estimated work of drawing an operation with bounds `bounds` into the tile holding `area`. */
function drawingWork(op: DrawOp, bounds: Rect, area: Rect, scale: number): number {
  const coveredWidth = Math.min(bounds.right, area.right) - Math.max(bounds.left, area.left);
  const coveredHeight = Math.min(bounds.bottom, area.bottom) - Math.max(bounds.top, area.top);
  const coveredPixels = Math.max(0, coveredWidth) * Math.max(0, coveredHeight) * scale * scale;
  return pathVertices(op) + coveredPixels / PIXELS_PER_WORK_UNIT;
}

function learnDrawingCost(work: number, elapsedMs: number): void {
  if (work < MIN_PART_WORK_UNITS) return;
  msPerWorkUnit += COST_LEARNING_RATE * (elapsedMs / work - msPerWorkUnit);
}

/**
 * The index of the operation after the first `count` that reach into `area`, or null when the
 * scene has fewer.
 */
function opAfter(scene: PageScene, area: Rect, count: number): number | null {
  let reaching = 0;
  for (let index = 0; index < scene.ops.length; index++) {
    if (reaching === count) return index;
    if (intersects(opBounds(scene.ops[index]), area)) reaching++;
  }
  return reaching === count ? scene.ops.length : null;
}

function hasTimeLeft(budget: FrameBudget): boolean {
  return performance.now() - budget.started < FRAME_BUDGET_MS;
}

/** Free the partly drawn tiles of a level that will draw no more. */
function releaseJobs(level: Level): void {
  for (const job of level.jobs.values()) job.drawn.close();
  level.jobs.clear();
}

/** Free the bitmaps of a level that is no longer drawn. */
function releaseLevel(level: Level | null): void {
  if (!level) return;
  for (const key of [...level.tiles.keys()]) dropTile(level, key);
  releaseJobs(level);
  liveLevels.delete(level);
  releaseTileCanvasIfIdle();
}

function tileKey(column: number, row: number): string {
  return `${column},${row}`;
}

/** Tiles of a range, nearest the centre of `around` first. */
function tilesByDistance(range: TileRange, around: TileRange): [number, number][] {
  const centreColumn = (around.firstColumn + around.lastColumn) / 2;
  const centreRow = (around.firstRow + around.lastRow) / 2;
  const tiles: [number, number][] = [];
  for (let row = range.firstRow; row <= range.lastRow; row++) {
    for (let column = range.firstColumn; column <= range.lastColumn; column++) {
      tiles.push([column, row]);
    }
  }
  const distance = ([column, row]: [number, number]) =>
    Math.hypot(column - centreColumn, row - centreRow);
  return tiles.sort((first, second) => distance(first) - distance(second));
}

/** Every tile of a range, row by row from the top, or from the bottom with `fromBottom`. */
function tilesByRow(range: TileRange, fromBottom: boolean): [number, number][] {
  const tiles: [number, number][] = [];
  for (let row = range.firstRow; row <= range.lastRow; row++) {
    for (let column = range.firstColumn; column <= range.lastColumn; column++) {
      tiles.push([column, row]);
    }
  }
  return fromBottom ? tiles.reverse() : tiles;
}

function inRange(range: TileRange, column: number, row: number): boolean {
  return (
    column >= range.firstColumn &&
    column <= range.lastColumn &&
    row >= range.firstRow &&
    row <= range.lastRow
  );
}

export class PageRenderer {
  private scene: PageScene | null = null;
  /** The level matching the shown scene; its scale lags behind while the zoom changes. */
  private level: Level | null = null;
  /** Shown beneath `level` until `level` covers the view (the previous zoom or colours). */
  private fallback: Level | null = null;
  /** The view of the last paint, once its visible tiles were all drawn at the frame's zoom. */
  private preparableView: Rect | null = null;

  /** `requestPaint` is called when tiles are still missing after a paint. */
  constructor(private readonly requestPaint: () => void) {}

  /** Show `scene` from the next paint on; `change` says what can be kept from the last one. */
  setScene(scene: PageScene, change: SceneChange): void {
    const previous = this.level;
    this.scene = scene;
    if (!previous || change.kind === 'replace') {
      this.release();
      return;
    }
    if (change.kind === 'restyle') {
      releaseJobs(previous);
      if (previous.tiles.size) this.replaceFallback(previous);
      else releaseLevel(previous);
      this.level = null;
      return;
    }
    // The old fallback shows objects as they were; the edited level is better on its own.
    this.replaceFallback(null);
    previous.scene = scene;
    for (const [key, tile] of previous.tiles) {
      const [column, row] = key.split(',').map(Number);
      const area = pixelsToPage(previous, tilePixels(previous, column, row));
      for (const rect of change.dirty) if (intersects(rect, area)) tile.dirty.push(rect);
    }
    this.resumeJobs(previous, change.dirty);
  }

  /**
   * After an edit, a partly drawn tile the edit does not reach resumes in the new scene: the
   * operations reaching into it are the same ones in the same order. Others start again.
   */
  private resumeJobs(level: Level, dirty: Rect[]): void {
    for (const [key, job] of level.jobs) {
      const [column, row] = key.split(',').map(Number);
      const { area } = tileCanvasArea(level, column, row);
      const isEdited = dirty.some((rect) => intersects(rect, area));
      const nextOp = isEdited ? null : opAfter(level.scene, area, job.drawnOps);
      if (nextOp === null) {
        job.drawn.close();
        level.jobs.delete(key);
      } else {
        job.nextOp = nextOp;
      }
    }
  }

  /** Free every tile; the next paint starts afresh. Call it when the page leaves the view for good. */
  release(): void {
    releaseLevel(this.level);
    releaseLevel(this.fallback);
    this.level = null;
    this.fallback = null;
  }

  private replaceFallback(level: Level | null): void {
    if (this.fallback !== level) releaseLevel(this.fallback);
    this.fallback = level;
  }

  /**
   * Draw the page over its paper, which the caller draws first (see `drawPaper`). With `sharp`
   * false a level rendered at another zoom may be shown rescaled; paint again with `sharp` true
   * once the zoom settles. Call `prepareMargin` once every page on screen is painted. Returns
   * whether the page's visible part is finished: every tile drawn at the frame's zoom.
   */
  paint(context: CanvasRenderingContext2D, frame: ViewFrame, sharp: boolean): boolean {
    if (frame.scene !== this.scene) this.setScene(frame.scene, { kind: 'replace' });
    this.preparableView = null;
    const { canvas } = context;
    const viewport = frame.scene.viewport;
    const pageWidth = width(viewport) * frame.scale;
    const pageHeight = height(viewport) * frame.scale;

    const visible = visibleRect(frame, canvas.width, canvas.height);
    if (!visible) return true;
    this.chooseLevel(frame, sharp);
    const level = this.level!;

    context.save();
    context.beginPath();
    context.rect(frame.origin.x, frame.origin.y, pageWidth, pageHeight);
    context.clip();
    if (this.fallback) this.drawLevel(context, frame, this.fallback, visible);
    const isComplete = this.drawLevel(context, frame, level, visible, frame.pictures);
    if (isComplete) {
      this.replaceFallback(null);
      if (level.scale === frame.scale) this.preparableView = visible;
    }
    this.drawOverlay(context, frame);
    context.restore();
    // A rescaled level waits for the sharp paint the caller asks for once the zoom settles.
    if (!isComplete && level.scale === frame.scale) this.requestPaint();
    return isComplete && level.scale === frame.scale;
  }

  /**
   * Draw tiles just outside the view with the frame's time left, so scrolling finds them ready.
   * Does nothing until the last `paint` drew every visible tile.
   */
  prepareMargin(frame: ViewFrame): void {
    const level = this.level;
    const visible = this.preparableView;
    if (!level || !visible || level.scene !== frame.scene || level.scale !== frame.scale) return;
    const shown = tileRange(level, visible, 0);
    const around = tileRange(level, visible, TILE_MARGIN);
    let isPrepared = true;
    for (const [column, row] of tilesByDistance(around, shown)) {
      if (inRange(shown, column, row)) continue;
      if (!hasTimeLeft(frame.budget)) {
        this.requestPaint();
        return;
      }
      const tile = this.updateTile(level, column, row, frame.budget, frame.pictures, true);
      if (!tile) isPrepared = false;
    }
    if (!isPrepared) this.requestPaint();
  }

  /**
   * Draw every tile of a page that is off screen, with the frame's time left, so the page shows
   * finished when it comes into view. `fromBottom` draws the bottom rows first, for a page above
   * the view. Returns whether every tile is drawn; call it again in a later frame until it is.
   */
  prerender(frame: PrerenderFrame, fromBottom: boolean): boolean {
    if (frame.scene !== this.scene) this.setScene(frame.scene, { kind: 'replace' });
    this.chooseLevel(frame, true);
    const level = this.level!;
    const { budget } = frame;
    const all = tileRange(level, frame.scene.viewport, 0);
    for (const [column, row] of tilesByRow(all, fromBottom)) {
      const existing = level.tiles.get(tileKey(column, row));
      if (existing && existing.dirty.length === 0) {
        existing.lastUsed = budget.started;
        continue;
      }
      if (!hasTimeLeft(budget)) return false;
      const tile = this.updateTile(level, column, row, budget, frame.pictures, true);
      // One tile at a time: its next part waits for the next frame.
      if (!tile) return false;
    }
    this.replaceFallback(null);
    return true;
  }

  /** Start a level at the frame's zoom unless the zoom is still moving and a level exists. */
  private chooseLevel(frame: PrerenderFrame, sharp: boolean): void {
    const level = this.level;
    if (level && level.scale === frame.scale) return;
    const canRescale = level !== null && level.tiles.size > 0 && !sharp;
    if (canRescale) return;
    if (level) releaseJobs(level);
    if (level?.tiles.size) this.replaceFallback(level);
    else releaseLevel(level);
    this.level = { scene: frame.scene, scale: frame.scale, tiles: new Map(), jobs: new Map() };
  }

  /**
   * Draw the level's tiles over the visible area. With `pictures` given, missing and dirty tiles
   * at the frame's own scale are rendered first, within the frame budget. Returns whether every
   * visible tile was drawn.
   */
  private drawLevel(
    context: CanvasRenderingContext2D,
    frame: ViewFrame,
    level: Level,
    visible: Rect,
    pictures?: PictureMap,
  ): boolean {
    const mayRender = pictures !== undefined && level.scale === frame.scale;
    const ratio = frame.scale / level.scale;
    const shown = tileRange(level, visible, 0);
    const { budget } = frame;
    let isComplete = true;
    for (const [column, row] of tilesByDistance(shown, shown)) {
      const mayStartWork = !budget.renderedAny || hasTimeLeft(budget);
      const tile = mayRender
        ? this.updateTile(level, column, row, budget, pictures, mayStartWork)
        : level.tiles.get(tileKey(column, row));
      if (!tile || tile.dirty.length > 0) isComplete = false;
      if (!tile) continue;
      tile.lastUsed = budget.started;
      const pixels = tilePixels(level, column, row);
      const left = frame.origin.x + (pixels.left / level.scale) * frame.scale;
      const top = frame.origin.y + (pixels.top / level.scale) * frame.scale;
      context.drawImage(
        tile.image,
        TILE_OVERLAP,
        TILE_OVERLAP,
        pixels.width,
        pixels.height,
        left,
        top,
        pixels.width * ratio,
        pixels.height * ratio,
      );
    }
    return isComplete;
  }

  /**
   * Bring a tile up to date and return it, or undefined while it is not drawn yet. Dirty areas are
   * redrawn at once, so an edit shows in the frame it is made; a missing tile gets its next part
   * drawn when `mayStartWork`.
   */
  private updateTile(
    level: Level,
    column: number,
    row: number,
    budget: FrameBudget,
    pictures: PictureMap,
    mayStartWork: boolean,
  ): Tile | undefined {
    const key = tileKey(column, row);
    const tile = level.tiles.get(key);
    if (tile && tile.dirty.length === 0) return tile;
    if (!tile && !mayStartWork) return undefined;
    const updated = tile
      ? this.redrawTile(level, column, row, tile, pictures)
      : this.drawTilePart(level, column, row, budget, pictures);
    budget.renderedAny = true;
    if (!updated) return undefined;
    updated.lastUsed = budget.started;
    storeTile(level, key, updated);
    trimTileMemory(budget.started);
    return updated;
  }

  /**
   * Draw the next part of a new tile: its operations in order from where the last part stopped,
   * until their estimated cost fills what is left of the frame budget, and at least one. Returns
   * the tile once every operation is drawn.
   */
  private drawTilePart(
    level: Level,
    column: number,
    row: number,
    budget: FrameBudget,
    pictures: PictureMap,
  ): Tile | undefined {
    const started = performance.now();
    const key = tileKey(column, row);
    const job = level.jobs.get(key);
    const { canvasWidth, canvasHeight, area, transform } = tileCanvasArea(level, column, row);
    const context = tileContext(canvasWidth, canvasHeight);
    if (job) context.drawImage(job.drawn, 0, 0);
    context.setTransform(...transform);
    context.imageSmoothingQuality = 'high';
    const { scene, scale } = level;
    const remainingMs = FRAME_BUDGET_MS - (started - budget.started);
    const affordableWork = Math.max(MIN_PART_WORK_UNITS, remainingMs / msPerWorkUnit);
    let work = 0;
    let nextOp = job?.nextOp ?? 0;
    let drawnOps = job?.drawnOps ?? 0;
    for (; nextOp < scene.ops.length; nextOp++) {
      const op = scene.ops[nextOp];
      const bounds = opBounds(op);
      if (!intersects(bounds, area)) continue;
      const opWork = drawingWork(op, bounds, area, scale);
      if (
        work > 0 &&
        (work + opWork > affordableWork || ((drawnOps & 7) === 0 && !hasTimeLeft(budget)))
      ) {
        break;
      }
      drawOp(context, op, { scale, pictures }, scene);
      work += opWork;
      drawnOps++;
    }
    const image = context.canvas.transferToImageBitmap();
    job?.drawn.close();
    learnDrawingCost(work, performance.now() - started);
    if (nextOp < scene.ops.length) {
      level.jobs.set(key, { drawn: image, nextOp, drawnOps });
      return undefined;
    }
    level.jobs.delete(key);
    return { image, dirty: [], lastUsed: budget.started };
  }

  /** Redraw the dirty areas of a tile. */
  private redrawTile(
    level: Level,
    column: number,
    row: number,
    existing: Tile,
    pictures: PictureMap,
  ): Tile {
    const { canvasWidth, canvasHeight, area, transform } = tileCanvasArea(level, column, row);
    const context = tileContext(canvasWidth, canvasHeight);
    context.drawImage(existing.image, 0, 0);
    const { scene, scale } = level;
    for (const region of existing.dirty) {
      // Whole canvas pixels around the region, widened for antialiasing.
      const left = Math.max(0, Math.floor((region.left - area.left) * scale) - ANTIALIAS_PIXELS);
      const top = Math.max(0, Math.floor((region.top - area.top) * scale) - ANTIALIAS_PIXELS);
      const right = Math.min(
        canvasWidth,
        Math.ceil((region.right - area.left) * scale) + ANTIALIAS_PIXELS,
      );
      const bottom = Math.min(
        canvasHeight,
        Math.ceil((region.bottom - area.top) * scale) + ANTIALIAS_PIXELS,
      );
      if (right <= left || bottom <= top) continue;
      context.save();
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(left, top, right - left, bottom - top);
      context.beginPath();
      context.rect(left, top, right - left, bottom - top);
      context.clip();
      context.setTransform(...transform);
      context.imageSmoothingQuality = 'high';
      const drawn = {
        left: area.left + left / scale,
        top: area.top + top / scale,
        right: area.left + right / scale,
        bottom: area.top + bottom / scale,
      };
      for (const op of scene.ops) {
        if (intersects(opBounds(op), drawn)) drawOp(context, op, { scale, pictures }, scene);
      }
      context.restore();
    }
    const image = context.canvas.transferToImageBitmap();
    return { image, dirty: [], lastUsed: existing.lastUsed };
  }

  private drawOverlay(context: CanvasRenderingContext2D, frame: ViewFrame): void {
    const { scene, scale, pixelRatio } = frame;
    const viewport = scene.viewport;
    context.setTransform(
      scale,
      0,
      0,
      scale,
      frame.origin.x - viewport.left * scale,
      frame.origin.y - viewport.top * scale,
    );
    if (frame.highlighted.size) {
      context.lineWidth = (HIGHLIGHT_WIDTH * pixelRatio) / scale;
      context.strokeStyle = HIGHLIGHT;
      for (const op of scene.ops) {
        if (op.kind === 'fill' && frame.highlighted.has(op.uuid))
          context.stroke(ringsPath(op.rings));
        const isBox = op.kind === 'text' || (op.kind === 'picture' && op.role === 'image');
        if (isBox && op.uuid && frame.highlighted.has(op.uuid)) {
          const { left, top, right, bottom } = op.rect;
          context.strokeRect(left, top, right - left, bottom - top);
        }
      }
    }
    if (frame.lasso.length > 1) {
      context.beginPath();
      context.moveTo(frame.lasso[0][0], frame.lasso[0][1]);
      for (const [x, y] of frame.lasso.slice(1)) context.lineTo(x, y);
      context.closePath();
      context.fillStyle = LASSO_FILL;
      context.fill();
      context.setLineDash(LASSO_DASH.map((length) => (length * pixelRatio) / scale));
      context.lineWidth = (LASSO_WIDTH * pixelRatio) / scale;
      context.strokeStyle = LASSO_STROKE;
      context.stroke();
      context.setLineDash([]);
    }
    frame.drawOverlay?.(context);
  }
}
