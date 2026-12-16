/**
 * The shape of the built-in help: topics grouped in the Help dialog, made of simple blocks that
 * the dialog renders as headings, paragraphs, lists, shortcut tables, callouts, code, tabbed
 * platform instructions and small illustrations. Text may use inline markup: [[Ctrl+G]] for a
 * key, [text](https://…) for an external link, `code` for a path or name and **bold** for a control.
 */

export type HelpTopicId =
  | 'overview'
  | 'shortcuts'
  | 'start-page'
  | 'around'
  | 'reading'
  | 'sync'
  | 'sync-setup'
  | 'sync-troubleshooting'
  | 'edits'
  | 'conflicts'
  | 'writing'
  | 'export'
  | 'formats'
  | 'colours'
  | 'files'
  | 'troubleshooting';

export type HelpGroupId = 'start' | 'sync' | 'work' | 'more' | 'care';

export type HelpPlatform = 'windows' | 'macos' | 'linux';

export type HelpIconName =
  | 'help'
  | 'keyboard'
  | 'home'
  | 'compass'
  | 'book'
  | 'sync'
  | 'setup'
  | 'sync-help'
  | 'layers'
  | 'conflict'
  | 'pen'
  | 'export'
  | 'formats'
  | 'colours'
  | 'files'
  | 'troubleshooting';

export type HelpFigureId =
  | 'toolbar'
  | 'start-page'
  | 'page-field'
  | 'position-rail'
  | 'reading-options'
  | 'conflict'
  | 'edits-panel'
  | 'status-spot'
  | 'sync-flow'
  | 'sync-ring'
  | 'windows-drive'
  | 'mac-drive'
  | 'linux-rclone'
  | 'export-menu'
  | 'save-layout'
  | 'pen-bar';

export type HelpCalloutTone = 'tip' | 'note' | 'warning';

export interface ShortcutRow {
  /** Key names, each shown in its own keycap: `['Ctrl', 'G']`. */
  keys: string[];
  label: string;
}

export interface ShortcutGroup {
  title: string;
  shortcuts: ShortcutRow[];
}

export interface HelpTab {
  platform: HelpPlatform;
  /** Tab label as people know the system: Windows, macOS, Linux. */
  label: string;
  blocks: HelpBlock[];
}

export type HelpBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'p'; text: string }
  | { kind: 'list'; items: string[]; ordered?: boolean }
  | { kind: 'steps'; items: { title: string; text: string }[] }
  | { kind: 'definitions'; items: { term: string; text: string }[] }
  | { kind: 'shortcuts'; groups: ShortcutGroup[] }
  | { kind: 'callout'; tone: HelpCalloutTone; title: string; text?: string; items?: string[] }
  | { kind: 'code'; text: string; label?: string }
  | { kind: 'tabs'; label: string; tabs: HelpTab[] }
  | { kind: 'figure'; figure: HelpFigureId; caption: string }
  | { kind: 'cards' };

export interface HelpTopic {
  id: HelpTopicId;
  group: HelpGroupId;
  icon: HelpIconName;
  title: string;
  summary: string;
  /** Extra words the search should find this topic by. */
  keywords: string[];
  blocks: HelpBlock[];
  related?: HelpTopicId[];
}

export interface HelpGroup {
  id: HelpGroupId;
  title: string;
}
