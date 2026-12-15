/** Finding words in a notebook's PDF and typed text. */
import { describe, expect, it } from 'vitest';
import { findInPages, matchTitles, type PageText } from '../src/lib/reading/search';

const pages: PageText[] = [
  { pageIndex: 4, source: 'typed', text: 'Check the gauge choice again' },
  {
    pageIndex: 1,
    source: 'pdf',
    text: 'The lapse and shift carry the\ngauge freedom of the 3+1 split. A poor gauge leads to trouble.',
  },
];

describe('findInPages', () => {
  it('finds words across line breaks, in page order, ignoring case', () => {
    const hits = findInPages(pages, 'THE GAUGE', 10);
    expect(hits.map((hit) => [hit.pageIndex, hit.source])).toEqual([
      [1, 'pdf'],
      [4, 'typed'],
    ]);
    expect(hits[0].match).toBe('the gauge');
    expect(hits[0].before).toBe('The lapse and shift carry ');
    expect(hits[0].after).toBe(' freedom of the 3+1 split. A poor gauge…');
  });

  it('lists several hits on a page and stops at the limit', () => {
    expect(findInPages(pages, 'gauge', 10)).toHaveLength(3);
    expect(findInPages(pages, 'gauge', 2)).toHaveLength(2);
  });

  it('marks context cut short', () => {
    const long = 'word '.repeat(30) + 'target ' + 'word '.repeat(30);
    const [hit] = findInPages([{ pageIndex: 0, source: 'pdf', text: long }], 'target', 1);
    expect(hit.before.startsWith('…')).toBe(true);
    expect(hit.after.endsWith('…')).toBe(true);
  });

  it('finds nothing for an empty query', () => {
    expect(findInPages(pages, '   ', 10)).toEqual([]);
  });
});

describe('matchTitles', () => {
  const headings = [
    'Global Poincaré transformations',
    '1 Introduction',
    'Signal-to-noise ratio',
    'Noise of the detector',
    'Introducing gauge choices',
  ];
  const match = (query: string) => matchTitles(headings, query, (title) => title);

  it('matches words at the start of title words, not letters scattered through a title', () => {
    expect(match('intro')).toEqual(['1 Introduction', 'Introducing gauge choices']);
  });

  it('needs every word, ranks titles with the words in typed order first', () => {
    expect(match('noise signal')).toEqual(['Signal-to-noise ratio']);
    expect(match('noise')).toEqual(['Signal-to-noise ratio', 'Noise of the detector']);
    expect(match('gauge intro')).toEqual(['Introducing gauge choices']);
    expect(match('detector noise')).toEqual(['Noise of the detector']);
  });

  it('ignores case and accents, and matches nothing for an empty query', () => {
    expect(match('POINCARE')).toEqual(['Global Poincaré transformations']);
    expect(match('  ')).toEqual([]);
  });
});
