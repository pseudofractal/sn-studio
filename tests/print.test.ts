import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFDict, PDFName } from 'pdf-lib';
import { defaultSettings } from '../src/lib/edit/settings';
import {
  defaultPrintSettings,
  pageLabelBaseline,
  printViewSettings,
  sheetLayout,
  type PrintSettings,
} from '../src/lib/print/layout';
import { scenesToPdf } from '../src/lib/render/pdf';
import type { PageScene } from '../src/lib/render/scene';
import type { Note } from '../src/lib/format/note';

const A4_PAGE = { left: 0, top: 0, right: 2100, bottom: 2970 };
const POINTS_PER_MM = 72 / 25.4;

function print(changes: Partial<PrintSettings> = {}): PrintSettings {
  return { ...defaultPrintSettings(), ...changes };
}

describe('sheet layout', () => {
  it('shrinks an A4 page into A4 with margins, centred', () => {
    const layout = sheetLayout(A4_PAGE, print({ scaling: 'shrink' }));
    const factor = Math.min(190 / 210, 277 / 297);
    expect(layout.width).toBe(210);
    expect(layout.height).toBe(297);
    expect(layout.scale).toBeCloseTo(factor / 10, 10);
    expect(layout.placed.left).toBeCloseTo((210 - 210 * factor) / 2, 10);
    expect(layout.placed.top).toBeCloseTo((297 - 297 * factor) / 2, 10);
    expect(layout.overflows).toBe(false);
  });

  it('never enlarges with shrink, but does with fit', () => {
    const small = { left: 0, top: 0, right: 500, bottom: 300 };
    expect(sheetLayout(small, print({ scaling: 'shrink' })).scale).toBeCloseTo(0.1, 10);
    expect(sheetLayout(small, print({ scaling: 'fit' })).scale).toBeGreaterThan(0.1);
  });

  it('turns the paper for wide content in auto orientation', () => {
    const wide = { left: 0, top: 0, right: 2970, bottom: 2100 };
    const layout = sheetLayout(wide, print({ orientation: 'auto' }));
    expect([layout.width, layout.height]).toEqual([297, 210]);
    expect(sheetLayout(wide, print({ orientation: 'portrait' })).width).toBe(210);
  });

  it('flags pages cut off at actual size', () => {
    const onA5 = sheetLayout(A4_PAGE, print({ scaling: 'actual', paper: 'a5' }));
    expect(onA5.scale).toBeCloseTo(0.1, 10);
    expect(onA5.overflows).toBe(true);
    // Filling the sheet exactly is not a cut.
    expect(sheetLayout(A4_PAGE, print({ scaling: 'actual' })).overflows).toBe(false);
  });

  it('wraps the page in its margins on "same as the page" paper', () => {
    const margins = { top: 5, right: 6, bottom: 7, left: 8 };
    const layout = sheetLayout(A4_PAGE, print({ paper: 'note', margins }));
    expect([layout.width, layout.height]).toEqual([210 + 14, 297 + 12]);
    expect([layout.x, layout.y]).toEqual([8, 5]);
  });

  it('starts trimmed content at the top margin', () => {
    const content = { left: 100, top: 400, right: 2000, bottom: 900 };
    const layout = sheetLayout(content, print({ trim: true }));
    expect(layout.y).toBe(10);
  });

  it('puts the page number inside the bottom margin', () => {
    const settings = print({ margins: { top: 10, right: 10, bottom: 16, left: 10 } });
    const layout = sheetLayout(A4_PAGE, settings);
    const baseline = pageLabelBaseline(layout, settings);
    expect(baseline).toBeGreaterThan(297 - 16);
    expect(baseline).toBeLessThan(297);
  });
});

describe('print settings over the editor settings', () => {
  it('applies the colour mode, ink weight and inclusions', () => {
    const view = defaultSettings();
    view.widthScale = 1.5;
    view.show.template = false;
    view.show.coverPictures = false;
    const settings = printViewSettings(
      view,
      print({ colorMode: 'black', inkScale: 2, pageColor: false, trim: true }),
    );
    expect(settings.color.printMode).toBe('black');
    expect(settings.widthScale).toBe(3);
    expect(settings.show.pageColor).toBe(false);
    expect(settings.show.template).toBe(false); // hidden in the editor stays hidden
    expect(settings.show.coverPictures).toBe(false);
    expect(settings.crop.enabled).toBe(true);
  });

  it('keeps cover pictures separate from the template background', () => {
    const view = defaultSettings();
    view.show.template = false;
    const settings = printViewSettings(view, print());
    expect(settings.show.template).toBe(false);
    expect(settings.show.coverPictures).toBe(true);

    view.show.coverPictures = true;
    const withoutTemplate = printViewSettings(view, print({ template: false }));
    expect(withoutTemplate.show.coverPictures).toBe(false);
  });
});

describe('paper PDF', () => {
  const scene: PageScene = {
    width: 2100,
    height: 2970,
    viewport: A4_PAGE,
    ops: [{ kind: 'background', color: { r: 30, g: 30, b: 46, a: 1 } }],
    missingFonts: [],
  };
  const note = { title: 'test', files: new Map() } as unknown as Note;

  it('makes paper-sized pages with a page number font', async () => {
    const settings = print({ paper: 'letter', pageNumbers: true });
    const layout = sheetLayout(scene.viewport, settings);
    const bytes = await scenesToPdf(
      [
        {
          scene,
          note,
          noteKey: 'n',
          sheet: { layout, label: '1 / 1', labelBaseline: pageLabelBaseline(layout, settings) },
        },
      ],
      'test',
    );
    const document = await PDFDocument.load(bytes);
    const [page] = document.getPages();
    expect(page.getWidth()).toBeCloseTo(215.9 * POINTS_PER_MM, 2);
    expect(page.getHeight()).toBeCloseTo(279.4 * POINTS_PER_MM, 2);
    const fonts = page.node.Resources()?.lookup(PDFName.of('Font'), PDFDict);
    expect(fonts?.keys().length).toBe(1);
  });

  it('keeps page-sized output without a sheet', async () => {
    const bytes = await scenesToPdf([{ scene, note, noteKey: 'n' }], 'test');
    const [page] = (await PDFDocument.load(bytes)).getPages();
    expect(page.getWidth()).toBeCloseTo(210 * POINTS_PER_MM, 2);
  });
});
