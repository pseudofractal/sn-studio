/**
 * Turn the editor's state into edits for the `.note` writer: strokes removed here become deleted
 * objects, and colour replacements are written into the objects and page templates.
 *
 * Only what the note format can hold is written. Print modes, the template choice, hidden page
 * colours or templates, stroke width, cropping and page order are ways of viewing or printing and
 * stay out of the file. Tags and excerpts keep their colours, and so do words coloured inside a
 * text box: tags and excerpts also live in the app's own lists, which a note file does not hold,
 * and run colours sit in the text box's HTML, which is not rewritten.
 *
 * Strokes written here are added as new objects in the colour the editor shows them, unless they
 * were erased again (or, with `deleteHidden`, are hidden by the filters). Objects moved, resized or
 * recoloured here (see `layers.ts`) get their new transform, bounds and colour written.
 */
import { ObjectKind, type Note, type Page, type PageObject } from '../format/note';
import {
  canWriteGridColor,
  canWritePageColor,
  type AddedStroke,
  type NoteEditPlan,
  type ObjectEdit,
  type PageEdit,
} from '../format/noteWriter';
import {
  hasTemplatePicture,
  isPenStroke,
  passesFilters,
  storedGridColor,
  storedPageColor,
} from '../render/scene';
import { parseRichText } from '../format/richText';
import { argbToRgba, resolveColor, type ColorRole, type ColorSettings } from './color';
import type { ViewSettings } from './settings';

export interface NoteWriteOptions {
  /** Also delete objects the filters hide (pen kinds, pen groups, shapes, pictures). */
  deleteHidden: boolean;
}

export interface NoteEditSummary {
  /** Strokes written here, added to the note. */
  added: number;
  deleted: number;
  /** Objects moved or resized here. */
  moved: number;
  recoloured: number;
  pagesRecoloured: number;
  /** Pages whose new page or dot colour could not be written (no template to hold it). */
  pagesNotRecoloured: number;
  /** Tags, excerpts and text boxes with coloured words that keep some of their old colours. */
  objectsNotRecoloured: number;
}

const WHITE_ARGB = 0xffffffff;
const ALPHA_MASK = 0xff000000;
const NO_REMOVALS: ReadonlySet<string> = new Set();
const NO_EDITED_OBJECTS: ReadonlyMap<string, PageObject> = new Map();

function isSameAffine(first: PageObject['transform'], second: PageObject['transform']): boolean {
  return (['a', 'b', 'c', 'd', 'e', 'f'] as const).every((key) => first[key] === second[key]);
}

/** The colour the editor shows for `argb`, keeping the stored alpha byte exactly. */
function remapped(
  argb: number,
  role: ColorRole,
  colors: ColorSettings,
  overPicture: boolean,
): number {
  const { r, g, b } = resolveColor(argbToRgba(argb), role, colors, null, overPicture);
  const rgb = (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
  return ((argb & ALPHA_MASK) | rgb) >>> 0;
}

function shapeFillColours(object: PageObject): number[] {
  const fills = object.featureCollection?.features ?? [];
  return fills.flatMap((feature) => {
    const fill = feature.properties?.fillAttr;
    return fill?.enableColor ? [fill.color >>> 0] : [];
  });
}

/** Colours the writer leaves as they are; see the module comment. */
function keptColours(object: PageObject): { role: ColorRole; argb: number }[] {
  const tags = (object.tags ?? []).map((tag) => ({ role: 'fill' as const, argb: tag.argb }));
  const excerpt = object.excerpt ? [{ role: 'ink' as const, argb: object.excerpt.argb }] : [];
  const runs = object.text?.html
    ? parseRichText(object.text.html)
        .flatMap((paragraph) => paragraph.runs)
        .flatMap((run) => (run.argb === null ? [] : [{ role: 'ink' as const, argb: run.argb }]))
    : [];
  return [...tags, ...excerpt, ...runs];
}

/** The colour of field 4 and the role it is drawn in, for objects whose field 4 is written. */
function mainColourRole(object: PageObject): ColorRole | null {
  if (isPenStroke(object)) return 'ink';
  switch (object.kind) {
    case ObjectKind.Shape:
    case ObjectKind.Text:
    case ObjectKind.Table:
      return 'ink';
    case ObjectKind.Tape:
      return 'fill';
    default:
      return null;
  }
}

/** The colour edit for `object`, and whether a colour it should change cannot be written. */
function colourEdit(
  object: PageObject,
  colors: ColorSettings,
  overPicture: boolean,
  fileArgb: number,
): { edit: ObjectEdit | null; unwritable: boolean } {
  // An overflow piece is a view of an object on the neighbouring page, which is edited there.
  if (object.overflow) return { edit: null, unwritable: false };
  const edit: { ink?: ObjectEdit['ink']; fills?: Map<number, number> } = {};
  const role = mainColourRole(object);
  if (role) {
    const ink = remapped(object.argb, role, colors, overPicture);
    if (ink !== fileArgb) edit.ink = { from: fileArgb, to: ink };
  }
  const tableFills = (object.table?.cells ?? []).flatMap((cell) =>
    cell.fillArgb === null ? [] : [cell.fillArgb],
  );
  const fills = object.kind === ObjectKind.Shape ? shapeFillColours(object) : tableFills;
  for (const fill of fills) {
    const newFill = remapped(fill, 'fill', colors, overPicture);
    if (newFill !== fill) (edit.fills ??= new Map()).set(fill, newFill);
  }
  const unwritable = keptColours(object).some(
    ({ role, argb }) => remapped(argb, role, colors, overPicture) !== argb,
  );
  return { edit: edit.ink || edit.fills ? edit : null, unwritable };
}

/** The page and dot colours to write, and whether a wanted change could not be written. */
function pageEdit(page: Page, colors: ColorSettings): { edit: PageEdit; unwritable: boolean } {
  const edit: PageEdit = {};
  let unwritable = false;
  const template = page.template;
  // A picture template covers the page colour, and the picture itself is never recoloured.
  if (template && hasTemplatePicture(page)) return { edit, unwritable };

  const pageArgb = storedPageColor(page) ?? WHITE_ARGB;
  const newPage = remapped(pageArgb, 'page', colors, false);
  if (newPage !== pageArgb) {
    if (template && canWritePageColor(template)) edit.pageArgb = newPage;
    else unwritable = true;
  }
  if (template?.properties.layoutType === 'LayoutDotted') {
    const gridArgb = storedGridColor(page);
    const newGrid = remapped(gridArgb, 'grid', colors, false);
    if (newGrid !== gridArgb) {
      if (canWriteGridColor(template)) edit.gridArgb = newGrid;
      else unwritable = true;
    }
  }
  return { edit, unwritable };
}

/**
 * The edits that make `note` match the editor: `removed` objects are deleted, and every colour is
 * written as the editor shows it in colour mode. `note` is the notebook as shown; `inFile` holds the
 * objects moved, resized or recoloured here as the file has them.
 */
export function planNoteEdits(
  note: Note,
  settings: ViewSettings,
  removed: ReadonlySet<string>,
  options: NoteWriteOptions,
  drawn: ReadonlySet<string> = NO_REMOVALS,
  inFile: ReadonlyMap<string, PageObject> = NO_EDITED_OBJECTS,
): { plan: NoteEditPlan; summary: NoteEditSummary } {
  const colors: ColorSettings = { ...settings.color, printMode: 'colour' };
  const objects = new Map<string, ObjectEdit>();
  const pages = new Map<string, PageEdit>();
  const added: AddedStroke[] = [];
  const summary: NoteEditSummary = {
    added: 0,
    deleted: 0,
    moved: 0,
    recoloured: 0,
    pagesRecoloured: 0,
    pagesNotRecoloured: 0,
    objectsNotRecoloured: 0,
  };
  for (const page of note.pages) {
    const overPicture = hasTemplatePicture(page);
    for (const object of page.objects) {
      if (object.deleted) continue;
      const hiddenByFilters = options.deleteHidden && !passesFilters(object, settings, NO_REMOVALS);
      const isGone = removed.has(object.uuid) || hiddenByFilters;
      if (drawn.has(object.uuid)) {
        if (isGone) continue;
        const argb = remapped(object.argb, 'ink', colors, overPicture);
        added.push({ pageId: page.uuid, object: { ...object, argb } });
        summary.added++;
        continue;
      }
      if (isGone) {
        objects.set(object.uuid, { delete: true });
        summary.deleted++;
        continue;
      }
      const fileObject = inFile.get(object.uuid) ?? object;
      const { edit: colour, unwritable } = colourEdit(object, colors, overPicture, fileObject.argb);
      const isMoved = !isSameAffine(object.transform, fileObject.transform);
      const place = isMoved ? { transform: object.transform, bounds: object.bounds } : undefined;
      if (colour || place) objects.set(object.uuid, { ...colour, ...(place && { place }) });
      if (colour) summary.recoloured++;
      if (place) summary.moved++;
      if (unwritable) summary.objectsNotRecoloured++;
    }
    const { edit, unwritable } = pageEdit(page, colors);
    if (edit.pageArgb !== undefined || edit.gridArgb !== undefined) {
      pages.set(page.uuid, edit);
      summary.pagesRecoloured++;
    }
    if (unwritable) summary.pagesNotRecoloured++;
  }
  return { plan: { objects, pages, added }, summary };
}
