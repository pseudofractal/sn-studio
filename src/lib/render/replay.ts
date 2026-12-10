/**
 * Writing replay. Every point carries milliseconds since its stroke began, and every object its
 * creation time, so a page can be redrawn in the order and at the pace it was written. Long pauses
 * between strokes are shortened so the replay stays watchable.
 */
import { ObjectKind, type Page, type PageObject } from '../format/note';
import { objectGeometry, type ObjectGeometry } from '../geometry/objects';
import type { ViewSettings } from '../edit/settings';
import { buildScene, isPenStroke, opObject, visibleObjects, type PageScene } from './scene';

/** Pauses between strokes longer than this are shortened to it (ms). */
export const MAX_PAUSE_MS = 600;

export interface TimelineEntry {
  object: PageObject;
  /** Replay time at which the object starts and is complete (ms). */
  start: number;
  end: number;
}

export interface Timeline {
  entries: TimelineEntry[];
  duration: number;
}

function strokeDuration(object: PageObject): number {
  const points = object.points ?? [];
  return points.length ? points[points.length - 1].timeMs : 0;
}

export function buildTimeline(
  page: Page,
  settings: ViewSettings,
  removed: ReadonlySet<string>,
): Timeline {
  const objects = visibleObjects(page, settings, removed)
    .filter(({ asErased }) => !asErased)
    .map(({ object }) => object)
    .sort((a, b) => a.createdMs - b.createdMs);
  const entries: TimelineEntry[] = [];
  let clock = 0;
  let previousEnd: number | null = null;
  for (const object of objects) {
    const realPause = previousEnd === null ? 0 : Math.max(0, object.createdMs - previousEnd);
    const start = clock + Math.min(realPause, MAX_PAUSE_MS);
    const duration = isPenStroke(object) ? strokeDuration(object) : 0;
    entries.push({ object, start, end: start + duration });
    clock = start + duration;
    previousEnd = object.createdMs + duration;
  }
  return { entries, duration: clock };
}

/** The part of a stroke written `elapsed` ms after it began. */
function strokePrefix(object: PageObject, elapsed: number): PageObject {
  const points = (object.points ?? []).filter((point) => point.timeMs <= elapsed);
  return { ...object, points: points.length ? points : (object.points ?? []).slice(0, 1) };
}

/**
 * The page as it looked `time` ms into the replay. `geometry` holds the finished objects; the
 * stroke being written is computed from its partial points.
 */
export function sceneAt(
  page: Page,
  settings: ViewSettings,
  removed: ReadonlySet<string>,
  geometry: ReadonlyMap<string, ObjectGeometry>,
  timeline: Timeline,
  time: number,
): PageScene {
  const visible = new Set<string>();
  const partial = new Map<string, ObjectGeometry>();
  for (const entry of timeline.entries) {
    if (entry.start > time) continue;
    visible.add(entry.object.uuid);
    const isWriting = entry.end > time && entry.object.kind !== ObjectKind.Image;
    if (isWriting && isPenStroke(entry.object)) {
      const prefix = strokePrefix(entry.object, time - entry.start);
      partial.set(entry.object.uuid, objectGeometry(prefix, settings.widthScale, 'pieces'));
    }
  }
  const merged = new Map(geometry);
  for (const [uuid, shape] of partial) merged.set(uuid, shape);
  const scene = buildScene(page, settings, removed, merged);
  // Keep the page's background and template; draw only objects that have started.
  scene.ops = scene.ops.filter((op) => {
    const uuid = opObject(op);
    return uuid === null || visible.has(uuid);
  });
  return scene;
}
