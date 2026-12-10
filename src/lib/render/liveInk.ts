/**
 * The stroke under the pen, drawn on two canvases of its own above the page so that writing never
 * redraws the page. Pieces of the outline that can no longer change are drawn once onto the
 * settled canvas; the end of the stroke, which changes with every pen event, is drawn onto the
 * tail canvas and cleared again the next frame. A frame therefore costs the same however long the
 * stroke is.
 *
 * Both canvases sit in one element whose CSS opacity is the ink's: they are drawn opaque, and the
 * element is composited once, so a translucent highlighter does not darken where pieces overlap.
 */
import type { Rect } from '../format/note';
import { flatten, type FlatRings } from '../geometry/objects';
import type { LiveOutline, LivePoint } from '../geometry/pens';
import { outlinePieces, type Ring } from '../geometry/polygons';
import type { Outline } from '../geometry/strokes';

/** Page units to device pixels: `device = page × scale + offset`. */
export interface InkTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

/** Antialiasing reaches this far past an outline, in device pixels. */
const ANTIALIAS_PIXELS = 2;

function piecesPath(pieces: readonly Ring[]): Path2D {
  const path = new Path2D();
  for (const ring of pieces) {
    if (ring.length < 3) continue;
    path.moveTo(ring[0].x, ring[0].y);
    for (let index = 1; index < ring.length; index++) path.lineTo(ring[index].x, ring[index].y);
    // Not `closePath`, which is slow on long paths (see `ringsPath`).
    path.lineTo(ring[0].x, ring[0].y);
  }
  return path;
}

function piecesBounds(pieces: readonly Ring[]): Rect | null {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const ring of pieces) {
    for (const { x, y } of ring) {
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  return right >= left ? { left, top, right, bottom } : null;
}

function sameTransform(first: InkTransform | null, second: InkTransform): boolean {
  return (
    first !== null &&
    first.scale === second.scale &&
    first.offsetX === second.offsetX &&
    first.offsetY === second.offsetY
  );
}

export class LiveInkLayer {
  private outline: LiveOutline | null = null;
  /** Settled pieces as drawn, kept to draw them again when the view moves. */
  private settled: { pieces: Ring[]; path: Path2D }[] = [];
  /** Device pixels the tail covers on its canvas, cleared before the next tail is drawn. */
  private tailArea: Rect | null = null;
  private transform: InkTransform | null = null;
  private colour = '';
  private readonly settledContext: CanvasRenderingContext2D;
  private readonly tailContext: CanvasRenderingContext2D;

  constructor(
    private readonly settledCanvas: HTMLCanvasElement,
    private readonly tailCanvas: HTMLCanvasElement,
    private readonly group: HTMLElement,
  ) {
    // Not `desynchronized`: the page canvas takes the stroke over in the frame these are cleared,
    // and both must reach the screen together.
    this.settledContext = settledCanvas.getContext('2d')!;
    this.tailContext = tailCanvas.getContext('2d')!;
  }

  get isWriting(): boolean {
    return this.outline !== null;
  }

  /** Start a stroke in `colour` (an opaque CSS colour) shown at `opacity`. */
  start(outline: LiveOutline, colour: string, opacity: number): void {
    this.clear();
    this.outline = outline;
    this.colour = colour;
    this.group.style.opacity = String(opacity);
  }

  add(point: LivePoint): void {
    this.outline?.add(point);
  }

  /**
   * Draw what was added since the last frame. `width` and `height` are the canvases' size in
   * device pixels; a new size or transform draws the settled pieces again.
   */
  draw(transform: InkTransform, width: number, height: number, predicted: LivePoint[] = []): void {
    const outline = this.outline;
    if (!outline) return;
    const isResized = this.resize(width, height);
    if (isResized || !sameTransform(this.transform, transform)) {
      this.transform = transform;
      this.redrawSettled();
    }
    this.drawSettled(outline.takeSettled());
    this.drawTail(outlinePieces(outline.tail(predicted)));
  }

  /**
   * End the stroke: its whole outline as rings for the page to draw until the page itself has the
   * stroke. The canvases keep showing it until `clear`.
   */
  finish(): FlatRings | null {
    const outline = this.outline;
    if (!outline) return null;
    this.outline = null;
    const pieces = this.settled.flatMap((piece) => piece.pieces);
    pieces.push(...outlinePieces(outline.takeSettled()), ...outlinePieces(outline.tail()));
    return pieces.length ? flatten(pieces) : null;
  }

  clear(): void {
    this.outline = null;
    this.settled = [];
    this.tailArea = null;
    this.transform = null;
    for (const context of [this.settledContext, this.tailContext]) {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    }
  }

  private resize(width: number, height: number): boolean {
    let isResized = false;
    for (const canvas of [this.settledCanvas, this.tailCanvas]) {
      if (canvas.width === width && canvas.height === height) continue;
      canvas.width = width;
      canvas.height = height;
      isResized = true;
    }
    if (isResized) this.tailArea = null;
    return isResized;
  }

  private applyTransform(context: CanvasRenderingContext2D): void {
    const { scale, offsetX, offsetY } = this.transform!;
    context.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    context.fillStyle = this.colour;
  }

  private redrawSettled(): void {
    const context = this.settledContext;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    this.applyTransform(context);
    for (const piece of this.settled) context.fill(piece.path, 'nonzero');
  }

  private drawSettled(outline: Outline): void {
    const pieces = outlinePieces(outline);
    if (pieces.length === 0) return;
    const path = piecesPath(pieces);
    this.settled.push({ pieces, path });
    this.applyTransform(this.settledContext);
    this.settledContext.fill(path, 'nonzero');
  }

  private drawTail(pieces: Ring[]): void {
    const context = this.tailContext;
    context.setTransform(1, 0, 0, 1, 0, 0);
    const previous = this.tailArea;
    if (previous) {
      context.clearRect(
        previous.left,
        previous.top,
        previous.right - previous.left,
        previous.bottom - previous.top,
      );
    } else {
      context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    }
    const bounds = piecesBounds(pieces);
    if (!bounds) {
      this.tailArea = null;
      return;
    }
    const { scale, offsetX, offsetY } = this.transform!;
    this.tailArea = {
      left: Math.floor(bounds.left * scale + offsetX) - ANTIALIAS_PIXELS,
      top: Math.floor(bounds.top * scale + offsetY) - ANTIALIAS_PIXELS,
      right: Math.ceil(bounds.right * scale + offsetX) + ANTIALIAS_PIXELS,
      bottom: Math.ceil(bounds.bottom * scale + offsetY) + ANTIALIAS_PIXELS,
    };
    this.applyTransform(context);
    context.fill(piecesPath(pieces), 'nonzero');
  }
}
