/**
 * From a page reference to a drawable scene: computes (or reuses) geometry in the workers, applies
 * the settings, and decodes the pictures the scene needs.
 */
import type { Page } from '../format/note';
import type { GeometryFailure, GeometryQuality } from '../geometry/objects';
import type { GeometryService } from '../geometry/service';
import type { ViewSettings } from '../edit/settings';
import { loadPictures, picturePaths, type Picture } from './canvas';
import { pdfPages, pdfPagesOf, type RenderRequest } from './pdfPages';
import {
  buildScene,
  objectsNeedingGeometry,
  pdfPageOpsOf,
  type OpenNote,
  type PageScene,
} from './scene';

const pictureCache = new Map<string, Map<string, Picture>>();

export function picturesFor(noteKey: string): Map<string, Picture> {
  let pictures = pictureCache.get(noteKey);
  if (!pictures) {
    pictures = new Map();
    pictureCache.set(noteKey, pictures);
  }
  return pictures;
}

/** Drop a closed note's decoded pictures. */
export function forgetPictures(noteKey: string): void {
  for (const picture of pictureCache.get(noteKey)?.values() ?? []) {
    if (picture instanceof ImageBitmap) picture.close();
  }
  pictureCache.delete(noteKey);
}

export interface SceneResult {
  scene: PageScene;
  failures: GeometryFailure[];
  missingPictures: string[];
}

export async function prepareScene(
  service: GeometryService,
  open: OpenNote,
  page: Page,
  settings: ViewSettings,
  removed: ReadonlySet<string>,
  quality: GeometryQuality,
  options: { pictures?: boolean; onProgress?: (fraction: number) => void } = {},
): Promise<SceneResult> {
  const objects = objectsNeedingGeometry(page, settings, removed);
  const { geometry, failures } = await service.geometry(
    open.key,
    objects,
    settings.widthScale,
    quality,
    options.onProgress,
  );
  const scene = buildScene(page, settings, removed, geometry);
  const missingPictures =
    options.pictures === false
      ? []
      : await loadPictures(open.note, picturePaths(scene), picturesFor(open.key));
  return { scene, failures, missingPictures };
}

/**
 * Render the scene's PDF pages into the note's pictures for drawing at `scale` output pixels per
 * page unit. Draw right after awaiting this: the bitmaps may be dropped later to save memory.
 * Resolves with a problem for each page that could not be rendered.
 */
export function preparePdfPages(
  open: OpenNote,
  scene: PageScene,
  scale: number,
  request: RenderRequest,
): Promise<string[]> {
  const ops = pdfPagesOf(scene);
  return pdfPages.prepare(open.key, open.note, picturesFor(open.key), ops, scale, request);
}

/**
 * Render a page's PDF page ahead of time at `scale` output pixels per page unit, at the width the
 * page view asks for (`RenderRequest.matchWidth`), so it can show the page as soon as it is opened.
 * Problems are left for when the page is shown.
 */
export function prefetchPdfPage(
  open: OpenNote,
  page: Page,
  settings: ViewSettings,
  scale: number,
): void {
  const ops = pdfPageOpsOf(page, settings);
  if (!ops.length) return;
  void pdfPages.prepare(open.key, open.note, picturesFor(open.key), ops, scale, {
    priority: 'background',
    matchWidth: true,
  });
}
