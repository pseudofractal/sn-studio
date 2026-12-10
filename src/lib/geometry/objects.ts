/**
 * Geometry of whole page objects in a compact, transferable form, as the renderers consume it.
 *
 * `pieces` quality keeps the raw pieces (fast; filled with the nonzero rule they paint the exact
 * union) and is used on screen. `union` quality merges and simplifies them, which takes longer but
 * makes PDF and SVG files several times smaller.
 */
import { Clipper } from 'clipper2-ts';
import { ObjectKind, PEN_KINDS, type PageObject, type Rect } from '../format/note';
import { penOutline, shapeGeometry } from './pens';
import { tapeHatch, tapeOutline } from './tapes';
import { outlinePieces, unionRings, type Rings } from './polygons';
import type { Outline } from './strokes';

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
 * Engine-pen spline samples closer than this (page units, 0.5 µm) to their neighbours' chord are
 * not stamped; the outline area changes by about 0.01%.
 */
export const RENDER_SAMPLE_TOLERANCE = 0.005;
/** Union output vertices closer than this to the simplified edge are dropped (page units). */
const EXPORT_SIMPLIFY_TOLERANCE = 0.01;

/** Rings from their flat coordinates and vertex counts, with their bounds. */
export function flatRings(coords: Float32Array, lengths: Uint32Array): FlatRings {
  const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (let index = 0; index < coords.length; index += 2) {
    const x = coords[index];
    const y = coords[index + 1];
    if (x < bounds.left) bounds.left = x;
    if (x > bounds.right) bounds.right = x;
    if (y < bounds.top) bounds.top = y;
    if (y > bounds.bottom) bounds.bottom = y;
  }
  return { coords, lengths, bounds };
}

export function flatten(rings: Rings): FlatRings {
  const lengths = new Uint32Array(rings.length);
  let total = 0;
  rings.forEach((ring, index) => {
    lengths[index] = ring.length;
    total += ring.length;
  });
  const coords = new Float32Array(total * 2);
  let offset = 0;
  for (const ring of rings) {
    for (const point of ring) {
      coords[offset++] = point.x;
      coords[offset++] = point.y;
    }
  }
  return flatRings(coords, lengths);
}

function rings(outline: Outline, quality: GeometryQuality): FlatRings {
  const pieces = outlinePieces(outline);
  if (quality === 'pieces') return flatten(pieces);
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
