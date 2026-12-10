/**
 * Draws a sheet of paper as the PDF will print it: the placed page, optional margin guides and the
 * page number.
 */
import { drawScene, type PictureMap } from '../render/canvas';
import type { PageScene } from '../render/scene';
import { PAGE_LABEL_SIZE_MM, type Margins, type SheetLayout } from './layout';

const PAPER = '#fff';
const GUIDE = 'rgb(30 102 245 / 0.55)';
const GUIDE_DASH = [4, 3]; // CSS pixels
const LABEL_COLOR = 'rgb(115 115 115)';

export interface SheetOptions {
  /** Canvas pixels per millimetre of paper. */
  pixelsPerMm: number;
  pixelRatio: number;
  pictures: PictureMap;
  label: string | null;
  labelBaseline: number;
  /** Margins to outline, or null for none. */
  guides: Margins | null;
}

export function drawSheet(
  context: CanvasRenderingContext2D,
  scene: PageScene,
  layout: SheetLayout,
  options: SheetOptions,
): void {
  const k = options.pixelsPerMm;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = PAPER;
  context.fillRect(0, 0, context.canvas.width, context.canvas.height);

  const { placed } = layout;
  context.save();
  context.beginPath();
  context.rect(
    placed.left * k,
    placed.top * k,
    (placed.right - placed.left) * k,
    (placed.bottom - placed.top) * k,
  );
  context.clip();
  drawScene(context, scene, {
    scale: layout.scale * k,
    pictures: options.pictures,
    origin: { x: layout.x * k, y: layout.y * k },
  });
  context.restore();

  if (options.guides) {
    const { top, right, bottom, left } = options.guides;
    context.setLineDash(GUIDE_DASH.map((length) => length * options.pixelRatio));
    context.lineWidth = options.pixelRatio;
    context.strokeStyle = GUIDE;
    context.strokeRect(
      left * k,
      top * k,
      (layout.width - left - right) * k,
      (layout.height - top - bottom) * k,
    );
    context.setLineDash([]);
  }
  if (options.label) {
    context.fillStyle = LABEL_COLOR;
    context.font = `${PAGE_LABEL_SIZE_MM * k}px Helvetica, Arial, sans-serif`;
    context.textAlign = 'center';
    context.fillText(options.label, (layout.width / 2) * k, options.labelBaseline * k);
  }
}
