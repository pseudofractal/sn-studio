/**
 * Export of the included pages as PDF, PNG, SVG or decoded JSON, and of whole notebooks as `.note`
 * files with the edits written in. Several files are packed into one zip. Everything runs in the
 * browser; nothing is uploaded.
 */
import { zipSync } from 'fflate';
import type { FileKind } from './saveFile';
import { applyAffine, pageWidth, type Note, type PageObject } from './format/note';
import { CONTAINER_MARKERS } from './format/syncNoteWriter';
import { argbHex } from './edit/color';
import { PAGE_UNITS_PER_MM, type ViewSettings } from './edit/settings';
import type { GeometryService } from './geometry/service';
import { pdfPictureKey, sceneToPng } from './render/canvas';
import { pdfPagePng, pdfPagesOf } from './render/pdfPages';
import { preparePdfPages, prepareScene, picturesFor } from './render/pipeline';
import { KIND_NAMES, savesAsNote, type OpenNote, type PageScene } from './render/scene';
import { APP_NAME, APP_SLUG } from './brand';
import {
  pageLabel,
  pageLabelBaseline,
  printViewSettings,
  sheetLayout,
  type PrintSettings,
} from './print/layout';
import { sceneToSvg } from './render/svg';
import { planNoteEdits, type NoteEditSummary, type NoteWriteOptions } from './edit/noteEdits';
import { verifyEditedNote, writeEditedNote } from './format/noteWriter';
import { describeChanges, KNOWN_APP_VERSION } from './format/formatVersion';

export type ExportFormat = 'pdf' | 'png' | 'svg' | 'json';

export interface ExportOptions {
  format: ExportFormat;
  /** PNG resolution. */
  dpi: number;
  /** SVG: one Inkscape layer per pen. */
  svgLayers: boolean;
  baseName: string;
}

export interface ExportPage {
  open: OpenNote;
  pageIndex: number;
  removed: ReadonlySet<string>;
}

export interface ExportResult {
  blob: Blob;
  fileName: string;
  /** Objects that could not be drawn, with the reason. */
  problems: string[];
}

const MM_PER_INCH = 25.4;
/** Resolution of the PDF pages in SVG export, which shows them as PNG images. */
const SVG_PDF_PAGE_DPI = 300;

export function safeFileName(text: string): string {
  const cleaned = text.replace(/[\\/:*?"<>|]+/g, ' ').trim();
  return cleaned || `${APP_SLUG}-export`;
}

function decodedJson(notes: OpenNote[]): string {
  return JSON.stringify(
    {
      format: `${APP_NAME} decoded note`,
      units: 'page units (0.1 mm), x right, y down; points are in page space',
      notes: notes.map(({ fileName, note }) => noteJson(fileName, note)),
    },
    null,
    1,
  );
}

function objectJson(object: PageObject) {
  return {
    uuid: object.uuid,
    kind: object.kind,
    kindName: KIND_NAMES[object.kind] ?? null,
    deleted: object.deleted,
    createdMs: object.createdMs,
    modifiedMs: object.modifiedMs,
    argb: argbHex(object.argb),
    widthPageUnits: pageWidth(object),
    lineStyle: object.lineStyle,
    roundCorner: object.roundCorner,
    bounds: object.bounds,
    transform: object.transform,
    brush: object.brush,
    featureCollection: object.featureCollection,
    resource: object.resource,
    shapeFillArgb: object.shapeFillArgb === null ? null : argbHex(object.shapeFillArgb),
    text: object.text,
    table: object.table && {
      ...object.table,
      strokeArgb: argbHex(object.table.strokeArgb),
      cells: object.table.cells.map((cell) => ({
        ...cell,
        fillArgb: cell.fillArgb === null ? null : argbHex(cell.fillArgb),
      })),
    },
    tags: object.tags?.map((tag) => ({ ...tag, argb: argbHex(tag.argb) })) ?? null,
    tape: object.tape,
    excerpt: object.excerpt && { ...object.excerpt, argb: argbHex(object.excerpt.argb) },
    transcript: object.transcript,
    overflow: object.overflow,
    points: object.points?.map((point) => {
      const [x, y] = applyAffine(object.transform, point.x, point.y);
      return {
        x,
        y,
        pressure: point.pressure,
        tiltX: point.tiltX,
        tiltY: point.tiltY,
        timeMs: point.timeMs,
      };
    }),
  };
}

function noteJson(fileName: string, note: Note) {
  return {
    fileName,
    uuid: note.uuid,
    title: note.title,
    createdMs: note.createdMs,
    modifiedMs: note.modifiedMs,
    pages: note.pages.map((page) => ({
      uuid: page.uuid,
      number: page.number,
      width: page.width,
      height: page.height,
      colorTheme: page.colorTheme,
      template: page.template,
      pdf: page.pdf,
      objects: page.objects.map(objectJson),
    })),
    notebookObjects: note.notebookObjects.map(objectJson),
    format: note.format.markers.map(({ id, values, unknownValues }) => ({
      id,
      values,
      unknownValues,
    })),
  };
}

/** The scene's PDF pages as PNG images, for SVG export. */
async function renderPdfPagePngs(open: OpenNote, scene: PageScene) {
  const pngs = new Map<string, Uint8Array>();
  const pictures = picturesFor(open.key);
  for (const op of pdfPagesOf(scene)) {
    const unitsWide = op.rect.right - op.rect.left;
    const width = Math.ceil((unitsWide * SVG_PDF_PAGE_DPI) / MM_PER_INCH / PAGE_UNITS_PER_MM);
    const png = await pdfPagePng(open.key, open.note, pictures, op, width);
    pngs.set(pdfPictureKey(op.path, op.pageIndex), png);
  }
  return pngs;
}

function fontProblems(fileName: string, pageNumber: number, scene: PageScene): string[] {
  return scene.missingFonts.map(
    (font) =>
      `${fileName} p${pageNumber}: text in the font ${font} is drawn in the default font (add its .ttf in Info)`,
  );
}

export async function exportPages(
  service: GeometryService,
  pages: ExportPage[],
  settings: ViewSettings,
  options: ExportOptions,
  onProgress: (fraction: number, stage: string) => void,
): Promise<ExportResult> {
  const baseName = safeFileName(options.baseName);
  if (options.format === 'json') {
    const notes = [...new Map(pages.map((page) => [page.open.key, page.open])).values()];
    const blob = new Blob([decodedJson(notes)], { type: 'application/json' });
    return { blob, fileName: `${baseName}.json`, problems: [] };
  }

  // PDF and SVG use merged outlines (small files); PNG can rasterise the raw pieces.
  const quality = options.format === 'png' ? 'pieces' : 'union';
  const problems: string[] = [];
  const scenes = [];
  for (const [index, page] of pages.entries()) {
    const target = page.open.note.pages[page.pageIndex];
    const result = await prepareScene(service, page.open, target, settings, page.removed, quality, {
      pictures: options.format === 'png',
      onProgress: (fraction) =>
        onProgress(
          (index + fraction) / pages.length,
          `Preparing page ${index + 1} of ${pages.length}`,
        ),
    });
    for (const failure of result.failures) {
      problems.push(
        `${page.open.fileName} p${target.number}: object ${failure.uuid}: ${failure.message}`,
      );
    }
    for (const path of result.missingPictures) {
      problems.push(`${page.open.fileName} p${target.number}: picture ${path} is missing`);
    }
    problems.push(...fontProblems(page.open.fileName, target.number, result.scene));
    scenes.push({ scene: result.scene, page });
  }

  if (options.format === 'pdf') {
    onProgress(1, 'Writing PDF');
    // pdf-lib is large and only needed here, so it is loaded on first use.
    const { scenesToPdf } = await import('./render/pdf');
    const pdf = await scenesToPdf(
      scenes.map(({ scene, page }) => ({ scene, note: page.open.note, noteKey: page.open.key })),
      baseName,
      { onProblem: (problem) => problems.push(problem) },
    );
    return {
      blob: new Blob([pdf as BlobPart], { type: 'application/pdf' }),
      fileName: `${baseName}.pdf`,
      problems,
    };
  }

  const files: Record<string, Uint8Array> = {};
  const encoder = new TextEncoder();
  for (const [index, { scene, page }] of scenes.entries()) {
    onProgress(index / scenes.length, `Writing page ${index + 1} of ${scenes.length}`);
    const name = `${baseName}-${String(index + 1).padStart(2, '0')}`;
    if (options.format === 'png') {
      const scale = options.dpi / MM_PER_INCH / PAGE_UNITS_PER_MM;
      const pdfProblems = await preparePdfPages(page.open, scene, scale, {
        priority: 'view',
        exact: true,
      });
      problems.push(...pdfProblems.map((problem) => `${page.open.fileName}: ${problem}`));
      const png = await sceneToPng(scene, scale, picturesFor(page.open.key));
      files[`${name}.png`] = new Uint8Array(await png.arrayBuffer());
    } else {
      const pdfPngs = await renderPdfPagePngs(page.open, scene);
      files[`${name}.svg`] = encoder.encode(
        sceneToSvg(scene, page.open.note, options.svgLayers, pdfPngs),
      );
    }
  }
  const names = Object.keys(files);
  if (names.length === 1) {
    const type = options.format === 'png' ? 'image/png' : 'image/svg+xml';
    return {
      blob: new Blob([files[names[0]] as BlobPart], { type }),
      fileName: names[0],
      problems,
    };
  }
  const zip = zipSync(files, { level: options.format === 'png' ? 0 : 6 });
  return {
    blob: new Blob([zip as BlobPart], { type: 'application/zip' }),
    fileName: `${baseName}.zip`,
    problems,
  };
}

/**
 * The pages laid out on paper as a PDF, with the print settings applied. Problems (objects that
 * could not be drawn) are reported, not fatal.
 */
export async function exportPrintPdf(
  service: GeometryService,
  pages: ExportPage[],
  view: ViewSettings,
  print: PrintSettings,
  baseName: string,
  onProgress: (fraction: number, stage: string) => void,
): Promise<ExportResult> {
  const settings = printViewSettings(view, print);
  const problems: string[] = [];
  const sheets = [];
  for (const [index, page] of pages.entries()) {
    const target = page.open.note.pages[page.pageIndex];
    const result = await prepareScene(service, page.open, target, settings, page.removed, 'union', {
      pictures: false,
      onProgress: (fraction) =>
        onProgress(
          (index + fraction) / pages.length,
          `Preparing page ${index + 1} of ${pages.length}`,
        ),
    });
    for (const failure of result.failures) {
      problems.push(
        `${page.open.fileName} p${target.number}: object ${failure.uuid}: ${failure.message}`,
      );
    }
    problems.push(...fontProblems(page.open.fileName, target.number, result.scene));
    const layout = sheetLayout(result.scene.viewport, print);
    sheets.push({
      scene: result.scene,
      note: page.open.note,
      noteKey: page.open.key,
      sheet: {
        layout,
        label: print.pageNumbers ? pageLabel(index, pages.length) : null,
        labelBaseline: pageLabelBaseline(layout, print),
      },
    });
  }
  onProgress(1, 'Writing PDF');
  const { scenesToPdf } = await import('./render/pdf');
  const name = safeFileName(baseName);
  const pdf = await scenesToPdf(sheets, name, {
    onProblem: (problem) => problems.push(problem),
  });
  return {
    blob: new Blob([pdf as BlobPart], { type: 'application/pdf' }),
    fileName: `${name}.pdf`,
    problems,
  };
}

export interface NoteExport {
  open: OpenNote;
  removed: ReadonlySet<string>;
  /** Strokes written here, which the note file does not hold yet. */
  drawn?: ReadonlySet<string>;
  /** Objects moved, resized or recoloured here, as the note file holds them. */
  edited?: ReadonlyMap<string, PageObject>;
}

const NOTHING_DRAWN: ReadonlySet<string> = new Set();
const NOTHING_EDITED: ReadonlyMap<string, PageObject> = new Map();

/** The note as its file holds it: without the strokes written here or the edits made to objects. */
function asInFile(
  note: Note,
  drawn: ReadonlySet<string>,
  edited: ReadonlyMap<string, PageObject>,
): Note {
  if (drawn.size === 0 && edited.size === 0) return note;
  const pages = note.pages.map((page) => ({
    ...page,
    objects: page.objects
      .filter((object) => !drawn.has(object.uuid))
      .map((object) => edited.get(object.uuid) ?? object),
  }));
  return { ...note, pages };
}

/** Make file names unique inside a zip: "a.note", "a (2).note", ... */
function uniqueName(name: string, taken: Set<string>): string {
  const dot = name.lastIndexOf('.');
  const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  let candidate = name;
  for (let copy = 2; taken.has(candidate); copy++) candidate = `${stem} (${copy})${extension}`;
  taken.add(candidate);
  return candidate;
}

/**
 * Each notebook as a `.note` file with the edits from `settings` and the removals written in (see
 * `planNoteEdits`). Every written file is decoded again and checked before it is offered. One
 * notebook gives `<baseName>.note`; several give a zip of their own file names.
 */
export async function exportNoteFiles(
  notes: NoteExport[],
  settings: ViewSettings,
  options: NoteWriteOptions & { baseName: string },
  nowMs = Date.now(),
): Promise<ExportResult & { summary: NoteEditSummary }> {
  const baseName = safeFileName(options.baseName);
  const summary: NoteEditSummary = {
    added: 0,
    deleted: 0,
    moved: 0,
    recoloured: 0,
    pagesRecoloured: 0,
    pagesNotRecoloured: 0,
    objectsNotRecoloured: 0,
  };
  const problems: string[] = [];
  const files: Record<string, Uint8Array> = {};
  const taken = new Set<string>();
  const unsupported = notes.filter(({ open }) => !savesAsNote(open));
  if (unsupported.length) {
    const details = unsupported
      .map(({ open }) => `${open.fileName} (${describeChanges(open.note.format)})`)
      .join('; ');
    throw new Error(
      `Saving as .note is turned off for notebooks from a StarNote newer than ${KNOWN_APP_VERSION}, so they are not damaged: ${details}.`,
    );
  }
  for (const { open, removed, drawn = NOTHING_DRAWN, edited = NOTHING_EDITED } of notes) {
    const planned = planNoteEdits(open.note, settings, removed, options, drawn, edited);
    const source = await open.noteFile();
    const written = writeEditedNote(source, planned.plan, nowMs);
    // A note written from the sync folder has container markers the replay lacks.
    const unchecked = open.origin.kind === 'sync' ? CONTAINER_MARKERS : undefined;
    verifyEditedNote(asInFile(open.note, drawn, edited), written, planned.plan, unchecked);
    for (const key of Object.keys(summary) as (keyof NoteEditSummary)[]) {
      summary[key] += planned.summary[key];
    }
    if (planned.summary.pagesNotRecoloured) {
      const count = planned.summary.pagesNotRecoloured;
      problems.push(
        `${open.fileName}: the new page colour of ${count} page${count === 1 ? '' : 's'} could not be saved, because the page has no template to hold it.`,
      );
    }
    if (planned.summary.objectsNotRecoloured) {
      const count = planned.summary.objectsNotRecoloured;
      problems.push(
        `${open.fileName}: ${count} object${count === 1 ? '' : 's'} kept some old colours, because tags, excerpts and coloured words in text boxes are stored where this app does not write.`,
      );
    }
    const fileName = safeFileName(open.fileName.replace(/\.note$/i, ''));
    files[uniqueName(`${fileName}.note`, taken)] = written;
  }
  const type = 'application/octet-stream';
  if (notes.length === 1) {
    const only = Object.values(files)[0];
    return {
      blob: new Blob([only as BlobPart], { type }),
      fileName: `${baseName}.note`,
      problems,
      summary,
    };
  }
  // The notes are zip archives already; storing them avoids compressing twice.
  const zip = zipSync(files, { level: 0 });
  return {
    blob: new Blob([zip as BlobPart], { type: 'application/zip' }),
    fileName: `${baseName}.zip`,
    problems,
    summary,
  };
}

export { saveToDisk } from './saveFile';

const FILE_KINDS: Record<ExportFormat | 'note' | 'zip', FileKind> = {
  pdf: { extension: 'pdf', mime: 'application/pdf', description: 'PDF document' },
  png: { extension: 'png', mime: 'image/png', description: 'PNG image' },
  svg: { extension: 'svg', mime: 'image/svg+xml', description: 'SVG drawing' },
  json: { extension: 'json', mime: 'application/json', description: 'JSON data' },
  note: { extension: 'note', mime: 'application/octet-stream', description: 'StarNote notebook' },
  zip: { extension: 'zip', mime: 'application/zip', description: 'Zip archive' },
};

/**
 * The kind of file an export of `fileCount` pages (or notebooks, for `note`) produces, as
 * `exportPages` and `exportNoteFiles` name it: several images or notebooks come in one zip.
 */
export function exportFileKind(format: ExportFormat | 'note', fileCount: number): FileKind {
  const isPacked = fileCount > 1 && (format === 'png' || format === 'svg' || format === 'note');
  return FILE_KINDS[isPacked ? 'zip' : format];
}
