/**
 * Page-space geometry for geometric shapes (object kind 40).
 *
 * A shape stores a GeoJSON-like feature collection in local coordinates; the object's affine
 * transform places it on the page. Every geometry found in real notebooks is supported:
 * - LineString: a polyline; with `properties.waveAttr` (subType "WaveLine") a sine wave along it,
 *   starting at its left end;
 * - BidirectionalLine, DirectionLine: a segment; `drawStartArrow` / `drawEndArrow` add open
 *   arrowheads;
 * - MultiPoint by subType: "Oval" and "Circle" (two opposite corners of the ellipse's box),
 *   "Curve" (a quadratic Bézier: start, control, end), "CurvyArrow" (the same curve with an
 *   arrowhead at its end), "Arc" (the ellipse's box, then [start angle, sweep] in degrees,
 *   clockwise on the page as Android's `addArc`) and "Bracket" (tip, then the two ends);
 *   a MultiPoint without a subType is the frame of a composite shape and is not drawn;
 * - Polygon, Polyline, RightTrapezoid: lists of edges [[start, end], ...], chained into paths;
 * - MultiLineString: separate segments (the axes and arrow wings of coordinate systems).
 * A feature whose `properties.fillAttr.enableColor` is true is filled with `fillAttr.color`; a
 * feature with `isHidden` is not drawn. Anything else throws FormatError, so a new shape type
 * cannot be silently mis-drawn.
 *
 * Sizes the app does not store were measured: arrowheads and bracket curls reproduce the stored
 * bounds of every such shape in the measured notebooks, and brackets match the app's PDF export
 * to within the export's own rasterisation error.
 */
import {
  applyAffine,
  FormatError,
  strokeScale,
  type PageObject,
  type Point,
  type ShapeFeature,
} from '../format/note';

const OVAL_SAMPLES = 160; // divisible by 4 so the ring hits the ellipse's extreme points exactly
const DEGREES_PER_ARC_SAMPLE = 1;
/** Curves and waves are flattened into pieces about this long, in local units. */
const CURVE_SAMPLE_LENGTH = 2;
const MIN_CURVE_SAMPLES = 8;
const WAVE_SAMPLES_PER_PERIOD = 32;
/**
 * Arrowheads are two open wings of this length at this angle to the line, whatever the stroke
 * width (local units): they reproduce the stored bounds of all 37 arrows in the measured notes.
 */
const ARROW_WING_LENGTH = 21.5;
const ARROW_WING_ANGLE = Math.PI / 6;
/**
 * A bracket's ends curl away from its tip, BRACKET_CURL past each end along and across it, as a
 * cubic whose handles are these fractions of the curl (measured on the app's PDF export).
 */
const BRACKET_CURL = 10;
const BRACKET_CURL_HANDLE_AT_LINE = 0.6;
const BRACKET_CURL_HANDLE_AT_END = 0.3;
/** The bracket's jog to its tip starts this fraction of its length either side, up to a cap. */
const BRACKET_SHOULDER_FRACTION = 0.1;
const BRACKET_MAX_SHOULDER = 20;
const SOLID_LINE_STYLE = 0;

/** A dash pattern in page units, as stored: a dash `on` long, then a gap `off` long. */
export interface ShapeDash {
  on: number;
  off: number;
}

export interface ShapePath {
  points: Point[];
  closed: boolean;
  fillArgb: number | null;
  /** Null for a solid line. Arrowheads are always solid. */
  dash: ShapeDash | null;
}

export interface ShapeOutline {
  paths: ShapePath[];
}

/** One feature's line work in local units, before the fill, dash and transform are applied. */
interface LocalPath {
  points: Point[];
  closed: boolean;
  /** Arrowheads stay solid and unfilled whatever the feature's style. */
  isArrowhead?: boolean;
}

function features(object: PageObject): ShapeFeature[] {
  const list = object.featureCollection?.features;
  if (!list || list.length === 0) throw new FormatError(`shape ${object.uuid} has no features`);
  return list;
}

function samePoint(first: Point, second: Point): boolean {
  return first[0] === second[0] && first[1] === second[1];
}

function distance(first: Point, second: Point): number {
  return Math.hypot(second[0] - first[0], second[1] - first[1]);
}

function pointList(object: PageObject, coordinates: unknown, count?: number): Point[] {
  const list = coordinates as number[][];
  const isPointList =
    Array.isArray(list) &&
    list.length > 0 &&
    list.every((c) => Array.isArray(c) && typeof c[0] === 'number' && typeof c[1] === 'number');
  if (!isPointList || (count !== undefined && list.length !== count)) {
    throw new FormatError(`shape ${object.uuid}: expected ${count ?? 'a list of'} points`);
  }
  return list.map((c) => [c[0], c[1]] as Point);
}

function edgeList(object: PageObject, coordinates: unknown): [Point, Point][] {
  const list = coordinates as unknown[];
  if (!Array.isArray(list) || list.length === 0) {
    throw new FormatError(`shape ${object.uuid}: expected a list of edges`);
  }
  return list.map((edge) => pointList(object, edge, 2) as [Point, Point]);
}

/**
 * Chain edges into paths: each edge that starts where the previous one ended continues the path,
 * and a path that returns to its start is closed.
 */
function chainEdges(edges: [Point, Point][]): LocalPath[] {
  const paths: LocalPath[] = [];
  let current: Point[] = [];
  const finish = () => {
    if (current.length < 2) return;
    const closed = current.length > 2 && samePoint(current[0], current[current.length - 1]);
    paths.push({ points: closed ? current.slice(0, -1) : current, closed });
  };
  for (const [start, end] of edges) {
    if (current.length === 0 || !samePoint(start, current[current.length - 1])) {
      finish();
      current = [start];
    }
    current.push(end);
  }
  finish();
  return paths;
}

/** Two open wings meeting at `tip`, pointing along `direction`. */
function arrowhead(tip: Point, direction: Point): LocalPath {
  const angle = Math.atan2(direction[1], direction[0]);
  const wing = (side: number): Point => [
    tip[0] - ARROW_WING_LENGTH * Math.cos(angle + side * ARROW_WING_ANGLE),
    tip[1] - ARROW_WING_LENGTH * Math.sin(angle + side * ARROW_WING_ANGLE),
  ];
  return { points: [wing(1), tip, wing(-1)], closed: false, isArrowhead: true };
}

/** The point at `degrees` past `startDegrees` on the ellipse inscribed in a box. */
function ellipsePoint(corner: Point, opposite: Point, startDegrees: number) {
  const cx = (corner[0] + opposite[0]) / 2;
  const cy = (corner[1] + opposite[1]) / 2;
  const rx = Math.abs(opposite[0] - corner[0]) / 2;
  const ry = Math.abs(opposite[1] - corner[1]) / 2;
  return (degrees: number): Point => {
    const angle = ((startDegrees + degrees) * Math.PI) / 180;
    return [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)];
  };
}

function oval(corner: Point, opposite: Point): LocalPath {
  const at = ellipsePoint(corner, opposite, 0);
  const points = Array.from({ length: OVAL_SAMPLES }, (_, k) => at((360 * k) / OVAL_SAMPLES));
  return { points, closed: true };
}

function arc(object: PageObject, coordinates: unknown): LocalPath {
  const [corner, opposite, [startDegrees, sweepDegrees]] = pointList(object, coordinates, 3);
  const at = ellipsePoint(corner, opposite, startDegrees);
  const samples = Math.max(2, Math.ceil(Math.abs(sweepDegrees) / DEGREES_PER_ARC_SAMPLE));
  const points = Array.from({ length: samples + 1 }, (_, k) => at((sweepDegrees * k) / samples));
  return { points, closed: false };
}

/** A Bézier curve through its control points, flattened into short straight pieces. */
function bezier(controls: Point[]): Point[] {
  let controlLength = 0;
  for (let index = 1; index < controls.length; index++) {
    controlLength += distance(controls[index - 1], controls[index]);
  }
  const samples = Math.max(MIN_CURVE_SAMPLES, Math.ceil(controlLength / CURVE_SAMPLE_LENGTH));
  return Array.from({ length: samples + 1 }, (_, k) => {
    // De Casteljau: repeatedly interpolate between neighbouring points.
    const t = k / samples;
    let level = controls;
    while (level.length > 1) {
      level = level.slice(1).map((point, index): Point => {
        const previous = level[index];
        return [
          previous[0] + (point[0] - previous[0]) * t,
          previous[1] + (point[1] - previous[1]) * t,
        ];
      });
    }
    return level[0];
  });
}

/**
 * A curly bracket: straight from each end towards the tip, jogging out to it at the middle, with
 * each end curled away from the tip.
 */
function bracket(object: PageObject, coordinates: unknown): LocalPath {
  const [tip, first, second] = pointList(object, coordinates, 3);
  const length = distance(first, second);
  if (length === 0) throw new FormatError(`shape ${object.uuid}: bracket ends coincide`);
  const along: Point = [(second[0] - first[0]) / length, (second[1] - first[1]) / length];
  const tipSide = (tip[0] - first[0]) * along[1] - (tip[1] - first[1]) * along[0];
  // Unit vector across the bracket, towards its tip.
  const towardsTip = tipSide < 0 ? 1 : -1;
  const across: Point = [-towardsTip * along[1], towardsTip * along[0]];
  const at = (base: Point, alongBy: number, acrossBy: number): Point => [
    base[0] + along[0] * alongBy + across[0] * acrossBy,
    base[1] + along[1] * alongBy + across[1] * acrossBy,
  ];
  const tipAlong = (tip[0] - first[0]) * along[0] + (tip[1] - first[1]) * along[1];
  const shoulder = Math.min(length * BRACKET_SHOULDER_FRACTION, BRACKET_MAX_SHOULDER);
  const onBracket = (value: number) => Math.min(Math.max(value, 0), length);
  const curl = BRACKET_CURL;
  const lineHandle = curl * BRACKET_CURL_HANDLE_AT_LINE;
  const endHandle = curl * BRACKET_CURL_HANDLE_AT_END;
  const firstCurl = bezier([
    at(first, -curl, -curl),
    at(first, -curl, endHandle - curl),
    at(first, -lineHandle, 0),
    first,
  ]);
  const secondCurl = bezier([
    second,
    at(second, lineHandle, 0),
    at(second, curl, endHandle - curl),
    at(second, curl, -curl),
  ]);
  const points = [
    ...firstCurl,
    at(first, onBracket(tipAlong - shoulder), 0),
    tip,
    at(first, onBracket(tipAlong + shoulder), 0),
    ...secondCurl,
  ];
  return { points, closed: false };
}

/** A sine wave of the feature's wavelength and amplitude along the line, from its left end. */
function waveLine(object: PageObject, feature: ShapeFeature, line: Point[]): LocalPath {
  const { wavyLength, wavyPeak, wavyOffset = 0 } = feature.properties!.waveAttr!;
  if (line.length !== 2 || !(wavyLength > 0)) {
    throw new FormatError(`shape ${object.uuid}: unsupported wave line`);
  }
  // The wave starts at the line's left end on the page, whichever way it was drawn.
  const pageX = (point: Point) => applyAffine(object.transform, point[0], point[1])[0];
  const [start, end] = pageX(line[1]) < pageX(line[0]) ? [line[1], line[0]] : line;
  const length = distance(start, end);
  if (length === 0) return { points: line, closed: false };
  const along: Point = [(end[0] - start[0]) / length, (end[1] - start[1]) / length];
  const normal: Point = [along[1], -along[0]];
  const step = wavyLength / WAVE_SAMPLES_PER_PERIOD;
  const samples = Math.max(1, Math.ceil(length / step));
  const points = Array.from({ length: samples + 1 }, (_, k): Point => {
    const travelled = (length * k) / samples;
    const offset = wavyPeak * Math.sin((2 * Math.PI * (travelled + wavyOffset)) / wavyLength);
    return [
      start[0] + along[0] * travelled + normal[0] * offset,
      start[1] + along[1] * travelled + normal[1] * offset,
    ];
  });
  return { points, closed: false };
}

function direction(from: Point, to: Point): Point {
  return [to[0] - from[0], to[1] - from[1]];
}

function lineWithArrows(feature: ShapeFeature, line: Point[]): LocalPath[] {
  const geometry = feature.geometry;
  const paths: LocalPath[] = [{ points: line, closed: false }];
  const last = line.length - 1;
  if (last < 1) return paths;
  if (geometry.drawEndArrow) {
    paths.push(arrowhead(line[last], direction(line[last - 1], line[last])));
  }
  if (geometry.drawStartArrow) paths.push(arrowhead(line[0], direction(line[1], line[0])));
  return paths;
}

function multiPointPaths(object: PageObject, feature: ShapeFeature, subtype: string) {
  const coordinates = feature.geometry.coordinates;
  switch (subtype) {
    case 'Oval':
    case 'Circle': {
      const [corner, opposite] = pointList(object, coordinates, 2);
      return [oval(corner, opposite)];
    }
    case 'Arc':
      return [arc(object, coordinates)];
    case 'Curve':
    case 'CurvyArrow': {
      const controls = pointList(object, coordinates, 3);
      const curve: LocalPath = { points: bezier(controls), closed: false };
      if (subtype === 'Curve') return [curve];
      const [, control, end] = controls;
      return [curve, arrowhead(end, direction(control, end))];
    }
    case 'Bracket':
      return [bracket(object, coordinates)];
    case '':
      // The frame of a composite shape (coordinate axes), drawn by its other features.
      return [];
    default:
      throw new FormatError(`shape ${object.uuid}: unsupported geometry MultiPoint (${subtype})`);
  }
}

function localPaths(object: PageObject, feature: ShapeFeature): LocalPath[] {
  const geometry = feature.geometry;
  const subtype = feature.properties?.subType ?? '';
  switch (geometry.type) {
    case 'Polygon':
    case 'Polyline':
    case 'RightTrapezoid':
      return chainEdges(edgeList(object, geometry.coordinates));
    case 'MultiLineString':
      return edgeList(object, geometry.coordinates).map((edge) => ({
        points: edge,
        closed: false,
      }));
    case 'LineString': {
      const line = pointList(object, geometry.coordinates);
      if (feature.properties?.waveAttr) return [waveLine(object, feature, line)];
      return [{ points: line, closed: false }];
    }
    case 'BidirectionalLine':
    case 'DirectionLine':
      return lineWithArrows(feature, pointList(object, geometry.coordinates));
    case 'MultiPoint':
      return multiPointPaths(object, feature, subtype);
    default:
      throw new FormatError(
        `shape ${object.uuid}: unsupported geometry ${geometry.type} (${subtype})`,
      );
  }
}

function fillArgb(feature: ShapeFeature): number | null {
  const fill = feature.properties?.fillAttr;
  return fill?.enableColor ? fill.color >>> 0 : null;
}

function dashOf(object: PageObject, feature: ShapeFeature): ShapeDash | null {
  const style = feature.properties?.lineStyle;
  if (!style || style.type === SOLID_LINE_STYLE) return null;
  const intervals = style.dashLineIntervals;
  const isDashPair =
    Array.isArray(intervals) && intervals.length === 2 && intervals.every((value) => value >= 0);
  if (!isDashPair || intervals[0] + intervals[1] <= 0) {
    throw new FormatError(`shape ${object.uuid}: unsupported line style ${JSON.stringify(style)}`);
  }
  const scale = strokeScale(object.transform);
  return { on: intervals[0] * scale, off: intervals[1] * scale };
}

/** Paths in page units; `fillArgb` is null for unfilled paths and `dash` null for solid ones. */
export function shapePageOutline(object: PageObject): ShapeOutline {
  const transform = (points: Point[]) =>
    points.map(([x, y]) => applyAffine(object.transform, x, y) as Point);
  const outline: ShapeOutline = { paths: [] };
  for (const feature of features(object)) {
    if (feature.isHidden) continue;
    const fill = fillArgb(feature);
    const dash = dashOf(object, feature);
    for (const path of localPaths(object, feature)) {
      outline.paths.push({
        points: transform(path.points),
        closed: path.closed,
        fillArgb: path.isArrowhead ? null : fill,
        dash: path.isArrowhead ? null : dash,
      });
    }
  }
  return outline;
}
