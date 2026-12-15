/**
 * Help topics for edits: where edits live, how the Edits panel shows them, and how conflicts with
 * StarNote changes are read and settled.
 */
import type { HelpTopic } from '../types';

export const workTopics: readonly HelpTopic[] = [
  {
    id: 'edits',
    group: 'work',
    icon: 'layers',
    title: 'Where your edits go',
    summary:
      'Your edits sit on top of the notebook StarNote synced. The StarNote folder itself is never changed.',
    keywords: [
      'edit',
      'edits',
      'journal',
      'save',
      'history',
      'layers',
      'status',
      'edits panel',
      'save copy',
      'changes',
      'kept',
      'with my edits',
    ],
    blocks: [
      {
        kind: 'p',
        text: 'Think of the notebook from StarNote as the original. Every stroke, erase, move, resize, recolour, undo and redo you make here is kept as a separate layer on top of it. The page you see is the original with those layers stacked in order.',
      },
      {
        kind: 'p',
        text: 'Because the layers are saved as you go, you can close the window without losing your work. **Save .note copy** is only needed when you want a new `.note` file to open in StarNote.',
      },
      { kind: 'heading', text: 'The status button' },
      {
        kind: 'figure',
        figure: 'status-spot',
        caption:
          'The status button opens one place for sync state, whether edits are being kept, and conflicts, with links into Help. It also has Save .note copy, Show folder and Bring back erased when they apply.',
      },
      { kind: 'heading', text: 'Kept as you make them' },
      {
        kind: 'p',
        text: 'SN Studio writes each layer to the save folder within about a second, as a small journal entry. Opening the notebook again replays them, undo history included. The **Edits** row of the status button shows when edits were last kept.',
      },
      {
        kind: 'p',
        text: 'The save folder is set in **Settings**. By default it is `StarNote/SN Studio` in your StarNote folder, or `Documents/SN Studio` before a sync folder is chosen. On Windows and macOS Drive for desktop uploads that default folder to your Google Drive; on Linux `rclone copy` only downloads, so it stays on this computer. To keep edits on this computer only everywhere, choose a save folder outside StarNote in **Settings**.',
      },
      {
        kind: 'p',
        text: 'To take your edits into StarNote, save a `.note` copy and open or import it there. Keep your original export as a backup: the saved file keeps the notebook’s ID, so StarNote may treat it as the same notebook. Importing an edited file back into StarNote has not been tested against every version.',
      },
      { kind: 'heading', text: 'The Edits panel' },
      {
        kind: 'figure',
        figure: 'edits-panel',
        caption:
          'The Edits panel: entries are grouped under day headings, with badges for conflicts, undone and discarded edits. Pick an entry to outline it on the page; open its chevron for details.',
      },
      {
        kind: 'p',
        text: 'Open **Studio** ([[Ctrl+.]]) and choose **Edits**. Your edits are listed under day headings, newest first. Writing on one page with one pen, with no pause over two minutes, becomes one entry, such as “Wrote 24 strokes with the ballpoint”.',
      },
      {
        kind: 'list',
        items: [
          'Pick an entry to scroll to it and outline it on the page. The rest of the page dims briefly so you can spot it.',
          'Open its chevron for the details: time, pen, ink and width, how far something moved, its size, the colour before and after, and whether it is shown, undone, discarded or in conflict.',
          'Filter by kind (writing, erasing, moves and resizes, recolours), by status (shown, undone, conflicts, discarded), or to **This page only**. Switch between newest and oldest first.',
          'A conflict shows a red and green diff and buttons to settle it. **Resolving conflicts** explains each choice.',
        ],
      },
      { kind: 'heading', text: 'With my edits or StarNote copy' },
      {
        kind: 'p',
        text: 'In **Export** and **Print**, the **Notebook** choice sets what leaves the app. **With my edits** (the default) includes every layer. **StarNote copy** takes the notebook as StarNote last saved it, with none of your edits. The choice is remembered for the next export or print.',
      },
      { kind: 'heading', text: 'When StarNote changes a notebook' },
      {
        kind: 'p',
        text: 'StarNote keeps working on its own copy. When it later changes a notebook that has your edits, SN Studio applies your layers to the new version:',
      },
      {
        kind: 'list',
        items: [
          'If StarNote made the same change, your edit quietly goes away. For example, you erased a stroke and StarNote deleted it too, or you recoloured something to the colour StarNote gave it.',
          'If StarNote changed or deleted something you edited, your edit becomes a **conflict**. The page shows StarNote’s version until you choose what to do. The status button shows how many conflicts there are, and the tab dot turns amber.',
        ],
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'View settings are separate from edits',
        text: 'Colours, hidden items, replacement templates, width scale and cropping are view settings kept with your settings, not layers in the Edits history. They apply to exports and printing, and some of them cannot be written into `.note` copies; see **Colours and themes** and **Export formats**.',
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'Deleting pages leaves them in the notebook',
        text: 'Deleting a page in the Pages list only takes it out of the view, page exports and printing. The page stays in the notebook and in `.note` copies, and **Bring back** restores deleted pages.',
      },
    ],
    related: ['conflicts', 'sync', 'files', 'formats'],
  },

  {
    id: 'conflicts',
    group: 'work',
    icon: 'conflict',
    title: 'Resolving conflicts',
    summary:
      'Why a conflict appears, what the red and green marks mean, and how to keep your edit or StarNote’s version.',
    keywords: [
      'conflict',
      'conflicts',
      'diff',
      'yours',
      'starnote',
      'clash',
      'resolve',
      'changed',
      'deleted',
      'discarded',
      'keep',
      'again',
      'rebase',
      'red',
      'green',
      'merge',
      'edit history',
    ],
    blocks: [
      {
        kind: 'p',
        text: 'A conflict happens when StarNote changes or deletes something you edited here, after your edit was made. SN Studio never guesses which version you want: it shows StarNote’s version on the page and waits for you to choose.',
      },
      {
        kind: 'figure',
        figure: 'conflict',
        caption:
          'On the page, your version is outlined in dashed red and StarNote’s in green. The entry’s dropdown compares them in the same colours: − for yours, + for StarNote’s.',
      },
      { kind: 'heading', text: 'Where conflicts appear' },
      {
        kind: 'list',
        items: [
          'The status button in the toolbar shows a count beside the notebook’s sync state when conflicts exist, and a **Show conflicts** button that opens the Edits panel.',
          '**Studio > Edits** shows a banner at the top offering **Show conflicts**. Conflict entries get a **Conflict** badge. Use the status filter to see only conflicts, undone or discarded edits.',
          'Click a conflict entry to scroll to it on the page. Your version appears as a dashed red box labelled **Yours**; StarNote’s version is a green box labelled **StarNote**. The outlines clear when you leave the Edits panel or close it.',
        ],
      },
      { kind: 'heading', text: 'Reading the diff' },
      {
        kind: 'p',
        text: 'Open the conflict’s chevron in the Edits panel. Lines marked **−** in red are your version; lines marked **+** in green are StarNote’s. Each changed line shows both versions, such as colour, position, size, or the time each version was changed. The buttons under the diff settle the conflict.',
      },
      { kind: 'heading', text: 'Your choices' },
      {
        kind: 'definitions',
        items: [
          {
            term: 'Move again, Recolour again or Erase again',
            text: 'Keep your edit and apply it to StarNote’s new version. **Move again** puts a moved or resized object where you had it; **Recolour again** uses your colour; **Erase again** removes the object from the new version. The entry becomes shown again. These buttons appear when StarNote changed an object you edited.',
          },
          {
            term: 'Keep StarNote version',
            text: 'Drop your edit and keep what StarNote saved. The entry stays in the history, marked **Discarded**.',
          },
          {
            term: 'Dismiss or Discard stroke',
            text: 'Shown when StarNote deleted the object you edited, or when a stroke you drew lands on a page StarNote deleted. There is nothing left in StarNote to apply the edit to, so the edit is dropped and the entry is marked **Discarded**.',
          },
        ],
      },
      { kind: 'heading', text: 'When StarNote made the same change' },
      {
        kind: 'p',
        text: 'If StarNote erased an object you also erased, or recoloured it to the same colour, SN Studio treats the edit as settled and drops it quietly. No conflict appears. The entry still remains in your edit history.',
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Taking your edit into StarNote',
        text: 'After settling conflicts, use **Export > Save .note copy** to write a copy StarNote can import. Keep your original backup; see **Export and print recipes**.',
      },
      {
        kind: 'callout',
        tone: 'note',
        title: 'Fewer conflicts',
        text: 'When you can, change a page in one place at a time. If you plan to keep writing a notebook in StarNote, sync and open its latest version here before editing, and watch the status button’s conflict count. The Edits panel keeps every edit, so nothing is lost while you decide.',
      },
    ],
    related: ['edits', 'sync', 'export'],
  },
];
