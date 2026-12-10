/**
 * What changed between two scenes of the page view, so the renderer redraws no more than it must.
 */
import type { PageObject, Rect } from '../format/note';
import { opBounds } from './bounds';
import type { PageScene } from './scene';
import type { SceneChange } from './view';

/** What a page scene was built from. */
export interface SceneInputs {
  /** Note and page. */
  pageKey: string;
  /** The view settings, serialised. */
  settingsKey: string;
  removed: ReadonlySet<string>;
  objects: readonly PageObject[];
}

function sameRect(first: Rect, second: Rect): boolean {
  return (
    first.left === second.left &&
    first.top === second.top &&
    first.right === second.right &&
    first.bottom === second.bottom
  );
}

/** Objects erased or restored, and objects added, removed or replaced on the page. */
function changedObjects(previous: SceneInputs, next: SceneInputs): Set<string> {
  const changed = new Set<string>();
  for (const uuid of previous.removed) if (!next.removed.has(uuid)) changed.add(uuid);
  for (const uuid of next.removed) if (!previous.removed.has(uuid)) changed.add(uuid);
  if (previous.objects !== next.objects) {
    const before = new Map(previous.objects.map((object) => [object.uuid, object]));
    const after = new Map(next.objects.map((object) => [object.uuid, object]));
    for (const [uuid, object] of before) if (after.get(uuid) !== object) changed.add(uuid);
    for (const uuid of after.keys()) if (!before.has(uuid)) changed.add(uuid);
  }
  return changed;
}

/** The area every operation of the changed objects covers, before and after. */
function changedAreas(scenes: PageScene[], uuids: ReadonlySet<string>): Rect[] {
  const areas: Rect[] = [];
  for (const scene of scenes) {
    for (const op of scene.ops) {
      const uuid =
        op.kind === 'fill' || op.kind === 'text' || op.kind === 'picture' ? op.uuid : null;
      if (uuid !== null && uuids.has(uuid)) areas.push(opBounds(op));
    }
  }
  return areas;
}

export function sceneChange(
  previous: { inputs: SceneInputs; scene: PageScene } | null,
  inputs: SceneInputs,
  scene: PageScene,
): SceneChange {
  const isSamePage =
    previous !== null &&
    previous.inputs.pageKey === inputs.pageKey &&
    sameRect(previous.scene.viewport, scene.viewport);
  if (!isSamePage) return { kind: 'replace' };
  if (previous.inputs.settingsKey !== inputs.settingsKey) return { kind: 'restyle' };
  const uuids = changedObjects(previous.inputs, inputs);
  return { kind: 'objects', dirty: changedAreas([previous.scene, scene], uuids) };
}
