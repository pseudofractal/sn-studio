/**
 * Help topics for doing more with a notebook: writing and editing, export and print recipes,
 * the formats themselves, and colours and themes.
 */
import type { HelpTopic } from '../types';

export const moreTopics: readonly HelpTopic[] = [
  {
    id: 'writing',
    group: 'more',
    icon: 'pen',
    title: 'Writing and editing',
    summary: 'Use the pen bar to write, highlight, erase, select, move, resize and recolour.',
    keywords: [
      'write',
      'draw',
      'pen',
      'pencil',
      'highlighter',
      'eraser',
      'select',
      'move',
      'resize',
      'recolour',
      'undo',
      'redo',
      'palette',
      'colour wheel',
      'finger',
      'stylus',
      'lasso',
      'stroke',
    ],
    blocks: [
      {
        kind: 'figure',
        figure: 'pen-bar',
        caption:
          'The pen bar: tools, ink swatches, line widths, undo and redo. Click an ink or width to use it. Double-click or right-click it to change it. **+** adds another, up to ten of each.',
      },
      { kind: 'heading', text: 'Open the pen bar' },
      {
        kind: 'p',
        text: 'Click the round button at the bottom of the page, or press [[P]] to write. [[V]] picks up the Hand. [[Esc]] puts the pens away and goes back to the Hand, so you can scroll again without writing by accident.',
      },
      {
        kind: 'definitions',
        items: [
          {
            term: 'Hand ([[V]])',
            text: 'Scroll the page and move around without writing.',
          },
          {
            term: 'Pen ([[P]]) and Highlighter ([[6]])',
            text: 'Number keys [[1]] to [[6]] pick Ballpoint, Fountain, Pencil, Calligraphy, Soft paint and Highlighter. A stylus writes with pressure. A finger moves the page instead of writing unless **Write with fingers too** is switched on in **Studio > Write** or **Settings > Writing**.',
          },
          {
            term: 'Eraser ([[E]])',
            text: 'Erase a stroke by touching it. Erasing is kept as an edit layer and does not change StarNote’s file. The `[` and `]` keys shrink and thicken the pen. A mouse or trackpad can write with the pen too.',
          },
          {
            term: 'Select ([[L]])',
            text: 'Pick objects with a click, or click the Select button again to cycle through **Click to select**, **Freeform lasso** and **Rectangle select**. Drag the frame to move the selection. Drag a corner handle to resize it. Recolour swatches change strokes, shapes and tape. Pen strokes, shapes, tape, pictures and stickers can be moved. Text boxes, tables, tags and excerpts cannot.',
          },
        ],
      },
      {
        kind: 'p',
        text: 'The badge on the Select button shows the active selection mode. While you drag a selection, the frame moves first and the ink follows when you release. **Remove** in the floating selection bar erases the selected objects and keeps the change in the Edits history.',
      },
      { kind: 'heading', text: 'Inks and widths' },
      {
        kind: 'p',
        text: 'The pen bar holds up to ten inks and ten line widths. Click an ink or a width dot to use it. Double-click a slot, or right-click it, to change it. An ink colour opens a colour wheel with a brightness slider, a hex field and quick picks from this notebook’s inks. A width opens a slider, a millimetre field and a sample line. **+** adds a slot, and **Remove** takes one away while at least one remains. [[Esc]] closes the panel but leaves the pens open.',
      },
      {
        kind: 'p',
        text: 'The palette button fills the inks from **Your colours**, **This notebook’s inks**, any colour theme, or an imported palette file. **Start over** resets the bar. Ink pens and the highlighter keep separate inks, and each pen keeps its own widths. SN Studio remembers your choices between sessions.',
      },
      {
        kind: 'p',
        text: 'The gear button at the right of the open pen bar opens **Studio > Write**. It shows every pen at printed size, your saved colours, the notebook’s colours, a width slider in millimetres, the finger-writing switch and **Save notebook…**.',
      },
      { kind: 'heading', text: 'Undo, erase and bring back' },
      {
        kind: 'p',
        text: '[[Ctrl+Z]] undoes your last edit and [[Ctrl+Shift+Z]] or [[Y]] redoes it. Undo covers strokes, erasing, moving, resizing and recolouring, and keeps working after you close and reopen the notebook.',
      },
      {
        kind: 'list',
        items: [
          '**Bring back N erased** in the status button restores everything you erased here at once, without touching strokes you wrote.',
          '**Erased ink** in **Studio > Show and hide** changes what StarNote itself erased: **Hide** leaves it out, **Show** displays it as stored, and **In red** highlights it so you can check what was there.',
          'The Edits panel lists every change with its status. A filter to **Undone** or **Discarded** explains why an edit is no longer on the page.',
        ],
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'Not everything is written into a .note copy',
        text: 'Replaced templates, hidden page colours or templates, width scale, cropping, page order and deleted pages stay in SN Studio and are left out of `.note` copies. The Export panel lists what will not be saved before you press Save.',
      },
    ],
    related: ['edits', 'conflicts', 'shortcuts', 'colours'],
  },

  {
    id: 'export',
    group: 'more',
    icon: 'export',
    title: 'Export and print recipes',
    summary:
      'Step-by-step recipes for printing, PDFs, .note copies, images, replays and whole-folder exports.',
    keywords: [
      'export',
      'print',
      'pdf',
      'png',
      'svg',
      'json',
      'note',
      'replay',
      'video',
      'save',
      'toner',
      'folder',
      'pages',
      'range',
      'recipe',
    ],
    blocks: [
      {
        kind: 'p',
        text: 'The **Export** button in the toolbar opens the menu. **Export PDF or images** ([[Ctrl+E]]) and **Save .note copy** ([[Ctrl+S]]) open the Export panel. **Print** ([[Ctrl+P]]) opens the print preview. In the desktop app, every export and print takes **With my edits** by default. Switch **Notebook** to **StarNote copy** to leave your edits out. The browser viewer exports the notebook as you see it and does not offer **Save .note copy**.',
      },
      {
        kind: 'figure',
        figure: 'export-menu',
        caption:
          'The Export menu in the reading toolbar. Export PDF or images opens the Export panel, Print opens the print preview, and Replay as video makes a video of one page. Save .note copy is in the desktop app.',
      },
      { kind: 'heading', text: 'Recipes' },
      {
        kind: 'steps',
        items: [
          {
            title: 'Print a lecture in black ink to save toner',
            text: 'Choose **Export**, then **Print** ([[Ctrl+P]]). Under **Colours**, choose **Black**: ink prints black on white and highlighters print light grey. Pick paper size, orientation, margins and scaling on the right, then **Print**. **Save PDF** makes the same sheets as a file.',
          },
          {
            title: 'Send a PDF whose text can still be searched',
            text: 'Choose **Export**, then **Export PDF or images** ([[Ctrl+E]]). Pick **PDF**, keep **With my edits** and **Colour**, choose the pages, then **Save pages…**. Text written in text boxes is real text whenever the PDF can supply the font. Imported PDF pages stay vectors, so they can still be selected and searched. Scanned PDFs and encrypted PDFs fall back to images.',
          },
          {
            title: 'Save a copy StarNote can open (desktop app)',
            text: 'Choose **Export**, then **Save .note copy** ([[Ctrl+S]]). The Export panel opens on **.note**. Choose **With my edits** or **StarNote copy**, check the preview of what will be written, then press **Save notebooks…** and pick where to save. The panel warns about anything a `.note` file cannot hold, such as hidden layers, cropping or page order.',
          },
          {
            title: 'Write a dated .note copy to your save folder (desktop app)',
            text: 'Open the status button in the toolbar and find **Edits**. **Save .note copy** there writes a dated copy named like StarNote’s backups directly into your save folder, without opening the Export panel.',
          },
          {
            title: 'Make a replay video',
            text: 'Choose **Export**, then **Replay as video**, pick a page and save the replay as a video. In the Pages side bar, right-click a page and choose **Replay page** to start from that page.',
          },
          {
            title: 'Export or print only a few pages',
            text: 'Use **All**, **None**, **This page**, the page buttons or the page range field in the Export panel. Or right-click pages in the Pages side bar and choose **Export these pages…** or **Print these pages…**. Pages left out with **Leave out of exports** in that menu are skipped by whole-notebook exports and printing.',
          },
          {
            title: 'Export a whole StarNote folder as PDFs (desktop app)',
            text: 'Click the folder button at the top right of the window (next to **+**, before Help, About and Settings). Choose your StarNote folder and an empty folder to write to. Every notebook in its backups becomes a PDF in a subfolder named after its library folder in StarNote.',
          },
        ],
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Saving .note is turned off for some notebooks',
        text: 'If a notebook was saved by a StarNote version newer than SN Studio has been checked against, the Export panel turns `.note` saving off for it and lists the new format markers in **Info**. PDF, PNG, SVG and JSON export still work.',
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Which format should I pick?',
        text: '**Export formats** compares PDF, PNG, SVG, JSON and .note, including what each keeps and what .note copies leave out.',
      },
    ],
    related: ['formats', 'edits', 'files'],
  },

  {
    id: 'formats',
    group: 'more',
    icon: 'formats',
    title: 'Export formats',
    summary:
      'What PDF, PNG, SVG, JSON and .note contain, how pages and colours are chosen, and what .note saving does not keep.',
    keywords: [
      'format',
      'formats',
      'pdf',
      'png',
      'svg',
      'json',
      'note',
      'export',
      'resolution',
      'dpi',
      'vector',
      'layers',
      'colour',
      'grey',
      'print',
      'black',
      'hidden',
      'crop',
      'reorder',
      'text',
      'fonts',
      'searchable',
    ],
    blocks: [
      {
        kind: 'p',
        text: 'The **Export** panel opens from **Export > Export PDF or images** ([[Ctrl+E]]). In the desktop app, **Export > Save .note copy** ([[Ctrl+S]]) opens it too. Choose a format at the top, then the pages and colours that apply. In the desktop app, choose **With my edits** or **StarNote copy** beside the format.',
      },
      { kind: 'heading', text: 'The formats' },
      {
        kind: 'definitions',
        items: [
          {
            term: 'PDF',
            text: 'Vector pages, one file per export, good for sharing and paper. Text in text boxes is real text whenever the PDF can supply the font. Imported PDF pages are embedded as vectors, so they stay selectable and their text stays searchable. A text run in a custom font that PDF cannot supply is rasterised. Scanned or encrypted PDF pages are embedded as images. For sheets with paper sizes and margins, use **Print** and its **Save PDF**.',
          },
          {
            term: 'PNG',
            text: 'Images of the chosen pages at a chosen resolution (150, 300 or 600 dpi, or a custom value from 36 to 1200). One page saves a single PNG. Several pages save a ZIP of PNGs.',
          },
          {
            term: 'SVG',
            text: 'Editable vector drawings of the chosen pages. **One layer per pen** groups strokes by pen, so different pens no longer interleave in writing order. Turn it off to keep paint order. Imported PDF pages are placed as PNG images, and SVG stickers are rasterised.',
          },
          {
            term: 'JSON',
            text: 'Decoded strokes, points, colours and timing for other tools or scripts, with no page rendering. It ignores page and colour modes, which is why those controls are hidden for JSON.',
          },
          {
            term: '.note',
            text: '**Desktop app only.** A whole notebook per file, with its edits, to open or import in StarNote again. It is not a page export. The Pages and Colours controls do not apply, and the panel previews exactly what will be written.',
          },
        ],
      },
      { kind: 'heading', text: 'Choosing pages and colours' },
      {
        kind: 'p',
        text: 'For PDF, PNG, SVG and JSON, **Pages** chooses which pages leave: **All**, **None**, **This page**, the page range field (for example `1-3, 6, 9-`), or the page buttons. Pages switched off with **Leave out of exports** in the Pages side bar start out left out.',
      },
      {
        kind: 'p',
        text: '**Colours** applies to PDF, PNG and SVG. **Colour** shows pages as in the editor. **Grey** keeps the same lightness in grey. **Print** puts greys on white so light ink on dark pages prints dark. **Black** puts black ink on white with highlighters in light grey. Resolution applies to PNG, and **One layer per pen** applies to SVG.',
      },
      { kind: 'heading', text: 'Saving .note copies (desktop app)' },
      {
        kind: 'p',
        text: 'The Export panel previews what will be written: new strokes added, objects removed, objects moved or resized, objects in new colours, and pages with new page or dot colours. An option also removes objects hidden by filters. If nothing has changed, the panel says so.',
      },
      {
        kind: 'p',
        text: 'Some view changes cannot be stored in a notebook and are listed as not saved: a replaced template, a hidden template or page colour, hidden PDF pages, a changed stroke width scale, cropping and page order. Deleted pages stay in the notebook. Tags, excerpts and coloured words in text boxes keep some old colours because the app does not write those parts of the format.',
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Saving .note is turned off for newer notebooks',
        text: 'If a notebook was saved by a StarNote version newer than SN Studio has been checked against, `.note` saving is turned off for it and the panel lists the notebook. **Info** in Studio shows the new format markers. PDF, PNG, SVG and JSON export still work.',
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'Keep a backup',
        text: 'A saved `.note` keeps the notebook’s ID, so StarNote may treat it as the same notebook when you import it. Keep your original export as a backup. Importing edited files back into StarNote has not been tested against every version.',
      },
    ],
    related: ['export', 'edits', 'writing'],
  },

  {
    id: 'colours',
    group: 'more',
    icon: 'colours',
    title: 'Colours and themes',
    summary:
      'Recolour pages, ink and fills with themes or colour by colour, and hide what you do not need to see.',
    keywords: [
      'colour',
      'color',
      'theme',
      'palette',
      'recolour',
      'page colour',
      'dark',
      'light',
      'show',
      'hide',
      'template',
      'cover',
      'cover pictures',
      'preset',
      'swap',
      'keep',
      'auto',
    ],
    blocks: [
      {
        kind: 'p',
        text: 'Open **Studio** ([[Ctrl+.]]) and choose **Colours**. Colour changes apply to the page on screen, to exports and to printing. They are kept with your settings, not as layers in the Edits history.',
      },
      { kind: 'heading', text: 'Themes' },
      {
        kind: 'p',
        text: 'Pick one of 30 built-in themes or one of your own. **Auto**, **Swap** and **Keep** set how a light colour is matched to a dark one when the page changes between light and dark (for example, white paper to black). Press **Apply** to recolour the notebook with the chosen theme. Selecting a theme alone does not change anything yet.',
      },
      {
        kind: 'p',
        text: 'The buttons beside the theme list copy and edit a theme, start a new one, or import a theme file in TOML or JSON. A theme gives a page colour and named colours, for example `ink = "#3b2f2f"`. Your own themes are saved with your settings and appear in the theme list under **Yours**.',
      },
      { kind: 'heading', text: 'Colours one by one' },
      {
        kind: 'p',
        text: 'Below the theme are the **Page**, **Template**, **Ink** and **Fills** colours found in the open notebook. Click a colour to choose a replacement. Right-click a colour for more options: restore its original colour, swap its light and dark, or copy its hex code. For ink colours, the menu also offers to write with that colour or add it to your pen colours. Each change shows on the page as you make it.',
      },
      {
        kind: 'p',
        text: 'The contrast button beside **Colours** swaps light and dark of every colour. The reset button beside it restores all original colours. **Reset all view settings** in a view panel’s header resets colours, hidden items, template, width and cropping together.',
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'Pictures and stickers keep their colours',
        text: 'Images are never recoloured. Everything else goes through the colour settings. In the desktop app, colour changes are written into `.note` copies when you save one.',
      },
      { kind: 'heading', text: 'Show and hide' },
      {
        kind: 'p',
        text: 'The eye button in **Studio** opens **Show and hide**. Switch page colour, template, cover pictures, PDF pages, pictures, shapes, erased ink and individual pens, ink colours or line widths on and off. These are view settings too: hiding something keeps it out of view, exports and printing without deleting it. **Show every pen** turns every pen kind back on.',
      },
      {
        kind: 'p',
        text: '**Template** in Show and hide controls the dots, ruled lines or grid behind the page. **Cover pictures** controls full-page cover art separately, so you can hide the dotted background and keep the cover, or hide the cover on its own. **Page** in Studio can replace the background with blank, dots, ruled lines or a grid of boxes. Choose **Spacing** to set the gaps down to 0.1 mm, or **Number** to fit a chosen number of lines or boxes from edge to edge. A grid has separate vertical and horizontal spacing, or separate vertical and horizontal box counts. Empty edge margins only appear when a spacing does not divide the page evenly. In the desktop app, these view changes are not written into `.note` copies and the Export panel lists them as not saved.',
      },
    ],
    related: ['writing', 'export', 'around'],
  },
];
