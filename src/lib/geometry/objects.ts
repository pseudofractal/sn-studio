/**
 * Geometry of whole page objects in a compact, transferable form, as the renderers consume it.
 *
 * `pieces` quality keeps the raw pieces (fast; filled with the nonzero rule they paint the exact
 * union) and is used on screen. `union` quality merges and simplifies them, which takes longer but
 * makes PDF and SVG files several times smaller.
 */
import { Clipper } from 'clipper2-ts';
import {
  LineStyle,
  ObjectKind,
  pagePoints,
  pageWidth,
  PEN_KINDS,
  type PageObject,
  type Point,
  type Rect,
} from '../format/note';
import {
  CIRCLE_BRUSH,
  constantRecords,
  directionalRecords,
  ELLIPSE_BRUSH,
  NIB_ELLIPSE_MINOR_RADIUS,
  penSettingsFromBrush,
  vectorPenSamples,
} from './neopen';
import { penOutline, shapeGeometry } from './pens';
import { tapeHatch, tapeOutline } from './tapes';
import { chainFlatCoords, chainRings, outlinePieces, type Rings } from './polygons';
import { unionRings } from './union';
import type { Chain, Outline } from './strokes';

/** Coordinates x0 y0 x1 y1 ... in page units, with the vertex count of each ring. */
export interface FlatRings {
  coords: Float32Array;
  lengths: Uint32Array;
  /**
   * The box around every vertex, in page units, worked out where the rings are made (in a geometry
   * worker for page objects). Empty rings have an inverted box at infinity that meets nothing.
   */
  bounds: Rect;
}

export interface ObjectGeometry {
  uuid: string;
  /** The pen stroke, or a shape's outline, in the object's colour. */
  stroke: FlatRings;
  /** Shape fills, drawn before the stroke. */
  fills: { argb: number; rings: FlatRings }[];
  /** A tape's hatch lines, drawn over the stroke in a lighter shade of the tape's colour. */
  hatch?: FlatRings;
}

export interface GeometryFailure {
  uuid: string;
  message: string;
}

export type GeometryQuality = 'pieces' | 'union';

/**
 * Engine-pen spline samples closer than this (page units, 2 µm) to their neighbours' chord are
 * not emitted; sub-pixel even at 800% zoom while cutting spline segments and vertices sharply.
 */
export const RENDER_SAMPLE_TOLERANCE = 0.02;
/** Union output vertices closer than this to the simplified edge are dropped (page units). */
const EXPORT_SIMPLIFY_TOLERANCE = 0.01;

/** Rings from their flat coordinates and vertex counts, with their bounds. */
export function flatRings(coords: Float32Array, lengths: Uint32Array): FlatRings {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (let index = 0; index < coords.length; index += 2) {
    const x = coords[index];
    const y = coords[index + 1];
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  return { coords, lengths, bounds: { left, top, right, bottom } };
}

export function flatten(rings: Rings): FlatRings {
  const lengths = new Uint32Array(rings.length);
  let total = 0;
  for (let i = 0; i < rings.length; i++) {
    const len = rings[i].length;
    lengths[i] = len;
    total += len;
  }
  const coords = new Float32Array(total * 2);
  let offset = 0;
  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i];
    for (let j = 0; j < ring.length; j++) {
      coords[offset++] = ring[j].x;
      coords[offset++] = ring[j].y;
    }
  }
  return flatRings(coords, lengths);
}

/** Pack flat `[x0, y0, ...]` coordinate arrays directly into `FlatRings` without object wrappers. */
function packFlatCoords(flatList: number[][]): FlatRings {
  const lengths = new Uint32Array(flatList.length);
  let totalCoords = 0;
  for (let i = 0; i < flatList.length; i++) {
    const len = flatList[i].length;
    lengths[i] = len / 2;
    totalCoords += len;
  }
  const coords = new Float32Array(totalCoords);
  let offset = 0;
  for (let i = 0; i < flatList.length; i++) {
    coords.set(flatList[i], offset);
    offset += flatList[i].length;
  }
  return flatRings(coords, lengths);
}

function pointRingToFlat(points: readonly Point[]): number[] {
  const n = points.length;
  let twiceArea = 0;
  for (let i = 0; i < n; i++) {
    const cur = points[i];
    const next = points[i + 1 < n ? i + 1 : 0];
    twiceArea += cur[0] * next[1] - next[0] * cur[1];
  }
  const out = new Array<number>(n * 2);
  if (twiceArea < 0) {
    for (let i = 0; i < n; i++) {
      const pt = points[n - 1 - i];
      out[2 * i] = pt[0];
      out[2 * i + 1] = pt[1];
    }
  } else {
    for (let i = 0; i < n; i++) {
      const pt = points[i];
      out[2 * i] = pt[0];
      out[2 * i + 1] = pt[1];
    }
  }
  return out;
}

function outlineToFlatRings(outline: Outline): FlatRings {
  const flatList: number[][] = [];
  for (const chain of outline.chains) {
    for (const coords of chainFlatCoords(chain)) flatList.push(coords);
  }
  for (const polygon of outline.polygons) {
    if (polygon.length >= 3) flatList.push(pointRingToFlat(polygon));
  }
  for (const hull of outline.hulls) {
    if (hull.length >= 3) flatList.push(pointRingToFlat(hull));
  }
  return packFlatCoords(flatList);
}

function rings(outline: Outline, quality: GeometryQuality): FlatRings {
  if (quality === 'pieces') return outlineToFlatRings(outline);
  const pieces = outlinePieces(outline);
  return flatten(Clipper.simplifyPathsD(unionRings(pieces), EXPORT_SIMPLIFY_TOLERANCE, true));
}

/**
 * Engine-pen strokes (calligraphy and solid ballpoint) sweep a circle or fixed axis-aligned
 * ellipse `(w, minor·w)` along the Catmull-Rom samples. Under the linear scaling `y' = y / minor`,
 * the ellipse becomes a circle of radius `w`, so the swept union is a single continuous ribbon
 * chain instead of hundreds of overlapping stamp convex hulls.
 */
function enginePenRings(
  object: PageObject,
  widthScale: number,
  quality: GeometryQuality,
): FlatRings {
  const points = pagePoints(object);
  if (points.length === 0) return flatRings(new Float32Array(0), new Uint32Array(0));
  const width = pageWidth(object) * widthScale;
  const settings = penSettingsFromBrush(width, object.brush);
  const isCalligraphy = object.kind === ObjectKind.Calligraphy;
  const brushShape = isCalligraphy ? settings.brushShape : CIRCLE_BRUSH;
  let minor: number;
  if (brushShape === CIRCLE_BRUSH) {
    minor = 1;
  } else if (brushShape === ELLIPSE_BRUSH) {
    minor = NIB_ELLIPSE_MINOR_RADIUS;
  } else {
    throw new Error(`brush shape ${brushShape} (ratio/angle ellipse) is not observed in notes`);
  }
  const records = isCalligraphy
    ? directionalRecords(points, settings)
    : constantRecords(points, width / 2);
  const samples = vectorPenSamples(records, settings, RENDER_SAMPLE_TOLERANCE);
  if (samples.length === 0) return flatRings(new Float32Array(0), new Uint32Array(0));
  const invMinor = 1 / minor;
  const chainPoints = new Array<Point>(samples.length);
  const chainRadii = new Array<number>(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    chainPoints[i] = [s[0], s[1] * invMinor];
    chainRadii[i] = s[2];
  }
  const chain: Chain = { points: chainPoints, radii: chainRadii };
  if (quality === 'pieces') return packFlatCoords(chainFlatCoords(chain, minor));
  const pieces = chainRings(chain, minor);
  return flatten(Clipper.simplifyPathsD(unionRings(pieces), EXPORT_SIMPLIFY_TOLERANCE, true));
}

/** Whether an object has vector geometry (pens with points, shapes and tapes). */
export function hasVectorGeometry(object: PageObject): boolean {
  if (object.kind === ObjectKind.Shape || object.kind === ObjectKind.Tape) return true;
  return PEN_KINDS.has(object.kind) && (object.points?.length ?? 0) > 0;
}

export function objectGeometry(
  object: PageObject,
  widthScale: number,
  quality: GeometryQuality,
): ObjectGeometry {
  if (object.kind === ObjectKind.Shape) {
    const shape = shapeGeometry(object, widthScale);
    return {
      uuid: object.uuid,
      stroke: rings(shape.stroke, quality),
      fills: shape.fills.map((fill) => ({ argb: fill.argb, rings: rings(fill.outline, quality) })),
    };
  }
  // Tape is not ink: the width multiplier leaves it as wide as the app draws it.
  if (object.kind === ObjectKind.Tape) {
    const outline = tapeOutline(object);
    const hatch = flatten(tapeHatch(object, outlinePieces(outline)));
    return { uuid: object.uuid, stroke: rings(outline, quality), fills: [], hatch };
  }
  if (
    object.kind === ObjectKind.Calligraphy ||
    (object.kind === ObjectKind.Ballpoint && object.lineStyle === LineStyle.Solid)
  ) {
    return { uuid: object.uuid, stroke: enginePenRings(object, widthScale, quality), fills: [] };
  }
  const outline = penOutline(object, widthScale, RENDER_SAMPLE_TOLERANCE);
  return { uuid: object.uuid, stroke: rings(outline, quality), fills: [] };
}

export function transferables(geometry: ObjectGeometry): ArrayBuffer[] {
  const buffers = [geometry.stroke.coords.buffer, geometry.stroke.lengths.buffer];
  for (const fill of geometry.fills)
    buffers.push(fill.rings.coords.buffer, fill.rings.lengths.buffer);
  if (geometry.hatch) buffers.push(geometry.hatch.coords.buffer, geometry.hatch.lengths.buffer);
  return buffers as ArrayBuffer[];
}
