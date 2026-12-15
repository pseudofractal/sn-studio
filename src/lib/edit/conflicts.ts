/**
 * Conflicts between edits made here and changes StarNote made since, as the Edits panel lists
 * them: what happened, where, and the answers it offers. See `layers.ts` for how they arise.
 */
import { isPenStroke, KIND_NAMES } from '../render/scene';
import type { Note, PageObject } from '../format/note';
import type { EditLayer, LayerConflict } from './layers';

/** One entry of the panel; it may stand for several conflicts (strokes on one deleted page). */
export interface ConflictItem {
  key: string;
  title: string;
  detail: string;
  /** The page to show for it, by UUID; null when the page is gone. */
  pageUuid: string | null;
  /** The label of "apply my edit to the new version", or null when that cannot be done. */
  reapplyLabel: string | null;
  dropLabel: string;
  conflicts: LayerConflict[];
}

/** A plain name for an object: stroke, text, image and so on. */
export function objectName(object: PageObject | null): string {
  if (!object) return 'object';
  if (isPenStroke(object)) return 'stroke';
  return (KIND_NAMES[object.kind] ?? 'object').toLowerCase();
}

const EDIT_VERBS: Record<Exclude<EditLayer['kind'], 'draw'>, { past: string; again: string }> = {
  erase: { past: 'erased', again: 'Erase again' },
  transform: { past: 'moved or resized', again: 'Move again' },
  recolour: { past: 'recoloured', again: 'Recolour again' },
};

function strokeCount(count: number): string {
  return count === 1 ? 'A stroke you drew is' : `${count} strokes you drew are`;
}

/** The base's page holding `uuid`, if any. */
function pageOf(base: Note, uuid: string): string | null {
  const page = base.pages.find((candidate) => candidate.objects.some((o) => o.uuid === uuid));
  return page?.uuid ?? null;
}

/** The conflicts as panel entries, strokes on the same deleted page together. */
export function conflictItems(conflicts: readonly LayerConflict[], base: Note): ConflictItem[] {
  const items: ConflictItem[] = [];
  const strokesByPage = new Map<string, LayerConflict[]>();
  for (const conflict of conflicts) {
    const { layer, uuid, reason, current } = conflict;
    if (layer.kind === 'draw') {
      const onPage = strokesByPage.get(layer.page) ?? [];
      strokesByPage.set(layer.page, [...onPage, conflict]);
      continue;
    }
    const name = objectName(current);
    const verbs = EDIT_VERBS[layer.kind];
    const key = `${layer.id}/${uuid}`;
    if (reason === 'deleted') {
      items.push({
        key,
        title: `Deleted in StarNote`,
        detail: `You ${verbs.past} this ${name}, and StarNote has deleted it since.`,
        pageUuid: null,
        reapplyLabel: null,
        dropLabel: 'Dismiss',
        conflicts: [conflict],
      });
      continue;
    }
    items.push({
      key,
      title: `Changed in StarNote`,
      detail: `You ${verbs.past} this ${name}, and StarNote changed it afterwards. The StarNote version is shown.`,
      pageUuid: uuid ? pageOf(base, uuid) : null,
      reapplyLabel: verbs.again,
      dropLabel: 'Keep StarNote version',
      conflicts: [conflict],
    });
  }
  for (const [page, onPage] of strokesByPage) {
    items.push({
      key: `page/${page}`,
      title: 'Page deleted in StarNote',
      detail: `${strokeCount(onPage.length)} on a page StarNote has deleted, so ${onPage.length === 1 ? 'it is' : 'they are'} not shown.`,
      pageUuid: null,
      reapplyLabel: null,
      dropLabel: onPage.length === 1 ? 'Discard stroke' : 'Discard strokes',
      conflicts: onPage,
    });
  }
  return items;
}
