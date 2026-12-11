/**
 * Export a StarNote folder as PDFs: the newest backup of every notebook becomes
 * `<library folder>/<title>.pdf` in a folder the user chooses. Notebooks are read and drawn one at
 * a time, and everything kept for one is dropped before the next.
 */
import { ArchivePaths } from './archivePaths';
import { mainProcessMessage } from './desktop/settings.svelte';
import { desktop, type ArchiveBackup, type ArchiveSource, type ArchiveTarget } from './desktop/api';
import { defaultSettings, type ViewSettings } from './edit/settings';
import { exportPages } from './export';
import { FormatError, libraryFolderTitle, readUnpackedNote } from './format/note';
import { unpackNoteInWorker } from './format/unpackInWorker';
import { pdfPages } from './render/pdfPages';
import { forgetPictures } from './render/pipeline';
import type { OpenNote } from './render/scene';
import { studio } from './studio.svelte';

export interface ArchiveResult {
  title: string;
  /** Where the PDF was written; null when it could not be made. */
  path: string | null;
  pageCount: number;
  /** Why the notebook has no PDF, or what was left out of it. */
  problems: string[];
}

export interface ArchiveProgress {
  /** Index of the notebook being exported. */
  index: number;
  title: string;
  /** Of the current notebook, 0 to 1. */
  fraction: number;
  stage: string;
}

let nextArchiveNumber = 1;

function failureReason(error: unknown): string {
  if (error instanceof FormatError) {
    return `it does not match the known .note layout (${error.message})`;
  }
  return mainProcessMessage(error);
}

class PdfArchive {
  source = $state.raw<ArchiveSource | null>(null);
  target = $state.raw<ArchiveTarget | null>(null);
  /** Draw with the colours and filters set in the studio, instead of as StarNote shows them. */
  usesStudioLook = $state(false);
  progress = $state.raw<ArchiveProgress | null>(null);
  results = $state.raw<ArchiveResult[]>([]);
  isRunning = $state(false);
  isStopping = $state(false);
  error = $state<string | null>(null);

  get canStart(): boolean {
    return !this.isRunning && !!this.source?.backups.length && !!this.target;
  }

  async chooseSource(): Promise<void> {
    await this.ask(async () => {
      const source = await desktop().chooseArchiveSource();
      if (!source) return;
      this.source = source;
      this.target = null;
      this.results = [];
    });
  }

  async chooseTarget(): Promise<void> {
    await this.ask(async () => {
      const target = await desktop().chooseArchiveTarget();
      if (target) this.target = target;
    });
  }

  async showTarget(): Promise<void> {
    await this.ask(() => desktop().showArchiveTarget());
  }

  stop(): void {
    if (this.isRunning) this.isStopping = true;
  }

  /** Export every backup in the chosen folder; a notebook that fails is reported and skipped. */
  async run(): Promise<void> {
    if (!this.canStart) return;
    const backups = this.source!.backups;
    const settings = this.usesStudioLook ? $state.snapshot(studio.settings) : defaultSettings();
    const paths = new ArchivePaths();
    this.isRunning = true;
    this.isStopping = false;
    this.error = null;
    this.results = [];
    try {
      for (const [index, backup] of backups.entries()) {
        if (this.isStopping) break;
        this.progress = { index, title: backup.title, fraction: 0, stage: 'Reading' };
        const result = await this.exportOne(backup, index, settings, paths);
        this.results = [...this.results, result];
      }
    } finally {
      this.isRunning = false;
      this.isStopping = false;
      this.progress = null;
    }
  }

  private async exportOne(
    backup: ArchiveBackup,
    index: number,
    settings: ViewSettings,
    paths: ArchivePaths,
  ): Promise<ArchiveResult> {
    const key = `archive${nextArchiveNumber++}`;
    const result: ArchiveResult = { title: backup.title, path: null, pageCount: 0, problems: [] };
    try {
      const bytes = await desktop().readArchiveNote(backup.id);
      const file = new File([bytes as BlobPart], `${backup.title}.note`);
      const unpacked = await unpackNoteInWorker(file);
      const folder = libraryFolderTitle(unpacked.files);
      const note = readUnpackedNote(unpacked);
      if (!note.pages.length) {
        result.problems.push('it has no pages');
        return result;
      }
      const open: OpenNote = {
        key,
        fileName: `${backup.title}.note`,
        note,
        noteFile: async () => new Uint8Array(await file.arrayBuffer()),
        origin: { kind: 'file', path: backup.path },
      };
      const pages = note.pages.map((_, pageIndex) => ({
        open,
        pageIndex,
        removed: new Set<string>(),
      }));
      const pdf = await exportPages(
        studio.geometry,
        pages,
        settings,
        // dpi and svgLayers apply only to PNG and SVG.
        { format: 'pdf', dpi: 0, svgLayers: false, baseName: backup.title },
        (fraction, stage) => {
          this.progress = { index, title: backup.title, fraction, stage };
        },
      );
      const pdfBytes = new Uint8Array(await pdf.blob.arrayBuffer());
      result.path = await desktop().writeArchivePdf(paths.next(backup.title, folder), pdfBytes);
      result.pageCount = note.pages.length;
      result.problems.push(...pdf.problems);
    } catch (error) {
      result.problems.push(failureReason(error));
    } finally {
      studio.geometry.forget(key);
      pdfPages.forget(key);
      forgetPictures(key);
    }
    return result;
  }

  private async ask(action: () => Promise<void>): Promise<void> {
    this.error = null;
    try {
      await action();
    } catch (error) {
      this.error = mainProcessMessage(error);
    }
  }
}

export const pdfArchive = new PdfArchive();
