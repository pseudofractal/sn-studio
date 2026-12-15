/**
 * Finding words in a notebook: the text of its PDF pages and of the text boxes typed on it.
 * Handwriting is not searched; it has no text.
 */

/** Where a page's text comes from. */
export type TextSource = 'pdf' | 'typed';

/** The searchable text of one page from one source. */
export interface PageText {
  /** The page's index in its notebook. */
  pageIndex: number;
  source: TextSource;
  text: string;
}

/** One place the words were found, with the text around them. */
export interface SearchHit {
  pageIndex: number;
  source: TextSource;
  before: string;
  match: string;
  after: string;
}

/** How much text is shown on each side of a hit. */
const CONTEXT_CHARACTERS = 40;
/** Hits listed per page and source; more on the same page add little. */
const HITS_PER_PAGE = 3;

/** Text with every run of white space as one space, for matching across line breaks. */
export function normaliseSpace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** The context before a hit, cut at a word boundary and marked as cut. */
function leadingContext(text: string, end: number): string {
  const start = Math.max(0, end - CONTEXT_CHARACTERS);
  if (start === 0) return text.slice(0, end);
  const wordStart = text.indexOf(' ', start);
  const cutAt = wordStart >= 0 && wordStart < end ? wordStart + 1 : start;
  return `…${text.slice(cutAt, end)}`;
}

/** The context after a hit, cut at a word boundary and marked as cut. */
function trailingContext(text: string, start: number): string {
  const end = start + CONTEXT_CHARACTERS;
  if (end >= text.length) return text.slice(start);
  const wordEnd = text.lastIndexOf(' ', end);
  const cutAt = wordEnd > start ? wordEnd : end;
  return `${text.slice(start, cutAt)}…`;
}

/**
 * Every place `query` appears in `pages`, in page order, ignoring case and line breaks. At most
 * `limit` hits are returned; an empty query finds nothing.
 */
export function findInPages(pages: readonly PageText[], query: string, limit: number): SearchHit[] {
  const needle = normaliseSpace(query).toLocaleLowerCase();
  if (!needle) return [];
  const hits: SearchHit[] = [];
  const ordered = [...pages].sort((first, second) => first.pageIndex - second.pageIndex);
  for (const page of ordered) {
    const text = normaliseSpace(page.text);
    const haystack = text.toLocaleLowerCase();
    let from = 0;
    for (let count = 0; count < HITS_PER_PAGE; count++) {
      const at = haystack.indexOf(needle, from);
      if (at < 0) break;
      const end = at + needle.length;
      hits.push({
        pageIndex: page.pageIndex,
        source: page.source,
        before: leadingContext(text, at),
        match: text.slice(at, end),
        after: trailingContext(text, end),
      });
      if (hits.length >= limit) return hits;
      from = end;
    }
  }
  return hits;
}

/** Splits text into lower-case words without accents, so "Poincaré" matches "poincare". */
function plainWords(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * The items whose titles hold every word of `query`, best first. Each query word must start a
 * word of the title ("intro" finds "Introduction", not "Global Poincaré transformations"); titles
 * where the words come in the order typed rank first, then the original order is kept.
 */
export function matchTitles<T>(
  items: readonly T[],
  query: string,
  titleOf: (item: T) => string,
): T[] {
  const wanted = plainWords(query);
  if (!wanted.length) return [];
  const ranked: { item: T; index: number; isInOrder: boolean }[] = [];
  items.forEach((item, index) => {
    const titleWords = plainWords(titleOf(item));
    const positions = wanted.map((word) => titleWords.findIndex((each) => each.startsWith(word)));
    if (positions.includes(-1)) return;
    const isInOrder = positions.every((at, step) => step === 0 || at > positions[step - 1]);
    ranked.push({ item, index, isInOrder });
  });
  return ranked
    .sort(
      (first, second) =>
        Number(second.isInOrder) - Number(first.isInOrder) || first.index - second.index,
    )
    .map((entry) => entry.item);
}
