/**
 * Draws a `PageScene` on a 2D canvas (on screen, thumbnails, PNG export and replay).
 */
import type { Note, Rect } from '../format/note';
import type { FlatRings } from '../geometry/objects';
import { cssColor, type Rgba } from '../edit/color';
import { cssFont, measureEm } from './fonts';
import type { DrawOp, PageScene, TextOp } from './scene';
import { decorationBars, layoutText, type TextLine } from './text';

type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const pathCache = new WeakMap<FlatRings, Path2D>();
/** Dot grid paths by their centres (shared between scenes) and radius. */
const dotsPathCache = new WeakMap<Float32Array, Map<number, Path2D>>();

function traceRingsInto(target: Path2D | Context2D, rings: FlatRings): void {
  let offset = 0;
  for (const length of rings.lengths) {
    if (length > 0) {
      const startX = rings.coords[offset];
      const startY = rings.coords[offset + 1];
      target.moveTo(startX, startY);
      for (let vertex = 1; vertex < length; vertex++) {
        target.lineTo(rings.coords[offset + 2 * vertex], rings.coords[offset + 2 * vertex + 1]);
      }
      target.lineTo(startX, startY);
    }
    offset += 2 * length;
  }
}

/**
 * The rings as one path. Each ring is closed with a line back to its start rather than
 * `closePath`, which in Chromium takes time proportional to the path so far: a pen stroke of a few
 * thousand brush stamps took a tenth of a second to build.
 */
export function ringsPath(rings: FlatRings): Path2D {
  const cached = pathCache.get(rings);
  if (cached) return cached;
  const path = new Path2D();
  traceRingsInto(path, rings);
  pathCache.set(rings, path);
  return path;
}

// ---------------------------------------------------------------------------
// Pencil grain: per-point opacity with mean 0.83 and spread 0.13, correlated over ~1.5 units, as
// measured on the app's export. The tile is seeded, so every render is identical.
// ---------------------------------------------------------------------------

export const PENCIL_GRAIN_MEAN = 0.83;
const PENCIL_GRAIN_SPREAD = 0.13;
const GRAIN_CORRELATION = 1.5; // page units
const GRAIN_TILE_PIXELS = 256;
const GRAIN_PIXELS_PER_UNIT = 4;
const GRAIN_SEED = 0x5eed;

function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One pass of a wrapping box blur along rows or columns in O(size^2) using a sliding sum. */
function boxBlur(values: Float32Array, size: number, radius: number, alongRows: boolean) {
  const output = new Float32Array(values.length);
  const invWidth = 1 / (2 * radius + 1);
  if (alongRows) {
    for (let row = 0; row < size; row++) {
      const base = row * size;
      let sum = 0;
      for (let offset = -radius; offset <= radius; offset++) {
        sum += values[base + ((offset + size) % size)];
      }
      output[base] = sum * invWidth;
      for (let col = 1; col < size; col++) {
        const leave = (col - 1 - radius + size) % size;
        const enter = (col + radius) % size;
        sum += values[base + enter] - values[base + leave];
        output[base + col] = sum * invWidth;
      }
    }
  } else {
    for (let col = 0; col < size; col++) {
      let sum = 0;
      for (let offset = -radius; offset <= radius; offset++) {
        sum += values[((offset + size) % size) * size + col];
      }
      output[col] = sum * invWidth;
      for (let row = 1; row < size; row++) {
        const leave = (row - 1 - radius + size) % size;
        const enter = (row + radius) % size;
        sum += values[enter * size + col] - values[leave * size + col];
        output[row * size + col] = sum * invWidth;
      }
    }
  }
  return output;
}

let grainOpacity: Float32Array | null = null;

/** Opacity per tile pixel; the tile wraps seamlessly. */
function grainTile(): Float32Array {
  if (grainOpacity) return grainOpacity;
  const size = GRAIN_TILE_PIXELS;
  const random = seededRandom(GRAIN_SEED);
  let values = new Float32Array(size * size).map(() => random() - 0.5);
  // Three box passes approximate a Gaussian of the measured correlation length.
  const sigma = GRAIN_CORRELATION * GRAIN_PIXELS_PER_UNIT;
  const boxWidth = Math.sqrt((12 * sigma * sigma) / 3 + 1); // n box passes: σ² = n(w² - 1)/12
  const radius = Math.max(1, Math.round((boxWidth - 1) / 2));
  for (let pass = 0; pass < 3; pass++) {
    values = boxBlur(values, size, radius, true);
    values = boxBlur(values, size, radius, false);
  }
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const deviation = Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length);
  grainOpacity = values.map((value) =>
    Math.min(
      Math.max(PENCIL_GRAIN_MEAN + (PENCIL_GRAIN_SPREAD * (value - mean)) / deviation, 0),
      1,
    ),
  );
  return grainOpacity;
}

const MAX_GRAIN_PATTERNS = 12;
const grainPatterns = new Map<string, OffscreenCanvas>();

function grainCanvas(color: Rgba): OffscreenCanvas {
  const key = cssColor(color);
  const cached = grainPatterns.get(key);
  if (cached) {
    grainPatterns.delete(key);
    grainPatterns.set(key, cached);
    return cached;
  }
  const size = GRAIN_TILE_PIXELS;
  const canvas = new OffscreenCanvas(size, size);
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(size, size);
  const opacity = grainTile();
  for (let index = 0; index < opacity.length; index++) {
    image.data[4 * index] = color.r;
    image.data[4 * index + 1] = color.g;
    image.data[4 * index + 2] = color.b;
    image.data[4 * index + 3] = Math.round(255 * color.a * opacity[index]);
  }
  context.putImageData(image, 0, 0);
  grainPatterns.set(key, canvas);
  if (grainPatterns.size > MAX_GRAIN_PATTERNS) {
    const oldestKey = grainPatterns.keys().next().value!;
    const oldest = grainPatterns.get(oldestKey)!;
    grainPatterns.delete(oldestKey);
    oldest.width = 0;
    oldest.height = 0;
  }
  return canvas;
}

const grainPatternCache = new WeakMap<Context2D, Map<string, CanvasPattern>>();
const GRAIN_TRANSFORM =
  typeof DOMMatrix !== 'undefined' ? new DOMMatrix().scale(1 / GRAIN_PIXELS_PER_UNIT) : null;

function grainPattern(context: Context2D, color: Rgba): CanvasPattern {
  let byColor = grainPatternCache.get(context);
  if (!byColor) {
    byColor = new Map();
    grainPatternCache.set(context, byColor);
  }
  const key = cssColor(color);
  let pattern = byColor.get(key);
  if (pattern) {
    byColor.delete(key);
    byColor.set(key, pattern);
    return pattern;
  }
  pattern = context.createPattern(grainCanvas(color), 'repeat')!;
  pattern.setTransform(GRAIN_TRANSFORM ?? new DOMMatrix().scale(1 / GRAIN_PIXELS_PER_UNIT));
  byColor.set(key, pattern);
  if (byColor.size > MAX_GRAIN_PATTERNS) {
    byColor.delete(byColor.keys().next().value!);
  }
  return pattern;
}

// ---------------------------------------------------------------------------

export type Picture = ImageBitmap | HTMLImageElement;
export type PictureMap = ReadonlyMap<string, CanvasImageSource & { width: number; height: number }>;

const SNIFF_BYTES = 1024;

/** Stickers are SVG files; other pictures are PNG, JPEG or WebP. */
export function isSvg(bytes: Uint8Array): boolean {
  const head = new TextDecoder().decode(bytes.subarray(0, SNIFF_BYTES)).trimStart();
  return head.startsWith('<') && head.includes('<svg');
}

/**
 * `createImageBitmap` cannot decode SVG in every browser, so SVG goes through an image element,
 * which also keeps it sharp at any zoom. Like any image element, it cannot run scripts or load
 * other files.
 */
export async function decodeSvg(bytes: Uint8Array): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Decode the pictures a set of scenes uses. Missing archive members are reported, not skipped. */
export async function loadPictures(
  note: Note,
  paths: Iterable<string>,
  into: Map<string, Picture>,
) {
  const missing: string[] = [];
  await Promise.all(
    [...new Set(paths)].map(async (path) => {
      if (into.has(path)) return;
      const bytes = note.files.get(path);
      if (!bytes) {
        missing.push(path);
        return;
      }
      const picture = isSvg(bytes)
        ? await decodeSvg(bytes)
        : await createImageBitmap(new Blob([bytes as BlobPart]));
      into.set(path, picture);
    }),
  );
  return missing;
}

const layouts = new WeakMap<TextOp, TextLine[]>();

/** The lines of a text operation, measured in the default font. */
export function textLines(op: TextOp): TextLine[] {
  const cached = layouts.get(op);
  if (cached) return cached;
  const lines = layoutText(op, measureEm);
  layouts.set(op, lines);
  return lines;
}

function drawText(context: Context2D, op: TextOp): void {
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  let font = '';
  for (const line of textLines(op)) {
    for (const run of line.runs) {
      const runFont = cssFont(run.font, op.size);
      if (runFont !== font) context.font = font = runFont;
      context.fillStyle = cssColor(run.color);
      context.fillText(run.text, run.x, line.baseline);
      for (const bar of decorationBars(run, line.baseline, op.size)) {
        context.fillRect(bar.left, bar.top, bar.right - bar.left, bar.bottom - bar.top);
      }
    }
  }
}

/** Where a rendered PDF page is kept in a note's picture map (see `pdfPages.svelte.ts`). */
export function pdfPictureKey(path: string, pageIndex: number): string {
  return `pdf:${path}#${pageIndex}`;
}

export function picturePaths(scene: PageScene): string[] {
  return scene.ops.flatMap((op) => (op.kind === 'picture' ? [op.path] : []));
}

export interface CanvasOptions {
  /** Output pixels per page unit. */
  scale: number;
  pictures: PictureMap;
  /** Objects to outline as selected. */
  selected?: ReadonlySet<string>;
  /** Device pixel at which the viewport's top-left corner is drawn (default: the origin). */
  origin?: { x: number; y: number };
  /**
   * Cache `Path2D` instances per `FlatRings` (default true). Turn off for one-shot renders
   * (thumbnails, PNG exports) so Skia `Path2D` allocations do not build up in native memory.
   */
  cachePaths?: boolean;
}

/** A dot grid's path, built once per grid: a page holds thousands of dots. */
function dotsPath(centres: Float32Array, radius: number): Path2D {
  let byRadius = dotsPathCache.get(centres);
  if (!byRadius) {
    byRadius = new Map();
    dotsPathCache.set(centres, byRadius);
  }
  const cached = byRadius.get(radius);
  if (cached) return cached;
  const path = new Path2D();
  for (let index = 0; index < centres.length; index += 2) {
    path.moveTo(centres[index] + radius, centres[index + 1]);
    path.arc(centres[index], centres[index + 1], radius, 0, 2 * Math.PI);
  }
  byRadius.set(radius, path);
  return path;
}

/** How far a bitmap's size may differ from the size it is drawn at to be copied unscaled. */
const UNSCALED_TOLERANCE_PIXELS = 1;

/**
 * Copy a bitmap rendered for its output size (a PDF page rendered for the page view's zoom) without
 * resampling, at the whole output pixel nearest `rect`: resampling a large bitmap, above all when
 * scaling it down, takes many times longer. The bitmap moves by at most half an output pixel.
 * Returns false, drawing nothing, when the bitmap is not within a pixel of the output size or the
 * drawing is rotated or skewed.
 */
function drawPixelForPixel(context: Context2D, bitmap: CanvasImageSource, rect: Rect): boolean {
  const { a, b, c, d, e, f } = context.getTransform();
  if (b !== 0 || c !== 0) return false;
  const { width: bitmapWidth, height: bitmapHeight } = bitmap as ImageBitmap;
  const outputWidth = (rect.right - rect.left) * a;
  const outputHeight = (rect.bottom - rect.top) * d;
  const isOutputSize =
    Math.abs(outputWidth - bitmapWidth) <= UNSCALED_TOLERANCE_PIXELS &&
    Math.abs(outputHeight - bitmapHeight) <= UNSCALED_TOLERANCE_PIXELS;
  if (!isOutputSize) return false;
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.drawImage(bitmap, Math.round(rect.left * a + e), Math.round(rect.top * d + f));
  context.restore();
  return true;
}

export function drawOp(
  context: Context2D,
  op: DrawOp,
  options: CanvasOptions,
  scene: PageScene,
): void {
  switch (op.kind) {
    case 'background': {
      const { left, top, right, bottom } = scene.viewport;
      context.fillStyle = cssColor(op.color);
      context.fillRect(left, top, right - left, bottom - top);
      return;
    }
    case 'dots': {
      context.fillStyle = cssColor(op.color);
      context.fill(dotsPath(op.centres, op.radius));
      return;
    }
    case 'lines': {
      context.beginPath();
      for (let index = 0; index < op.segments.length; index += 4) {
        context.moveTo(op.segments[index], op.segments[index + 1]);
        context.lineTo(op.segments[index + 2], op.segments[index + 3]);
      }
      context.lineWidth = op.width;
      context.strokeStyle = cssColor(op.color);
      context.stroke();
      return;
    }
    case 'picture': {
      const picture = options.pictures.get(op.path);
      if (!picture) return;
      const { left, top, right, bottom } = op.rect;
      context.drawImage(picture, left, top, right - left, bottom - top);
      return;
    }
    case 'pdfPage': {
      const bitmap = options.pictures.get(pdfPictureKey(op.path, op.pageIndex));
      if (!bitmap) return;
      const { left, top, right, bottom } = op.rect;
      if (drawPixelForPixel(context, bitmap, op.rect)) return;
      context.drawImage(bitmap, left, top, right - left, bottom - top);
      return;
    }
    case 'fill': {
      context.fillStyle = op.grain ? grainPattern(context, op.color) : cssColor(op.color);
      if (options.cachePaths === false) {
        context.beginPath();
        traceRingsInto(context, op.rings);
        context.fill('nonzero');
        if (options.selected?.has(op.uuid)) {
          context.lineWidth = 2 / options.scale;
          context.strokeStyle = 'rgb(255 59 48)';
          context.stroke();
        }
        return;
      }
      const path = ringsPath(op.rings);
      context.fill(path, 'nonzero');
      if (options.selected?.has(op.uuid)) {
        context.lineWidth = 2 / options.scale;
        context.strokeStyle = 'rgb(255 59 48)';
        context.stroke(path);
      }
      return;
    }
    case 'text':
      drawText(context, op);
  }
}

/** Draw the scene's viewport with its top-left corner at the canvas origin. */
export function drawScene(context: Context2D, scene: PageScene, options: CanvasOptions): void {
  const { scale } = options;
  const origin = options.origin ?? { x: 0, y: 0 };
  context.save();
  context.setTransform(
    scale,
    0,
    0,
    scale,
    origin.x - scene.viewport.left * scale,
    origin.y - scene.viewport.top * scale,
  );
  context.imageSmoothingQuality = 'high';
  for (const op of scene.ops) drawOp(context, op, options, scene);
  context.restore();
}

/** Render a scene to a PNG at `scale` pixels per page unit. */
export async function sceneToPng(
  scene: PageScene,
  scale: number,
  pictures: PictureMap,
): Promise<Blob> {
  const { left, top, right, bottom } = scene.viewport;
  const canvas = new OffscreenCanvas(
    Math.round((right - left) * scale),
    Math.round((bottom - top) * scale),
  );
  drawScene(canvas.getContext('2d')!, scene, { scale, pictures, cachePaths: false });
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  canvas.width = 0;
  canvas.height = 0;
  return blob;
}
