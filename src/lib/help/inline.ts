/**
 * Inline markup in help text: [[Ctrl+G]] for a key, `code` for a path or name, and **bold** for a
 * control. The parser returns tokens so the dialog can render real elements without raw HTML.
 */

export type InlineToken =
  | { kind: 'text'; text: string }
  | { kind: 'key'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'strong'; text: string };

/** One pass over `[[key]]`, `` `code` `` and `**strong**`; anything else stays as text. */
const INLINE_PATTERN = /\[\[([^\]]+)\]\]|`([^`]+)`|\*\*([^*]+)\*\*/g;

export function parseInline(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let cursor = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    const start = match.index ?? 0;
    if (start > cursor) tokens.push({ kind: 'text', text: text.slice(cursor, start) });
    if (match[1] !== undefined) tokens.push({ kind: 'key', text: match[1] });
    else if (match[2] !== undefined) tokens.push({ kind: 'code', text: match[2] });
    else if (match[3] !== undefined) tokens.push({ kind: 'strong', text: match[3] });
    cursor = start + match[0].length;
  }
  if (cursor < text.length) tokens.push({ kind: 'text', text: text.slice(cursor) });
  return tokens;
}

/** The same text without markup, for search and snippets. */
export function inlineText(text: string): string {
  return parseInline(text)
    .map((token) => token.text)
    .join('');
}
