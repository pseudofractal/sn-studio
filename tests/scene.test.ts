/**
 * Scene building: colour roles, print modes and filters on a small synthetic page.
 */
import { describe, expect, it } from 'vitest';
import { IDENTITY, ObjectKind, type Page, type PageObject } from '../src/lib/format/note';
import { defaultSettings, groupKey, type ViewSettings } from '../src/lib/edit/settings';
import { oklab, type Rgba } from '../src/lib/edit/color';
import { flatRings, type ObjectGeometry } from '../src/lib/geometry/objects';
import {
  buildScene,
  boxPositions,
  ERASED_HIGHLIGHT,
  linePositions,
  spacingPositions,
  type FillOp,
} from '../src/lib/render/scene';

const MOCHA_BASE = 0xff1e1e2e;
const MOCHA_TEXT = 0xffcdd6f4;
const MOCHA_BLUE = 0xff89b4fa;

function stroke(
  uuid: string,
  kind: number,
  argb: number,
  createdMs: number,
  deleted = false,
): PageObject {
  return {
    uuid,
    kind,
    createdMs,
    modifiedMs: createdMs,
    argb,
    width: 5,
    bounds: { left: 100, top: 100, right: 200, bottom: 110 },
    transform: IDENTITY,
    deleted,
    drawAtBottom: false,
    roundCorner: true,
    lineStyle: 0,
    brush: null,
    pointsFileId: null,
    featureCollection: null,
    resource: null,
    shapeFillArgb: null,
    text: null,
    table: null,
    tags: null,
    tape: null,
    excerpt: null,
    transcript: null,
    overflow: null,
    points: [
      { x: 100, y: 105, tiltX: 0, tiltY: 0, pressure: 1, timeMs: 0 },
      { x: 200, y: 105, tiltX: 0, tiltY: 0, pressure: 1, timeMs: 100 },
    ],
  };
}

function darkPage(objects: PageObject[]): Page {
  return {
    uuid: 'page',
    number: 1,
    width: 2100,
    height: 2970,
    colorTheme: 1,
    pdf: null,
    template: {
      spacing: 49.82,
      isEnableFill: true,
      properties: {
        layoutType: 'LayoutBlank',
        radius: 1.5,
        fillAttr: { color: MOCHA_BASE, enableColor: true },
        strokeAttr: { color: 0x61000000, colorTransformMode: 1 },
        pageMargins: { pagePaddingRect: { left: 36.5, top: 36.5, right: 36.5, bottom: 36.5 } },
      },
    },
    objects,
  };
}

/** Stand-in geometry: buildScene only passes it through. */
function geometryFor(objects: PageObject[]): Map<string, ObjectGeometry> {
  const rings = flatRings(new Float32Array([100, 100, 200, 100, 200, 110]), new Uint32Array([3]));
  return new Map(
    objects.map((object) => [object.uuid, { uuid: object.uuid, stroke: rings, fills: [] }]),
  );
}

function inkColours(page: Page, settings: ViewSettings): Map<string, Rgba> {
  const scene = buildScene(page, settings, new Set(), geometryFor(page.objects));
  const fills = scene.ops.filter((op): op is FillOp => op.kind === 'fill');
  return new Map(fills.map((op) => [op.uuid, op.color]));
}

function lightness(color: Rgba): number {
  return oklab(color)[0];
}

describe('print modes', () => {
  const objects = [stroke('text', ObjectKind.Fountain, MOCHA_TEXT, 1)];

  it('inverts light ink on a dark page so it prints dark', () => {
    const settings = defaultSettings();
    settings.color.printMode = 'print';
    const ink = inkColours(darkPage(objects), settings).get('text')!;
    expect(lightness(ink)).toBeLessThan(0.2);
  });

  it('keeps the lightness in plain greyscale', () => {
    const settings = defaultSettings();
    settings.color.printMode = 'greyscale';
    const ink = inkColours(darkPage(objects), settings).get('text')!;
    expect(ink.r).toBe(ink.g);
    expect(ink.g).toBe(ink.b);
    expect(lightness(ink)).toBeCloseTo(0.879, 2);
  });

  it('prints a white page in print mode', () => {
    const settings = defaultSettings();
    settings.color.printMode = 'print';
    const scene = buildScene(darkPage(objects), settings, new Set(), geometryFor(objects));
    const background = scene.ops.find((op) => op.kind === 'background');
    expect(background && 'color' in background ? background.color : null).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 1,
    });
  });

  it('judges darkness from the remapped page colour', () => {
    const settings = defaultSettings();
    settings.color.printMode = 'print';
    // The user made the page white: light ink is no longer inverted.
    settings.color.remap['page:#1e1e2e'] = '#ffffff';
    const ink = inkColours(darkPage(objects), settings).get('text')!;
    expect(lightness(ink)).toBeGreaterThan(0.8);
  });
});

describe('print mode on a picture template', () => {
  it('keeps ink lightness when a template picture is the visible background', () => {
    const objects = [stroke('text', ObjectKind.Fountain, MOCHA_TEXT, 1)];
    const page = darkPage(objects);
    page.template!.properties.layoutType = 'LayoutImage';
    page.template!.properties.imageAttr = { relativePath: 'cover.png' };
    const settings = defaultSettings();
    settings.color.printMode = 'print';
    expect(lightness(inkColours(page, settings).get('text')!)).toBeGreaterThan(0.8);
    settings.show.coverPictures = false;
    expect(lightness(inkColours(page, settings).get('text')!)).toBeLessThan(0.2);
  });

  it('keeps the light or dark side of remapped ink, taking only its hue', () => {
    const objects = [stroke('text', ObjectKind.Fountain, MOCHA_TEXT, 1)];
    const page = darkPage(objects);
    page.template!.properties.layoutType = 'LayoutImage';
    page.template!.properties.imageAttr = { relativePath: 'cover.png' };
    const settings = defaultSettings();
    // A light-theme remap turns the light text dark, which would vanish on a dark cover picture.
    settings.color.remap['ink:#cdd6f4'] = '#3b2f2f';
    expect(lightness(inkColours(page, settings).get('text')!)).toBeGreaterThan(0.6);
    settings.show.coverPictures = false;
    expect(inkColours(page, settings).get('text')).toEqual({ r: 0x3b, g: 0x2f, b: 0x2f, a: 1 });
  });
});

describe('cover pictures and the template background', () => {
  function coverPage(): Page {
    const page = darkPage([]);
    page.template!.properties.layoutType = 'LayoutImage';
    page.template!.properties.imageAttr = { relativePath: 'note/coverRes/cover.png' };
    return page;
  }

  function dottedPage(): Page {
    const page = darkPage([]);
    page.template!.properties.layoutType = 'LayoutDotted';
    return page;
  }

  it('draws the cover picture on its own', () => {
    const scene = buildScene(coverPage(), defaultSettings(), new Set(), new Map());
    expect(scene.ops.map((op) => op.kind)).toEqual(['background', 'picture']);
    const picture = scene.ops.find((op) => op.kind === 'picture');
    expect(picture).toMatchObject({
      kind: 'picture',
      path: 'note/coverRes/cover.png',
      rect: { left: 0, top: 0, right: 2100, bottom: 2970 },
    });
  });

  it('keeps the cover picture when the dotted background is hidden', () => {
    const settings = defaultSettings();
    settings.show.template = false;
    const scene = buildScene(coverPage(), settings, new Set(), new Map());
    expect(scene.ops.map((op) => op.kind)).toEqual(['background', 'picture']);
  });

  it('keeps the dotted background when cover pictures are hidden', () => {
    const settings = defaultSettings();
    settings.show.coverPictures = false;
    const scene = buildScene(dottedPage(), settings, new Set(), new Map());
    expect(scene.ops.map((op) => op.kind)).toEqual(['background', 'dots']);
  });

  it('draws a replacement background under the cover picture', () => {
    const settings = defaultSettings();
    settings.template.mode = 'dots';
    const scene = buildScene(coverPage(), settings, new Set(), new Map());
    expect(scene.ops.map((op) => op.kind)).toEqual(['background', 'dots', 'picture']);
  });

  it('can replace the background and hide the cover picture independently', () => {
    const settings = defaultSettings();
    settings.template.mode = 'dots';
    settings.show.coverPictures = false;
    const scene = buildScene(coverPage(), settings, new Set(), new Map());
    expect(scene.ops.map((op) => op.kind)).toEqual(['background', 'dots']);
    const dots = scene.ops.find((op) => op.kind === 'dots');
    if (dots?.kind !== 'dots') throw new Error('Expected a dots background');
    expect(dots.radius).toBeGreaterThan(0.5);
    expect(dots.centres.length).toBeGreaterThan(2000);
  });

  it('hides the dotted background without hiding anything else', () => {
    const settings = defaultSettings();
    settings.show.template = false;
    const scene = buildScene(dottedPage(), settings, new Set(), new Map());
    expect(scene.ops.map((op) => op.kind)).toEqual(['background']);
  });
});

describe('template spacing and counts', () => {
  it('runs an exact spacing from edge to edge and centres a leftover', () => {
    expect(spacingPositions(100, 25)).toEqual([0, 25, 50, 75, 100]);
    expect(spacingPositions(100, 30)).toEqual([5, 35, 65, 95]);
    expect(spacingPositions(100, 200)).toEqual([50]);
  });

  it('places lines and boxes inclusively at the page edges', () => {
    expect(linePositions(100, 2)).toEqual([0, 100]);
    expect(linePositions(100, 4).map((value) => value.toFixed(2))).toEqual([
      '0.00',
      '33.33',
      '66.67',
      '100.00',
    ]);
    expect(boxPositions(100, 3).map((value) => value.toFixed(2))).toEqual([
      '0.00',
      '33.33',
      '66.67',
      '100.00',
    ]);
  });

  it('draws a counted grid from edge to edge', () => {
    const settings = defaultSettings();
    settings.template.mode = 'grid';
    settings.template.sizing = 'count';
    settings.template.count.columns = 2;
    settings.template.count.rows = 3;
    const scene = buildScene(darkPage([]), settings, new Set(), new Map());
    const lines = scene.ops.find((op) => op.kind === 'lines');
    if (lines?.kind !== 'lines') throw new Error('Expected template lines');
    expect([...lines.segments]).toEqual([
      0, 0, 2100, 0, 0, 990, 2100, 990, 0, 1980, 2100, 1980, 0, 2970, 2100, 2970, 0, 0, 0, 2970,
      1050, 0, 1050, 2970, 2100, 0, 2100, 2970,
    ]);
  });

  it('draws counted ruled lines from edge to edge', () => {
    const settings = defaultSettings();
    settings.template.mode = 'lines';
    settings.template.sizing = 'count';
    settings.template.count.lines = 3;
    const scene = buildScene(darkPage([]), settings, new Set(), new Map());
    const lines = scene.ops.find((op) => op.kind === 'lines');
    if (lines?.kind !== 'lines') throw new Error('Expected template lines');
    expect([...lines.segments]).toEqual([0, 0, 2100, 0, 0, 1485, 2100, 1485, 0, 2970, 2100, 2970]);
  });

  it('uses separate vertical and horizontal spacing for a grid', () => {
    const settings = defaultSettings();
    settings.template.mode = 'grid';
    settings.template.useNoteSpacing = false;
    settings.template.spacing.horizontal = 300;
    settings.template.spacing.vertical = 200;
    const scene = buildScene(darkPage([]), settings, new Set(), new Map());
    const lines = scene.ops.find((op) => op.kind === 'lines');
    if (lines?.kind !== 'lines') throw new Error('Expected template lines');
    const xs = spacingPositions(2100, 300);
    const ys = spacingPositions(2970, 200);
    expect(lines.segments[1]).toBeCloseTo(ys[0], 5);
    expect(lines.segments[(ys.length - 1) * 4 + 1]).toBeCloseTo(ys.at(-1)!, 5);
    expect(lines.segments[ys.length * 4]).toBeCloseTo(xs[0], 5);
    expect(lines.segments[(ys.length + xs.length - 1) * 4]).toBeCloseTo(xs.at(-1)!, 5);
  });

  it('keeps a replacement spacing off the edge only when it does not fit', () => {
    const settings = defaultSettings();
    settings.template.mode = 'dots';
    settings.template.useNoteSpacing = false;
    settings.template.spacing.horizontal = 1000;
    settings.template.spacing.vertical = 1000;
    const scene = buildScene(darkPage([]), settings, new Set(), new Map());
    const dots = scene.ops.find((op) => op.kind === 'dots');
    if (dots?.kind !== 'dots') throw new Error('Expected dots');
    expect(dots.centres[0]).toBeCloseTo(50, 5);
    expect(dots.centres[1]).toBeCloseTo(485, 5);
  });

  it('keeps the note template padding for "as in the note"', () => {
    const page = darkPage([]);
    page.template!.properties.layoutType = 'LayoutDotted';
    const scene = buildScene(page, defaultSettings(), new Set(), new Map());
    const dots = scene.ops.find((op) => op.kind === 'dots');
    if (dots?.kind !== 'dots') throw new Error('Expected dots');
    expect(dots.centres[0]).toBeCloseTo(53.6, 1);
    expect(dots.centres[1]).toBeCloseTo(40.2, 1);
  });
});

describe('PDF pages', () => {
  const objects = [stroke('text', ObjectKind.Fountain, MOCHA_TEXT, 1)];

  function pdfPage(): Page {
    const page = darkPage(objects);
    page.pdf = { path: 'resource/content/book.pdf', pageIndex: 4 };
    page.template!.properties.layoutType = 'LayoutDotted';
    return page;
  }

  it('draws the PDF page over the page colour and under the template and ink', () => {
    const scene = buildScene(pdfPage(), defaultSettings(), new Set(), geometryFor(objects));
    const kinds = scene.ops.map((op) => op.kind);
    const pdfIndex = kinds.indexOf('pdfPage');
    expect(kinds.indexOf('background')).toBeLessThan(pdfIndex);
    expect(kinds.indexOf('dots')).toBeGreaterThan(pdfIndex);
    expect(kinds.indexOf('fill')).toBeGreaterThan(pdfIndex);
    expect(scene.ops[pdfIndex]).toEqual({
      kind: 'pdfPage',
      path: 'resource/content/book.pdf',
      pageIndex: 4,
      rect: { left: 0, top: 0, right: 2100, bottom: 2970 },
    });
  });

  it('hides the PDF page on its own, keeping the template', () => {
    const settings = defaultSettings();
    settings.show.pdf = false;
    const scene = buildScene(pdfPage(), settings, new Set(), geometryFor(objects));
    const kinds = scene.ops.map((op) => op.kind);
    expect(kinds).not.toContain('pdfPage');
    expect(kinds).toContain('dots');
  });

  it('keeps ink lightness in print mode while the PDF page shows', () => {
    const settings = defaultSettings();
    settings.color.printMode = 'print';
    expect(lightness(inkColours(pdfPage(), settings).get('text')!)).toBeGreaterThan(0.8);
    settings.show.pdf = false;
    expect(lightness(inkColours(pdfPage(), settings).get('text')!)).toBeLessThan(0.2);
  });
});

describe('filters', () => {
  const objects = [
    stroke('blue-calligraphy', ObjectKind.Calligraphy, MOCHA_BLUE, 1),
    stroke('text-calligraphy', ObjectKind.Calligraphy, MOCHA_TEXT, 2),
    stroke('highlighter', ObjectKind.Highlighter, 0x80f9e2af, 3),
    stroke('erased', ObjectKind.Fountain, MOCHA_TEXT, 4, true),
  ];
  const page = darkPage(objects);

  it('hides erased ink by default', () => {
    expect([...inkColours(page, defaultSettings()).keys()]).not.toContain('erased');
  });

  it('can show erased ink in red', () => {
    const settings = defaultSettings();
    settings.erased = 'highlight';
    expect(inkColours(page, settings).get('erased')).toEqual(ERASED_HIGHLIGHT);
  });

  it('removes a whole pen kind', () => {
    const settings = defaultSettings();
    settings.hiddenKinds = [ObjectKind.Highlighter];
    expect([...inkColours(page, settings).keys()]).toEqual([
      'blue-calligraphy',
      'text-calligraphy',
    ]);
  });

  it('removes one colour of one pen', () => {
    const settings = defaultSettings();
    settings.hiddenGroups = [groupKey(objects[0])];
    expect([...inkColours(page, settings).keys()]).toEqual(['text-calligraphy', 'highlighter']);
  });

  it('remaps ink colours and keeps their alpha', () => {
    const settings = defaultSettings();
    settings.color.remap['ink:#f9e2af'] = '#000000';
    const highlighter = inkColours(page, settings).get('highlighter')!;
    expect(highlighter).toMatchObject({ r: 0, g: 0, b: 0 });
    expect(highlighter.a).toBeCloseTo(0x80 / 255, 5);
  });
});
