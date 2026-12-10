/**
 * From a page reference to a drawable scene: computes (or reuses) geometry in the workers, applies
 * the settings, and decodes the pictures the scene needs.
 */
import type { Page } from '../format/note';
import type { GeometryFailure, GeometryQuality } from '../geometry/objects';
import type { GeometryService } from '../geometry/service';
import type { ViewSettings } from '../edit/settings';
import { loadPictures, picturePaths, type Picture } from './canvas';
import { buildScene, objectsNeedingGeometry, type OpenNote, type PageScene } from './scene';

const pictureCache = new Map<string, Map<string, Picture>>();

export function picturesFor(noteKey: string): Map<string, Picture> {
  let pictures = pictureCache.get(noteKey);
  if (!pictures) {
    pictures = new Map();
    pictureCache.set(noteKey, pictures);
  }
  return pictures;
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
