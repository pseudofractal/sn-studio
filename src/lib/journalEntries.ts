/**
 * The journal's entries as data: how strokes are stored in them, the version-7 UUIDs that name
 * them, and replaying them in order. `journal.svelte.ts` writes and reads them.
 */
import type { InkPoint, PageObject } from './format/note';

export const JOURNAL_VERSION = 1;
/** Point fields, in the order a stroke's flat point list holds them. */
const POINT_FIELDS = ['x', 'y', 'pressure', 'tiltX', 'tiltY', 'timeMs'] as const;
/** Decimals kept per point field: page units are 0.1 mm, so 2 decimals are 1 µm. */
const POINT_DECIMALS: Record<(typeof POINT_FIELDS)[number], number> = {
  x: 2,
  y: 2,
  pressure: 4,
  tiltX: 2,
  tiltY: 2,
  timeMs: 0,
};
/** A stroke as an entry stores it: the object, with its points as one flat list. */
export type StoredStroke = Omit<PageObject, 'points'> & { points: number[] };

export interface JournalEntry {
  v: number;
  /** When the edits were made (Unix ms). */
  at: number;
  removed?: string[];
  restored?: string[];
  drawn?: { page: string; stroke: StoredStroke }[];
  undrawn?: string[];
}

function round(value: number, decimals: number): number {
  const scale = 10 ** decimals;
  return Math.round(value * scale) / scale;
}

export function storedStroke(stroke: PageObject): StoredStroke {
  const points = (stroke.points ?? []).flatMap((point) =>
    POINT_FIELDS.map((field) => round(point[field], POINT_DECIMALS[field])),
  );
  return { ...stroke, points };
}

export function readStroke(stored: StoredStroke): PageObject {
  const points: InkPoint[] = [];
  for (let start = 0; start < stored.points.length; start += POINT_FIELDS.length) {
    const values = stored.points.slice(start, start + POINT_FIELDS.length);
    const [x, y, pressure, tiltX, tiltY, timeMs] = values;
    points.push({ x, y, pressure, tiltX, tiltY, timeMs });
  }
  return { ...stored, points };
}

/** A version-7 UUID: 48 bits of Unix ms, then random bits with the version and variant set. */
export function uuid7(nowMs = Date.now()): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const time = BigInt(nowMs);
  for (let index = 0; index < 6; index++) {
    bytes[index] = Number((time >> BigInt(8 * (5 - index))) & 0xffn);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** What a notebook's entries add up to, replayed oldest first. */
export function replayEntries(entries: readonly JournalEntry[]): {
  removed: Set<string>;
  strokes: { pageUuid: string; stroke: PageObject }[];
} {
  const removed = new Set<string>();
  const strokes = new Map<string, { pageUuid: string; stroke: PageObject }>();
  for (const entry of entries) {
    for (const uuid of entry.removed ?? []) removed.add(uuid);
    for (const uuid of entry.restored ?? []) removed.delete(uuid);
    for (const { page, stroke } of entry.drawn ?? []) {
      strokes.set(stroke.uuid, { pageUuid: page, stroke: readStroke(stroke) });
    }
    for (const uuid of entry.undrawn ?? []) strokes.delete(uuid);
  }
  return { removed, strokes: [...strokes.values()] };
}
