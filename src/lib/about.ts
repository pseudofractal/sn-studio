/** What SN Studio does, shared by the About dialog and the website home page. */
import type { HelpTopicId } from './help/types';

export interface AboutGroup {
  title: string;
  helpTopic: HelpTopicId;
  items: string[];
  /** Available in the browser viewer as well as the desktop app. */
  web: boolean;
}

export const ABOUT_INTRO =
  'An unofficial studio for your StarNote notebooks. Open a notebook from your StarNote sync folder, or a .note file exported from StarNote. Your notes stay on this computer: the app makes no network requests.';

export const ABOUT_GROUPS: readonly AboutGroup[] = [
  {
    title: 'Read',
    helpTopic: 'around',
    web: true,
    items: [
      'Notebooks side by side in tabs',
      'Two pages at once, like a book',
      "Search a PDF's text and its contents",
      'Dark pages and full screen',
    ],
  },
  {
    title: 'Recolour',
    helpTopic: 'colours',
    web: true,
    items: [
      'Change any ink or page colour',
      'Apply one of 30 colour themes',
      'Import your own theme files',
      'Pictures keep their own colours',
    ],
  },
  {
    title: 'Leave things out',
    helpTopic: 'colours',
    web: true,
    items: [
      'Hide highlighters or a single pen',
      'Hide the dots, lines or pictures',
      'Show erased ink in red',
      'Crop pages to the writing',
    ],
  },
  {
    title: 'Write and arrange',
    helpTopic: 'writing',
    web: false,
    items: [
      "Write with the app's six pens",
      'Erase, move, resize and recolour',
      'Reorder, delete and combine pages',
      'Save back to .note for StarNote',
    ],
  },
  {
    title: 'Print and export',
    helpTopic: 'export',
    web: true,
    items: [
      'Print on any paper size',
      'Greyscale or black ink',
      'PDF, PNG, layered SVG or JSON',
      'Replay a page as a video',
    ],
  },
];
