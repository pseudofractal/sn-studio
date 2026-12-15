import { describe, expect, it } from 'vitest';
import { fuzzyFilter, fuzzyScore } from '../src/lib/fuzzy';

describe('fuzzy search', () => {
  it('matches characters in order, ignoring case and spaces', () => {
    expect(fuzzyScore('numrel', 'Numerical Relativity')).not.toBeNull();
    expect(fuzzyScore('NUM REL', 'Numerical Relativity')).not.toBeNull();
    expect(fuzzyScore('relnum', 'Numerical Relativity')).toBeNull();
  });

  it('ranks word starts and runs first, keeping order among equals', () => {
    const titles = ['Inner workings', 'Numerical Relativity', 'Thesis', 'Numerical Relativity II'];
    expect(fuzzyFilter(titles, 'nr', (title) => title)).toEqual([
      'Numerical Relativity',
      'Numerical Relativity II',
      'Inner workings',
    ]);
  });

  it('keeps everything, in order, for an empty query', () => {
    expect(fuzzyFilter(['b', 'a'], '  ', (title) => title)).toEqual(['b', 'a']);
  });
});
