/** Points for each matched character, and extra for matches that read like the start of a word. */
const MATCH_POINTS = 1;
const RUN_BONUS = 2;
const WORD_START_BONUS = 3;
const WORD_BREAK = /[\s_\-./()[\],]/;

/**
 * How well `query` matches `text` as a fuzzy search: its characters in order, not necessarily
 * together, ignoring case and spaces in the query. Higher is better; null when it does not match.
 * Matches in a run, and at the start of words, score more, so "nr" ranks "Numerical Relativity"
 * above "Inner workings".
 */
export function fuzzyScore(query: string, text: string): number | null {
  const wanted = query.toLowerCase().replace(/\s+/g, '');
  if (!wanted) return 0;
  const haystack = text.toLowerCase();
  let score = 0;
  let from = 0;
  let previous = -2;
  for (const character of wanted) {
    const at = haystack.indexOf(character, from);
    if (at < 0) return null;
    score += MATCH_POINTS;
    if (at === previous + 1) score += RUN_BONUS;
    if (at === 0 || WORD_BREAK.test(haystack[at - 1])) score += WORD_START_BONUS;
    previous = at;
    from = at + 1;
  }
  return score;
}

/** The items that match `query`, best first; equal scores keep their order. All for an empty query. */
export function fuzzyFilter<T>(
  items: readonly T[],
  query: string,
  textOf: (item: T) => string,
): T[] {
  if (!query.trim()) return [...items];
  return items
    .map((item, index) => ({ item, index, score: fuzzyScore(query, textOf(item)) }))
    .filter((entry): entry is { item: T; index: number; score: number } => entry.score !== null)
    .sort((first, second) => second.score - first.score || first.index - second.index)
    .map((entry) => entry.item);
}
