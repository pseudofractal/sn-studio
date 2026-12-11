/**
 * Per-object outlines in page units, ported from the reference `render_note.py`.
 *
 * Calligraphy and solid ballpoint strokes run through the app's own pen pipeline (`neopen.ts`).
 * The other pens use rules measured on the app's PNG export, along the smoothed path through
 * their points (`smoothPath`). The reference FORMAT.md lists each rule with its measured error.
 */
import {
  FormatError,
  LineStyle,
  ObjectKind,
  pagePoints,
  pageWidth,
  type PageObject,
  type Point,
} from '../format/note';
import {
  CIRCLE_BRUSH,
  ConstantWidthCalculator,
  constantRecords,
  DirectionalWidthCalculator,
  directionalRecords,
  penSettingsFromBrush,
  SmoothFilter,
  vectorPenOutline,
  VectorPenStroke,
} from './neopen';
import { shapePageOutline, type ShapeDash } from './shapes';
import {
  emptyOutline,
  extendOutline,
  roundStroke,
  smoothPath,
  SmoothPathStream,
  splitDashes,
  type PathSample,
  squareCapStroke,
  type Outline,
} from './strokes';

export const MIN_STROKE_WIDTH = 0.3; // page units
/** Pressure pens draw this much thinner than their nominal width at full pressure. */
const PEN_WIDTH_REDUCTION = 0.2; // page units
const PENCIL_WIDTH_FACTOR = 0.8;
/** A dash too short for its own round caps is drawn as a dot this long (page units). */
const DOT_LENGTH = 1e-3;
/** Pens drawn along the smoothed path with a width set by pressure. */
const PRESSURE_PENS = new Set<number>([
  ObjectKind.Fountain,
  ObjectKind.SoftPaint,
  ObjectKind.Pencil,
]);
/** Ballpoint broken line styles: [dash, gap] as multiples of the width, along the smoothed path. */
const DASH_PATTERNS = new Map<number, [number, number]>([
  [LineStyle.Dashed, [3.0, 3.0]],
  [LineStyle.Dotted, [0.2, 2.9]],
]);

function maxPressureOf(object: PageObject): number {
  const maxPressure = object.brush?.maxPressure;
  if (!maxPressure) {
    throw new FormatError(`pen stroke ${object.uuid} has no brush record with maxPressure`);
  }
  return maxPressure;
}

/** Width in page units of a pressure pen at one point: linear in pressure / maxPressure. */
function pressureWidth(width: number, pressure: number, maxPressure: number): number {
  return Math.max((width * pressure) / maxPressure - PEN_WIDTH_REDUCTION, MIN_STROKE_WIDTH);
}

/** The pressure pens' nominal width: the pencil draws thinner. */
function pressurePenWidth(object: PageObject, widthScale: number): number {
  const factor = object.kind === ObjectKind.Pencil ? PENCIL_WIDTH_FACTOR : 1;
  return pageWidth(object) * widthScale * factor;
}

/**
 * Width per point in page units for the pressure pens. `widthScale` is the app's "bolder strokes"
 * option; 1 reproduces the note.
 */
function pressureWidths(object: PageObject, widthScale: number): number[] {
  const maxPressure = maxPressureOf(object);
  const width = pressurePenWidth(object, widthScale);
  return (object.points ?? []).map((point) => pressureWidth(width, point.pressure, maxPressure));
}

function smoothedRoundStroke(points: Point[], widths: number[]): Outline {
  const [path, values] = smoothPath(points, widths);
  return roundStroke(path, values);
}

/**
 * Page-space outline of a pen stroke. `widthScale` is the "bolder strokes" option (1 reproduces
 * the note). `sampleTolerance` lets the engine pens drop stamps that change the outline by less
 * than that many page units; 0 reproduces the reference geometry exactly.
 */
export function penOutline(object: PageObject, widthScale = 1, sampleTolerance = 0): Outline {
  const points = pagePoints(object);
  if (points.length === 0) return emptyOutline();
  const width = pageWidth(object) * widthScale;

  if (object.kind === ObjectKind.Highlighter) {
    const [path] = smoothPath(
      points,
      points.map(() => width),
    );
    if (object.roundCorner)
      return roundStroke(
        path,
        path.map(() => width),
      );
    return squareCapStroke(path, width);
  }
  if (object.kind === ObjectKind.Calligraphy) {
    const settings = penSettingsFromBrush(width, object.brush);
    const records = directionalRecords(points, settings);
    return vectorPenOutline(records, settings, settings.brushShape, sampleTolerance);
  }
  if (PRESSURE_PENS.has(object.kind)) {
    return smoothedRoundStroke(points, pressureWidths(object, widthScale));
  }
  if (object.kind !== ObjectKind.Ballpoint) {
    throw new FormatError(`object ${object.uuid} has unsupported pen kind ${object.kind}`);
  }
  if (object.lineStyle === LineStyle.Solid) {
    // The engine's constant-width pen.
    const settings = penSettingsFromBrush(width, object.brush);
    const records = constantRecords(points, width / 2);
    return vectorPenOutline(records, settings, CIRCLE_BRUSH, sampleTolerance);
  }
  const pattern = DASH_PATTERNS.get(object.lineStyle);
  if (!pattern) {
    throw new FormatError(`object ${object.uuid} has unsupported line style ${object.lineStyle}`);
  }
  const dashWidth = Math.max(width - PEN_WIDTH_REDUCTION, MIN_STROKE_WIDTH);
  const [dash, gap] = pattern.map((multiple) => multiple * width);
  const [path] = smoothPath(
    points,
    points.map(() => dashWidth),
  );
  const outline = emptyOutline();
  for (const piece of splitDashes(path, dash, gap)) {
    extendOutline(
      outline,
      roundStroke(
        piece,
        piece.map(() => dashWidth),
      ),
    );
  }
  return outline;
}

/** A point of a stroke being written: page position and raw pressure. */
export interface LivePoint {
  x: number;
  y: number;
  pressure: number;
}

/**
 * The outline of a pen stroke while it is written, for drawing it as it grows. Pieces that can no
 * longer change are handed out once; only the end of the stroke is computed again for each frame.
 * Together they cover what `penOutline` gives for the finished stroke (the engine pens skip the
 * sample thinning, which changes the outline by less than a micrometre).
 */
export interface LiveOutline {
  add(point: LivePoint): void;
  /** Pieces that became final since the last call. */
  takeSettled(): Outline;
  /** The rest of the stroke, as if the pen lifted after `predicted` points. */
  tail(predicted?: readonly LivePoint[]): Outline;
}

/**
 * Round strokes along the smoothed path, cut into pieces where the samples are final. Each piece
 * repeats the last segment of the one before and the cuts are left open, so every joint is drawn
 * whole by one piece and the pieces together are the finished stroke.
 */
class LivePathOutline implements LiveOutline {
  private readonly path = new SmoothPathStream();
  private settled: PathSample[] = [];
  /** The last two samples handed out, where the next piece starts. */
  private overlap: PathSample[] = [];

  constructor(private readonly widthAt: (point: LivePoint) => number) {}

  add(point: LivePoint): void {
    this.settled.push(...this.path.push([point.x, point.y], this.widthAt(point)));
  }

  takeSettled(): Outline {
    // The first piece needs a joint too, so it waits for three samples.
    const enough = this.overlap.length ? this.settled.length > 0 : this.settled.length > 2;
    if (!enough) return emptyOutline();
    const samples = [...this.overlap, ...this.settled];
    const isFirst = this.overlap.length === 0;
    this.overlap = samples.slice(-2);
    this.settled = [];
    return chainOutline(samples, !isFirst, true);
  }

  tail(predicted: readonly LivePoint[] = []): Outline {
    const path = this.path.clone();
    const rest = predicted.flatMap((point) => path.push([point.x, point.y], this.widthAt(point)));
    rest.push(...path.finish());
    const samples = [...this.overlap, ...this.settled, ...rest];
    return chainOutline(samples, this.overlap.length > 0, false);
  }
}

function chainOutline(samples: PathSample[], openStart: boolean, openEnd: boolean): Outline {
  if (samples.length === 0) return emptyOutline();
  const outline = roundStroke(
    samples.map(([point]) => point),
    samples.map(([, width]) => width),
  );
  Object.assign(outline.chains[0], { openStart, openEnd });
  return outline;
}

class LiveEngineOutline implements LiveOutline {
  constructor(private readonly stroke: VectorPenStroke) {}

  add(point: LivePoint): void {
    this.stroke.add([point.x, point.y]);
  }

  takeSettled(): Outline {
    return { ...emptyOutline(), hulls: this.stroke.takeSettled() };
  }

  tail(predicted: readonly LivePoint[] = []): Outline {
    const points = predicted.map((point): Point => [point.x, point.y]);
    return { ...emptyOutline(), hulls: this.stroke.tail(points) };
  }
}

/**
 * A live outline for a stroke like `object` (its kind, width, brush and style; points are added as
 * they are written, in page units). Only the pens and styles this app writes are supported.
 */
export function liveOutline(object: PageObject, widthScale = 1): LiveOutline {
  const width = pageWidth(object) * widthScale;
  if (object.kind === ObjectKind.Highlighter && object.roundCorner) {
    return new LivePathOutline(() => width);
  }
  if (PRESSURE_PENS.has(object.kind)) {
    const maxPressure = maxPressureOf(object);
    const nominal = pressurePenWidth(object, widthScale);
    return new LivePathOutline((point) => pressureWidth(nominal, point.pressure, maxPressure));
  }
  if (object.kind === ObjectKind.Calligraphy) {
    const settings = penSettingsFromBrush(width, object.brush);
    const calculator = new DirectionalWidthCalculator(settings);
    const filter = new SmoothFilter(settings.smoothLevel);
    return new LiveEngineOutline(new VectorPenStroke(calculator, filter, settings.brushShape));
  }
  if (object.kind === ObjectKind.Ballpoint && object.lineStyle === LineStyle.Solid) {
    const settings = penSettingsFromBrush(width, object.brush);
    const calculator = new ConstantWidthCalculator(width / 2);
    const filter = new SmoothFilter(settings.smoothLevel);
    return new LiveEngineOutline(new VectorPenStroke(calculator, filter, CIRCLE_BRUSH));
  }
  throw new FormatError(`strokes of pen kind ${object.kind} cannot be written here`);
}

export interface ShapeGeometry {
  /** Filled interiors, each with the fill colour the feature was created with. */
  fills: { outline: Outline; argb: number }[];
  /** The line work: round-capped, round-joined paths and arrowheads, in the object's colour. */
  stroke: Outline;
}

/** `points` with `amount` of arc length removed from each end; a dot at the middle when shorter. */
function trimEnds(points: Point[], amount: number): Point[] {
  const lengths = [0];
  for (let index = 1; index < points.length; index++) {
    const [x0, y0] = points[index - 1];
    const [x1, y1] = points[index];
    lengths.push(lengths[index - 1] + Math.hypot(x1 - x0, y1 - y0));
  }
  const total = lengths[lengths.length - 1];
  const pointAt = (target: number): Point => {
    let index = 1;
    while (index < points.length - 1 && lengths[index] < target) index++;
    const span = lengths[index] - lengths[index - 1];
    const t = span > 0 ? (target - lengths[index - 1]) / span : 0;
    const [x0, y0] = points[index - 1];
    const [x1, y1] = points[index];
    return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
  };
  if (total <= 2 * amount) {
    const middle = pointAt(total / 2);
    return [middle, [middle[0] + DOT_LENGTH, middle[1]]];
  }
  const start = amount;
  const end = total - amount;
  const inside = points.filter((_, index) => lengths[index] > start && lengths[index] < end);
  return [pointAt(start), ...inside, pointAt(end)];
}

/**
 * Round-capped dashes of a shape's line. The app's PDF export draws a dotted line of stored
 * pattern [on, off] at width w as dashes on + w long (the round caps included) with gaps off long,
 * starting at the line's start, so each dash's centreline is `on` long.
 */
function dashedPieces(points: Point[], dash: ShapeDash, width: number): Point[][] {
  return splitDashes(points, dash.on + width, dash.off).map((piece) => trimEnds(piece, width / 2));
}

/** Fills first, then the outline: stroke width x the transform's stroke scale, round joins. */
export function shapeGeometry(object: PageObject, widthScale = 1): ShapeGeometry {
  const outline = shapePageOutline(object);
  const width = Math.max(pageWidth(object) * widthScale, MIN_STROKE_WIDTH);
  const stroke = emptyOutline();
  const fills: ShapeGeometry['fills'] = [];
  for (const path of outline.paths) {
    if (path.fillArgb !== null) {
      fills.push({
        outline: { chains: [], polygons: [path.points], hulls: [] },
        argb: path.fillArgb,
      });
    }
    const line = path.closed ? [...path.points, path.points[0]] : path.points;
    const pieces = path.dash ? dashedPieces(line, path.dash, width) : [line];
    for (const piece of pieces) {
      extendOutline(
        stroke,
        roundStroke(
          piece,
          piece.map(() => width),
        ),
      );
    }
  }
  return { fills, stroke };
}
