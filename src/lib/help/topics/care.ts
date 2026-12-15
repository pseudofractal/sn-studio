/**
 * Help topics for keeping things safe: where SN Studio keeps files, what it reads from StarNote's
 * folder, and general troubleshooting apart from sync.
 */
import type { HelpTopic } from '../types';

export const careTopics: readonly HelpTopic[] = [
  {
    id: 'files',
    group: 'care',
    icon: 'files',
    title: 'Privacy and files',
    summary:
      'Where SN Studio keeps settings, edits and copies, and what it reads from your StarNote folder.',
    keywords: [
      'privacy',
      'files',
      'folders',
      'save folder',
      'journal',
      'settings',
      'backup',
      'network',
      'rclone',
      'drive',
      'data',
      'user data',
      'fonts',
      'recent',
    ],
    blocks: [
      {
        kind: 'p',
        text: 'SN Studio works on your computer. Its window blocks network requests. The only outside program it starts for syncing is rclone on Linux, when the setup guide’s copy is used. Help pages ship with the app, so they work offline too.',
      },
      {
        kind: 'figure',
        figure: 'save-layout',
        caption:
          'A typical save folder inside the StarNote folder. Settings can move SN Studio’s save folder elsewhere; the sync folder and its backups are never changed by SN Studio.',
      },
      {
        kind: 'definitions',
        items: [
          {
            term: 'StarNote sync folder',
            text: 'The folder you chose in **Settings** or the setup guide. SN Studio only reads it. It never writes edits, journal entries or copies there. Clicking the sync ring on Linux runs `rclone copy` to bring one notebook’s folder into `~/StarNote`; rclone downloads from Drive with its own read-only sign-in, and SN Studio never reads rclone’s config file.',
          },
          {
            term: 'Where your edits are kept',
            text: 'The save folder in **Settings**. By default it is `StarNote/SN Studio` in your StarNote folder, or `Documents/SN Studio` before a sync folder is chosen. It holds `journal/` with dated entries for each notebook, plus dated `.note` copies you save from the status button. If the save folder is inside the StarNote folder, **Settings** warns you: Drive for desktop uploads it to your Drive, and `rclone sync` from Drive would delete it, so use `rclone copy` or choose a folder outside StarNote.',
          },
          {
            term: 'Exports and PDFs',
            text: 'The export folder in **Settings** is where save dialogs open for exports, print PDFs, replays, presets and themes, and where exporting a StarNote folder as PDFs looks first. It is your Documents folder unless you change it.',
          },
          {
            term: 'Settings, recent notebooks and fonts',
            text: 'Settings, the recent notebooks and their cover pictures, and any `.ttf` or `.otf` fonts you add live in SN Studio’s user data folder. To stop keeping a list of recently opened notebooks, turn off **List notebooks opened here on the start page** in **Settings**; **Forget all** clears the list and covers.',
          },
          {
            term: 'What leaves your computer',
            text: 'Nothing, unless you set up the Linux guide’s rclone copy or Drive for desktop copies your save folder as described above. rclone downloads from your Google Drive into `~/StarNote` with a read-only sign-in. Links in the setup guide open in your web browser, not inside SN Studio. There are no uploads, analytics, accounts or remote fonts in the app itself.',
          },
        ],
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Backing up your work',
        text: 'Copy your save folder and any exported `.note` files to another drive. They are ordinary files; no account or app is needed to keep them. Your original StarNote sync folder and backups are left untouched.',
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'Moving the save folder',
        text: 'Choose a new folder under **Settings > Folders > Where your edits are kept**. Existing edits stay in the old folder, so copy its `journal/` folder across if you want older edits to appear when you reopen notebooks. Save any work you need in a `.note` copy first.',
      },
    ],
    related: ['edits', 'sync', 'sync-setup'],
  },

  {
    id: 'troubleshooting',
    group: 'care',
    icon: 'troubleshooting',
    title: 'Troubleshooting',
    summary: 'Quick checks for common problems, and where the app tells you what went wrong.',
    keywords: [
      'problem',
      'error',
      'broken',
      'blank',
      'missing',
      'stuck',
      'fail',
      'failed',
      'fix',
      'help',
      'not working',
      'search',
      'scan',
      'scanned',
      'open',
      'save',
    ],
    blocks: [
      {
        kind: 'p',
        text: 'Most problems show a message at the bottom of the window, in the status button, or in the panel you are using. Nothing here changes your original StarNote file. Sync problems have their own page, **Sync troubleshooting**, with checks for Windows, macOS and Linux.',
      },
      {
        kind: 'definitions',
        items: [
          {
            term: 'A notebook will not open',
            text: 'Check the message at the bottom of the window. `.note` files saved by a StarNote version newer than SN Studio knows may not be supported. Try the notebook’s newest backup from your StarNote folder, or update SN Studio.',
          },
          {
            term: 'Saving .note is turned off',
            text: 'The notebook was saved by a StarNote version newer than SN Studio has been checked against. **Info** in Studio lists the new format markers. PDF, PNG, SVG and JSON export still work; a `.note` file with your edits would not be safe to write yet.',
          },
          {
            term: 'Pages look blank or marks are missing',
            text: 'Open **Studio** ([[Ctrl+.]]) and check **Show and hide**: page colour, template background, cover pictures, PDF pages, pictures, text, tape, pen kinds and individual colours can each be hidden. **Show every pen** or **Reset all view settings** in the Page panel brings them back. Something you erased here can be restored with **Bring back** in the status button; something erased in StarNote is controlled by **Erased ink** in Show and hide.',
          },
          {
            term: 'Search finds nothing',
            text: 'Search looks only at text in imported PDFs and in typed text boxes or transcripts; handwriting has no text. A scanned PDF has no text to find. Check that **PDF text** and **Typed text** are both switched on under the search box, and try a shorter word.',
          },
          {
            term: 'The page field does not suggest a heading',
            text: 'Headings come from the imported PDF’s bookmarks, listed in **Contents**. A PDF without bookmarks has none, and headings on pages deleted from the Pages list are skipped. The page field still takes a page number and words to search.',
          },
          {
            term: 'Edits are not being kept',
            text: 'Open the status button: it shows where edits are kept and any error. If the save folder cannot be written (read-only, full or removed), choose another save folder in **Settings**, then make an edit to try again. Save any work you still have as a `.note` copy.',
          },
          {
            term: 'An edit conflicts with StarNote',
            text: 'Open the status button and choose **Show conflicts**, then read the red and green diff under the entry. Choose **Keep StarNote version** to drop your edit, or apply it again to StarNote’s new version. **Resolving conflicts** explains each choice.',
          },
          {
            term: 'A recent local file says Moved or deleted',
            text: 'The `.note` file is no longer where it was opened from. Open it again from its new place, or right-click its card on the start page and choose **Forget**. Synced notebook cards come from the StarNote folder; if one is missing, see **Sync troubleshooting**.',
          },
          {
            term: 'Sync and StarNote problems',
            text: 'If StarNote changes do not appear, the sync ring is missing, sign-in fails or a folder cannot be found, use **Sync troubleshooting**. It covers Windows, macOS and Linux separately.',
          },
        ],
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'Reporting a problem',
        text: 'The exact error text in the panel or at the bottom of the window is the most useful detail to include. Mention what you were doing and which notebook format it involved, without attaching private notes unless you mean to share them.',
      },
    ],
    related: ['sync-troubleshooting', 'conflicts', 'files'],
  },
];
