/**
 * Print layout: how each note page sits on a sheet of paper. The same layout drives the on-screen
 * preview and the PDF, so what is previewed is what prints. Lengths are millimetres unless noted.
 */
import type { Rect } from '../format/note';
import type { PrintMode } from '../edit/color';
import { PAGE_UNITS_PER_MM, type ViewSettings } from '../edit/settings';

export type PaperSize = 'a4' | 'a5' | 'a3' | 'letter' | 'legal' | 'note';
export type Orientation = 'auto' | 'portrait' | 'landscape';
/** `fit` scales the page to fill the printable area, `shrink` only scales down, `actual` prints at 100%. */
export type Scaling = 'fit' | 'shrink' | 'actual';

export interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PrintSettings {
  colorMode: PrintMode;
  paper: PaperSize;
  orientation: Orientation;
  margins: Margins;
  scaling: Scaling;
  /** Cut each page down to its content before placing it. */
  trim: boolean;
  /** Keep the page colour (colour and greyscale modes; the other modes print on white). */
  pageColor: boolean;
  template: boolean;
  /** Multiplies the ink width set in the editor. */
  inkScale: number;
  pageNumbers: boolean;
}

export function defaultPrintSettings(): PrintSettings {
  return {
    colorMode: 'print',
    paper: 'a4',
    orientation: 'auto',
    margins: { top: 10, right: 10, bottom: 10, left: 10 },
    scaling: 'shrink',
    trim: false,
    pageColor: true,
    template: true,
    inkScale: 1,
    pageNumbers: false,
  };
}

/** Width x height in portrait. */
export const PAPER_SIZES: Record<Exclude<PaperSize, 'note'>, [number, number]> = {
  a3: [297, 420],
  a4: [210, 297],
  a5: [148, 210],
  letter: [215.9, 279.4],
  legal: [215.9, 355.6],
};

/** Smallest printable width or height left between the margins. */
export const MIN_PRINTABLE = 20;
/** Space kept around trimmed content so no stroke touches the cut (page units, 2 mm). */
const TRIM_PADDING = 2 * PAGE_UNITS_PER_MM;

/** Merge a stored, possibly older, copy over the defaults. */
export function normalisePrintSettings(value: unknown): PrintSettings {
  const defaults = defaultPrintSettings();
  if (typeof value !== 'object' || value === null) return defaults;
  const partial = value as Partial<PrintSettings>;
  return { ...defaults, ...partial, margins: { ...defaults.margins, ...partial.margins } };
}

/** The editor's settings with the print choices applied. */
export function printViewSettings(view: ViewSettings, print: PrintSettings): ViewSettings {
  return {
    ...view,
    color: { ...view.color, printMode: print.colorMode },
    widthScale: view.widthScale * print.inkScale,
    show: {
      ...view.show,
      pageColor: view.show.pageColor && print.pageColor,
      template: view.show.template && print.template,
      coverPictures: view.show.coverPictures && print.template,
    },
    crop: { enabled: print.trim, margin: TRIM_PADDING },
  };
}

export interface SheetLayout {
  /** Paper size. */
  width: number;
  height: number;
  /** Where the page's top-left corner is drawn, from the paper's top-left. */
  x: number;
  y: number;
  /** Millimetres of paper per page unit. */
  scale: number;
  /** The page as placed, possibly overflowing the paper at actual size. */
  placed: Rect;
  /** Whether the page is cut off by the paper edge (only possible at actual size). */
  overflows: boolean;
}

function paperFor(
  content: { width: number; height: number },
  print: PrintSettings,
): [number, number] {
  const { margins } = print;
  if (print.paper === 'note') {
    return [
      content.width + margins.left + margins.right,
      content.height + margins.top + margins.bottom,
    ];
  }
  const [short, long] = PAPER_SIZES[print.paper];
  const isLandscape =
    print.orientation === 'landscape' ||
    (print.orientation === 'auto' && content.width > content.height);
  return isLandscape ? [long, short] : [short, long];
}

/** Place a page viewport (page units) on paper. */
export function sheetLayout(viewport: Rect, print: PrintSettings): SheetLayout {
  const content = {
    width: (viewport.right - viewport.left) / PAGE_UNITS_PER_MM,
    height: (viewport.bottom - viewport.top) / PAGE_UNITS_PER_MM,
  };
  const [width, height] = paperFor(content, print);
  const { margins } = print;
  const printableWidth = Math.max(MIN_PRINTABLE, width - margins.left - margins.right);
  const printableHeight = Math.max(MIN_PRINTABLE, height - margins.top - margins.bottom);
  const fitFactor = Math.min(printableWidth / content.width, printableHeight / content.height);
  const factor =
    print.paper === 'note' || print.scaling === 'actual'
      ? 1
      : print.scaling === 'shrink'
        ? Math.min(1, fitFactor)
        : fitFactor;
  const placedWidth = content.width * factor;
  const placedHeight = content.height * factor;
  // Centred across; trimmed content starts at the top margin like a document, whole pages are
  // centred down the sheet too.
  const x = margins.left + (printableWidth - placedWidth) / 2;
  const y = print.trim ? margins.top : margins.top + (printableHeight - placedHeight) / 2;
  const placed = { left: x, top: y, right: x + placedWidth, bottom: y + placedHeight };
  const overflows =
    placed.left < 0 || placed.top < 0 || placed.right > width || placed.bottom > height;
  return { width, height, x, y, scale: factor / PAGE_UNITS_PER_MM, placed, overflows };
}

/** Page number type size (9 pt). */
export const PAGE_LABEL_SIZE_MM = (9 * 25.4) / 72;

/** "3 / 12": the page number printed at the foot of a sheet. */
export function pageLabel(index: number, count: number): string {
  return `${index + 1} / ${count}`;
}

/** Baseline of the page number, from the top of the sheet: centred in the bottom margin. */
export function pageLabelBaseline(layout: SheetLayout, print: PrintSettings): number {
  const bottomMargin = Math.max(print.margins.bottom, PAGE_LABEL_SIZE_MM * 2);
  return layout.height - bottomMargin / 2 + PAGE_LABEL_SIZE_MM / 3;
}
