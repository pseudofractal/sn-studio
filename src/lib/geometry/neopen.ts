/**
 * The app's vector pen pipeline, reimplemented from its native pen engine (port of the reference
 * `neopen.py`, whose NEOPEN.md lists the engine addresses each rule was read from).
 *
 * A stroke's raw pen events go through four stages:
 * 1. a width calculator turns each event into a record (x, y, W), W being the brush scale (the
 *    circle's radius or the ellipse's semi-major axis);
 * 2. `smoothRecords` applies the engine's FIR low-pass filter to the records;
 * 3. `catmullRom` interpolates them with a Catmull-Rom spline through every record;
 * 4. `stampHulls` places the brush polygon at each sample; the stroke is the union of the convex
 *    hulls of consecutive stamps.
 *
 * Positions are page units. Speed thresholds are in display units, which equal page units
 * divided by the brush record's `displayScale`.
 */
import type { Brush, Point } from '../format/note';
import { convexHull, emptyOutline, type Outline } from './strokes';

/** (x, y, W) */
export type PenRecord = [number, number, number];

/** SmoothFilter's base kernel (15 taps, oldest first), resampled to the tap count. */
const BASE_SMOOTHING_KERNEL = [
  -6e-6, -0.000139, -0.000185, 0.000414, 0.002357, 0.003357, -0.003135, -0.023928, -0.042909,
  -0.017858, 0.096525, 0.254692, 0.347072, 0.26881, 0.114933,
];
const SMOOTHING_TAPS_PER_LEVEL = 50;
const MAX_SMOOTHING_TAPS = 50;
const SMOOTHING_DELAY_FACTOR = 0x2240000 / 2 ** 27; // tail length = floor(taps x 0.267)

/** Uniform Catmull-Rom: row i holds control point i's coefficients of (1, t, t^2, t^3). */
const CATMULL_ROM_BASIS = [
  [0, -0.5, 1, -0.5],
  [1, 0, -2.5, 1.5],
  [0, 0.5, 2, -1.5],
  [0, 0, -0.5, 0.5],
];
/** The engine subdivides adaptively; a fixed, finer sampling gives the same union of stamps. */
const SPLINE_SAMPLES_PER_SEGMENT = 12;

export const CIRCLE_BRUSH = 0;
export const ELLIPSE_BRUSH = 1;
/** Brush polygons chosen by size = W x scalePrecision: [minimum size, vertex count]. */
const CIRCLE_LEVELS: [number, number][] = [
  [0, 4],
  [2, 8],
  [6, 16],
  [18, 32],
];
const ELLIPSE_LEVELS: [number, number][] = [
  [2, 8],
  [6, 16],
  [18, 32],
];
export const NIB_ELLIPSE_MINOR_RADIUS = 0.25; // brush shape 1: an ellipse with radii 1 x 0.25
const SCALE_PRECISION = 1; // set by the app per view; 1 matches the 1:1 export

function unitPolygon(vertices: number, minor: number): readonly Point[] {
  return Array.from({ length: vertices }, (_, index) => {
    const angle = (index * 2 * Math.PI) / vertices;
    return [Math.cos(angle), minor * Math.sin(angle)] as Point;
  });
}

const CIRCLE_POLYGONS = CIRCLE_LEVELS.map(([min, count]) => [min, unitPolygon(count, 1)] as const);
const ELLIPSE_POLYGONS = ELLIPSE_LEVELS.map(
  ([min, count]) => [min, unitPolygon(count, NIB_ELLIPSE_MINOR_RADIUS)] as const,
);

// DirectionalWidthCalculator (square pen with directionEnabled).
const DIRECTIONAL_BASE = 0.6;
const DIRECTIONAL_SPREAD = 0.4;
const START_DISTANCE = 0.5; // display units the pen must move before the stroke starts
const SPEED_UNIT_DPI = 160;
const SLOW_SPEED = 0.5;
const FAST_SPEED = 5;
const WIDTH_HISTORY = 5;

export interface PenSettings {
  /** Page units. */
  penWidth: number;
  displayScale: number;
  dpi: number;
  smoothLevel: number;
  brushShape: number;
}

export function penSettingsFromBrush(penWidth: number, brush: Brush | null): PenSettings {
  return {
    penWidth,
    displayScale: brush?.displayScale ?? 1,
    dpi: brush?.dpi ?? 160,
    smoothLevel: brush?.smoothLevel ?? 0.2,
    brushShape: brush?.brushShape ?? ELLIPSE_BRUSH,
  };
}

function decayingKernel(taps: number): number[] {
  return Array.from({ length: taps }, (_, i) => (2 * taps - 2 * i) / (taps * (taps + 1)));
}

const WIDTH_KERNELS = new Map([2, 3, 5].map((taps) => [taps, decayingKernel(taps)]));

/** Blend the target with previous widths; slower pens use longer kernels when history allows. */
function smoothedWidth(target: number, speed: number, history: number[]): number {
  const available = history.length + 1;
  const preferred = speed < SLOW_SPEED ? [5, 3, 2] : speed < FAST_SPEED ? [3, 2] : [2];
  const taps = preferred.find((n) => available >= n);
  if (taps === undefined) return target;
  const kernel = WIDTH_KERNELS.get(taps)!;
  // The history can hold more values than the kernel uses; only the newest ones are weighted.
  let weightedHistory = 0;
  for (let i = 0; i < Math.min(history.length, kernel.length - 1); i++) {
    weightedHistory += history[i] * kernel[i + 1];
  }
  return target * kernel[0] + weightedHistory;
}

/** A width calculator fed one pen event at a time. */
export interface RecordCalculator {
  /** Records emitted when `point` arrives. */
  push(point: Point): PenRecord[];
  /** Records emitted at pen up. The calculator is not used after this. */
  finish(): PenRecord[];
  /** An independent copy, to finish a stroke early for a preview. */
  clone(): RecordCalculator;
}

/**
 * DirectionalWidthCalculator: one record per event, the width set by the travel direction.
 *
 * The engine handles event k-1 when event k arrives, using the direction from event k-2. It emits
 * nothing until the pen is START_DISTANCE from where it went down; the first emission also emits
 * the pen-down point. At pen up the last event is handled with its predecessor.
 */
export class DirectionalWidthCalculator implements RecordCalculator {
  /** Previous outputs, newest first. */
  private history: number[] = [];
  private started = false;
  private anchor: Point | null = null;
  /** Events k-2 and k-1. */
  private previous: Point | null = null;
  private latest: Point | null = null;

  constructor(private readonly settings: PenSettings) {}

  push(point: Point): PenRecord[] {
    const records: PenRecord[] = [];
    this.anchor ??= point;
    if (this.previous && this.latest) this.handle(this.previous, this.latest, false, records);
    this.previous = this.latest;
    this.latest = point;
    return records;
  }

  finish(): PenRecord[] {
    const records: PenRecord[] = [];
    if (this.previous && this.latest) this.handle(this.previous, this.latest, true, records);
    return records;
  }

  clone(): DirectionalWidthCalculator {
    const copy = new DirectionalWidthCalculator(this.settings);
    copy.history = [...this.history];
    copy.started = this.started;
    copy.anchor = this.anchor;
    copy.previous = this.previous;
    copy.latest = this.latest;
    return copy;
  }

  private handle(previous: Point, current: Point, isUp: boolean, records: PenRecord[]): void {
    const { settings } = this;
    const anchor = this.anchor!;
    if (!this.started) {
      const moved =
        Math.hypot(current[0] - anchor[0], current[1] - anchor[1]) / settings.displayScale;
      if (moved <= START_DISTANCE) return;
    }
    const dx = current[0] - previous[0];
    const dy = current[1] - previous[1];
    const theta = Math.atan2(dy, dx);
    const halfWidth = settings.penWidth / 2;
    const target =
      halfWidth *
      (DIRECTIONAL_BASE +
        DIRECTIONAL_SPREAD * Math.abs(Math.cos(theta)) +
        DIRECTIONAL_SPREAD * Math.sin(theta));
    const speed = ((Math.hypot(dx, dy) / settings.displayScale) * SPEED_UNIT_DPI) / settings.dpi;
    const width = smoothedWidth(target, speed, this.history);
    this.history.unshift(width);
    this.history.length = Math.min(this.history.length, WIDTH_HISTORY);
    if (isUp) this.history = [];
    if (!this.started) {
      records.push([anchor[0], anchor[1], width]);
      this.started = true;
    }
    records.push([current[0], current[1], width]);
  }
}

/** BallpointPenCalculator: every event at the same width. */
export class ConstantWidthCalculator implements RecordCalculator {
  constructor(private readonly width: number) {}

  push([x, y]: Point): PenRecord[] {
    return [[x, y, this.width]];
  }

  finish(): PenRecord[] {
    return [];
  }

  clone(): ConstantWidthCalculator {
    return this;
  }
}

function calculatorRecords(calculator: RecordCalculator, points: Point[]): PenRecord[] {
  const records = points.flatMap((point) => calculator.push(point));
  records.push(...calculator.finish());
  return records;
}

export function directionalRecords(points: Point[], settings: PenSettings): PenRecord[] {
  return calculatorRecords(new DirectionalWidthCalculator(settings), points);
}

export function constantRecords(points: Point[], width: number): PenRecord[] {
  return calculatorRecords(new ConstantWidthCalculator(width), points);
}

export function smoothingKernel(taps: number): number[] {
  if (taps < 2) return [1];
  const base = BASE_SMOOTHING_KERNEL;
  const resampled = Array.from({ length: taps }, (_, i) => {
    const position = (i * (base.length - 1)) / (taps - 1);
    const low = Math.floor(position);
    const high = Math.ceil(position);
    const fraction = position - low;
    return base[high] * fraction + base[low] * (1 - fraction);
  });
  const total = resampled.reduce((sum, value) => sum + value, 0);
  return resampled.map((value) => value / total);
}

/**
 * SmoothFilter: FIR over the records, then the pen-up tail. The history starts as copies of the
 * first record, so the first output is the first record. The newest record is held back; at pen
 * up it is fed `delay` more times, and the engine keeps those outputs only when enough records
 * came before them.
 */
export class SmoothFilter {
  private readonly taps: number;
  private readonly kernel: number[];
  private readonly delay: number;
  private history: PenRecord[] = [];
  private held: PenRecord | null = null;
  private processed = 0;

  constructor(smoothLevel: number) {
    this.taps = Math.min(
      Math.max(Math.trunc(smoothLevel * SMOOTHING_TAPS_PER_LEVEL), 1),
      MAX_SMOOTHING_TAPS,
    );
    this.kernel = smoothingKernel(this.taps);
    this.delay = Math.trunc(this.taps * SMOOTHING_DELAY_FACTOR);
  }

  /** Outputs that are final once `record` arrives: the held record's. */
  push(record: PenRecord): PenRecord[] {
    const held = this.held;
    this.held = record;
    if (!held) return [];
    this.processed++;
    return [this.filter(held)];
  }

  /** The pen-up tail. The filter is not used after this. */
  finish(): PenRecord[] {
    const last = this.held;
    if (!last) return [];
    const tail: PenRecord[] = [];
    for (let step = 0; step < this.delay; step++) {
      const output = this.filter(last);
      if (this.delay - step <= this.processed) tail.push(output);
    }
    if (this.processed === 0 && tail.length === 0) tail.push(last);
    return tail;
  }

  clone(): SmoothFilter {
    const copy = Object.create(SmoothFilter.prototype) as SmoothFilter;
    Object.assign(copy, this);
    copy.history = [...this.history];
    return copy;
  }

  private filter(record: PenRecord): PenRecord {
    const { history, taps, kernel } = this;
    history.push(record);
    while (history.length < taps) history.unshift(history[0]);
    if (history.length > taps) history.splice(0, history.length - taps);
    let x = 0;
    let y = 0;
    let w = 0;
    for (let tap = 0; tap < taps; tap++) {
      const k = kernel[tap];
      const h = history[tap];
      x += k * h[0];
      y += k * h[1];
      w += k * h[2];
    }
    return [x, y, w];
  }
}

/** SmoothFilter on a finished stroke. */
export function smoothRecords(records: PenRecord[], smoothLevel: number): PenRecord[] {
  const filter = new SmoothFilter(smoothLevel);
  const smoothed = records.flatMap((record) => filter.push(record));
  smoothed.push(...filter.finish());
  return smoothed;
}

/** Spline weights of the samples in one segment (t = 1/n ... 1), per control point. */
const SEGMENT_WEIGHTS = Array.from({ length: SPLINE_SAMPLES_PER_SEGMENT }, (_, index) => {
  const t = (index + 1) / SPLINE_SAMPLES_PER_SEGMENT;
  const powers = [1, t, t * t, t ** 3];
  return CATMULL_ROM_BASIS.map((row) =>
    row.reduce((sum, coefficient, power) => sum + coefficient * powers[power], 0),
  );
});

/** Samples of the Catmull-Rom segment from `controls[1]` to `controls[2]`, excluding its start. */
export function catmullRomSegment(controls: readonly PenRecord[]): PenRecord[] {
  const c0 = controls[0];
  const c1 = controls[1];
  const c2 = controls[2];
  const c3 = controls[3];
  const samples = new Array<PenRecord>(SPLINE_SAMPLES_PER_SEGMENT);
  for (let i = 0; i < SPLINE_SAMPLES_PER_SEGMENT; i++) {
    const w = SEGMENT_WEIGHTS[i];
    const w0 = w[0];
    const w1 = w[1];
    const w2 = w[2];
    const w3 = w[3];
    samples[i] = [
      w0 * c0[0] + w1 * c1[0] + w2 * c2[0] + w3 * c3[0],
      w0 * c0[1] + w1 * c1[1] + w2 * c2[1] + w3 * c3[1],
      w0 * c0[2] + w1 * c1[2] + w2 * c2[2] + w3 * c3[2],
    ];
  }
  return samples;
}

/** Samples of the Catmull-Rom spline through the records, ends duplicated as the engine does. */
export function catmullRom(records: PenRecord[]): PenRecord[] {
  const count = records.length;
  if (count < 2) return records.map((record) => [record[0], record[1], record[2]]);
  const total = 1 + (count - 1) * SPLINE_SAMPLES_PER_SEGMENT;
  const samples = new Array<PenRecord>(total);
  const first = records[0];
  samples[0] = [first[0], first[1], first[2]];
  let out = 1;
  for (let seg = 0; seg < count - 1; seg++) {
    const c0 = records[seg === 0 ? 0 : seg - 1];
    const c1 = records[seg];
    const c2 = records[seg + 1];
    const c3 = records[seg + 2 < count ? seg + 2 : count - 1];
    for (let i = 0; i < SPLINE_SAMPLES_PER_SEGMENT; i++) {
      const w = SEGMENT_WEIGHTS[i];
      const w0 = w[0];
      const w1 = w[1];
      const w2 = w[2];
      const w3 = w[3];
      samples[out++] = [
        w0 * c0[0] + w1 * c1[0] + w2 * c2[0] + w3 * c3[0],
        w0 * c0[1] + w1 * c1[1] + w2 * c2[1] + w3 * c3[1],
        w0 * c0[2] + w1 * c1[2] + w2 * c2[2] + w3 * c3[2],
      ];
    }
  }
  return samples;
}

/** Unit brush polygon (vertex 0 on +x), with the engine's level of detail for `size`. */
export function brushPolygon(brushShape: number, size: number): Point[] {
  return cachedBrushPolygon(brushShape, size).slice();
}

function cachedBrushPolygon(brushShape: number, size: number): readonly Point[] {
  let table: readonly (readonly [number, readonly Point[]])[];
  if (brushShape === CIRCLE_BRUSH) {
    table = CIRCLE_POLYGONS;
  } else if (brushShape === ELLIPSE_BRUSH) {
    table = ELLIPSE_POLYGONS;
  } else {
    throw new Error(`brush shape ${brushShape} (ratio/angle ellipse) is not observed in notes`);
  }
  let poly = table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (size >= table[i][0]) poly = table[i][1];
  }
  return poly;
}

/** The brush polygon placed at a sample (x, y, W). */
export function brushStamp([x, y, w]: PenRecord, brushShape: number): Point[] {
  const unit = cachedBrushPolygon(brushShape, w * SCALE_PRECISION);
  const stamp = new Array<Point>(unit.length);
  for (let i = 0; i < unit.length; i++) {
    stamp[i] = [x + unit[i][0] * w, y + unit[i][1] * w];
  }
  return stamp;
}

/** Union of convex hulls of consecutive brush stamps along the samples (x, y, W). */
export function stampHulls(samples: PenRecord[], brushShape: number): Outline {
  const count = samples.length;
  const outline = emptyOutline();
  if (count === 0) return outline;
  let previous = brushStamp(samples[0], brushShape);
  if (count === 1) {
    outline.hulls.push(convexHull(previous));
    return outline;
  }
  const combined: Point[] = [];
  for (let index = 1; index < count; index++) {
    const current = brushStamp(samples[index], brushShape);
    combined.length = previous.length + current.length;
    for (let i = 0; i < previous.length; i++) combined[i] = previous[i];
    for (let i = 0; i < current.length; i++) combined[previous.length + i] = current[i];
    outline.hulls.push(convexHull(combined));
    previous = current;
  }
  return outline;
}

/**
 * Drop spline samples that the stamp sweep does not need: a sample whose centre lies within
 * `tolerance` of the chord between kept neighbours, and whose brush scale is within the same
 * tolerance of the linear interpolation, adds less than `tolerance` to the union (stamps are
 * homothetic, so the hull of the neighbours' stamps contains the interpolated stamp). Ramer-
 * Douglas-Peucker on (x, y, W); the first and last samples are always kept.
 */
export function simplifySamples(samples: PenRecord[], tolerance: number): PenRecord[] {
  if (tolerance <= 0 || samples.length < 3) return samples;
  const keep = new Uint8Array(samples.length);
  keep[0] = 1;
  keep[samples.length - 1] = 1;
  const pending: [number, number][] = [[0, samples.length - 1]];
  while (pending.length) {
    const [start, end] = pending.pop()!;
    const [ax, ay, aw] = samples[start];
    const [bx, by, bw] = samples[end];
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSquared = dx * dx + dy * dy;
    let worstError = 0;
    let worstIndex = -1;
    for (let index = start + 1; index < end; index++) {
      const [x, y, w] = samples[index];
      const t =
        lengthSquared > 0
          ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / lengthSquared))
          : 0;
      const error =
        Math.hypot(x - ax - t * dx, y - ay - t * dy) + Math.abs(w - (aw + t * (bw - aw)));
      if (error > worstError) {
        worstError = error;
        worstIndex = index;
      }
    }
    if (worstError > tolerance) {
      keep[worstIndex] = 1;
      pending.push([start, worstIndex], [worstIndex, end]);
    }
  }
  return samples.filter((_, index) => keep[index]);
}

/** Stages 2-3 (smoothed, spline-interpolated, thinned samples) for an engine-pen stroke. */
export function vectorPenSamples(
  records: PenRecord[],
  settings: PenSettings,
  sampleTolerance = 0,
): PenRecord[] {
  if (records.length === 0) return [];
  return simplifySamples(catmullRom(smoothRecords(records, settings.smoothLevel)), sampleTolerance);
}

/**
 * Stages 2-4 for records from a width calculator. `sampleTolerance` (page units) thins the spline
 * samples before stamping; 0 keeps every sample, as the reference does.
 */
export function vectorPenOutline(
  records: PenRecord[],
  settings: PenSettings,
  brushShape: number,
  sampleTolerance = 0,
): Outline {
  if (records.length === 0) return emptyOutline();
  return stampHulls(vectorPenSamples(records, settings, sampleTolerance), brushShape);
}

/**
 * Stages 2-4 as the stroke is written. Pieces whose records can no longer change are handed out
 * once (`takeSettled`); the end of the stroke is computed again for each preview (`tail`), so a
 * frame costs the same however long the stroke is. Settled pieces and a tail without extra points
 * are exactly `vectorPenOutline` without sample thinning.
 */
export class VectorPenStroke {
  /** Filter outputs that are final. */
  private readonly smoothed: PenRecord[] = [];
  /** Spline segments already stamped into settled pieces. */
  private settledSegments = 0;
  /** The stamp at the end of the settled pieces. */
  private lastStamp: Point[] | null = null;

  constructor(
    private readonly calculator: RecordCalculator,
    private readonly filter: SmoothFilter,
    private readonly brushShape: number,
  ) {}

  add(point: Point): void {
    for (const record of this.calculator.push(point)) {
      this.smoothed.push(...this.filter.push(record));
    }
  }

  /** Hulls that became final since the last call. */
  takeSettled(): Point[][] {
    const hulls: Point[][] = [];
    const smoothed = this.smoothed;
    // Segment s runs between outputs s-1 and s and needs output s+1 too (s-1 clamped to 0).
    while (this.settledSegments + 2 <= smoothed.length - 1) {
      const segment = this.settledSegments;
      this.lastStamp ??= brushStamp(smoothed[0], this.brushShape);
      const controls = [
        smoothed[Math.max(0, segment - 1)],
        ...smoothed.slice(segment, segment + 3),
      ];
      this.lastStamp = this.stampAlong(catmullRomSegment(controls), this.lastStamp, hulls);
      this.settledSegments++;
    }
    return hulls;
  }

  /** Hulls from the settled pieces to the end, as if the pen lifted after `extra` points. */
  tail(extra: readonly Point[] = []): Point[][] {
    const calculator = this.calculator.clone();
    const filter = this.filter.clone();
    const rest: PenRecord[] = [];
    for (const point of extra) {
      for (const record of calculator.push(point)) rest.push(...filter.push(record));
    }
    for (const record of calculator.finish()) rest.push(...filter.push(record));
    rest.push(...filter.finish());

    const settledCount = this.smoothed.length;
    const total = settledCount + rest.length;
    if (total === 0) return [];
    const output = (index: number) => {
      const clamped = Math.min(total - 1, Math.max(0, index));
      return clamped < settledCount ? this.smoothed[clamped] : rest[clamped - settledCount];
    };
    const first = brushStamp(output(0), this.brushShape);
    if (total === 1) return [convexHull(first)];
    const hulls: Point[][] = [];
    let stamp = this.lastStamp ?? first;
    for (let segment = this.settledSegments; segment + 1 < total; segment++) {
      const controls = [
        output(segment - 1),
        output(segment),
        output(segment + 1),
        output(segment + 2),
      ];
      stamp = this.stampAlong(catmullRomSegment(controls), stamp, hulls);
    }
    return hulls;
  }

  private stampAlong(samples: PenRecord[], from: Point[], hulls: Point[][]): Point[] {
    let previous = from;
    for (const sample of samples) {
      const stamp = brushStamp(sample, this.brushShape);
      hulls.push(convexHull([...previous, ...stamp]));
      previous = stamp;
    }
    return previous;
  }
}
