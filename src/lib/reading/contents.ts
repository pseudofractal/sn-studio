/**
 * A notebook's contents: the outline (bookmarks) of the PDFs imported into it, pointed at the
 * notebook pages that show them. Notebooks without imported PDFs, or whose PDFs have no outline,
 * have no contents.
 */
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { Note } from '../format/note';
import { pdfPages } from '../render/pdfPages';

export interface ContentsEntry {
  title: string;
  /** How deep the entry is nested; 0 for top-level entries. */
  depth: number;
  /** The notebook page the entry points to, or null when that page is not in the notebook. */
  pageIndex: number | null;
}

type OutlineItem = Awaited<ReturnType<PDFDocumentProxy['getOutline']>>[number];
type Destination = OutlineItem['dest'];

/** Outlines this deep or deeper are cut; such entries are rarely worth a line. */
const MAX_DEPTH = 4;

/** The zero-based PDF page an outline destination points to, or null when it points nowhere. */
async function destinationPage(pdf: PDFDocumentProxy, dest: Destination): Promise<number | null> {
  const explicit = typeof dest === 'string' ? await pdf.getDestination(dest) : dest;
  const target: unknown = explicit?.[0];
  if (typeof target === 'number') return target;
  if (target && typeof target === 'object' && 'num' in target && 'gen' in target) {
    return pdf.getPageIndex(target as { num: number; gen: number });
  }
  return null;
}

/** The PDF's outline entries, depth first, with the PDF page each points to. */
async function outlineEntries(
  pdf: PDFDocumentProxy,
): Promise<{ title: string; depth: number; pdfPage: number | null }[]> {
  const entries: { title: string; depth: number; pdfPage: number | null }[] = [];
  const visit = async (items: readonly OutlineItem[], depth: number) => {
    for (const item of items) {
      // A broken destination leaves the entry without a page; the rest of the outline stands.
      const pdfPage = await destinationPage(pdf, item.dest).catch(() => null);
      entries.push({ title: item.title.trim() || 'Untitled', depth, pdfPage });
      if (depth + 1 < MAX_DEPTH && item.items.length) await visit(item.items, depth + 1);
    }
  };
  await visit((await pdf.getOutline()) ?? [], 0);
  return entries;
}

/**
 * The contents of a notebook, in the order its PDFs first appear in it. A PDF that cannot be
 * read is skipped and named in `problems`.
 */
export async function readContents(
  noteKey: string,
  note: Note,
): Promise<{ entries: ContentsEntry[]; problems: string[] }> {
  const notebookPage = new Map<string, number>();
  const paths: string[] = [];
  note.pages.forEach((page, pageIndex) => {
    if (!page.pdf) return;
    if (!paths.includes(page.pdf.path)) paths.push(page.pdf.path);
    const key = `${page.pdf.path}#${page.pdf.pageIndex}`;
    if (!notebookPage.has(key)) notebookPage.set(key, pageIndex);
  });
  const entries: ContentsEntry[] = [];
  const problems: string[] = [];
  for (const path of paths) {
    try {
      const pdf = await pdfPages.document(noteKey, note, path);
      for (const entry of await outlineEntries(pdf)) {
        const pageIndex =
          entry.pdfPage === null ? null : (notebookPage.get(`${path}#${entry.pdfPage}`) ?? null);
        entries.push({ title: entry.title, depth: entry.depth, pageIndex });
      }
    } catch (error) {
      problems.push(`${path}: ${(error as Error).message}`);
    }
  }
  return { entries, problems };
}

/** The text of every PDF page shown in the notebook, by notebook page; read one page at a time. */
export async function* pdfPageTexts(
  noteKey: string,
  note: Note,
): AsyncGenerator<{ pageIndex: number; text: string }> {
  for (const [pageIndex, page] of note.pages.entries()) {
    if (!page.pdf) continue;
    const pdf = await pdfPages.document(noteKey, note, page.pdf.path);
    const pdfPage = await pdf.getPage(page.pdf.pageIndex + 1);
    try {
      const content = await pdfPage.getTextContent();
      const text = content.items
        .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
        .join('');
      yield { pageIndex, text };
    } finally {
      pdfPage.cleanup();
    }
  }
}
