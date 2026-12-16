/**
 * Help topics for starting out: the help overview, keyboard shortcuts, the start page and tabs,
 * getting around a notebook, and comfortable reading options.
 */
import type { HelpTopic } from '../types';

export const startTopics: readonly HelpTopic[] = [
  {
    id: 'overview',
    group: 'start',
    icon: 'help',
    title: 'SN Studio help',
    summary: 'How to use SN Studio to read, write and keep your StarNote notebooks.',
    keywords: ['help', 'docs', 'guide', 'manual', 'start', 'introduction', 'overview'],
    blocks: [
      {
        kind: 'p',
        text: 'Help is built into the desktop app, so it works offline. Open it with [[?]] or [[Ctrl+/]], or click the question mark button at the top right. Pick a card below, choose a topic on the left, or search for a word such as sync, conflict or print.',
      },
      { kind: 'cards' },
      {
        kind: 'callout',
        tone: 'note',
        title: 'In the browser viewer',
        text: 'The browser viewer can open, read, recolour, print and export StarNote notebooks. Writing, edits, conflicts, `.note` saving, folder export and StarNote sync need the desktop app. Pages in Help that describe them are marked **Desktop app**.',
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'Working with StarNote sync?',
        text: 'Start with **Sync and StarNote** to see how notebooks reach this computer and what the status button means. **Set up Google Drive sync** has Windows, macOS and Linux steps. **Sync troubleshooting** lists checks for when changes stop arriving.',
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Looking for a setting or a folder?',
        text: 'Open **Settings** from the gear at the top right. In the desktop app it has tabs for Appearance, Reading, Folders, Sync, Writing, Start page and Panels. In the browser viewer it has Appearance, Reading, Start page and Panels. The search box above the tabs finds settings by name, description or keyword. **About** lists what the app can do and links to these help pages.',
      },
    ],
    related: ['shortcuts', 'start-page', 'sync'],
  },

  {
    id: 'shortcuts',
    group: 'start',
    icon: 'keyboard',
    title: 'Keyboard shortcuts',
    summary: 'Every shortcut in one place, grouped by what you are doing.',
    keywords: ['keys', 'keyboard', 'shortcut', 'hotkey', 'accelerator', 'commands'],
    blocks: [
      {
        kind: 'p',
        text: 'Shortcuts work while a notebook is on screen. Text fields take typed keys as usual. Shortcuts that use Ctrl (Cmd on macOS) still work while a field has focus.',
      },
      {
        kind: 'shortcuts',
        groups: [
          {
            title: 'Notebooks and tabs',
            shortcuts: [
              { keys: ['Ctrl', 'O'], label: 'Open a .note file' },
              { keys: ['Ctrl', 'Tab'], label: 'Next notebook tab' },
              { keys: ['Ctrl', 'Shift', 'Tab'], label: 'Previous notebook tab' },
              { keys: ['Ctrl', 'Page Down'], label: 'Next notebook tab' },
              { keys: ['Ctrl', 'Page Up'], label: 'Previous notebook tab' },
              { keys: ['Ctrl', 'W'], label: 'Close the notebook' },
              { keys: ['Alt', 'Home'], label: 'Go to the start page' },
              { keys: ['?'], label: 'Open Keyboard shortcuts (outside text fields)' },
              { keys: ['Ctrl', '/'], label: 'Open Help' },
            ],
          },
          {
            title: 'Getting around',
            shortcuts: [
              { keys: ['←'], label: 'Previous page' },
              { keys: ['→'], label: 'Next page' },
              { keys: ['Page Up'], label: 'Previous page' },
              { keys: ['Page Down'], label: 'Next page' },
              { keys: ['Home'], label: 'First page' },
              { keys: ['End'], label: 'Last page' },
              { keys: ['Ctrl', 'G'], label: 'Page field: a number, heading or words' },
              { keys: ['Ctrl', 'F'], label: 'Search the notebook' },
              { keys: ['Ctrl', 'B'], label: 'Show or hide the side bar' },
              { keys: ['Ctrl', '+'], label: 'Zoom in' },
              { keys: ['Ctrl', '−'], label: 'Zoom out' },
              { keys: ['Ctrl', '0'], label: 'Show pages at printed size' },
              { keys: ['W'], label: 'Fit width' },
              { keys: ['Shift', 'W'], label: 'Fit page' },
              { keys: ['T'], label: 'Two pages side by side' },
              { keys: ['D'], label: 'Dark pages' },
              { keys: ['F'], label: 'Full screen on or off' },
              { keys: ['Ctrl', '.'], label: 'Show or hide the Studio panels' },
              { keys: ['Esc'], label: 'Close a menu, leave full screen or put the pens away' },
            ],
          },
          {
            title: 'Writing and editing (desktop app)',
            shortcuts: [
              { keys: ['V'], label: 'Hand: scroll and turn pages' },
              { keys: ['P'], label: 'Pen: write' },
              { keys: ['E'], label: 'Eraser' },
              { keys: ['L'], label: 'Select' },
              { keys: ['1'], label: 'Ballpoint' },
              { keys: ['2'], label: 'Fountain' },
              { keys: ['3'], label: 'Pencil' },
              { keys: ['4'], label: 'Calligraphy' },
              { keys: ['5'], label: 'Soft paint' },
              { keys: ['6'], label: 'Highlighter' },
              { keys: ['['], label: 'Thinner pen' },
              { keys: [']'], label: 'Thicker pen' },
              { keys: ['Ctrl', 'Z'], label: 'Undo' },
              { keys: ['Ctrl', 'Shift', 'Z'], label: 'Redo' },
              { keys: ['Y'], label: 'Redo' },
              { keys: ['Delete'], label: 'Delete picked pages in the Pages list' },
              { keys: ['Backspace'], label: 'Delete picked pages in the Pages list' },
            ],
          },
          {
            title: 'Interface size',
            shortcuts: [
              {
                keys: ['Ctrl', 'Shift', '+'],
                label: 'Larger interface: text, buttons, panels and dialogs',
              },
              { keys: ['Ctrl', 'Shift', '-'], label: 'Smaller interface' },
              { keys: ['Ctrl', 'Shift', '0'], label: 'Reset interface size to 100%' },
            ],
          },
          {
            title: 'Export, print and save',
            shortcuts: [
              { keys: ['Ctrl', 'E'], label: 'Export PDF or images' },
              { keys: ['Ctrl', 'P'], label: 'Print' },
              { keys: ['Ctrl', 'S'], label: 'Save a .note copy (desktop app)' },
            ],
          },
          {
            title: 'Menus',
            shortcuts: [
              { keys: ['Menu'], label: 'Context menu for the focused item' },
              { keys: ['Shift', 'F10'], label: 'Context menu for the focused item' },
            ],
          },
        ],
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'On macOS',
        text: 'Use [[Cmd]] wherever this page says [[Ctrl]]. For example, [[Cmd+G]] opens the page field, [[Cmd+Tab]] switches notebooks, and [[Cmd+Shift+=]] makes the interface larger.',
      },
      {
        kind: 'p',
        text: '[[?]] works when you are not typing in a field. [[Ctrl+/]] ([[Cmd+/]] on macOS) opens Help even when a text field has focus. On most keyboards [[?]] is [[Shift+/]].',
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'Page zoom or interface size?',
        text: '[[Ctrl+=]], [[Ctrl+-]] and [[Ctrl+0]] zoom the **pages** in the open notebook. [[Ctrl+Shift+=]], [[Ctrl+Shift+-]] and [[Ctrl+Shift+0]] change the size of the **interface**: text, buttons, panels and dialogs everywhere, from 80% to 200%. The same **− 100% +** control sits beside the theme button and under **Settings > Appearance**. Interface size also changes while a dialog is open.',
      },
    ],
    related: ['around', 'reading', 'writing'],
  },

  {
    id: 'start-page',
    group: 'start',
    icon: 'home',
    title: 'The start page and tabs',
    summary:
      'What the start page shows, how open notebooks stay in tabs, and how to find any StarNote notebook.',
    keywords: [
      'home',
      'start',
      'recent',
      'continue',
      'tabs',
      'library',
      'backup',
      'open',
      'close',
      'welcome',
      'shelf',
    ],
    blocks: [
      {
        kind: 'figure',
        figure: 'start-page',
        caption:
          'The start page. Continue reopens the last notebook at the page you left it on. Also recent and StarNote sit beside it. The bottom deck holds local files and the open box.',
      },
      { kind: 'heading', text: 'The start page' },
      {
        kind: 'callout',
        tone: 'note',
        title: 'In the browser viewer',
        text: 'The start page lists **Recent notebooks** instead of the StarNote shelf and local files. Right-click a recent notebook to **Forget** it, or choose **Forget all** to clear the list. **Settings > Start page** can stop keeping the list and shows how much browser storage the viewer uses.',
      },
      {
        kind: 'definitions',
        items: [
          {
            term: 'Continue',
            text: 'The notebook you opened last appears as a large picture of the page you left it on, with the page number and when you opened it. Click the card or **Continue** to reopen it on that page. Right-click the card to **Open** or **Forget** it.',
          },
          {
            term: 'Also recent',
            text: 'Other notebooks you have opened, in up to two rows. A dot shows whether each came from the StarNote folder or is a local `.note` file. If a local file moved or was deleted, its card says so and cannot open until you find the file again.',
          },
          {
            term: 'StarNote',
            text: 'Notebooks from the StarNote sync folder, newest change first, in up to two rows. Type part of a title in **Find**. Press Enter to open the best match or Escape to clear the search. **Browse folders** groups the same notebooks by their StarNote library folder, using their newest backup. It has its own search and groups for **Not in a folder** and **No backup yet**.',
          },
          {
            term: 'On this computer and the open box',
            text: 'The bottom deck lists local `.note` files you have opened. The dashed open box opens another file. Click it, press [[Ctrl+O]], or drop a `.note` file anywhere on the window. You can drop several `.note` files at once to open them as tabs.',
          },
          {
            term: 'When sync is not set up',
            text: 'The StarNote area shows a **Set up sync** card instead of notebooks. Click it to open the setup guide, which detects this computer and walks through Google Drive. **Set up Google Drive sync** in Help has the same steps for Windows, macOS and Linux.',
          },
        ],
      },
      { kind: 'heading', text: 'Tabs across the top' },
      {
        kind: 'p',
        text: 'Each open notebook has a tab across the top, with a small dot showing its state. Notebooks stay open while the start page shows and return when you leave it.',
      },
      {
        kind: 'list',
        items: [
          '**Switching:** click a tab, press [[Ctrl+Tab]] or [[Ctrl+Shift+Tab]], or use [[Ctrl+Page Down]] and [[Ctrl+Page Up]]. Each notebook keeps its own page and undo history.',
          '**Closing:** click the cross on a tab, press [[Ctrl+W]], or middle-click the tab. Right-click a tab for **Close** and **Close other notebooks**. Closing a notebook shows the next one. Closing the last one returns to the start page.',
          '**Opening another:** open a `.note` file with [[Ctrl+O]], the open box on the start page, or by dropping it on the window.',
          '**Home:** click **+** beside the tabs, press [[Alt+Home]], or close every notebook. In the desktop app, you can also click the star tab at the left.',
        ],
      },
      {
        kind: 'p',
        text: 'The tab dot shows what SN Studio knows about a notebook: green for synced with Google Drive, blue and pulsing while syncing, amber when edits conflict with StarNote, red when a sync check failed, a plain dot for a notebook from the StarNote folder before its first check, and a hollow dot for a local `.note` file.',
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'The top-right buttons',
        text: 'From left to right after the tabs: **Export notebooks as PDFs** (the folder button, desktop app only), **Help** (the question mark), **About** (info), **Settings**, the **− 100% +** interface size control, and the light/dark theme button.',
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Keeping the recent list private',
        text: '**Settings > Start page** can stop listing notebooks on the start page, and **Forget all** clears the list and its cover pictures. In the browser viewer, right-click a notebook to **Forget** it and check how much browser storage the viewer uses. See Privacy and files for what else SN Studio stores.',
      },
    ],
    related: ['around', 'sync', 'files'],
  },

  {
    id: 'around',
    group: 'start',
    icon: 'compass',
    title: 'Getting around a notebook',
    summary:
      'Find your place by page number, heading or words, with the side bar, page field and position bar.',
    keywords: [
      'read',
      'reading',
      'navigate',
      'pages',
      'search',
      'contents',
      'jump',
      'thumbnails',
      'sidebar',
      'position',
    ],
    blocks: [
      {
        kind: 'figure',
        figure: 'toolbar',
        caption:
          'The reading toolbar. The side bar, page field, zoom and reading options sit on the left. Search, Studio and Export sit on the right. In the desktop app, a sync and edits status button sits beside Studio.',
      },
      { kind: 'heading', text: 'Tabs and the side bar' },
      {
        kind: 'p',
        text: 'Every open notebook has a tab across the top. The **+** beside the tabs opens the start page and keeps notebooks open. In the desktop app, the star tab at the left does the same. The side bar sits beside the pages and has three views, picked by the icons at its top. Show or hide it with the button at the left of the toolbar or [[Ctrl+B]].',
      },
      {
        kind: 'definitions',
        items: [
          {
            term: 'Pages',
            text: 'Thumbnails of every page. Click one to show it. Ctrl+click or Shift+click picks several pages. In the desktop app, drag a thumbnail to reorder pages, press [[Delete]] or [[Backspace]] to delete the picked pages, and right-click for **Show page**, **Move**, **Include in or Leave out of exports**, **Export**, **Print**, **Copy as image**, **Replay page** and **Delete**. In the browser viewer, the right-click menu has **Show page**, **Copy as image**, **Replay page**, **Include in or Leave out of exports**, **Export** and **Print**. Deleting a page only leaves it out of the view, page exports and printing. The notebook keeps it, and **Bring back** restores it. The two buttons beside the Pages heading switch between one large column and two columns. SN Studio remembers the choice.',
          },
          {
            term: 'Contents',
            text: 'The headings (bookmarks) of any PDF imported into the notebook, indented by level, with the current section marked. Click a heading to jump to its page. A notebook with no imported PDF, or a PDF with no bookmarks, says so here.',
          },
          {
            term: 'Search',
            text: 'Finds words in PDF text and typed text boxes. Switch **PDF text** and **Typed text** on or off under the box. Each result shows its page, the surrounding text and where the match came from. Click a result to go there, or press Enter to jump to the next page with a match. [[Ctrl+F]] opens this view with the cursor in the box. [[Esc]] clears the words first, then returns the keys to the page. Handwriting has no text, so search does not find it.',
          },
        ],
      },
      { kind: 'heading', text: 'The page field' },
      {
        kind: 'p',
        text: 'The page field in the toolbar shows your place, such as `14 / 235`. Click it or press [[Ctrl+G]] and type a number, then press Enter to jump to that page. Type words to see matching **Contents** headings and their page numbers, plus an option to search the whole notebook for those words. Use the arrow keys to choose a suggestion and Enter to go there. The field reads the PDF contents the first time you use it, so a long PDF may take a moment to offer headings.',
      },
      {
        kind: 'figure',
        figure: 'page-field',
        caption:
          'Type words in the page field to see matching PDF headings and a search option. With a number, Enter jumps straight to that page.',
      },
      { kind: 'heading', text: 'The position bar' },
      {
        kind: 'p',
        text: 'The slim bar at the right edge shows where you are in the whole notebook. Short ticks mark contents headings, dots mark pages with search hits, and the brighter thumb shows the part on screen. Click or drag along it to move. Hover to see the page number and the heading it falls under. When the bar has focus, the arrow keys step by one page and Page Up or Page Down move five pages.',
      },
      {
        kind: 'figure',
        figure: 'position-rail',
        caption:
          'The position bar: ticks for contents headings, dots for pages with search hits, a thumb for the part on screen, and a flag naming the page and heading under the pointer.',
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'A heading is missing from the page field',
        text: 'Headings come from the PDF’s bookmarks. A PDF without bookmarks has none, and headings on pages deleted from the Pages list are skipped. The page field still takes page numbers and search words, and Search finds text even without bookmarks.',
      },
    ],
    related: ['reading', 'start-page', 'shortcuts'],
  },

  {
    id: 'reading',
    group: 'start',
    icon: 'book',
    title: 'Reading options',
    summary: 'Zoom, fit, two pages, dark pages, scrolling, full screen and the pen button.',
    keywords: [
      'zoom',
      'fit',
      'two pages',
      'spread',
      'dark pages',
      'night',
      'full screen',
      'scroll',
      'reading',
      'book',
      'layout',
      'pens',
    ],
    blocks: [
      {
        kind: 'p',
        text: 'These options change how the notebook looks on screen. None of them changes the notebook, its exports or printing. Most live in the **Reading options** menu in the toolbar, between the zoom buttons and search.',
      },
      {
        kind: 'figure',
        figure: 'reading-options',
        caption:
          'Two pages side by side look like an open book, with pairs of pages meeting at the fold. Dark pages invert the page for night reading. Full screen hides the toolbar and panels.',
      },
      {
        kind: 'definitions',
        items: [
          {
            term: 'Zoom in and out',
            text: 'The **−** and **+** buttons in the toolbar zoom out and in. You can also press [[Ctrl+-]] and [[Ctrl+=]]. Click the percentage between them to return to printed size (100%), or press [[Ctrl+0]].',
          },
          {
            term: 'Fit width and Fit page',
            text: '**Fit width** ([[W]]) widens the page to fill the view. **Fit page** ([[Shift+W]]) fits a whole page in view. A page fitted to the width stays fitted when the side bar or Studio panels open or close.',
          },
          {
            term: 'Two pages side by side',
            text: '**Reading options > Two pages side by side** ([[T]]) shows pages in pairs like an open book, with the fold between them. A last odd page stands on the left. This turns on continuous scrolling. Choosing one page at a time turns two pages off again.',
          },
          {
            term: 'Scroll through pages',
            text: '**Reading options > Scroll through pages** stacks the notebook in one scrolling column when on. Turn it off to show one page at a time. Page Up, Page Down and the arrow keys then turn pages. Turning scrolling off also leaves two-page view.',
          },
          {
            term: 'Dark pages',
            text: '**Reading options > Dark pages** ([[D]]) inverts page colours for reading at night. It affects the screen only. Exports and prints use the colours you chose in Studio and in the Export or Print panel.',
          },
          {
            term: 'Full screen',
            text: '**Reading options > Full screen** ([[F]]) hides the tab strip, toolbar and side bars, leaving the pages and position bar visible. Press [[F]] or [[Esc]] to leave full screen. Opening Help with [[Ctrl+/]] still works.',
          },
          {
            term: 'The pen button (desktop app)',
            text: 'The round button at the bottom of the page opens the pen bar (or press [[P]]). [[Esc]] puts the pens away and returns to the Hand ([[V]]), so you do not write on a page by accident. See Writing and editing for all the tools.',
          },
        ],
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'More room for the page',
        text: 'Hide the side bar with [[Ctrl+B]] or the leftmost toolbar button, or use full screen with [[F]]. The side bar starts hidden so the page has more room. Your choice of side bar view, two pages, continuous scrolling and dark pages is remembered for next time.',
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'Zoom the pages, or the whole interface?',
        text: 'The zoom buttons here change the reading size of the pages. To make the buttons, panels, text and dialogs larger or smaller, use the **− 100% +** control beside the theme button or **Settings > Appearance**. You can also press [[Ctrl+Shift+=]] and [[Ctrl+Shift+-]], or [[Ctrl+Shift+0]] to reset it to 100%.',
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Make reading choices in Settings',
        text: 'The side bar and page layout choices (scrolling, two pages and dark pages) are also in **Settings > Reading**. SN Studio remembers them for next time. The Settings search box finds settings by name, description or keyword. Type a few letters such as “dark” or “finger” and pick a result to open its tab and scroll to it.',
      },
    ],
    related: ['around', 'shortcuts', 'writing'],
  },
];
