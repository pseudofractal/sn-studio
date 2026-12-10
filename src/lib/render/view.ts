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
 */
import type { Point, Rect } from '../format/note';
import { drawOp, ringsPath, type PictureMap } from './canvas';
import { intersects, opBounds } from './bounds';
import type { PageScene } from './scene';

/** 100% zoom shows the page at its printed size: 96 CSS px per inch, 0.1 mm per page unit. */
export const CSS_PIXELS_PER_PAGE_UNIT = 96 / 25.4 / 10;
/** Tile edge in device pixels. */
const TILE_PIXELS = 512;
/** Rendering time per frame before the rest waits for the next frame (milliseconds). */
const FRAME_BUDGET_MS = 10;
/** Tiles kept and prepared around the visible ones, in tiles on each side. */
const TILE_MARGIN = 1;
/** Antialiasing reaches this far past an outline, in device pixels. */
const ANTIALIAS_PIXELS = 2;
/**
 * Tiles are rendered this many device pixels wider on each side and shown without that margin:
 * the browser antialiases a shape cut by a canvas edge slightly differently, which would show as
 * faint seams between tiles.
 */
const TILE_OVERLAP = 8;
const PAGE_SHADOW = 'rgb(0 0 0 / 0.35)';
const PAGE_SHADOW_BLUR = 16; // CSS pixels
const PAPER = '#fff';
const HIGHLIGHT = 'rgb(255 59 48)';
const HIGHLIGHT_WIDTH = 1.5; // CSS pixels
const LASSO_FILL = 'rgb(137 180 250 / 0.15)';
const LASSO_STROKE = 'rgb(30 102 245)';
const LASSO_DASH = [6, 4]; // CSS pixels
const LASSO_WIDTH = 1.5; // CSS pixels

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
}

/**
 * How a new scene relates to the one shown before: another page or crop (`replace`), the same
 * page with other colours or filters (`restyle`, the old picture shows until the new one is
 * drawn), or the same page with some objects added, removed or changed (`objects`).
 */
export type SceneChange =
  { kind: 'replace' } | { kind: 'restyle' } | { kind: 'objects'; dirty: Rect[] };

interface Tile {
  /** The tile with `TILE_OVERLAP` pixels on every side. */
  canvas: OffscreenCanvas;
  /** Areas (page units) to draw again before the tile is shown. */
  dirty: Rect[];
}

/** One zoom level of one scene: tiles keyed by "column,row". */
interface Level {
  scene: PageScene;
  scale: number;
  tiles: Map<string, Tile>;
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

  /** `requestPaint` is called when tiles are still missing after a paint. */
  constructor(private readonly requestPaint: () => void) {}

  /** Show `scene` from the next paint on; `change` says what can be kept from the last one. */
  setScene(scene: PageScene, change: SceneChange): void {
    const previous = this.level;
    this.scene = scene;
    if (!previous || change.kind === 'replace') {
      this.level = null;
      this.fallback = null;
      return;
    }
    if (change.kind === 'restyle') {
      this.fallback = previous.tiles.size ? previous : this.fallback;
      this.level = null;
      return;
    }
    // The old fallback shows objects as they were; the edited level is better on its own.
    this.fallback = null;
    previous.scene = scene;
    for (const [key, tile] of previous.tiles) {
      const [column, row] = key.split(',').map(Number);
      const area = pixelsToPage(previous, tilePixels(previous, column, row));
      for (const rect of change.dirty) if (intersects(rect, area)) tile.dirty.push(rect);
    }
  }

  /**
   * Draw a frame. With `sharp` false a level rendered at another zoom may be shown rescaled; paint
   * again with `sharp` true once the zoom settles.
   */
  paint(context: CanvasRenderingContext2D, frame: ViewFrame, sharp: boolean): void {
    if (frame.scene !== this.scene) this.setScene(frame.scene, { kind: 'replace' });
    const { canvas } = context;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    const viewport = frame.scene.viewport;
    const pageWidth = width(viewport) * frame.scale;
    const pageHeight = height(viewport) * frame.scale;
    context.shadowColor = PAGE_SHADOW;
    context.shadowBlur = PAGE_SHADOW_BLUR * frame.pixelRatio;
    context.fillStyle = PAPER;
    context.fillRect(frame.origin.x, frame.origin.y, pageWidth, pageHeight);
    context.shadowColor = 'transparent';

    const visible = visibleRect(frame, canvas.width, canvas.height);
    if (!visible) return;
    this.chooseLevel(frame, sharp);
    const level = this.level!;

    context.save();
    context.beginPath();
    context.rect(frame.origin.x, frame.origin.y, pageWidth, pageHeight);
    context.clip();
    if (this.fallback) this.drawLevel(context, frame, this.fallback, visible);
    const isComplete = this.drawLevel(context, frame, level, visible, frame.pictures);
    if (isComplete) {
      this.fallback = null;
      this.evict(level, tileRange(level, visible, TILE_MARGIN));
    }
    this.drawOverlay(context, frame);
    context.restore();
    // A rescaled level waits for the sharp paint the caller asks for once the zoom settles.
    if (!isComplete && level.scale === frame.scale) this.requestPaint();
  }

  /** Start a level at the frame's zoom unless the zoom is still moving and a level exists. */
  private chooseLevel(frame: ViewFrame, sharp: boolean): void {
    const level = this.level;
    if (level && level.scale === frame.scale) return;
    const canRescale = level !== null && level.tiles.size > 0 && !sharp;
    if (canRescale) return;
    if (level?.tiles.size) this.fallback = level;
    this.level = { scene: frame.scene, scale: frame.scale, tiles: new Map() };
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
    const started = performance.now();
    let renderedAny = false;
    let isComplete = true;
    for (const [column, row] of tilesByDistance(shown, shown)) {
      const key = tileKey(column, row);
      let tile = level.tiles.get(key);
      const needsWork = !tile || tile.dirty.length > 0;
      const hasTime = !renderedAny || performance.now() - started < FRAME_BUDGET_MS;
      if (needsWork && mayRender && (hasTime || tile?.dirty.length)) {
        tile = this.renderTile(level, column, row, tile, pictures);
        level.tiles.set(key, tile);
        renderedAny = true;
      } else if (needsWork) {
        isComplete = false;
      }
      if (!tile) continue;
      const pixels = tilePixels(level, column, row);
      const left = frame.origin.x + (pixels.left / level.scale) * frame.scale;
      const top = frame.origin.y + (pixels.top / level.scale) * frame.scale;
      context.drawImage(
        tile.canvas,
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
    if (isComplete && mayRender) this.prepareMargin(level, visible, shown, started, pictures);
    return isComplete;
  }

  /** Render tiles just outside the view with the time left, so scrolling finds them ready. */
  private prepareMargin(
    level: Level,
    visible: Rect,
    shown: TileRange,
    started: number,
    pictures: PictureMap,
  ): void {
    const around = tileRange(level, visible, TILE_MARGIN);
    for (const [column, row] of tilesByDistance(around, shown)) {
      if (inRange(shown, column, row)) continue;
      if (performance.now() - started >= FRAME_BUDGET_MS) {
        this.requestPaint();
        return;
      }
      const key = tileKey(column, row);
      const tile = level.tiles.get(key);
      if (tile && tile.dirty.length === 0) continue;
      level.tiles.set(key, this.renderTile(level, column, row, tile, pictures));
    }
  }

  /** Draw a new tile, or redraw the dirty areas of an existing one. */
  private renderTile(
    level: Level,
    column: number,
    row: number,
    existing: Tile | undefined,
    pictures: PictureMap,
  ): Tile {
    const pixels = tilePixels(level, column, row);
    const canvasWidth = pixels.width + 2 * TILE_OVERLAP;
    const canvasHeight = pixels.height + 2 * TILE_OVERLAP;
    const tile = existing ?? {
      canvas: new OffscreenCanvas(canvasWidth, canvasHeight),
      dirty: [],
    };
    const context = tile.canvas.getContext('2d')!;
    // The page area the whole tile canvas holds, overlap included.
    const area = pixelsToPage(level, {
      left: pixels.left - TILE_OVERLAP,
      top: pixels.top - TILE_OVERLAP,
      width: canvasWidth,
      height: canvasHeight,
    });
    const regions = existing ? tile.dirty : [area];
    tile.dirty = [];
    const { scene, scale } = level;
    const translateX = TILE_OVERLAP - pixels.left - scene.viewport.left * scale;
    const translateY = TILE_OVERLAP - pixels.top - scene.viewport.top * scale;
    for (const region of regions) {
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
      context.setTransform(scale, 0, 0, scale, translateX, translateY);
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
    return tile;
  }

  /** Drop tiles far from the view so memory stays bounded. */
  private evict(level: Level, keep: TileRange): void {
    for (const key of level.tiles.keys()) {
      const [column, row] = key.split(',').map(Number);
      if (!inRange(keep, column, row)) level.tiles.delete(key);
    }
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
