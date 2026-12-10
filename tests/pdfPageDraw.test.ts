/**
 * How a rendered PDF page is drawn onto a canvas: copied without scaling when it was rendered for
 * the output size, scaled otherwise.
 */
import { describe, expect, it } from 'vitest';
import type { Rect } from '../src/lib/format/note';
import { drawOp, pdfPictureKey, type PictureMap } from '../src/lib/render/canvas';
import type { PageScene, PdfPageOp } from '../src/lib/render/scene';

const PAGE_RECT: Rect = { left: 0, top: 0, right: 1404, bottom: 1872 };
const SCENE: PageScene = {
  width: 1404,
  height: 1872,
  viewport: PAGE_RECT,
  ops: [],
  missingFonts: [],
};
const OP: PdfPageOp = { kind: 'pdfPage', path: 'book.pdf', pageIndex: 3, rect: PAGE_RECT };

type Transform = { a: number; b: number; c: number; d: number; e: number; f: number };

/** A context that records `drawImage` calls with the transform they were made under. */
function recordingContext(transform: Transform) {
  let current = { ...transform };
  const saved: Transform[] = [];
  const draws: { args: number[]; transform: Transform }[] = [];
  const context = {
    getTransform: () => ({ ...current }),
    setTransform: (a: number, b: number, c: number, d: number, e: number, f: number) => {
      current = { a, b, c, d, e, f };
    },
    save: () => saved.push({ ...current }),
    restore: () => {
      current = saved.pop()!;
    },
    drawImage: (_image: unknown, ...args: number[]) =>
      draws.push({ args, transform: { ...current } }),
  };
  return { context: context as unknown as CanvasRenderingContext2D, draws };
}

function picturesWith(width: number, height: number): PictureMap {
  const bitmap = { width, height } as ImageBitmap;
  return new Map([[pdfPictureKey(OP.path, OP.pageIndex), bitmap]]) as PictureMap;
}

function draw(transform: Transform, bitmapWidth: number, bitmapHeight: number) {
  const { context, draws } = recordingContext(transform);
  const pictures = picturesWith(bitmapWidth, bitmapHeight);
  drawOp(context, OP, { scale: transform.a, pictures }, SCENE);
  return draws;
}

describe('drawing a PDF page', () => {
  // 0.5 output pixels per page unit: the page is 702 × 936 pixels, placed at (10.3, -20.6).
  const halfScale: Transform = { a: 0.5, b: 0, c: 0, d: 0.5, e: 10.3, f: -20.6 };

  it('copies a bitmap rendered for the output size unscaled, at the nearest whole pixel', () => {
    const [only, ...rest] = draw(halfScale, 702, 936);
    expect(rest).toHaveLength(0);
    expect(only.args).toEqual([10, -21]);
    expect(only.transform).toEqual({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
  });

  it('copies unscaled when the bitmap is within a pixel of the output size', () => {
    const [only] = draw(halfScale, 703, 937);
    expect(only.args).toEqual([10, -21]);
  });

  it('scales a bitmap rendered for another size into the page rectangle', () => {
    const [only] = draw(halfScale, 2048, 2731);
    expect(only.args).toEqual([0, 0, 1404, 1872]);
    expect(only.transform).toEqual(halfScale);
  });

  it('scales a bitmap when the drawing is rotated', () => {
    const quarterTurn: Transform = { a: 0, b: 0.5, c: -0.5, d: 0, e: 0, f: 0 };
    const [only] = draw(quarterTurn, 702, 936);
    expect(only.args).toEqual([0, 0, 1404, 1872]);
  });

  it('leaves the transform as it found it after an unscaled copy', () => {
    const { context } = recordingContext(halfScale);
    drawOp(context, OP, { scale: 0.5, pictures: picturesWith(702, 936) }, SCENE);
    expect(context.getTransform()).toEqual(halfScale);
  });
});
