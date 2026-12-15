/**
 * Finding a help topic: every word typed has to start a word in the topic's title, keywords or
 * text (so "conflict" finds Where your edits go and "shortcut" finds Keyboard shortcuts). Topics
 * whose title or keywords match come first; each result carries a short piece of its text around
 * the first match.
 */
import { inlineText } from './inline';
import type { HelpBlock, HelpTopic, ShortcutRow } from './types';

export interface HelpSearchResult {
  topic: HelpTopic;
  /** A short piece of the topic around the first matching word, with ellipses where cut. */
  snippet: string;
  score: number;
}

const SNIPPET_BEFORE = 50;
const SNIPPET_AFTER = 112;
const TITLE_SCORE = 10;
const KEYWORD_SCORE = 6;
const SHORTCUT_SCORE = 14;
const MAX_SHORTCUT_ROWS = 2;
const BODY_SCORE = 1;
const MAX_BODY_SCORE = 4;

/** Lowercase words and numbers; "+" and punctuation split words, so "Ctrl+G" becomes ctrl and g. */
function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Every piece of text a block shows, in reading order, for search and snippets. */
function blockTexts(block: HelpBlock): string[] {
  switch (block.kind) {
    case 'heading':
    case 'p':
      return [inlineText(block.text)];
    case 'list':
      return block.items.map(inlineText);
    case 'steps':
      return block.items.flatMap((item) => [inlineText(item.title), inlineText(item.text)]);
    case 'definitions':
      return block.items.flatMap((item) => [inlineText(item.term), inlineText(item.text)]);
    case 'shortcuts':
      return block.groups.flatMap((group) => [
        group.title,
        ...group.shortcuts.flatMap((shortcut) => [shortcut.label, shortcut.keys.join('+')]),
      ]);
    case 'callout':
      return [block.title, ...(block.text ? [block.text] : []), ...(block.items ?? [])].map(
        inlineText,
      );
    case 'code':
      return [block.label, block.text].filter((text): text is string => Boolean(text));
    case 'tabs':
      // Every platform's instructions are searchable, whichever tab is open.
      return [
        block.label,
        ...block.tabs.flatMap((tab) => [tab.label, ...tab.blocks.flatMap(blockTexts)]),
      ];
    case 'figure':
      return [inlineText(block.caption)];
    case 'cards':
      return [];
  }
}

/** The topic's readable text, as paragraphs for snippet building. */
export function topicParagraphs(topic: HelpTopic): string[] {
  return [topic.summary, ...topic.blocks.flatMap(blockTexts)].filter((text) => text.length > 0);
}

/** All of a topic's text, for tests and plain-text search. */
export function topicText(topic: HelpTopic): string {
  return [topic.title, ...topic.keywords, ...topicParagraphs(topic)].join(' ');
}

/** Shortcut rows whose keys contain every typed word, so "ctrl+g" ranks Keyboard shortcuts first. */
function shortcutMatches(topic: HelpTopic, queryWords: readonly string[]): number {
  const rows: ShortcutRow[] = topic.blocks.flatMap((block) =>
    block.kind === 'shortcuts' ? block.groups.flatMap((group) => group.shortcuts) : [],
  );
  return rows.filter((row) => {
    const keyWords = words(row.keys.join(' '));
    return queryWords.every((queryWord) => keyWords.some((word) => word.startsWith(queryWord)));
  }).length;
}

function countMatches(textWords: readonly string[], queryWords: readonly string[]): number {
  let count = 0;
  for (const queryWord of queryWords) {
    if (textWords.some((word) => word.startsWith(queryWord))) count++;
  }
  return count;
}

/** Where the first query word starts in a paragraph, at a word boundary, or -1. */
function firstMatchIndex(paragraph: string, queryWords: readonly string[]): number {
  const pattern = new RegExp(`\\b(?:${queryWords.map(escapePattern).join('|')})`, 'i');
  const match = pattern.exec(paragraph);
  return match ? match.index : -1;
}

function escapePattern(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A piece of `paragraph` around `index`, cut at spaces so words are not split. */
function excerpt(paragraph: string, index: number): string {
  const start = Math.max(0, index - SNIPPET_BEFORE);
  const end = Math.min(paragraph.length, index + SNIPPET_AFTER);
  let piece = paragraph.slice(start, end);
  if (start > 0) {
    const space = piece.indexOf(' ');
    piece = space >= 0 && space < 24 ? `…${piece.slice(space + 1)}` : `…${piece}`;
  }
  if (end < paragraph.length) {
    const space = piece.lastIndexOf(' ');
    piece = space > piece.length - 24 ? `${piece.slice(0, space)}…` : `${piece}…`;
  }
  return piece.trim();
}

function snippetFor(topic: HelpTopic, queryWords: readonly string[]): string {
  const paragraphs = topicParagraphs(topic);
  const matching = paragraphs.find((paragraph) => firstMatchIndex(paragraph, queryWords) >= 0);
  if (!matching) return excerpt(topic.summary, 0);
  return excerpt(matching, firstMatchIndex(matching, queryWords));
}

/** Topics matching every word of `query`, best first. An empty query has no results. */
export function searchHelp(topics: readonly HelpTopic[], query: string): HelpSearchResult[] {
  const queryWords = words(query);
  if (queryWords.length === 0) return [];
  const results: HelpSearchResult[] = [];
  for (const topic of topics) {
    const titleWords = words(topic.title);
    const keywordWords = words(topic.keywords.join(' '));
    const paragraphWords = topicParagraphs(topic).flatMap(words);
    const titleMatches = countMatches(titleWords, queryWords);
    const keywordMatches = countMatches(keywordWords, queryWords);
    const bodyMatches = countMatches(paragraphWords, queryWords);
    // Every word has to appear somewhere in the topic.
    const matchedWords = new Set<string>();
    for (const queryWord of queryWords) {
      const inTopic = [...titleWords, ...keywordWords, ...paragraphWords].some((word) =>
        word.startsWith(queryWord),
      );
      if (inTopic) matchedWords.add(queryWord);
    }
    if (matchedWords.size < queryWords.length) continue;
    const score =
      titleMatches * TITLE_SCORE +
      keywordMatches * KEYWORD_SCORE +
      Math.min(shortcutMatches(topic, queryWords), MAX_SHORTCUT_ROWS) * SHORTCUT_SCORE +
      Math.min(bodyMatches, MAX_BODY_SCORE) * BODY_SCORE;
    results.push({ topic, snippet: snippetFor(topic, queryWords), score });
  }
  return results.sort((first, second) => second.score - first.score);
}
