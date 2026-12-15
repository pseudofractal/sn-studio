/**
 * The edits made to a notebook as a history people can read: what was done, where, when, and how
 * it stands now (shown, undone, discarded, or in conflict with a change StarNote made since).
 *
 * Writing and erasing come in runs of many small edits; a run on one page with one pen, with no
 * pause longer than `RUN_GAP_MS`, is one entry ("Wrote 24 strokes"). Each entry carries the boxes
 * to outline on its page and, for a conflict, a line-by-line comparison of your edit with the
 * StarNote version, as a diff shows "ours" and "theirs".
 */
import { moveRect, strokeScale, type Note, type PageObject, type Rect } from '../format/note';
import { KIND_NAMES } from '../render/scene';
import { objectName } from './conflicts';
import {
  editStates,
  type Composition,
  type ConflictReason,
  type EditLayer,
  type EditState,
  type Layer,
  type LayerConflict,
} from './layers';
import { PAGE_UNITS_PER_MM, widthMm } from './settings';

/** Edits further apart than this start a new run. */
export const RUN_GAP_MS = 2 * 60 * 1000;
/** Moves shorter than this, in millimetres, are not mentioned beside a resize. */
const MOVE_TOLERANCE_MM = 0.5;
/** Scales this close to 1 are a move, not a resize. */
const SCALE_TOLERANCE = 0.005;
const PERCENT = 100;
const RGB_MASK = 0xffffff;

export type EditKind = EditLayer['kind'];
export type EditStatus = 'shown' | 'undone' | 'discarded' | 'conflict';

/** A box to outline on the page: the edit itself, or your version and StarNote's in a conflict. */
export interface EditMark {
  rect: Rect;
  tone: 'edit' | 'ours' | 'theirs';
}

export interface DetailRow {
  label: string;
  value: string;
  /** A colour to show beside the value, `0xRRGGBB`. */
  swatch?: number;
}

/** One line of a conflict: your edit's value, and StarNote's. */
export interface DiffLine {
  label: string;
  ours: string;
  theirs: string;
  oursSwatch?: number;
  theirsSwatch?: number;
}

export interface ConflictDiff {
  /** The object; null for strokes on a page StarNote deleted. */
  uuid: string | null;
  reason: ConflictReason;
  heading: string;
  lines: DiffLine[];
}

export interface HistoryItem {
  /** The first edit's id; stable while the run grows. */
  id: string;
  /** Every edit the entry stands for, oldest first. */
  editIds: string[];
  kind: EditKind;
  status: EditStatus;
  /** When the first and last edit were made (Unix ms). */
  startedAt: number;
  endedAt: number;
  title: string;
  /** The note's page index the edit is on; null when the page is gone. */
  pageIndex: number | null;
  marks: EditMark[];
  details: DetailRow[];
  conflicts: ConflictDiff[];
}

interface Located {
  pageIndex: number;
  object: PageObject;
}

/** Every object by UUID: the base's (erased ones too) and the strokes drawn here. */
function objectIndex(base: Note, edits: readonly EditLayer[]): Map<string, Located> {
  const index = new Map<string, Located>();
  base.pages.forEach((page, pageIndex) => {
    for (const object of page.objects) index.set(object.uuid, { pageIndex, object });
  });
  const pageIndexById = new Map(base.pages.map((page, pageIndex) => [page.uuid, pageIndex]));
  for (const edit of edits) {
    const pageIndex = edit.kind === 'draw' ? pageIndexById.get(edit.page) : undefined;
    if (edit.kind === 'draw' && pageIndex !== undefined) {
      index.set(edit.stroke.uuid, { pageIndex, object: edit.stroke });
    }
  }
  return index;
}

function plural(count: number, word: string): string {
  return count === 1 ? `a ${word}` : `${count} ${word}s`;
}

/** "3 strokes and an image", from the objects' kinds, most first. */
export function describeObjects(objects: readonly (PageObject | null)[]): string {
  const counts = new Map<string, number>();
  for (const object of objects) {
    const name = objectName(object);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const parts = [...counts]
    .sort((first, second) => second[1] - first[1])
    .map(([name, count]) => plural(count, name).replace(/^a ([aeiou])/, 'an $1'));
  if (parts.length <= 1) return parts[0] ?? 'nothing';
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

function hexOf(rgb: number): string {
  return `#${(rgb & RGB_MASK).toString(16).padStart(6, '0')}`;
}

function millimetres(units: number): string {
  return `${Number((units / PAGE_UNITS_PER_MM).toFixed(1))} mm`;
}

function placeText(rect: Rect): string {
  return `${millimetres(rect.left)} from the left, ${millimetres(rect.top)} from the top`;
}

function sizeText(rect: Rect): string {
  return `${millimetres(rect.right - rect.left)} × ${millimetres(rect.bottom - rect.top)}`;
}

/** The smallest box around `rects`; null for none. */
export function unionRect(rects: readonly Rect[]): Rect | null {
  if (rects.length === 0) return null;
  return {
    left: Math.min(...rects.map((rect) => rect.left)),
    top: Math.min(...rects.map((rect) => rect.top)),
    right: Math.max(...rects.map((rect) => rect.right)),
    bottom: Math.max(...rects.map((rect) => rect.bottom)),
  };
}

function penName(stroke: PageObject): string {
  return (KIND_NAMES[stroke.kind] ?? 'Pen').toLowerCase();
}

/** Whether the edit was discarded for every object it acts on. */
function isDiscarded(edit: EditLayer, state: EditState): boolean {
  const { dropped } = state;
  if (dropped === 'all') return true;
  if (!dropped) return false;
  const uuids = edit.kind === 'draw' ? [edit.stroke.uuid] : edit.targets.map(({ uuid }) => uuid);
  return uuids.every((uuid) => dropped.has(uuid));
}

function statusOf(
  edit: EditLayer,
  state: EditState | undefined,
  conflicted: ReadonlySet<string>,
): EditStatus {
  if (!state || isDiscarded(edit, state)) return 'discarded';
  if (!state.isActive) return 'undone';
  if (conflicted.has(edit.id)) return 'conflict';
  return 'shown';
}

const STATUS_TEXT: Record<EditStatus, string> = {
  shown: 'Shown on the page',
  undone: 'Undone; redo brings it back',
  discarded: 'Discarded',
  conflict: 'In conflict with a change made in StarNote',
};

/** Whether `edit` can join the run `item`: same kind, page, pen and status, close in time. */
function joinsRun(
  item: HistoryItem,
  edit: EditLayer,
  status: EditStatus,
  pageIndex: number | null,
) {
  const isRunKind = edit.kind === 'draw' || edit.kind === 'erase';
  return (
    isRunKind &&
    item.kind === edit.kind &&
    item.status === status &&
    status !== 'conflict' &&
    item.pageIndex === pageIndex &&
    edit.at - item.endedAt <= RUN_GAP_MS
  );
}

interface EditFacts {
  pageIndex: number | null;
  objects: (PageObject | null)[];
  /** Where the edit shows now (or would, were it on), in page units. */
  rects: Rect[];
}

function factsOf(
  edit: EditLayer,
  index: ReadonlyMap<string, Located>,
  composition: Composition,
): EditFacts {
  if (edit.kind === 'draw') {
    const found = index.get(edit.stroke.uuid);
    const shown = composition.drawnObjects.get(edit.stroke.uuid) ?? edit.stroke;
    return {
      pageIndex: found?.pageIndex ?? null,
      objects: [edit.stroke],
      rects: found ? [shown.bounds] : [],
    };
  }
  const located = edit.targets.map((target) => index.get(target.uuid));
  const pageIndex = located.find(Boolean)?.pageIndex ?? null;
  const rects = edit.targets.flatMap((target) => {
    const shown =
      composition.changed.get(target.uuid) ??
      composition.drawnObjects.get(target.uuid) ??
      index.get(target.uuid)?.object;
    return shown ? [shown.bounds] : [];
  });
  return { pageIndex, objects: located.map((found) => found?.object ?? null), rects };
}

function titleOf(edit: EditLayer, objects: readonly (PageObject | null)[]): string {
  const what = describeObjects(objects);
  switch (edit.kind) {
    case 'draw':
      return `Wrote with the ${penName(edit.stroke)}`;
    case 'erase':
      return `Erased ${what}`;
    case 'recolour':
      return `Recoloured ${what}`;
    case 'transform': {
      const isResize = Math.abs(strokeScale(edit.matrix) - 1) > SCALE_TOLERANCE;
      return `${isResize ? 'Resized' : 'Moved'} ${what}`;
    }
  }
}

function moveText(edit: EditLayer & { kind: 'transform' }): string | null {
  const dx = edit.matrix.c / PAGE_UNITS_PER_MM;
  const dy = edit.matrix.f / PAGE_UNITS_PER_MM;
  const parts = [
    Math.abs(dx) >= MOVE_TOLERANCE_MM &&
      `${Number(Math.abs(dx).toFixed(1))} mm ${dx > 0 ? 'right' : 'left'}`,
    Math.abs(dy) >= MOVE_TOLERANCE_MM &&
      `${Number(Math.abs(dy).toFixed(1))} mm ${dy > 0 ? 'down' : 'up'}`,
  ].filter(Boolean);
  return parts.length ? parts.join(' and ') : null;
}

function detailsOf(edit: EditLayer, objects: readonly (PageObject | null)[]): DetailRow[] {
  switch (edit.kind) {
    case 'draw':
      return [
        { label: 'Pen', value: KIND_NAMES[edit.stroke.kind] ?? 'Pen' },
        { label: 'Ink', value: hexOf(edit.stroke.argb), swatch: edit.stroke.argb & RGB_MASK },
        { label: 'Width', value: `${widthMm(edit.stroke)} mm` },
      ];
    case 'erase':
      return [{ label: 'Objects', value: describeObjects(objects) }];
    case 'recolour': {
      const before = objects.find((object) => object !== null);
      return [
        ...(before
          ? [{ label: 'Was', value: hexOf(before.argb), swatch: before.argb & RGB_MASK }]
          : []),
        { label: 'Now', value: hexOf(edit.rgb), swatch: edit.rgb },
        { label: 'Objects', value: describeObjects(objects) },
      ];
    }
    case 'transform': {
      const scale = strokeScale(edit.matrix);
      const move = moveText(edit);
      return [
        ...(move ? [{ label: 'Moved', value: move }] : []),
        ...(Math.abs(scale - 1) > SCALE_TOLERANCE
          ? [{ label: 'Size', value: `${Math.round(scale * PERCENT)}%` }]
          : []),
        { label: 'Objects', value: describeObjects(objects) },
      ];
    }
  }
}

const EDIT_PAST: Record<EditKind, string> = {
  draw: 'Drawn here',
  erase: 'Erased',
  transform: 'Moved or resized',
  recolour: 'Recoloured',
};

/** Your edit beside the StarNote version, line by line, and the boxes to outline for it. */
function diffOf(
  conflict: LayerConflict,
  formatTime: (ms: number) => string,
): { diff: ConflictDiff; marks: EditMark[] } {
  const { layer, uuid, reason, current } = conflict;
  if (reason === 'pageGone') {
    return {
      diff: {
        uuid,
        reason,
        heading: 'Page deleted in StarNote',
        lines: [{ label: 'Page', ours: 'Has your stroke', theirs: 'Deleted' }],
      },
      marks: [],
    };
  }
  const name = objectName(current);
  if (reason === 'deleted' || !current) {
    return {
      diff: {
        uuid,
        reason,
        heading: `The ${name} was deleted in StarNote`,
        lines: [{ label: 'Object', ours: EDIT_PAST[layer.kind], theirs: 'Deleted' }],
      },
      marks: [],
    };
  }
  const changedAt = `Changed ${formatTime(current.modifiedMs)}`;
  const versions: DiffLine = {
    label: 'When',
    ours: `Edited ${formatTime(layer.at)}`,
    theirs: changedAt,
  };
  const lines: DiffLine[] = [];
  const marks: EditMark[] = [{ rect: current.bounds, tone: 'theirs' }];
  if (layer.kind === 'erase') {
    lines.push({ label: 'Object', ours: 'Erased', theirs: 'Kept' }, versions);
    marks.push({ rect: current.bounds, tone: 'ours' });
  } else if (layer.kind === 'recolour') {
    lines.push({
      label: 'Colour',
      ours: hexOf(layer.rgb),
      theirs: hexOf(current.argb),
      oursSwatch: layer.rgb,
      theirsSwatch: current.argb & RGB_MASK,
    });
    lines.push(versions);
    marks.push({ rect: current.bounds, tone: 'ours' });
  } else if (layer.kind === 'transform') {
    const moved = moveRect(current.bounds, layer.matrix);
    lines.push({ label: 'Place', ours: placeText(moved), theirs: placeText(current.bounds) });
    if (sizeText(moved) !== sizeText(current.bounds)) {
      lines.push({ label: 'Size', ours: sizeText(moved), theirs: sizeText(current.bounds) });
    }
    lines.push(versions);
    marks.push({ rect: moved, tone: 'ours' });
  }
  return {
    diff: { uuid, reason, heading: `The ${name} was changed in StarNote`, lines },
    marks,
  };
}

function newItem(
  edit: EditLayer,
  status: EditStatus,
  facts: EditFacts,
  conflicts: readonly LayerConflict[],
  formatTime: (ms: number) => string,
): HistoryItem {
  const diffs = conflicts.map((conflict) => diffOf(conflict, formatTime));
  const editRect = unionRect(facts.rects);
  const marks =
    status === 'conflict'
      ? diffs.flatMap(({ marks: diffMarks }) => diffMarks)
      : editRect
        ? [{ rect: editRect, tone: 'edit' as const }]
        : [];
  return {
    id: edit.id,
    editIds: [edit.id],
    kind: edit.kind,
    status,
    startedAt: edit.at,
    endedAt: edit.at,
    title: titleOf(edit, facts.objects),
    pageIndex: facts.pageIndex,
    marks,
    details: [...detailsOf(edit, facts.objects), { label: 'Status', value: STATUS_TEXT[status] }],
    conflicts: diffs.map(({ diff }) => diff),
  };
}

/** Grow a run by one edit: the count in its title, its outline and its time span. */
function grownRun(item: HistoryItem, edit: EditLayer, facts: EditFacts): HistoryItem {
  const editIds = [...item.editIds, edit.id];
  const count = editIds.length;
  const editRect = unionRect([...item.marks.map((mark) => mark.rect), ...facts.rects]);
  const title =
    edit.kind === 'draw'
      ? `Wrote ${count} strokes with the ${penName(edit.stroke)}`
      : item.title.startsWith('Erased')
        ? `Erased ${count} times`
        : item.title;
  const details = item.details.filter((row) => row.label !== 'Edits');
  return {
    ...item,
    editIds,
    endedAt: edit.at,
    title,
    marks: editRect ? [{ rect: editRect, tone: 'edit' }] : [],
    details: [{ label: 'Edits', value: String(count) }, ...details],
  };
}

/**
 * The notebook's edits as history entries, oldest first. `formatTime` writes a time for the
 * conflict lines ("Changed 13 Dec, 05:12").
 */
export function editHistory(
  base: Note,
  layers: readonly Layer[],
  composition: Composition,
  formatTime: (ms: number) => string,
): HistoryItem[] {
  const { edits, states } = editStates(layers);
  const index = objectIndex(base, edits);
  const conflictsByEdit = new Map<string, LayerConflict[]>();
  for (const conflict of composition.conflicts) {
    const known = conflictsByEdit.get(conflict.layer.id) ?? [];
    conflictsByEdit.set(conflict.layer.id, [...known, conflict]);
  }
  const conflicted = new Set(conflictsByEdit.keys());
  const items: HistoryItem[] = [];
  for (const edit of edits) {
    const status = statusOf(edit, states.get(edit.id), conflicted);
    const facts = factsOf(edit, index, composition);
    const last = items.at(-1);
    if (last && joinsRun(last, edit, status, facts.pageIndex)) {
      items[items.length - 1] = grownRun(last, edit, facts);
      continue;
    }
    items.push(newItem(edit, status, facts, conflictsByEdit.get(edit.id) ?? [], formatTime));
  }
  return items;
}
