/**
 * User-supplied `.ttf`/`.otf` font files, kept by the desktop app (`userData/fonts/`) so notes
 * that name custom font files render in those fonts across sessions without bundling any fonts.
 * A file is kept under the name it is registered as, so `<name>.ttf` loads as `name` again.
 */
import { APP_NAME } from './brand';
import { desktop } from './desktop/api';
import {
  clearUserFonts,
  fontStem,
  normaliseFontKey,
  parseFontFile,
  registerUserFont,
  unregisterUserFont,
  type UserFont,
} from './render/fonts';
import { studio } from './studio.svelte';

/** Characters no common file system allows in a name, besides control characters. */
const UNSAFE_NAME_CHARACTERS = /[<>:"/\\|?*]/g;
const FIRST_PRINTABLE_CODE = 0x20;

export interface StoredFontRecord {
  key: string;
  name: string;
  fileName: string;
  bytes: Uint8Array<ArrayBuffer>;
  addedAt: number;
}

export interface UserFontEntry {
  key: string;
  name: string;
  fileName: string;
  addedAt: number;
}

let faceGeneration = 0;

/** The name a font is kept under: `<name>.<extension of the original file>`. */
function storedFileName(name: string, originalFileName: string): string {
  const extension = /\.otf$/i.test(originalFileName) ? 'otf' : 'ttf';
  const printable = [...name]
    .map((character) => (character.charCodeAt(0) < FIRST_PRINTABLE_CODE ? '_' : character))
    .join('');
  return `${printable.replace(UNSAFE_NAME_CHARACTERS, '_')}.${extension}`;
}

async function activateRecord(record: StoredFontRecord): Promise<void> {
  const parsed = parseFontFile(record.bytes);
  const cssFamily = `${APP_NAME} User ${record.key} ${++faceGeneration}`;
  const face = new FontFace(cssFamily, record.bytes);
  await face.load();
  document.fonts.add(face);
  const font: UserFont = {
    key: record.key,
    name: record.name,
    fileName: record.fileName,
    cssFamily,
    metrics: parsed.metrics,
    bytes: record.bytes,
    subsetInPdf: parsed.subsetInPdf,
  };
  registerUserFont(font, face);
}

class UserFonts {
  entries = $state.raw<UserFontEntry[]>([]);
  /** Bumped whenever stored fonts load, change or are removed, so views redraw. */
  revision = $state(0);

  has(key: string): boolean {
    return this.entries.some((entry) => entry.key === key);
  }

  /** Load the kept font files; call once at start. */
  async load(): Promise<void> {
    let files;
    try {
      files = await desktop().userFonts();
    } catch (error) {
      this.fail('read saved fonts', error);
      return;
    }
    const loaded: UserFontEntry[] = [];
    for (const file of files) {
      const name = fontStem(file.fileName);
      const record: StoredFontRecord = {
        key: normaliseFontKey(name),
        name,
        fileName: file.fileName,
        bytes: new Uint8Array(file.bytes),
        addedAt: file.addedAt,
      };
      try {
        await activateRecord(record);
        loaded.push({ key: record.key, name, fileName: file.fileName, addedAt: file.addedAt });
      } catch (error) {
        this.fail(`load saved font ${file.fileName}`, error);
      }
    }
    this.entries = loaded.sort((first, second) => first.name.localeCompare(second.name));
    if (loaded.length) this.revision++;
  }

  /**
   * Add `.ttf`/`.otf` files. When `targetName` is given (e.g. from a missing-font button), the
   * font is registered under that name regardless of the file's own name.
   */
  async addFiles(files: Iterable<File>, targetName?: string): Promise<UserFontEntry[]> {
    const added: UserFontEntry[] = [];
    for (const file of files) {
      try {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const parsed = parseFontFile(bytes);
        const name =
          targetName?.trim() || parsed.familyName || fontStem(file.name) || 'Custom font';
        const key = normaliseFontKey(name);
        if (!key) throw new Error('could not determine a font name');
        const record: StoredFontRecord = {
          key,
          name,
          fileName: storedFileName(name, file.name),
          bytes,
          addedAt: Date.now(),
        };
        await activateRecord(record);
        const replaced = this.entries.find((existing) => existing.key === key);
        if (replaced && replaced.fileName !== record.fileName) {
          await desktop().removeUserFont(replaced.fileName);
        }
        await desktop().addUserFont(record.fileName, bytes);
        const entry: UserFontEntry = {
          key: record.key,
          name: record.name,
          fileName: record.fileName,
          addedAt: record.addedAt,
        };
        this.entries = [...this.entries.filter((existing) => existing.key !== key), entry].sort(
          (first, second) => first.name.localeCompare(second.name),
        );
        added.push(entry);
      } catch (error) {
        this.fail(`load font ${file.name}`, error);
      }
    }
    if (added.length) this.revision++;
    return added;
  }

  async remove(key: string): Promise<void> {
    const entry = this.entries.find((existing) => existing.key === key);
    unregisterUserFont(key);
    this.entries = this.entries.filter((existing) => existing.key !== key);
    this.revision++;
    if (!entry) return;
    try {
      await desktop().removeUserFont(entry.fileName);
    } catch (error) {
      this.fail('remove the saved font', error);
    }
  }

  async clear(): Promise<void> {
    const removed = this.entries;
    clearUserFonts();
    this.entries = [];
    this.revision++;
    try {
      for (const entry of removed) await desktop().removeUserFont(entry.fileName);
    } catch (error) {
      this.fail('clear saved fonts', error);
    }
  }

  private fail(what: string, error: unknown): void {
    studio.report('error', `Could not ${what}: ${(error as Error).message}`);
  }
}

export const userFonts = new UserFonts();
