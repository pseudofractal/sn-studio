/**
 * Picking objects on a page: `objectsAt` returns matching objects from topmost to bottommost under
 * a point (for click-select cycling and the eraser); `objectsInLasso` takes objects that lie mostly
 * inside a drawn polygon (freeform or rectangular). Coordinates are page units.
 */
import type { Point, Rect } from '../format/note';
import { ringsPath } from './canvas';
import type { DrawOp, PageScene } from './scene';

/** Share of an object's outline vertices that must fall inside the lasso to select it. */
const LASSO_COVERAGE = 0.5;
/** At most this many vertices are tested per object. */
const LASSO_SAMPLES = 200;

let probe: OffscreenCanvasRenderingContext2D | null = null;

function isNear(bounds: Rect, x: number, y: number, tolerance: number): boolean {
  return (
    x >= bounds.left - tolerance &&
    x <= bounds.right + tolerance &&
    y >= bounds.top - tolerance &&
    y <= bounds.bottom + tolerance
  );
}

/** Pictures and text boxes are picked by their rectangle. */
function boxOf(op: DrawOp): { uuid: string; rect: Rect } | null {
  if (op.kind === 'text') return { uuid: op.uuid, rect: op.rect };
  if (op.kind === 'picture' && op.role === 'image' && op.uuid)
    return { uuid: op.uuid, rect: op.rect };
  return null;
}

function probeContext(tolerance: number): OffscreenCanvasRenderingContext2D {
  probe ??= new OffscreenCanvas(1, 1).getContext('2d')!;
  probe.lineWidth = 2 * tolerance;
  return probe;
}

function findObjectsAt(
  scene: PageScene,
  x: number,
  y: number,
  tolerance: number,
  firstOnly: boolean,
): string[] {
  const hits: string[] = [];
  const seen = firstOnly ? null : new Set<string>();
  let context: OffscreenCanvasRenderingContext2D | null = null;
  for (let index = scene.ops.length - 1; index >= 0; index--) {
    const op = scene.ops[index];
    if (op.kind === 'fill') {
      if (seen?.has(op.uuid)) continue;
      if (!isNear(op.rings.bounds, x, y, tolerance)) continue;
      context ??= probeContext(tolerance);
      const path = ringsPath(op.rings);
      if (context.isPointInPath(path, x, y, 'nonzero') || context.isPointInStroke(path, x, y)) {
        if (firstOnly) return [op.uuid];
        seen!.add(op.uuid);
        hits.push(op.uuid);
      }
    } else {
      const box = boxOf(op);
      if (box && !seen?.has(box.uuid) && isNear(box.rect, x, y, 0)) {
        if (firstOnly) return [box.uuid];
        seen!.add(box.uuid);
        hits.push(box.uuid);
      }
    }
  }
  return hits;
}

/**
 * Distinct ink, shape, picture, or text box UUIDs at `(x, y)` in paint order from topmost to
 * bottommost, within `tolerance` page units of a stroke edge; boxes hit inside their rectangle.
 */
export function objectsAt(scene: PageScene, x: number, y: number, tolerance: number): string[] {
  return findObjectsAt(scene, x, y, tolerance, false);
}

/** The topmost object at `(x, y)`, or null if nothing is there. */
export function objectAt(scene: PageScene, x: number, y: number, tolerance: number): string | null {
  return findObjectsAt(scene, x, y, tolerance, true)[0] ?? null;
}

function insidePolygon(polygon: Point[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const crosses = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

export function objectsInLasso(scene: PageScene, lasso: Point[]): Set<string> {
  const selected = new Set<string>();
  if (lasso.length < 3) return selected;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [lx, ly] of lasso) {
    if (lx < minX) minX = lx;
    if (lx > maxX) maxX = lx;
    if (ly < minY) minY = ly;
    if (ly > maxY) maxY = ly;
  }
  const tally = new Map<string, { inside: number; total: number }>();
  for (const op of scene.ops) {
    const box = boxOf(op);
    if (box) {
      const centreX = (box.rect.left + box.rect.right) / 2;
      const centreY = (box.rect.top + box.rect.bottom) / 2;
      if (
        centreX >= minX &&
        centreX <= maxX &&
        centreY >= minY &&
        centreY <= maxY &&
        insidePolygon(lasso, centreX, centreY)
      ) {
        selected.add(box.uuid);
      }
      continue;
    }
    if (op.kind !== 'fill') continue;
    const b = op.rings.bounds;
    if (b.right < minX || b.left > maxX || b.bottom < minY || b.top > maxY) continue;
    const vertexCount = op.rings.coords.length / 2;
    const step = Math.max(1, Math.floor(vertexCount / LASSO_SAMPLES));
    const counts = tally.get(op.uuid) ?? { inside: 0, total: 0 };
    for (let vertex = 0; vertex < vertexCount; vertex += step) {
      counts.total++;
      if (insidePolygon(lasso, op.rings.coords[2 * vertex], op.rings.coords[2 * vertex + 1])) {
        counts.inside++;
      }
    }
    tally.set(op.uuid, counts);
  }
  for (const [uuid, { inside, total }] of tally) {
    if (total > 0 && inside / total >= LASSO_COVERAGE) selected.add(uuid);
  }
  return selected;
}
