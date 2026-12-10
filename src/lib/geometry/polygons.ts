/**
 * Turns `Outline`s into plain polygon rings that any vector back end (canvas, SVG, PDF) can fill.
 *
 * Every piece is emitted so that each part of it winds positively (positive shoelace area in page
 * coordinates). Filling all pieces of an outline as one path with the nonzero rule therefore
 * paints exactly their union, even where a piece crosses itself. `unionRings` merges the pieces
 * into a few clean rings (outer rings positive, holes negative), which keeps exports small.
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
import { Clipper, FillRule, type PathD, type PathsD } from 'clipper2-ts';
import type { Point } from '../format/note';
import type { Chain, Outline } from './strokes';

/** Page units (0.1 mm): 0.01 units = 1 µm, a twentieth of a 1200 dpi printer dot. */
export const ARC_TOLERANCE = 0.01;
const MIN_ARC_SEGMENTS_PER_TURN = 8;
const MAX_ARC_SEGMENTS_PER_TURN = 256;
/** Decimal places Clipper keeps; 3 = 0.001 page units, ten times finer than the arcs. */
const UNION_PRECISION = 3;
/** Joints turning more than this (radians) get a full disc rather than a join arc. */
const SHARP_TURN = Math.PI / 2;
/** Segments shorter than this (page units) are merged into their start node. */
const MIN_SEGMENT_LENGTH = 1e-9;

export type Ring = PathD;
export type Rings = PathsD;

function segmentsPerTurn(radius: number): number {
  if (radius <= ARC_TOLERANCE) return MIN_ARC_SEGMENTS_PER_TURN;
  const halfAngle = Math.acos(1 - ARC_TOLERANCE / radius);
  const count = Math.ceil(Math.PI / halfAngle);
  return Math.min(Math.max(count, MIN_ARC_SEGMENTS_PER_TURN), MAX_ARC_SEGMENTS_PER_TURN);
}

export function signedArea(ring: Ring): number {
  let twiceArea = 0;
  for (let index = 0; index < ring.length; index++) {
    const current = ring[index];
    const next = ring[(index + 1) % ring.length];
    twiceArea += current.x * next.y - next.x * current.y;
  }
  return twiceArea / 2;
}

function positive(ring: Ring): Ring {
  return signedArea(ring) < 0 ? [...ring].reverse() : ring;
}

function toRing(points: readonly Point[]): Ring {
  return points.map(([x, y]) => ({ x, y }));
}

function onCircle(centre: Point, radius: number, angle: number) {
  return { x: centre[0] + radius * Math.cos(angle), y: centre[1] + radius * Math.sin(angle) };
}

/** Points along an arc after its start, ending exactly at `from + sweep`. */
function arcPoints(centre: Point, radius: number, from: number, sweep: number): Ring {
  const steps = Math.max(1, Math.ceil((Math.abs(sweep) / (2 * Math.PI)) * segmentsPerTurn(radius)));
  return Array.from({ length: steps }, (_, index) =>
    onCircle(centre, radius, from + (sweep * (index + 1)) / steps),
  );
}

/** A full disc, wound positively. */
function disc(centre: Point, radius: number): Ring {
  const count = segmentsPerTurn(radius);
  return Array.from({ length: count }, (_, index) =>
    onCircle(centre, radius, (2 * Math.PI * index) / count),
  );
}

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/** Drop zero-length segments, keeping the larger radius of the merged nodes. */
function distinctNodes(chain: Chain): Chain {
  const points: Point[] = [];
  const radii: number[] = [];
  chain.points.forEach((point, index) => {
    const last = points.length - 1;
    const isRepeat =
      last >= 0 &&
      Math.hypot(point[0] - points[last][0], point[1] - points[last][1]) < MIN_SEGMENT_LENGTH;
    if (isRepeat) {
      radii[last] = Math.max(radii[last], chain.radii[index]);
    } else {
      points.push(point);
      radii.push(chain.radii[index]);
    }
  });
  return { points, radii };
}

/**
 * The chain as one closed path plus a disc per sharp joint.
 *
 * Built with every per-segment loop wound negatively (a left offset of θ + π/2 traversed forward
 * gives a negative loop), so the join arc on a side is followed only where the arc's own loop is
 * negative too: that is the outside of the bend. The finished path is reversed to positive.
 */
function chainRings(chain: Chain): Ring[] {
  const { points, radii } = distinctNodes(chain);
  if (points.length === 0) return [];
  if (points.length === 1) {
    return chain.openStart || chain.openEnd ? [] : [disc(points[0], radii[0])];
  }

  const segmentCount = points.length - 1;
  const angles = Array.from({ length: segmentCount }, (_, index) =>
    Math.atan2(points[index + 1][1] - points[index][1], points[index + 1][0] - points[index][0]),
  );
  const left = (node: number, segment: number) =>
    onCircle(points[node], radii[node], angles[segment] + Math.PI / 2);
  const right = (node: number, segment: number) =>
    onCircle(points[node], radii[node], angles[segment] - Math.PI / 2);
  const centre = (node: number) => ({ x: points[node][0], y: points[node][1] });
  const sharpDiscs: Ring[] = [];
  const isSharp: boolean[] = [];
  for (let joint = 1; joint < segmentCount; joint++) {
    isSharp[joint] = Math.abs(wrapAngle(angles[joint] - angles[joint - 1])) > SHARP_TURN;
    if (isSharp[joint]) sharpDiscs.push(disc(points[joint], radii[joint]));
  }

  const path: Ring = [left(0, 0)];
  for (let segment = 0; segment < segmentCount; segment++) {
    const joint = segment + 1;
    path.push(left(joint, segment));
    if (joint === segmentCount) break;
    const sweep = wrapAngle(angles[joint] - angles[segment]);
    if (!isSharp[joint] && sweep < 0) {
      path.push(...arcPoints(points[joint], radii[joint], angles[segment] + Math.PI / 2, sweep));
    } else {
      path.push(centre(joint), left(joint, joint));
    }
  }
  const last = segmentCount;
  if (chain.openEnd) path.push(right(last, last - 1));
  else path.push(...arcPoints(points[last], radii[last], angles[last - 1] + Math.PI / 2, -Math.PI));
  for (let segment = segmentCount - 1; segment >= 0; segment--) {
    path.push(right(segment, segment));
    if (segment === 0) break;
    const sweep = wrapAngle(angles[segment - 1] - angles[segment]);
    if (!isSharp[segment] && sweep < 0) {
      path.push(
        ...arcPoints(points[segment], radii[segment], angles[segment] - Math.PI / 2, sweep),
      );
    } else {
      path.push(centre(segment), right(segment, segment - 1));
    }
  }
  // Back cap: from the right offset round the back of the first node to the start point.
  if (!chain.openStart) {
    const backCap = arcPoints(points[0], radii[0], angles[0] - Math.PI / 2, -Math.PI);
    path.push(...backCap.slice(0, -1));
  }
  return [path.reverse(), ...sharpDiscs];
}

/** Pieces whose nonzero fill is the outline: one ring per chain plus polygons and hulls. */
export function outlinePieces(outline: Outline): Ring[] {
  const pieces: Ring[] = [];
  for (const chain of outline.chains) pieces.push(...chainRings(chain));
  for (const polygon of [...outline.polygons, ...outline.hulls]) {
    if (polygon.length >= 3) pieces.push(positive(toRing(polygon)));
  }
  return pieces;
}

/** Merge pieces into the rings of their union (outer rings positive, holes negative). */
export function unionRings(pieces: Ring[]): Rings {
  if (pieces.length === 0) return [];
  return Clipper.unionD(pieces, [], FillRule.NonZero, UNION_PRECISION);
}

export function outlineRings(outline: Outline): Rings {
  return unionRings(outlinePieces(outline));
}
