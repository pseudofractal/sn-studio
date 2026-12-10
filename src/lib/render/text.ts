/**
 * Text boxes and tag labels as draw operations, and their line layout.
 *
 * Layout follows Android's `StaticLayout`, which the app uses: lines wrap at spaces to the box
 * width (a word longer than the line is split between characters), a line is as tall as the
 * largest ascent plus descent of its fonts, every line but the last is stretched by the spacing
 * multiplier, and font padding adds the font's bounding box above the first line and below the
 * last. Widths come from a `measure` function so every back end can share one layout.
 */
import type { Rect } from '../format/note';
import type { TextAlign } from '../format/richText';
import type { Rgba } from '../edit/color';
import { fontMetrics, type FontChoice } from './fonts';

export interface StyledRun {
  text: string;
  font: FontChoice;
  color: Rgba;
  underline: boolean;
  strikethrough: boolean;
}

export interface TextParagraph {
  align: TextAlign;
  runs: StyledRun[];
}

export interface TextOp {
  kind: 'text';
  uuid: string;
  /** The box: lines wrap at its width; `vertical` places them in its height. */
  rect: Rect;
  /** Font size in page units. */
  size: number;
  /** Line spacing multiplier. */
  spacing: number;
  /** `top` starts at the box's top edge with font padding (text boxes); `middle` centres (tags). */
  vertical: 'top' | 'middle';
  paragraphs: TextParagraph[];
  /** Layer label for SVG export. */
  layer: string;
}

export interface PlacedRun extends StyledRun {
  /** Left end of the run in page units. */
  x: number;
  width: number;
}

export interface TextLine {
  baseline: number;
  runs: PlacedRun[];
}

/** Height of a strikethrough's centre above the baseline, in ems: about half the x-height of every bundled font. */
const STRIKE_HEIGHT = 0.25;

/** Advance width of `text` set in `font`, in ems. */
export type MeasureEm = (text: string, font: FontChoice) => number;

/** Pieces a line may break between: a word with the spaces after it. */
interface Piece {
  run: StyledRun;
  word: string;
  spaces: string;
}

function pieces(runs: StyledRun[]): Piece[] {
  const result: Piece[] = [];
  for (const run of runs) {
    for (const match of run.text.matchAll(/([^ ]*)( *)/g)) {
      if (match[0] === '') continue;
      result.push({ run, word: match[1], spaces: match[2] });
    }
  }
  return result;
}

interface Fragment {
  run: StyledRun;
  text: string;
}

/** Split a word that does not fit on a line of its own, between characters. */
function splitWord(piece: Piece, maxWidth: number, width: (text: string) => number): Fragment[] {
  const fragments: Fragment[] = [];
  let current = '';
  for (const character of piece.word) {
    if (current && width(current + character) > maxWidth) {
      fragments.push({ run: piece.run, text: current });
      current = '';
    }
    current += character;
  }
  fragments.push({ run: piece.run, text: current + piece.spaces });
  return fragments;
}

/** Greedy line filling: each line holds fragments in order. */
function wrap(paragraph: TextParagraph, maxWidth: number, measure: (fragment: Fragment) => number) {
  const lines: Fragment[][] = [];
  let line: Fragment[] = [];
  let lineWidth = 0;
  const widthOf = (run: StyledRun) => (text: string) => measure({ run, text });
  for (const piece of pieces(paragraph.runs)) {
    const wordWidth = measure({ run: piece.run, text: piece.word });
    const fitsHere = lineWidth + wordWidth <= maxWidth;
    if (!fitsHere && line.length > 0) {
      lines.push(line);
      line = [];
      lineWidth = 0;
    }
    if (wordWidth > maxWidth) {
      const fragments = splitWord(piece, maxWidth, widthOf(piece.run));
      for (const fragment of fragments.slice(0, -1)) lines.push([fragment]);
      const last = fragments[fragments.length - 1];
      line = [last];
      lineWidth = measure(last);
      continue;
    }
    line.push({ run: piece.run, text: piece.word + piece.spaces });
    lineWidth += measure({ run: piece.run, text: piece.word + piece.spaces });
  }
  lines.push(line);
  return lines;
}

/** Merge neighbouring fragments of the same run so each is drawn in one call. */
function mergeFragments(fragments: Fragment[]): Fragment[] {
  const merged: Fragment[] = [];
  for (const fragment of fragments) {
    const previous = merged[merged.length - 1];
    if (previous && previous.run === fragment.run) previous.text += fragment.text;
    else merged.push({ ...fragment });
  }
  return merged;
}

interface LineMetrics {
  ascent: number;
  descent: number;
  top: number;
  bottom: number;
}

function lineMetrics(
  runs: StyledRun[],
  fallback: StyledRun | undefined,
  size: number,
): LineMetrics {
  const fonts = (runs.length ? runs : fallback ? [fallback] : []).map((run) =>
    fontMetrics(run.font.family),
  );
  if (fonts.length === 0) fonts.push(fontMetrics(null));
  return {
    ascent: size * Math.max(...fonts.map((metrics) => metrics.ascent)),
    descent: size * Math.max(...fonts.map((metrics) => metrics.descent)),
    top: size * Math.max(...fonts.map((metrics) => metrics.top)),
    bottom: size * Math.max(...fonts.map((metrics) => metrics.bottom)),
  };
}

/** Lines with their baselines and the position of every run, in page units. */
export function layoutText(op: TextOp, measureEm: MeasureEm): TextLine[] {
  const { rect, size } = op;
  const maxWidth = rect.right - rect.left;
  const measure = (fragment: Fragment) => measureEm(fragment.text, fragment.run.font) * size;
  let previousRun: StyledRun | undefined;
  const lines: { fragments: Fragment[]; align: TextAlign; metrics: LineMetrics }[] = [];
  for (const paragraph of op.paragraphs) {
    for (const fragments of wrap(paragraph, maxWidth, measure)) {
      const runs = fragments.map((fragment) => fragment.run);
      // An empty line is as tall as the text before it.
      const metrics = lineMetrics(runs, previousRun ?? op.paragraphs[0]?.runs[0], size);
      lines.push({ fragments: mergeFragments(fragments), align: paragraph.align, metrics });
      previousRun = runs[runs.length - 1] ?? previousRun;
    }
  }
  if (lines.length === 0) return [];

  const heights = lines.map(({ metrics }) => metrics.ascent + metrics.descent);
  let y: number;
  if (op.vertical === 'middle') {
    const spacedHeight = heights.reduce(
      (sum, height, index) => sum + (index === heights.length - 1 ? height : height * op.spacing),
      0,
    );
    y = (rect.top + rect.bottom) / 2 - spacedHeight / 2;
  } else {
    const first = lines[0].metrics;
    y = rect.top + (first.top - first.ascent);
  }

  return lines.map(({ fragments, align, metrics }, index) => {
    const baseline = y + metrics.ascent;
    y += heights[index] * op.spacing;
    // Spaces at the end of a line take no room when aligning it.
    const texts = fragments.map((fragment, fragmentIndex) =>
      fragmentIndex === fragments.length - 1 ? fragment.text.replace(/ +$/, '') : fragment.text,
    );
    const widths = texts.map((text, fragmentIndex) =>
      measure({ run: fragments[fragmentIndex].run, text }),
    );
    const advances = fragments.map(measure);
    const free = maxWidth - widths.reduce((sum, width) => sum + width, 0);
    let x = rect.left + (align === 'right' ? free : align === 'center' ? free / 2 : 0);
    const runs: PlacedRun[] = [];
    fragments.forEach((fragment, fragmentIndex) => {
      const text = texts[fragmentIndex];
      if (text) runs.push({ ...fragment.run, text, x, width: widths[fragmentIndex] });
      x += advances[fragmentIndex];
    });
    return { baseline, runs };
  });
}

/** Underline and strikethrough bars of a placed run: [left, top, right, bottom]. */
export function decorationBars(run: PlacedRun, baseline: number, size: number): Rect[] {
  const metrics = fontMetrics(run.font.family);
  const thickness = metrics.underlineThickness * size;
  const bars: Rect[] = [];
  const bar = (centre: number) => ({
    left: run.x,
    top: centre - thickness / 2,
    right: run.x + run.width,
    bottom: centre + thickness / 2,
  });
  if (run.underline) bars.push(bar(baseline + metrics.underlineOffset * size));
  if (run.strikethrough) bars.push(bar(baseline - STRIKE_HEIGHT * size));
  return bars;
}
