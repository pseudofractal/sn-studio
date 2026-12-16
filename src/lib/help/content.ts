/**
 * The built-in help: short, plain-language pages for SN Studio. Nothing here is fetched; the text
 * ships with the app, so Help works offline. Each topic says what a control does and where to find
 * it; when a control or a label changes, update the page that names it.
 *
 * Markup inside text: [[Ctrl+G]] is shown as a keycap, `code` as inline code, **bold** as a
 * control name and [text](https://…) as an external link. Topics are grouped in `topics/`; platform instructions use `tabs` blocks so
 * Windows, macOS and Linux each get their own steps.
 */
import type { HelpGroup, HelpTopic } from './types';
import { careTopics } from './topics/care';
import { moreTopics } from './topics/more';
import { startTopics } from './topics/start';
import { syncTopics } from './topics/sync';
import { workTopics } from './topics/work';

export const helpGroups: readonly HelpGroup[] = [
  { id: 'start', title: 'Start here' },
  { id: 'sync', title: 'Sync and StarNote' },
  { id: 'work', title: 'Your edits' },
  { id: 'more', title: 'Doing more' },
  { id: 'care', title: 'Keeping things safe' },
];

export const helpTopics: readonly HelpTopic[] = [
  ...startTopics,
  ...syncTopics,
  ...workTopics,
  ...moreTopics,
  ...careTopics,
];
