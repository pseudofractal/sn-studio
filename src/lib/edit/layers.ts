/**
 * Edits as layers over a read-only notebook.
 *
 * The notebook as StarNote left it (the Drive copy, or the opened `.note`) is the base and is never
 * changed. Every edit made here is a layer stacked on it in the order it was made: a stroke drawn,
 * objects erased, moved or resized, or recoloured. Undo and redo are layers too, as are the answers
 * to conflicts, so the journal that keeps them is only ever appended to. `composeLayers` stacks the
 * layers on the base to give the notebook shown, printed and exported "with my edits".
 *
 * An edit to an object StarNote made records the version of it the edit was made on: the object's
 * `modifiedMs`, which StarNote bumps on every change and never moves back (see
 * `format/syncFolder.ts`). When the base has a newer version, StarNote changed the object after the
 * edit. If StarNote made the same change (erased it too, or gave it the same colour), the edit is
 * dropped without a word. Otherwise the Drive version is shown and the edit becomes a conflict,
 * which the user settles by applying the edit again on the new version (`rebase`) or dropping it.
 */
import {
  applyAffine,
  composeAffine,
  moveRect,
  strokeScale,
  type Affine,
  type Note,
  type Page,
  type PageObject,
} from '../format/note';
import {
  readStroke,
  replayEntries,
  storedStroke,
  type JournalEntry,
  type StoredStroke,
} from '../journalEntries';

/** An object an edit acts on, with the version of it the edit was made on. */
export interface TargetVersion {
  uuid: string;
  /** The object's `modifiedMs` then; null for edits from before versions were kept (journal v1). */
  modifiedMs: number | null;
}

interface LayerStamp {
  /** A version-7 UUID, so layers sort by time. */
  id: string;
  /** When the layer was made (Unix ms). */
  at: number;
}

export type DrawLayer = LayerStamp & { kind: 'draw'; page: string; stroke: PageObject };
export type EraseLayer = LayerStamp & { kind: 'erase'; targets: TargetVersion[] };
/** Move or resize: `matrix` is a page-space affine applied after each object's own transform. */
export type TransformLayer = LayerStamp & {
  kind: 'transform';
  targets: TargetVersion[];
  matrix: Affine;
};
/** A new main colour, `0xRRGGBB`; each object keeps its own alpha (highlighters are see-through). */
export type RecolourLayer = LayerStamp & {
  kind: 'recolour';
  targets: TargetVersion[];
  rgb: number;
};

/** An edit: what the undo history steps through. */
export type EditLayer = DrawLayer | EraseLayer | TransformLayer | RecolourLayer;

/** A layer that acts on an earlier edit, named by its id. */
export type ControlLayer =
  | (LayerStamp & { kind: 'undo' | 'redo'; op: string })
  /** Discard the edit for `uuids`, or entirely when null. */
  | (LayerStamp & { kind: 'drop'; op: string; uuids: string[] | null })
  /** Apply the edit to these newer versions of its objects. */
  | (LayerStamp & { kind: 'rebase'; op: string; targets: TargetVersion[] });

export type Layer = EditLayer | ControlLayer;

export type ConflictReason =
  /** StarNote changed the object after the edit was made, differently. */
  | 'changed'
  /** StarNote deleted the object the edit moved, resized or recoloured. */
  | 'deleted'
  /** StarNote deleted the page the stroke was drawn on. */
  | 'pageGone';

/** An edit, or one of its objects, that does not fit the base as it is now; it is not shown. */
export interface LayerConflict {
  layer: EditLayer;
  /** The object; null for a stroke whose page is gone. */
  uuid: string | null;
  reason: ConflictReason;
  /** The object in the base now, when it is still there. */
  current: PageObject | null;
}

export interface Composition {
  /** The base with every edit that fits stacked on it. Erased objects are still in it. */
  note: Note;
  /** Objects erased here. */
  removed: ReadonlySet<string>;
  /** Strokes drawn here that are shown. */
  drawn: ReadonlySet<string>;
  /** Strokes drawn here, as they are shown (moved or recoloured since, perhaps). */
  drawnObjects: ReadonlyMap<string, PageObject>;
  /** Objects of the base shown moved, resized or recoloured, as they are shown. */
  changed: ReadonlyMap<string, PageObject>;
  conflicts: LayerConflict[];
  /** Edits undo can take back, the last one last. */
  undoable: EditLayer[];
  /** Edits redo can bring back, the next one last. */
  redoable: EditLayer[];
}

function isEdit(layer: Layer): layer is EditLayer {
  return (
    layer.kind === 'draw' ||
    layer.kind === 'erase' ||
    layer.kind === 'transform' ||
    layer.kind === 'recolour'
  );
}

/** The object moved by `matrix`; see `TransformLayer`. */
export function transformed(object: PageObject, matrix: Affine): PageObject {
  return {
    ...object,
    transform: composeAffine(matrix, object.transform),
    bounds: moveRect(object.bounds, matrix),
  };
}

/**
 * A stroke drawn here moved by `matrix`. Its points are in page units with the identity transform,
 * as the stroke writer needs them, so the move goes into the points and the scale into the width.
 */
export function bakedTransform(stroke: PageObject, matrix: Affine): PageObject {
  const points = (stroke.points ?? []).map((point) => {
    const [x, y] = applyAffine(matrix, point.x, point.y);
    return { ...point, x, y };
  });
  return {
    ...stroke,
    points,
    width: stroke.width * strokeScale(matrix),
    bounds: moveRect(stroke.bounds, matrix),
  };
}

const RGB_MASK = 0xffffff;
const ALPHA_MASK = 0xff000000;

function withRgb(argb: number, rgb: number): number {
  return ((argb & ALPHA_MASK) | rgb) >>> 0;
}

interface Located {
  pageIndex: number;
  object: PageObject;
}

const baseIndexes = new WeakMap<Note, Map<string, Located>>();

/** Every object of the base by UUID, erased ones too; kept per base, which never changes. */
function baseIndex(base: Note): Map<string, Located> {
  let index = baseIndexes.get(base);
  if (index) return index;
  index = new Map();
  base.pages.forEach((page, pageIndex) => {
    for (const object of page.objects) index!.set(object.uuid, { pageIndex, object });
  });
  baseIndexes.set(base, index);
  return index;
}

/** How the edits stand after every layer is read: on or undone, dropped, rebased. */
interface EditStates {
  edits: EditLayer[];
  isActive: Map<string, boolean>;
  /** Objects dropped from each edit; 'all' when the whole edit is. */
  dropped: Map<string, Set<string> | 'all'>;
  rebased: Map<string, Map<string, number | null>>;
  undoable: EditLayer[];
  redoable: EditLayer[];
}

function readStates(layers: readonly Layer[]): EditStates {
  const edits: EditLayer[] = [];
  const byId = new Map<string, EditLayer>();
  const isActive = new Map<string, boolean>();
  const dropped = new Map<string, Set<string> | 'all'>();
  const rebased = new Map<string, Map<string, number | null>>();
  let undoable: EditLayer[] = [];
  let redoable: EditLayer[] = [];
  for (const layer of layers) {
    if (isEdit(layer)) {
      if (byId.has(layer.id)) continue;
      edits.push(layer);
      byId.set(layer.id, layer);
      isActive.set(layer.id, true);
      undoable.push(layer);
      redoable = [];
      continue;
    }
    const edit = byId.get(layer.op);
    // A layer naming an edit this journal does not hold changes nothing.
    if (!edit) continue;
    switch (layer.kind) {
      case 'undo':
        if (!isActive.get(edit.id)) break;
        isActive.set(edit.id, false);
        undoable = undoable.filter((other) => other !== edit);
        redoable.push(edit);
        break;
      case 'redo':
        if (isActive.get(edit.id)) break;
        isActive.set(edit.id, true);
        redoable = redoable.filter((other) => other !== edit);
        undoable.push(edit);
        break;
      case 'drop': {
        if (layer.uuids === null) {
          dropped.set(edit.id, 'all');
          break;
        }
        const known = dropped.get(edit.id);
        if (known === 'all') break;
        dropped.set(edit.id, new Set([...(known ?? []), ...layer.uuids]));
        break;
      }
      case 'rebase': {
        const versions = rebased.get(edit.id) ?? new Map<string, number | null>();
        for (const { uuid, modifiedMs } of layer.targets) versions.set(uuid, modifiedMs);
        rebased.set(edit.id, versions);
        break;
      }
    }
  }
  // A dropped edit leaves the history: there is nothing left of it to undo or redo.
  const isWhole = (edit: EditLayer) => dropped.get(edit.id) !== 'all';
  return {
    edits,
    isActive,
    dropped,
    rebased,
    undoable: undoable.filter(isWhole),
    redoable: redoable.filter(isWhole),
  };
}

/** How one edit stands: on or undone, and which of its objects were dropped. */
export interface EditState {
  isActive: boolean;
  /** Objects dropped from the edit; 'all' when the whole edit is; null when none. */
  dropped: ReadonlySet<string> | 'all' | null;
}

/** Every edit in the order it was made, with how it stands after all the layers. */
export function editStates(layers: readonly Layer[]): {
  edits: EditLayer[];
  states: Map<string, EditState>;
} {
  const read = readStates(layers);
  const states = new Map(
    read.edits.map((edit) => [
      edit.id,
      { isActive: read.isActive.get(edit.id) ?? false, dropped: read.dropped.get(edit.id) ?? null },
    ]),
  );
  return { edits: read.edits, states };
}

function isDropped(states: EditStates, edit: EditLayer, uuid: string): boolean {
  const dropped = states.dropped.get(edit.id);
  return dropped === 'all' || (dropped?.has(uuid) ?? false);
}

/** Apply one edit to an object that is shown; strokes drawn here keep the identity transform. */
function editObject(
  object: PageObject,
  edit: TransformLayer | RecolourLayer,
  isDrawnHere: boolean,
): PageObject {
  if (edit.kind === 'recolour') return { ...object, argb: withRgb(object.argb, edit.rgb) };
  return isDrawnHere ? bakedTransform(object, edit.matrix) : transformed(object, edit.matrix);
}

/** Stack `layers` on `base`; see the module comment. `base` is not changed. */
export function composeLayers(base: Note, layers: readonly Layer[]): Composition {
  const states = readStates(layers);
  const index = baseIndex(base);
  const pageIndexById = new Map(base.pages.map((page, pageIndex) => [page.uuid, pageIndex]));
  const drawnUuids = new Set(
    states.edits.flatMap((edit) => (edit.kind === 'draw' ? [edit.stroke.uuid] : [])),
  );
  const removed = new Set<string>();
  const changed = new Map<string, PageObject>();
  const drawn = new Map<string, Located>();
  const conflicts: LayerConflict[] = [];

  for (const edit of states.edits) {
    if (!states.isActive.get(edit.id) || states.dropped.get(edit.id) === 'all') continue;
    if (edit.kind === 'draw') {
      const pageIndex = pageIndexById.get(edit.page);
      if (pageIndex === undefined) {
        conflicts.push({ layer: edit, uuid: null, reason: 'pageGone', current: null });
        continue;
      }
      drawn.set(edit.stroke.uuid, { pageIndex, object: edit.stroke });
      continue;
    }
    for (const target of edit.targets) {
      const { uuid } = target;
      if (isDropped(states, edit, uuid)) continue;
      if (drawnUuids.has(uuid)) {
        // A stroke drawn here has no other version; its edits apply while it is shown.
        const stroke = drawn.get(uuid);
        if (!stroke) continue;
        if (edit.kind === 'erase') removed.add(uuid);
        else drawn.set(uuid, { ...stroke, object: editObject(stroke.object, edit, true) });
        continue;
      }
      const found = index.get(uuid);
      const current = found?.object ?? null;
      if (!current || current.deleted) {
        if (edit.kind !== 'erase')
          conflicts.push({ layer: edit, uuid, reason: 'deleted', current });
        continue;
      }
      const version = states.rebased.get(edit.id)?.get(uuid) ?? target.modifiedMs;
      const isNewerInBase = version !== null && current.modifiedMs > version;
      if (isNewerInBase) {
        const isSameColour = edit.kind === 'recolour' && (current.argb & RGB_MASK) === edit.rgb;
        if (!isSameColour) conflicts.push({ layer: edit, uuid, reason: 'changed', current });
        continue;
      }
      if (edit.kind === 'erase') {
        removed.add(uuid);
        continue;
      }
      changed.set(uuid, editObject(changed.get(uuid) ?? current, edit, false));
    }
  }

  return {
    note: stackedNote(base, index, changed, drawn),
    removed,
    drawn: new Set(drawn.keys()),
    drawnObjects: new Map([...drawn].map(([uuid, { object }]) => [uuid, object])),
    changed,
    conflicts,
    undoable: states.undoable,
    redoable: states.redoable,
  };
}

/** The base with changed objects swapped in and drawn strokes added; other pages are kept as is. */
function stackedNote(
  base: Note,
  index: Map<string, Located>,
  changed: ReadonlyMap<string, PageObject>,
  drawn: ReadonlyMap<string, Located>,
): Note {
  if (!changed.size && !drawn.size) return base;
  const changedPages = new Set([...changed.keys()].map((uuid) => index.get(uuid)!.pageIndex));
  const drawnByPage = Map.groupBy(drawn.values(), ({ pageIndex }) => pageIndex);
  const pages = base.pages.map((page, pageIndex): Page => {
    const added = drawnByPage.get(pageIndex) ?? [];
    if (!changedPages.has(pageIndex) && !added.length) return page;
    const objects = page.objects.map((object) => changed.get(object.uuid) ?? object);
    return { ...page, objects: [...objects, ...added.map(({ object }) => object)] };
  });
  return { ...base, pages };
}

// Journal -------------------------------------------------------------------

export const LAYER_JOURNAL_VERSION = 2;

/** A layer as the journal stores it: strokes with their points as one flat list. */
export type StoredLayer =
  (Omit<DrawLayer, 'stroke'> & { stroke: StoredStroke }) | Exclude<Layer, DrawLayer>;

/** A journal entry since version 2: the layers made since the entry before it. */
export interface LayerEntry {
  v: typeof LAYER_JOURNAL_VERSION;
  at: number;
  layers: StoredLayer[];
}

export function storedLayer(layer: Layer): StoredLayer {
  return layer.kind === 'draw' ? { ...layer, stroke: storedStroke(layer.stroke) } : layer;
}

function readLayer(stored: StoredLayer): Layer {
  return stored.kind === 'draw' ? { ...stored, stroke: readStroke(stored.stroke) } : stored;
}

/**
 * The layers a notebook's journal entries hold, oldest first. Version 1 entries kept only what the
 * edits added up to, without versions or history; they become one erase per object and one draw
 * per stroke, with ids made from the object's UUID so later entries can name them.
 */
export function layersFromEntries(entries: readonly (JournalEntry | LayerEntry)[]): Layer[] {
  const oldEntries = entries.filter((entry): entry is JournalEntry => entry.v === 1);
  const newEntries = entries.filter(
    (entry): entry is LayerEntry => entry.v === LAYER_JOURNAL_VERSION,
  );
  const migrated: Layer[] = [];
  if (oldEntries.length) {
    const at = oldEntries.at(-1)!.at;
    const { removed, strokes } = replayEntries(oldEntries);
    for (const uuid of removed) {
      migrated.push({
        kind: 'erase',
        id: `v1-erase-${uuid}`,
        at,
        targets: [{ uuid, modifiedMs: null }],
      });
    }
    for (const { pageUuid, stroke } of strokes) {
      migrated.push({ kind: 'draw', id: `v1-draw-${stroke.uuid}`, at, page: pageUuid, stroke });
    }
  }
  return [...migrated, ...newEntries.flatMap((entry) => entry.layers.map(readLayer))];
}
