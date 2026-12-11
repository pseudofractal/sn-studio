/** Checks that keep a path given by the page, or built from one, inside a folder. */
import { isAbsolute, relative, resolve, sep } from 'node:path';

const PARENT = '..';

/**
 * `path` relative to `folder`, in the system's own separators: '' for the folder itself, null when
 * the path lies outside it.
 */
export function pathBelow(folder: string, path: string): string | null {
  const below = relative(resolve(folder), resolve(path));
  // A name such as `..notes` is inside; only `..` itself or a path through it leaves.
  const leaves = below === PARENT || below.startsWith(PARENT + sep) || isAbsolute(below);
  return leaves ? null : below;
}

/** Whether `path` is `folder` or inside it. */
export function isInside(path: string, folder: string): boolean {
  return pathBelow(folder, path) !== null;
}
