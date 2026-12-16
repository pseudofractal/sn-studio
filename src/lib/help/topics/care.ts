/**
 * Help topics for keeping things safe: where SN Studio keeps files, what it reads from StarNote's
 * folder or browser storage, and general troubleshooting apart from sync.
 */
import type { HelpTopic } from '../types';

export const careTopics: readonly HelpTopic[] = [
  {
    id: 'files',
    group: 'care',
    icon: 'files',
    title: 'Privacy and files',
    summary:
      'Where SN Studio keeps settings, edits and copies, and what it reads from your StarNote folder or browser storage.',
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
      'browser',
      'storage',
      'indexeddb',
      'localstorage',
      'forget',
      'log',
      'crash',
      'report',
      'diagnostics',
    ],
    blocks: [
      {
        kind: 'p',
        text: 'The desktop app works on your computer and its window blocks network requests. The only outside program it starts is rclone on Linux, when the setup guide’s copy is used. Help pages are built in, so they work offline. The website and browser viewer keep your files and settings in your browser and upload nothing.',
      },
      {
        kind: 'figure',
        figure: 'save-layout',
        caption:
          'In the desktop app, a typical save folder inside the StarNote folder. Settings can move the save folder elsewhere. SN Studio never changes the sync folder or its backups.',
      },
      {
        kind: 'definitions',
        items: [
          {
            term: 'StarNote sync folder (desktop app)',
            text: 'The folder you chose in **Settings** or the setup guide. SN Studio only reads it. It never writes edits, journal entries or copies there. On Linux, clicking the sync ring runs `rclone copy` to bring one notebook’s folder into `~/StarNote`. rclone downloads from Drive with its own read-only sign-in, and SN Studio never reads rclone’s config file.',
          },
          {
            term: 'Where your edits are kept (desktop app)',
            text: 'The save folder in **Settings**. By default it is `StarNote/SN Studio` in your StarNote folder, or `Documents/SN Studio` before a sync folder is chosen. It holds `journal/` with dated entries for each notebook, plus dated `.note` copies you save from the status button. If the save folder is inside the StarNote folder, **Settings** warns you. Drive for desktop uploads the folder to your Drive, and `rclone sync` from Drive would delete it. Use `rclone copy` or choose a folder outside StarNote.',
          },
          {
            term: 'Exports and PDFs (desktop app)',
            text: 'The export folder in **Settings** is where save dialogs open for exports, print PDFs, replays, presets and themes, and where exporting a StarNote folder as PDFs looks first. It is your Documents folder unless you change it.',
          },
          {
            term: 'Settings, recent notebooks and fonts (desktop app)',
            text: 'Settings, recent notebooks with their cover pictures, and any `.ttf` or `.otf` fonts you add live in SN Studio’s user data folder. To stop keeping a list of recent notebooks, turn off **List notebooks opened here on the start page** in **Settings**. **Forget all** clears the list and covers.',
          },
          {
            term: 'Diagnostic log and reports (desktop app)',
            text: 'SN Studio keeps `logs/sn-studio.log` in its user data folder, rotating at 1 MB with three backups. It records startup, errors, warnings and crash details. On a crash, from **About > Report a problem…**, in the right-click menu, or on an error message, you can choose **Report on GitHub…**: SN Studio saves `report.txt` in `Downloads/SN Studio reports`, shows the folder and opens a new GitHub issue page in your browser with the report and recent log prefilled. A GitHub account is needed to submit it, and issues are public. The **Anonymize log** checkbox is on by default and hides the home folder, user name, computer name, open notebook name, email addresses, links, tokens and UUID-style IDs where matched. Untick it to keep the raw log. Nothing is sent automatically. **Save report** just saves the folder.',
          },
          {
            term: "StarNote's terms",
            text: "StarNote is a separate app made by BOOX and governed by its own [User Service Agreement](https://starnote.ai/webview?type=service). The agreement restricts reverse engineering, copying and redistribution of StarNote's service and content, and commercial use without written permission. SN Studio is an independent project for your own `.note` files and is not an official StarNote product. It does not include the StarNote app or logo. StarNote's [Privacy Policy](https://starnote.ai/webview?type=privacy) applies to StarNote itself. Read StarNote's terms before using SN Studio with StarNote files.",
          },
          {
            term: 'Browser viewer storage',
            text: 'The browser viewer keeps recent notebook metadata, page covers, saved `.note` file bytes and fonts in this browser’s IndexedDB (`sn-studio-web`). Settings stay in `localStorage`. Nothing is sent to the developer or anyone else. Right-click a recent notebook to **Forget** it, use **Forget all** to clear the shelf, or turn off **List notebooks opened here on the start page** in **Settings**. **Settings > Start page** shows how much browser storage the viewer uses. Clearing site data in your browser removes everything the viewer stored.',
          },
          {
            term: 'What leaves your computer (desktop app)',
            text: 'Nothing, unless you choose **Report on GitHub…** (which opens a prefilled new issue page in your browser for you to submit), set up the Linux guide’s rclone copy, or Drive for desktop copies your save folder as described above. rclone downloads from your Google Drive into `~/StarNote` with a read-only sign-in. Links in the setup guide open in your web browser, not inside SN Studio. The app has no uploads, analytics, accounts or remote fonts.',
          },
          {
            term: 'The website and browser viewer',
            text: 'The website is a static site hosted on GitHub Pages. It has no accounts, cookies, analytics or tracking scripts. Its scripts, styles, fonts and PDF.js helpers are served from the same site. GitHub Pages, like any host, receives ordinary web requests under GitHub’s privacy statement. Links to GitHub Releases open GitHub in your browser. Files you open in the browser viewer are read on your device, and exports are downloaded through your browser. Nothing is uploaded.',
          },
        ],
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Backing up your work',
        text: 'Copy your save folder and any exported `.note` files to another drive. They are ordinary files, and no account or app is needed to keep them. Your original StarNote sync folder and backups are left untouched.',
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
        text: 'Most problems show a message at the bottom of the window, in the status button, or in the panel you are using. Nothing on this page changes your original StarNote file. Sync problems have their own page, **Sync troubleshooting**, with checks for Windows, macOS and Linux.',
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'Sending a diagnostic report (desktop app)',
        text: 'If SN Studio crashes, or you want to report a problem, open **About > Report a problem…**, right-click the window and choose **Report a problem…**, or use **Report a problem** on an error message. The app saves `report.txt` with the diagnostic log, opens the report folder and opens a new GitHub issue page in your browser. The **Anonymize log** option is on by default and hides the home folder, user name, computer name, open notebook name, email addresses, links, tokens and UUID-style IDs where matched. A GitHub account is needed to submit the issue, and issues are public. Nothing is sent until you submit it.',
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'In the browser viewer',
        text: 'The browser viewer does not include writing, edits, sync or `.note` saving. If a recent notebook is missing, your browser storage may have been cleared.',
      },
      {
        kind: 'definitions',
        items: [
          {
            term: 'A notebook will not open',
            text: 'Check the message at the bottom of the window. A `.note` file saved by a StarNote version newer than SN Studio knows may not be supported. Try the notebook’s newest backup from your StarNote folder, or update SN Studio.',
          },
          {
            term: 'Saving .note is turned off (desktop app)',
            text: 'The notebook was saved by a StarNote version newer than SN Studio has been checked against. **Info** in Studio lists the new format markers. PDF, PNG, SVG and JSON export still work. A `.note` file with your edits would not be safe to write yet.',
          },
          {
            term: 'Pages look blank or marks are missing',
            text: 'Open **Studio** ([[Ctrl+.]]) and check **Show and hide**. Page colour, template background, cover pictures, PDF pages, pictures, text, tape, pen kinds and individual colours can each be hidden. **Show every pen** or **Reset all view settings** in the Page panel brings them back. You can restore something you erased here with **Bring back** in the status button. Something erased in StarNote is controlled by **Erased ink** in Show and hide.',
          },
          {
            term: 'Search finds nothing',
            text: 'Search looks only at text in imported PDFs and in typed text boxes or transcripts. Handwriting has no text, so search does not find it. A scanned PDF has no text to find either. Check that **PDF text** and **Typed text** are both switched on under the search box, and try a shorter word.',
          },
          {
            term: 'The page field does not suggest a heading',
            text: 'Headings come from the imported PDF’s bookmarks, listed in **Contents**. A PDF without bookmarks has none, and headings on pages deleted from the Pages list are skipped. The page field still takes a page number and words to search.',
          },
          {
            term: 'Edits are not being kept (desktop app)',
            text: 'Open the status button. It shows where edits are kept and any error. If the save folder cannot be written (read-only, full or removed), choose another save folder in **Settings**, then make an edit to try again. Save any work you still have as a `.note` copy.',
          },
          {
            term: 'An edit conflicts with StarNote',
            text: 'Open the status button and choose **Show conflicts**, then read the red and green diff under the entry. Choose **Keep StarNote version** to drop your edit, or apply it again to StarNote’s new version. **Resolving conflicts** explains each choice.',
          },
          {
            term: 'A recent local file says Moved or deleted',
            text: 'The `.note` file is no longer where you opened it. Open it again from its new place, or right-click its card on the start page and choose **Forget**. Synced notebook cards come from the StarNote folder. If one is missing, see **Sync troubleshooting**.',
          },
          {
            term: 'A recent notebook is missing in the browser viewer',
            text: 'The saved `.note` copy may have been removed when browser storage was cleared or when you chose **Forget**. Open the `.note` file again to add it back. Turning off **List notebooks opened here on the start page** also stops keeping new entries.',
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
        text: 'Include the exact error text from the panel or the bottom of the window. Say what you were doing and which notebook format it involved. Do not attach private notes unless you mean to share them.',
      },
    ],
    related: ['sync-troubleshooting', 'conflicts', 'files'],
  },
];
