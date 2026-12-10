/**
 * Page-space geometry for geometric shapes (object kind 40), a port of the reference `shapes.py`.
 *
 * A shape stores a GeoJSON-like feature collection in local coordinates; the object's affine
 * transform places it on the page. Supported geometry (everything seen in real notes):
 * - LineString: a polyline;
 * - BidirectionalLine: a segment; `drawStartArrow` / `drawEndArrow` add arrowheads;
 * - MultiPoint with subType "Oval": two opposite corners of the ellipse's local box;
 * - Polygon: a list of edges [[start, end], ...] chained into one ring.
 * A feature whose `properties.fillAttr.enableColor` is true is filled with `fillAttr.color`.
 * Anything else throws FormatError, so a new shape type cannot be silently mis-drawn.
 */
import {
  applyAffine,
  FormatError,
  type PageObject,
  type Point,
  type ShapeFeature,
} from '../format/note';

const OVAL_SAMPLES = 160; // divisible by 4 so the ring hits the ellipse's extreme points exactly
// Arrowhead size is not stored. These ratios to the local line width reproduce the stored bounds
// of the only measured arrow exactly; how the app scales them at other widths is unverified.
const ARROW_LENGTH_PER_WIDTH = 2.4461;
const ARROW_HALF_WIDTH_PER_WIDTH = 2.207;

export interface ShapePath {
  points: Point[];
  closed: boolean;
  fillArgb: number | null;
}

export interface ShapeOutline {
  paths: ShapePath[];
  arrowheads: Point[][];
}

function features(object: PageObject): ShapeFeature[] {
  const list = object.featureCollection?.features;
  if (!list || list.length === 0) throw new FormatError(`shape ${object.uuid} has no features`);
  return list;
}

function arrowhead(tip: Point, tail: Point, localWidth: number): Point[] {
  const dx = tip[0] - tail[0];
  const dy = tip[1] - tail[1];
  const length = Math.hypot(dx, dy);
  const ux = dx / length;
  const uy = dy / length;
  const baseX = tip[0] - ARROW_LENGTH_PER_WIDTH * localWidth * ux;
  const baseY = tip[1] - ARROW_LENGTH_PER_WIDTH * localWidth * uy;
  const half = ARROW_HALF_WIDTH_PER_WIDTH * localWidth;
  return [tip, [baseX - half * uy, baseY + half * ux], [baseX + half * uy, baseY - half * ux]];
}

function samePoint(first: Point, second: Point): boolean {
  return first[0] === second[0] && first[1] === second[1];
}

/** Join Polygon edges into a vertex list; each edge must start where the previous one ended. */
function chainEdges(object: PageObject, edges: [Point, Point][]): [Point[], boolean] {
  const vertices: Point[] = [edges[0][0]];
  for (const [start, end] of edges) {
    if (!samePoint(start, vertices[vertices.length - 1])) {
      throw new FormatError(`shape ${object.uuid}: polygon edge does not continue the ring`);
    }
    vertices.push(end);
  }
  const closed = samePoint(vertices[vertices.length - 1], vertices[0]);
  return [closed ? vertices.slice(0, -1) : vertices, closed];
}

function localGeometry(object: PageObject, feature: ShapeFeature): [Point[], boolean, Point[][]] {
  const geometry = feature.geometry;
  const kind = geometry.type;
  const subtype = feature.properties?.subType ?? '';
  if (kind === 'Polygon') {
    const [polyline, closed] = chainEdges(object, geometry.coordinates as [Point, Point][]);
    return [polyline, closed, []];
  }
  const coordinates = (geometry.coordinates as number[][]).map((c) => [c[0], c[1]] as Point);
  let polyline: Point[];
  let closed: boolean;
  if (kind === 'LineString' || kind === 'BidirectionalLine') {
    polyline = coordinates;
    closed = false;
  } else if (kind === 'MultiPoint' && subtype === 'Oval') {
    if (coordinates.length !== 2) {
      throw new FormatError(`shape ${object.uuid}: oval expects two corner points`);
    }
    const [[x0, y0], [x1, y1]] = coordinates;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const rx = Math.abs(x1 - x0) / 2;
    const ry = Math.abs(y1 - y0) / 2;
    polyline = Array.from({ length: OVAL_SAMPLES }, (_, k) => {
      const angle = (2 * Math.PI * k) / OVAL_SAMPLES;
      return [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)] as Point;
    });
    closed = true;
  } else {
    throw new FormatError(`shape ${object.uuid}: unsupported geometry ${kind} (${subtype})`);
  }
  const arrowheads: Point[][] = [];
  const last = polyline.length - 1;
  if (geometry.drawEndArrow)
    arrowheads.push(arrowhead(polyline[last], polyline[last - 1], object.width));
  if (geometry.drawStartArrow) arrowheads.push(arrowhead(polyline[0], polyline[1], object.width));
  return [polyline, closed, arrowheads];
}

function fillArgb(feature: ShapeFeature): number | null {
  const fill = feature.properties?.fillAttr;
  return fill?.enableColor ? fill.color >>> 0 : null;
}

/** Paths and arrowheads in page units; `fillArgb` is null for unfilled paths. */
export function shapePageOutline(object: PageObject): ShapeOutline {
  const transform = (points: Point[]) =>
    points.map(([x, y]) => applyAffine(object.transform, x, y) as Point);
  const outline: ShapeOutline = { paths: [], arrowheads: [] };
  for (const feature of features(object)) {
    const [polyline, closed, heads] = localGeometry(object, feature);
    outline.paths.push({ points: transform(polyline), closed, fillArgb: fillArgb(feature) });
    outline.arrowheads.push(...heads.map(transform));
  }
  return outline;
}
