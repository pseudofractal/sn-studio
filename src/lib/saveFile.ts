/**
 * Saving files the user asks for (exports, themes, presets, videos): the system's save dialog,
 * then the file written by the desktop app.
 */
import { desktop } from './desktop/api';

/** What an export will produce, known before it runs so the save dialog can filter for it. */
export interface FileKind {
  extension: string;
  mime: string;
  description: string;
}

/**
 * Ask where to save `blob`, suggesting `fileName`, and write it there. Returns the path, or null
 * when the dialog was closed.
 */
export async function saveToDisk(
  blob: Blob,
  fileName: string,
  kind: Pick<FileKind, 'extension' | 'description'>,
): Promise<string | null> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return desktop().saveAs(
    fileName,
    { extension: kind.extension, description: kind.description },
    bytes,
  );
}

/** The kind of a file named `fileName`, for files whose kind is plain from the name. */
export function kindOfName(
  fileName: string,
  description: string,
): Pick<FileKind, 'extension' | 'description'> {
  const extension = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase();
  return { extension, description };
}
