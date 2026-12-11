/**
 * Where each notebook's PDF goes when a StarNote folder is exported: `<library folder>/<title>.pdf`,
 * or `<title>.pdf` for a notebook at the top of the library.
 */
import { safeFileName } from './export';

/** Windows refuses names ending in a dot or a space. */
const TRAILING_DOTS_AND_SPACES = /[. ]+$/;

function pathPart(text: string): string {
  const name = safeFileName(text).replace(/\s+/g, ' ');
  return name.replace(TRAILING_DOTS_AND_SPACES, '') || 'Untitled';
}

/**
 * Hands out PDF paths, `/`-separated, relative to the export folder. Two notebooks with the same
 * title in the same folder get "(2)", "(3)" and so on; names are compared ignoring case, as on
 * Windows and macOS.
 */
export class ArchivePaths {
  private readonly taken = new Set<string>();

  next(title: string, folder: string | null): string {
    const directory = folder === null ? '' : `${pathPart(folder)}/`;
    const name = pathPart(title);
    for (let copy = 1; ; copy++) {
      const path = `${directory}${copy === 1 ? name : `${name} (${copy})`}.pdf`;
      if (this.taken.has(path.toLowerCase())) continue;
      this.taken.add(path.toLowerCase());
      return path;
    }
  }
}
