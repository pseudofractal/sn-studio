/**
 * The setup guide as it is shown, turned into Markdown to paste into a chat or an agent. Built
 * from the page itself, so the copy always matches what is on screen for this computer.
 *
 * Elements mark what they are with data attributes:
 * - `data-guide-step` on each numbered step; its first heading becomes "## Step N: …".
 * - `data-guide-code` on a command block: the text to copy (secrets replaced), with
 *   `data-guide-language` for the code fence.
 * - `data-guide-url` on a link, which is a button in the app.
 * - `data-guide-skip` on anything left out. Buttons without a URL, inputs and tab lists are left
 *   out as well: they do nothing outside the app.
 */

const SKIPPED_SELECTOR = '[data-guide-skip], [role="tablist"], input, select, textarea, svg';

/** Inline content: text with bold, code and links, whitespace collapsed. */
function inline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? '').replace(/\s+/g, ' ');
  if (!(node instanceof HTMLElement) || node.matches(SKIPPED_SELECTOR)) return '';
  const url = node.dataset.guideUrl;
  if (url) return `[${inlineChildren(node).trim()}](${url})`;
  if (node.tagName === 'BUTTON') return '';
  const content = inlineChildren(node);
  if (node.tagName === 'STRONG') return `**${content.trim()}**`;
  if (node.tagName === 'CODE') return `\`${node.textContent ?? ''}\``;
  return content;
}

function inlineChildren(element: Element): string {
  return [...element.childNodes].map(inline).join('');
}

function isBlock(node: Node): boolean {
  if (!(node instanceof HTMLElement)) return false;
  if (node.dataset.guideCode !== undefined) return true;
  return [
    'P',
    'OL',
    'UL',
    'LI',
    'DIV',
    'SECTION',
    'DETAILS',
    'SUMMARY',
    'H2',
    'H3',
    'PRE',
  ].includes(node.tagName);
}

interface Context {
  /** Count of steps so far, for "Step N". */
  steps: { count: number };
  /** Indentation for nested list content. */
  indent: string;
}

function fence(element: HTMLElement, indent: string): string {
  const language = element.dataset.guideLanguage ?? '';
  const lines = [
    `\`\`\`${language}`,
    ...(element.dataset.guideCode ?? '').trimEnd().split('\n'),
    '```',
  ];
  return lines.map((line) => (line ? indent + line : '')).join('\n');
}

function list(element: HTMLElement, context: Context): string {
  const isOrdered = element.tagName === 'OL';
  const items = [...element.children].filter(
    (child): child is HTMLElement => child instanceof HTMLElement && child.tagName === 'LI',
  );
  // A list of steps is a run of "## Step N" sections, not a numbered list.
  if (items.every((item) => item.dataset.guideStep !== undefined)) {
    return items.map((item) => step(item, context)).join('\n\n');
  }
  return items
    .map((item, index) => {
      const marker = isOrdered ? `${index + 1}. ` : '- ';
      const inner = blocks(item, {
        ...context,
        indent: context.indent + ' '.repeat(marker.length),
      });
      return context.indent + marker + inner.trimStart();
    })
    .join('\n');
}

function step(element: HTMLElement, context: Context): string {
  context.steps.count += 1;
  const heading = element.querySelector('h3');
  const title = heading ? inline(heading).trim() : '';
  const body = [...element.children].filter((child) => child !== heading);
  const content = body.map((child) => blocks(child, context)).filter(Boolean);
  return [`## Step ${context.steps.count}: ${title}`, ...content].join('\n\n');
}

/** Block content: paragraphs, lists, steps and code, separated by blank lines. */
function blocks(node: Node, context: Context): string {
  if (!(node instanceof HTMLElement)) return inline(node).trim();
  if (node.matches(SKIPPED_SELECTOR)) return '';
  if (node.dataset.guideCode !== undefined) return fence(node, context.indent);
  if (node.dataset.guideStep !== undefined) return step(node, context);
  if (node.tagName === 'OL' || node.tagName === 'UL') return list(node, context);
  if (node.tagName === 'H2') return `# ${inline(node).trim()}`;
  if (node.tagName === 'H3') return `## ${inline(node).trim()}`;

  const hasBlocks = [...node.childNodes].some(isBlock);
  if (!hasBlocks) {
    const text = inlineChildren(node).trim();
    return text ? context.indent + text : '';
  }
  const parts: string[] = [];
  let pendingInline = '';
  const flushInline = () => {
    const text = pendingInline.trim();
    if (text) parts.push(context.indent + text);
    pendingInline = '';
  };
  for (const child of node.childNodes) {
    if (isBlock(child)) {
      flushInline();
      const text = blocks(child, context);
      if (text) parts.push(text);
    } else {
      pendingInline += inline(child);
    }
  }
  flushInline();
  return parts.join('\n\n');
}

/** `root` and everything in it as Markdown. */
export function guideMarkdown(root: HTMLElement): string {
  const context: Context = { steps: { count: 0 }, indent: '' };
  return `${blocks(root, context)
    .replace(/\n{3,}/g, '\n\n')
    .trim()}\n`;
}
