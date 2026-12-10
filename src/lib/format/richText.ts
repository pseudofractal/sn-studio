/**
 * The formatted text of a text box (field 22), read into paragraphs of styled runs.
 *
 * The app writes a small HTML subset: `<div align>` blocks, `<br/>`, `<b>`, `<i>`, `<u>` and
 * `<font face>`, after a `<version>` marker. Whitespace collapses as Android's `Html.fromHtml`
 * collapses it: runs of spaces and newlines become one space, and none starts a line. A few more
 * common tags (`<p>`, `<span style>`, `<strong>`, `<em>`, `<s>`, `<font color>`) are read the same
 * way in case other app versions write them; anything else keeps its text and loses its tag.
 */

export interface TextRun {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  /** `<font face>`, or null for the box's own font. */
  face: string | null;
  /** `<font color>` as ARGB, or null for the box's colour. */
  argb: number | null;
}

export type TextAlign = 'left' | 'right' | 'center';

export interface Paragraph {
  /** From the enclosing block's `align`, or null for the box's alignment. */
  align: TextAlign | null;
  runs: TextRun[];
}

interface RunStyle {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  face: string | null;
  argb: number | null;
}

const PLAIN: RunStyle = {
  bold: false,
  italic: false,
  underline: false,
  strikethrough: false,
  face: null,
  argb: null,
};

const BLOCK_TAGS = new Set(['div', 'p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote']);
const IGNORED_CONTENT_TAGS = new Set(['version', 'style', 'script', 'head', 'title']);
const TOKEN = /<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>|<!--[\s\S]*?-->|([^<]+)|(<)/g;
const ATTRIBUTE = /([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};
const OPAQUE = 0xff000000;

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const code =
        entity[1] === 'x' || entity[1] === 'X'
          ? parseInt(entity.slice(2), 16)
          : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function attributes(text: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const match of text.matchAll(ATTRIBUTE)) {
    found.set(match[1].toLowerCase(), decodeEntities(match[2] ?? match[3] ?? match[4] ?? ''));
  }
  return found;
}

/** `#rgb` or `#rrggbb` as opaque ARGB; null for anything else (named colours are not used). */
export function parseCssColor(value: string): number | null {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim())?.[1];
  if (!hex) return null;
  const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex;
  return (OPAQUE | parseInt(full, 16)) >>> 0;
}

function parseAlign(value: string | undefined): TextAlign | null {
  const align = value?.trim().toLowerCase();
  if (align === 'left' || align === 'right' || align === 'center') return align;
  if (align === 'centre' || align === 'middle') return 'center';
  return null;
}

function styleDeclarations(text: string | undefined): Map<string, string> {
  const declarations = new Map<string, string>();
  for (const part of (text ?? '').split(';')) {
    const colon = part.indexOf(':');
    if (colon < 0) continue;
    declarations.set(part.slice(0, colon).trim().toLowerCase(), part.slice(colon + 1).trim());
  }
  return declarations;
}

function styleFor(tag: string, attrs: Map<string, string>, parent: RunStyle): RunStyle {
  const style = { ...parent };
  if (tag === 'b' || tag === 'strong') style.bold = true;
  if (tag === 'i' || tag === 'em' || tag === 'cite' || tag === 'dfn') style.italic = true;
  if (tag === 'u' || tag === 'ins') style.underline = true;
  if (tag === 's' || tag === 'strike' || tag === 'del') style.strikethrough = true;
  if (tag === 'font') {
    const face = attrs.get('face')?.trim();
    if (face) style.face = face;
    const color = attrs.get('color');
    if (color) style.argb = parseCssColor(color) ?? style.argb;
  }
  const css = styleDeclarations(attrs.get('style'));
  const weight = css.get('font-weight');
  if (weight) style.bold = weight === 'bold' || Number(weight) >= 600;
  const fontStyle = css.get('font-style');
  if (fontStyle) style.italic = fontStyle === 'italic' || fontStyle === 'oblique';
  const decoration = css.get('text-decoration') ?? css.get('text-decoration-line');
  if (decoration?.includes('underline')) style.underline = true;
  if (decoration?.includes('line-through')) style.strikethrough = true;
  const color = css.get('color');
  if (color) style.argb = parseCssColor(color) ?? style.argb;
  const family = css.get('font-family');
  if (family)
    style.face = family
      .split(',')[0]
      .trim()
      .replace(/^["']|["']$/g, '');
  return style;
}

/** Paragraphs separated by line breaks; `<br>` and block boundaries both end a paragraph. */
export function parseRichText(html: string): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  let current: Paragraph = { align: null, runs: [] };
  let blockAlign: TextAlign | null = null;
  const alignStack: (TextAlign | null)[] = [];
  const styleStack: { tag: string; style: RunStyle }[] = [];
  let ignoredDepth = 0;
  // A line starts without whitespace, and whitespace never repeats.
  let lastWasSpace = true;

  const style = () => styleStack[styleStack.length - 1]?.style ?? PLAIN;
  const isEmpty = (paragraph: Paragraph) => paragraph.runs.every((run) => run.text === '');
  const endLine = () => {
    paragraphs.push(current);
    current = { align: blockAlign, runs: [] };
    lastWasSpace = true;
  };
  const endBlock = () => {
    if (!isEmpty(current)) endLine();
    else current.align = blockAlign;
  };
  const addText = (raw: string) => {
    let text = '';
    for (const character of decodeEntities(raw)) {
      const isSpace = /[ \t\n\r\f]/.test(character);
      if (isSpace) {
        if (!lastWasSpace) text += ' ';
        lastWasSpace = true;
      } else {
        text += character;
        lastWasSpace = false;
      }
    }
    if (!text) return;
    const runStyle = style();
    const previous = current.runs[current.runs.length - 1];
    const sameStyle =
      previous &&
      (Object.keys(PLAIN) as (keyof RunStyle)[]).every((key) => previous[key] === runStyle[key]);
    if (sameStyle) previous.text += text;
    else current.runs.push({ text, ...runStyle });
  };

  for (const match of html.matchAll(TOKEN)) {
    const [, closing, rawName, attributeText, selfClosing, text, strayBracket] = match;
    if (text !== undefined || strayBracket !== undefined) {
      if (ignoredDepth === 0) addText(text ?? strayBracket);
      continue;
    }
    if (rawName === undefined) continue; // a comment
    const tag = rawName.toLowerCase();
    if (IGNORED_CONTENT_TAGS.has(tag)) {
      if (!selfClosing) ignoredDepth = Math.max(0, ignoredDepth + (closing ? -1 : 1));
      continue;
    }
    if (tag === 'br') {
      endLine();
      continue;
    }
    if (BLOCK_TAGS.has(tag)) {
      if (closing) {
        endBlock();
        blockAlign = alignStack.pop() ?? null;
        current.align = blockAlign;
      } else {
        endBlock();
        alignStack.push(blockAlign);
        const attrs = attributes(attributeText);
        const align =
          parseAlign(attrs.get('align')) ??
          parseAlign(styleDeclarations(attrs.get('style')).get('text-align'));
        blockAlign = align ?? blockAlign;
        current.align = blockAlign;
        if (selfClosing) {
          blockAlign = alignStack.pop() ?? null;
          current.align = blockAlign;
        }
      }
      continue;
    }
    if (closing) {
      const index = styleStack.map((entry) => entry.tag).lastIndexOf(tag);
      if (index >= 0) styleStack.length = index;
      continue;
    }
    if (!selfClosing)
      styleStack.push({ tag, style: styleFor(tag, attributes(attributeText), style()) });
  }
  if (!isEmpty(current)) paragraphs.push(current);
  // Trailing spaces at the end of a line are not drawn.
  for (const paragraph of paragraphs) {
    const last = paragraph.runs[paragraph.runs.length - 1];
    if (last) last.text = last.text.replace(/ +$/, '');
    paragraph.runs = paragraph.runs.filter((run) => run.text !== '');
  }
  return paragraphs;
}

/** Plain text (field 10) as paragraphs, for text boxes without HTML. */
export function plainParagraphs(text: string): Paragraph[] {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
  return lines.map((line) => ({
    align: null,
    runs: line ? [{ text: line, ...PLAIN }] : [],
  }));
}
