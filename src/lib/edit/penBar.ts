/**
 * The pen bar's own inks and widths: the slots shown at the bottom of the pages. Each holds up to
 * `MAX_BAR_SLOTS`; any slot can be changed, and slots can be added and taken away (one stays).
 * Inks are kept apart for ink pens and the highlighter, whose colours differ; widths are kept per
 * pen, since a highlighter's 5 mm would be a marker for a ballpoint.
 */
import { clampPenWidthMm, STARTER_HIGHLIGHTER, STARTER_INK, WRITING_PENS } from './drawing';
import { ObjectKind } from '../format/note';
import { hsvToRgb, rgbToHsv } from './color';

export const MAX_BAR_SLOTS = 10;
/** Slots a fresh bar starts with. */
const STARTING_INK_COUNT = 5;
/** A fresh bar's widths, as shares of the pen's usual width. */
const STARTING_WIDTH_SHARES = [0.5, 1, 2] as const;
const MAX_RGB = 0xffffff;
/** When every offered colour is in the bar, a new ink turns the last one's hue this far. */
const GOLDEN_ANGLE_DEGREES = 137.5;
/** The saturation and brightness of an ink made by turning the hue: clear but not glaring. */
const MADE_INK_SATURATION = 0.75;
const MADE_INK_VALUE = 0.8;
/** A new width slot is this much wider than the widest one. */
const WIDER_RATIO = 1.5;

export interface BarInks {
  ink: number[];
  highlighter: number[];
}

/** The pen's widths, by pen kind. Pens not listed use `startingWidths`. */
export type BarWidths = Record<number, number[]>;

export type InkFamily = keyof BarInks;

export function inkFamilyOf(kind: number): InkFamily {
  return kind === ObjectKind.Highlighter ? 'highlighter' : 'ink';
}

export function startingInks(): BarInks {
  return {
    ink: STARTER_INK.slice(0, STARTING_INK_COUNT),
    highlighter: STARTER_HIGHLIGHTER.slice(0, STARTING_INK_COUNT),
  };
}

/** A pen's widths before any were changed: half, once and twice its usual width. */
export function startingWidths(kind: number): number[] {
  const usual = WRITING_PENS.find((pen) => pen.kind === kind)?.defaultWidthMm ?? 0.4;
  return STARTING_WIDTH_SHARES.map((share) => clampPenWidthMm(usual * share));
}

function validInks(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const inks = value.filter(
    (rgb): rgb is number => Number.isInteger(rgb) && rgb >= 0 && rgb <= MAX_RGB,
  );
  return inks.length ? inks.slice(0, MAX_BAR_SLOTS) : null;
}

function validWidths(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const widths = value
    .filter((width): width is number => typeof width === 'number' && Number.isFinite(width))
    .map(clampPenWidthMm);
  return widths.length ? widths.slice(0, MAX_BAR_SLOTS) : null;
}

/** Stored inks brought back to valid ones; a missing or broken family starts fresh. */
export function normaliseBarInks(value: unknown): BarInks {
  const starting = startingInks();
  const stored = typeof value === 'object' && value !== null ? (value as Partial<BarInks>) : {};
  return {
    ink: validInks(stored.ink) ?? starting.ink,
    highlighter: validInks(stored.highlighter) ?? starting.highlighter,
  };
}

/** Stored widths brought back to valid ones; pens that cannot write are dropped. */
export function normaliseBarWidths(value: unknown): BarWidths {
  if (typeof value !== 'object' || value === null) return {};
  const widths: BarWidths = {};
  for (const [key, stored] of Object.entries(value)) {
    const kind = Number(key);
    const isWritingPen = WRITING_PENS.some((pen) => pen.kind === kind);
    const valid = validWidths(stored);
    if (isWritingPen && valid) widths[kind] = valid;
  }
  return widths;
}

/** `slots` with the one at `index` replaced. */
export function withSlot<T>(slots: readonly T[], index: number, value: T): T[] {
  if (index < 0 || index >= slots.length) return [...slots];
  return slots.map((slot, at) => (at === index ? value : slot));
}

/** `slots` with `value` added at the end, unless the bar is full. */
export function withAddedSlot<T>(slots: readonly T[], value: T): T[] {
  return slots.length >= MAX_BAR_SLOTS ? [...slots] : [...slots, value];
}

/** `slots` without the one at `index`; the last slot stays. */
export function withoutSlot<T>(slots: readonly T[], index: number): T[] {
  if (slots.length <= 1) return [...slots];
  return slots.filter((_, at) => at !== index);
}

/** A palette's colours as bar inks: the first `MAX_BAR_SLOTS`, each once. */
export function inksFromPalette(colours: readonly number[]): number[] {
  return [...new Set(colours)].slice(0, MAX_BAR_SLOTS);
}

/** A width for a new slot: one step wider than the widest, within the pen limits. */
export function nextWidth(widths: readonly number[]): number {
  const widest = Math.max(...widths);
  return clampPenWidthMm(widest * WIDER_RATIO);
}

/**
 * A colour for a new ink slot, unlike those in the bar: the first of `offered` (the notebook's
 * inks, the starter inks) not in it yet, else the last ink's hue turned by the golden angle.
 */
export function nextInk(inks: readonly number[], offered: readonly number[]): number {
  const unused = offered.find((rgb) => !inks.includes(rgb));
  if (unused !== undefined) return unused;
  const last = rgbToHsv(inks.at(-1) ?? 0);
  return hsvToRgb({
    h: last.h + GOLDEN_ANGLE_DEGREES,
    s: MADE_INK_SATURATION,
    v: MADE_INK_VALUE,
  });
}
