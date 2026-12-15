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
    summary: 'Short guides to reading, writing and keeping your notebooks in SN Studio.',
    keywords: ['help', 'docs', 'guide', 'manual', 'start', 'introduction', 'overview'],
    blocks: [
      {
        kind: 'p',
        text: 'Everything here is built into the app, so it works without a connection. Open Help at any time with [[?]] or [[Ctrl+/]], or from the question mark button at the top right. Pick a card below, choose a topic on the left, or search for a word such as sync, conflict or print.',
      },
      { kind: 'cards' },
      {
        kind: 'callout',
        tone: 'note',
        title: 'Working with StarNote sync?',
        text: 'Start with **Sync and StarNote** for how notebooks get to this computer and what the status button means. **Set up Google Drive sync** has separate Windows, macOS and Linux tabs with every step, and **Sync troubleshooting** covers what to check when changes stop arriving.',
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Looking for a setting or a folder?',
        text: '**Settings** at the top right has tabs for Appearance, Reading, Folders, Sync, Writing, Start page and Panels, plus a fuzzy search over them all. It holds the folders SN Studio reads and writes, the app theme, interface size, reading layout, sync behaviour, writing with a finger, and recent notebooks. **About** lists what the app can do and links each group to its help page.',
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
        text: 'Shortcuts work while a notebook is on screen. Keys in text fields keep typing as usual; shortcuts with Ctrl (Cmd on macOS) still work there.',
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
            title: 'Writing and editing',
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
              { keys: ['Ctrl', 'S'], label: 'Save a .note copy' },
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
        text: 'Use [[Cmd]] wherever this page says [[Ctrl]]. For example [[Cmd+G]] opens the page field and [[Cmd+Tab]] switches notebooks.',
      },
      {
        kind: 'p',
        text: '[[?]] works when you are not typing in a field. [[Ctrl+/]] ([[Cmd+/]] on macOS) opens Help even when a text field has focus. On most keyboards [[?]] is [[Shift+/]].',
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'Page zoom or interface size?',
        text: '[[Ctrl+=]], [[Ctrl+-]] and [[Ctrl+0]] zoom the **pages** in the open notebook. [[Ctrl+Shift+=]], [[Ctrl+Shift+-]] and [[Ctrl+Shift+0]] change the size of the **interface** itself: text, buttons, panels and dialogs everywhere, from 80% to 200%. The same −, reset and + buttons sit beside the theme button in the tab strip and under **Settings > Appearance**. Interface size works even while a dialog is open.',
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'On macOS with interface size',
        text: 'Use [[Cmd+Shift+=]], [[Cmd+Shift+-]] and [[Cmd+Shift+0]]. Page zoom stays on [[Cmd+=]], [[Cmd+-]] and [[Cmd+0]].',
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
          'The start page: Continue reopens the last notebook at the page you left it on; Also recent and StarNote sit beside it; the bottom deck holds local files and the open box.',
      },
      { kind: 'heading', text: 'The start page' },
      {
        kind: 'definitions',
        items: [
          {
            term: 'Continue',
            text: 'The notebook you opened last appears as a large picture of the page you left it on, with the page number and how long ago you opened it. **Continue**, or clicking the card, reopens it on that page. Right-click the card to **Open** or **Forget** it.',
          },
          {
            term: 'Also recent',
            text: 'Other notebooks you have opened, up to two rows. A small dot shows whether each came from the StarNote folder or is a local `.note` file. If a local file has moved or been deleted, its card says so and cannot be opened until you find the file again.',
          },
          {
            term: 'StarNote',
            text: 'Notebooks from the followed StarNote sync folder, newest change first, up to two rows. Type part of a title in **Find**; Enter opens the best match and Escape clears the search. **Browse folders** opens the same notebooks grouped by their StarNote library folder, read from their newest backup, with its own search and groups for **Not in a folder** and **No backup yet**.',
          },
          {
            term: 'On this computer and the open box',
            text: 'The bottom deck shows local `.note` files you have opened. The dashed open box opens another: click it, press [[Ctrl+O]], or drop a `.note` file anywhere on the window. A few `.note` files dropped together open as tabs.',
          },
          {
            term: 'When sync is not set up',
            text: 'The StarNote shelf shows **Set up sync** instead of notebooks. It opens the setup guide, which detects this computer and walks through Google Drive. **Set up Google Drive sync** in Help has the same steps for Windows, macOS and Linux.',
          },
        ],
      },
      { kind: 'heading', text: 'Tabs across the top' },
      {
        kind: 'p',
        text: 'Each open notebook gets a tab across the top, with a small dot showing its state. The star at the left end is Home; notebooks stay open behind it, and the tabs come back when you leave the start page.',
      },
      {
        kind: 'list',
        items: [
          '**Switching:** click a tab, press [[Ctrl+Tab]] or [[Ctrl+Shift+Tab]], or use [[Ctrl+Page Down]] and [[Ctrl+Page Up]]. Each notebook keeps its own page and its own undo history.',
          '**Closing:** click the cross on a tab, press [[Ctrl+W]], or middle-click the tab. Right-click a tab for **Close** and **Close other notebooks**. Closing a notebook shows the next one; closing the last one returns to the start page.',
          '**Opening another:** open a `.note` file with [[Ctrl+O]], the open box on the start page, or by dropping it on the window. The **+** beside the tabs and the star at the left both go back to the start page.',
          '**Home:** click the star tab, press [[Alt+Home]], or close every notebook.',
        ],
      },
      {
        kind: 'p',
        text: 'The tab dot tells you what SN Studio knows about the notebook: green for synced with Google Drive, blue and pulsing while syncing, amber when edits conflict with StarNote, red when a sync check failed, a plain dot for a notebook from the StarNote folder before its first check, and a hollow dot for a local `.note` file.',
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'The top-right buttons',
        text: 'From left to right after the tabs: **Export notebooks as PDFs** (the folder button), **Help** (the question mark), **About** (info), **Settings**, and the light/dark theme button.',
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Keeping the recent list private',
        text: '**Settings > Start page** can stop listing notebooks on the start page, and **Forget all** clears the list and its cover pictures. See Privacy and files for what else SN Studio stores.',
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
          'The reading toolbar: the side bar and page field on the left, reading options and zoom beside them; search, sync status, Studio and Export on the right.',
      },
      { kind: 'heading', text: 'Tabs and the side bar' },
      {
        kind: 'p',
        text: 'Every open notebook has a tab across the top; the star at the left goes back to the start page and keeps the notebooks open. The side bar sits beside the pages, with three views picked by the icons at its top. Show or hide it with the button at the left of the toolbar or [[Ctrl+B]].',
      },
      {
        kind: 'definitions',
        items: [
          {
            term: 'Pages',
            text: 'Thumbnails of every page. Click one to show it. Ctrl+click or Shift+click picks several; drag a thumbnail to reorder; right-click for Show, Move, Include in or Leave out of exports, Export, Print, Copy as image, Replay page and Delete. [[Delete]] or [[Backspace]] deletes the picked pages. Deleting here only leaves pages out of the view, page exports and printing; the notebook keeps them, and **Bring back** restores them. The two buttons beside the Pages heading switch between one large column and two columns; the choice is remembered for next time.',
          },
          {
            term: 'Contents',
            text: 'The headings (bookmarks) of any PDF imported into the notebook, indented by level, with the current section marked. Click a heading to jump to its page. A notebook with no imported PDF, or a PDF with no bookmarks, says so here.',
          },
          {
            term: 'Search',
            text: 'Finds words in PDF text and typed text boxes. Switch **PDF text** and **Typed text** on or off under the box. Each result shows its page, the text around the match and where it came from; click a result to go there, or press Enter to jump to the next page with a match. [[Ctrl+F]] opens this view with the cursor in the box. [[Esc]] clears the words first, then returns the keys to the page. Handwriting has no text, so it is not searched.',
          },
        ],
      },
      { kind: 'heading', text: 'The page field' },
      {
        kind: 'p',
        text: 'The page field in the toolbar shows where you are, such as `14 / 235`. Click it or press [[Ctrl+G]] and type: a number and Enter jumps to that page; words show matching **Contents** headings with their page numbers, plus an option to search the whole notebook for those words. Use the arrow keys to choose a suggestion and Enter to go there. The field reads the PDF contents the first time you use it, so a long PDF may take a moment to offer headings.',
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
        text: 'The slim bar at the right edge shows where you are in the whole notebook. Short ticks mark contents headings, dots mark pages with search hits, and the brighter thumb shows the part on screen. Click or drag along it to move; hover to see the page number and the heading it falls under. When the bar has focus, the arrow keys step by a page and Page Up or Page Down move five pages.',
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
        text: 'These options change how the notebook looks on screen. None of them changes the notebook, its exports or printing. Most live in the book menu in the toolbar, between the zoom buttons and search.',
      },
      {
        kind: 'figure',
        figure: 'reading-options',
        caption:
          'Two pages side by side look like an open book, with pairs of pages meeting at the fold. Dark pages invert the page for night reading; full screen clears everything else away.',
      },
      {
        kind: 'definitions',
        items: [
          {
            term: 'Zoom in and out',
            text: 'The **−** and **+** buttons in the toolbar zoom out and in, or press [[Ctrl+-]] and [[Ctrl+=]]. Click the percentage between them to return to printed size (100%), or press [[Ctrl+0]].',
          },
          {
            term: 'Fit width and Fit page',
            text: '**Fit width** ([[W]]) widens the page to fill the view; **Fit page** ([[Shift+W]]) fits a whole page in view. If a page was fitted to the width, it stays fitted when the side bar or the Studio panels open or close.',
          },
          {
            term: 'Two pages side by side',
            text: '**Book menu > Two pages side by side** ([[T]]) shows pages in pairs like an open book, with the fold between them; a last odd page stands on the left. It turns on continuous scrolling. Choosing one page at a time turns two pages off again.',
          },
          {
            term: 'Scroll through pages',
            text: '**Book menu > Scroll through pages** stacks the notebook in one scrolling column when on. Turn it off to show one page at a time; Page Up and Page Down or the arrow keys then turn pages. Turning scrolling off also leaves two-page view.',
          },
          {
            term: 'Dark pages',
            text: '**Book menu > Dark pages** ([[D]]) inverts page colours for reading at night. It affects the screen only: exports and prints use the colours you chose in Studio and in the Export or Print panel.',
          },
          {
            term: 'Full screen',
            text: '**Book menu > Full screen** ([[F]]) hides the tab strip, toolbar and side bars so only the pages, position bar and pen button remain. Press [[F]] or [[Esc]] to leave full screen. Opening Help with [[Ctrl+/]] still works.',
          },
          {
            term: 'The pen button',
            text: 'The round button at the bottom of the page opens the pen bar (or press [[P]]). [[Esc]] puts the pens away and returns to the Hand ([[V]]), so you never write on a page by accident. See Writing and editing for all the tools.',
          },
        ],
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'More room for the page',
        text: 'Hide the side bar with [[Ctrl+B]] or the leftmost toolbar button, or use full screen with [[F]]. Your choice of side bar view, two pages, continuous scrolling and dark pages is remembered for next time.',
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'Zoom the pages, or the whole interface?',
        text: 'The zoom buttons here change the reading size of the pages. To make the buttons, panels, text and dialogs themselves larger or smaller, use the **− 100% +** control beside the theme button (or **Settings > Appearance**), or press [[Ctrl+Shift+=]] and [[Ctrl+Shift+-]]; [[Ctrl+Shift+0]] resets it to 100%.',
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Make reading choices in Settings',
        text: 'The side bar and the page layout choices (scrolling, two pages and dark pages) are also in **Settings > Reading**, and are remembered for next time. Settings has a fuzzy search at the top of its left column: type a few letters of a setting such as “dark”, “folder” or “finger” and pick a result to open its tab and scroll to it.',
      },
    ],
    related: ['around', 'shortcuts', 'writing'],
  },
];
