/**
 * Turns `Outline`s into plain polygon rings that any vector back end (canvas, SVG, PDF) can fill.
 *
 * Every piece is emitted so that each part of it winds positively (positive shoelace area in page
 * coordinates). Filling all pieces of an outline as one path with the nonzero rule therefore
 * paints exactly their union, even where a piece crosses itself. `unionRings` (in `union.ts`, kept
 * apart so the main thread does not bundle `clipper2-ts`) merges the pieces into a few clean rings
 * (outer rings positive, holes negative), which keeps exports small.
 *
 * A round chain becomes one closed path, as the reference rasteriser defines it: each segment is
 * the trapezoid between the perpendicular offsets ±r at its two ends, and each end of the chain a
 * half disc. The path runs along one side and back along the other. At a joint it follows the arc
 * on the outside of the bend (the round join) and passes through the joint's centre on the inside.
 * Walking through the centre makes the path the sum of per-segment loops of equal orientation, so
 * its winding is nonzero exactly where some segment, join or cap is. Joints that turn sharply get a
 * full disc instead. An open end (a chain cut where another piece carries on) is cut straight across
 * instead of capped. Arcs are polygonised so no chord is further than `ARC_TOLERANCE` from the arc.
 */
import type { Point } from '../format/note';
import type { Chain, Outline } from './strokes';

/** Page units (0.1 mm): 0.01 units = 1 µm, a twentieth of a 1200 dpi printer dot. */
export const ARC_TOLERANCE = 0.01;
const MIN_ARC_SEGMENTS_PER_TURN = 8;
const MAX_ARC_SEGMENTS_PER_TURN = 256;
/** Joints turning more than this (radians) get a full disc rather than a join arc. */
const SHARP_TURN = Math.PI / 2;
/** Segments shorter than this (page units) are merged into their start node. */
const MIN_SEGMENT_LENGTH = 1e-9;
const TWO_PI = 2 * Math.PI;

export interface RingPoint {
  x: number;
  y: number;
}
export type Ring = RingPoint[];
export type Rings = Ring[];

function segmentsPerTurn(radius: number): number {
  if (radius <= ARC_TOLERANCE) return MIN_ARC_SEGMENTS_PER_TURN;
  const halfAngle = Math.acos(1 - ARC_TOLERANCE / radius);
  const count = Math.ceil(Math.PI / halfAngle);
  return Math.min(Math.max(count, MIN_ARC_SEGMENTS_PER_TURN), MAX_ARC_SEGMENTS_PER_TURN);
}

export function signedArea(ring: Ring): number {
  let twiceArea = 0;
  const n = ring.length;
  for (let index = 0; index < n; index++) {
    const current = ring[index];
    const next = ring[index + 1 < n ? index + 1 : 0];
    twiceArea += current.x * next.y - next.x * current.y;
  }
  return twiceArea / 2;
}

function positive(ring: Ring): Ring {
  return signedArea(ring) < 0 ? ring.reverse() : ring;
}

function toRing(points: readonly Point[]): Ring {
  const ring = new Array<RingPoint>(points.length);
  for (let i = 0; i < points.length; i++) {
    ring[i] = { x: points[i][0], y: points[i][1] };
  }
  return ring;
}

function wrapAngle(angle: number): number {
  let wrapped = angle;
  while (wrapped > Math.PI) wrapped -= TWO_PI;
  while (wrapped <= -Math.PI) wrapped += TWO_PI;
  return wrapped;
}

/** Drop zero-length segments, keeping the larger radius of the merged nodes. */
function distinctNodes(chain: Chain): { points: Point[]; radii: number[] } {
  const points: Point[] = [];
  const radii: number[] = [];
  const srcPoints = chain.points;
  const srcRadii = chain.radii;
  const minSq = MIN_SEGMENT_LENGTH * MIN_SEGMENT_LENGTH;
  for (let index = 0; index < srcPoints.length; index++) {
    const point = srcPoints[index];
    const last = points.length - 1;
    if (last >= 0) {
      const dx = point[0] - points[last][0];
      const dy = point[1] - points[last][1];
      if (dx * dx + dy * dy < minSq) {
        if (srcRadii[index] > radii[last]) radii[last] = srcRadii[index];
        continue;
      }
    }
    points.push(point);
    radii.push(srcRadii[index]);
  }
  return { points, radii };
}

function pushArc(
  out: number[],
  cx: number,
  cy: number,
  radius: number,
  from: number,
  sweep: number,
  scaleY: number,
  skipLast = false,
): void {
  const steps = Math.max(1, Math.ceil((Math.abs(sweep) / TWO_PI) * segmentsPerTurn(radius)));
  const limit = skipLast ? steps - 1 : steps;
  for (let index = 1; index <= limit; index++) {
    const angle = from + (sweep * index) / steps;
    out.push(cx + radius * Math.cos(angle), (cy + radius * Math.sin(angle)) * scaleY);
  }
}

function discCoords(cx: number, cy: number, radius: number, scaleY: number): number[] {
  const count = segmentsPerTurn(radius);
  const coords = new Array<number>(count * 2);
  for (let index = 0; index < count; index++) {
    const angle = (TWO_PI * index) / count;
    coords[2 * index] = cx + radius * Math.cos(angle);
    coords[2 * index + 1] = (cy + radius * Math.sin(angle)) * scaleY;
  }
  return coords;
}

/**
 * Emit a chain as flat `[x0, y0, x1, y1, ...]` rings (each positively wound), scaling every Y
 * coordinate by `scaleY` (used to map circle sweeps back to axis-aligned calligraphy ellipses).
 */
export function chainFlatCoords(chain: Chain, scaleY = 1): number[][] {
  const { points, radii } = distinctNodes(chain);
  if (points.length === 0) return [];
  if (points.length === 1) {
    return chain.openStart || chain.openEnd
      ? []
      : [discCoords(points[0][0], points[0][1], radii[0], scaleY)];
  }

  const segmentCount = points.length - 1;
  const angles = new Float64Array(segmentCount);
  const perpX = new Float64Array(segmentCount);
  const perpY = new Float64Array(segmentCount);
  for (let i = 0; i < segmentCount; i++) {
    const angle = Math.atan2(points[i + 1][1] - points[i][1], points[i + 1][0] - points[i][0]);
    angles[i] = angle;
    // Unit vector at angle + π/2: (-sin(angle), cos(angle))
    perpX[i] = -Math.sin(angle);
    perpY[i] = Math.cos(angle);
  }

  const sharpDiscs: number[][] = [];
  const isSharp = new Uint8Array(segmentCount);
  for (let joint = 1; joint < segmentCount; joint++) {
    if (Math.abs(wrapAngle(angles[joint] - angles[joint - 1])) > SHARP_TURN) {
      isSharp[joint] = 1;
      sharpDiscs.push(discCoords(points[joint][0], points[joint][1], radii[joint], scaleY));
    }
  }

  const path: number[] = [];
  const pushLeft = (node: number, seg: number) => {
    const r = radii[node];
    path.push(points[node][0] + r * perpX[seg], (points[node][1] + r * perpY[seg]) * scaleY);
  };
  const pushRight = (node: number, seg: number) => {
    const r = radii[node];
    path.push(points[node][0] - r * perpX[seg], (points[node][1] - r * perpY[seg]) * scaleY);
  };

  pushLeft(0, 0);
  for (let segment = 0; segment < segmentCount; segment++) {
    const joint = segment + 1;
    pushLeft(joint, segment);
    if (joint === segmentCount) break;
    const sweep = wrapAngle(angles[joint] - angles[segment]);
    if (!isSharp[joint] && sweep < 0) {
      pushArc(
        path,
        points[joint][0],
        points[joint][1],
        radii[joint],
        angles[segment] + Math.PI / 2,
        sweep,
        scaleY,
      );
    } else {
      path.push(points[joint][0], points[joint][1] * scaleY);
      pushLeft(joint, joint);
    }
  }
  const last = segmentCount;
  if (chain.openEnd) {
    pushRight(last, last - 1);
  } else {
    pushArc(
      path,
      points[last][0],
      points[last][1],
      radii[last],
      angles[last - 1] + Math.PI / 2,
      -Math.PI,
      scaleY,
    );
  }
  for (let segment = segmentCount - 1; segment >= 0; segment--) {
    pushRight(segment, segment);
    if (segment === 0) break;
    const sweep = wrapAngle(angles[segment - 1] - angles[segment]);
    if (!isSharp[segment] && sweep < 0) {
      pushArc(
        path,
        points[segment][0],
        points[segment][1],
        radii[segment],
        angles[segment] - Math.PI / 2,
        sweep,
        scaleY,
      );
    } else {
      path.push(points[segment][0], points[segment][1] * scaleY);
      pushRight(segment, segment - 1);
    }
  }
  if (!chain.openStart) {
    pushArc(
      path,
      points[0][0],
      points[0][1],
      radii[0],
      angles[0] - Math.PI / 2,
      -Math.PI,
      scaleY,
      true,
    );
  }

  // Reverse vertex pairs in-place so the path winds positively.
  for (let lo = 0, hi = path.length - 2; lo < hi; lo += 2, hi -= 2) {
    const tx = path[lo];
    const ty = path[lo + 1];
    path[lo] = path[hi];
    path[lo + 1] = path[hi + 1];
    path[hi] = tx;
    path[hi + 1] = ty;
  }

  return sharpDiscs.length ? [path, ...sharpDiscs] : [path];
}

function flatToRing(coords: number[]): Ring {
  const n = coords.length / 2;
  const ring = new Array<RingPoint>(n);
  for (let i = 0; i < n; i++) {
    ring[i] = { x: coords[2 * i], y: coords[2 * i + 1] };
  }
  return ring;
}

export function chainRings(chain: Chain, scaleY = 1): Ring[] {
  return chainFlatCoords(chain, scaleY).map(flatToRing);
}

/** Pieces whose nonzero fill is the outline: one ring per chain plus polygons and hulls. */
export function outlinePieces(outline: Outline): Ring[] {
  const pieces: Ring[] = [];
  for (const chain of outline.chains) {
    for (const coords of chainFlatCoords(chain)) pieces.push(flatToRing(coords));
  }
  for (const polygon of outline.polygons) {
    if (polygon.length >= 3) pieces.push(positive(toRing(polygon)));
  }
  for (const hull of outline.hulls) {
    if (hull.length >= 3) pieces.push(positive(toRing(hull)));
  }
  return pieces;
}
