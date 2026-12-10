# AGENTS.md

SN Studio (see `src/lib/brand.ts`) is an unofficial, static, browser-only web app that recolours,
filters, prints and exports StarNote `.note` notebooks. Read `README.md` before changing code.

## Working rules

- Match the surrounding code, naming, formatting and test patterns. Keep changes focused; do not
  refactor unrelated code, reformat whole files or upgrade dependencies.
- Never claim a check passed without running it. Report the command and result.
- Never commit `.note` files, reference dumps or exports: they contain private writing.
- The app must not send note content anywhere. Do not add network requests, analytics or remote
  fonts.
- Pictures embedded in notes are never recoloured; every other colour goes through
  `resolveColor` with its role.
- Update `package-lock.json` through npm, never by hand.
- The `.note` writer must change only what an edit names: unchanged zip entries, protobuf fields
  and JSON text stay byte for byte as the app wrote them, and every written file is decoded again
  (`verifyEditedNote`) before it is offered. Strokes written here are added as new records and a
  new points file (`strokeWriter.ts`), never by rewriting the app's own.
- Add a value to the known format markers in `src/lib/format/formatVersion.ts` only after a real
  export with that value has been read, saved as `.note`, and checked. A new value turns `.note`
  saving off on purpose.
- The project is unofficial. Name StarNote only to say which notebooks the app opens, always with
  "unofficial" or the disclaimer nearby; never use its logo or styling. Use `APP_NAME` and
  `APP_SLUG` from `src/lib/brand.ts` for this app's own name.
- No interface text is smaller than the browser's default size (1rem). Do not use `text-xs`,
  `text-sm` or smaller sizes; set secondary text apart with the `muted` class instead. `app.css`
  keeps daisyUI's controls at 1rem.

## Repository map

- `src/lib/format/` — `.note` decoding (zip, protobuf, object model in page units of 0.1 mm, with
  text boxes, tables, tags, tape, excerpts, recordings and overflow pieces). Unzipping is apart
  (`noteArchive.ts`) so the app can unzip in a worker (`unpackInWorker.ts`) and only decode on
  the main thread; `readNote` does both at once. Also the text box HTML
  (`richText.ts`), the file format markers and the versions known to work (`formatVersion.ts`),
  and writing edits back (`noteWriter.ts`, with in-place protobuf, JSON and zip
  edits; `strokeWriter.ts` encodes strokes written here).
- `src/lib/geometry/` — pen engines, stroke outlines, tape outlines (`tapes.ts`), polygon union,
  the worker pool and cache. The engines and path smoothing are streams (`push`, `finish`,
  `clone`); `liveOutline` in `pens.ts` builds a stroke being written piece by piece, and
  `tests/liveOutline.test.ts` checks the pieces make the finished outline.
- `src/lib/edit/` — view settings, colour roles and print modes, inventory of pens and colours,
  themes (`themes.ts`: parsing and nearest-colour matching), pens and points of strokes written
  here (`drawing.ts`), and `noteEdits.ts`, which turns the editor state into `.note` edits.
- `src/lib/print/` — print settings and the sheet layout shared by the preview and the PDF.
- `src/lib/render/` — the draw list (`scene.ts`) and its canvas, PDF and SVG back ends; font
  parsing, user-supplied font registry and default metrics (`fonts.ts`); text layout shared by every back end (`text.ts`); the
  tiled page renderer (`view.ts`, one per page, several painting into one canvas; a new tile is
  drawn in parts sized to the frame budget and kept as a bitmap; every page's tiles share one
  memory budget, least recently shown dropped first, and prepared pages off screen are drawn
  ahead in spare frame time once every page on screen is finished; their PDF pages render in the
  background until they come on screen), where the page
  view places its pages for continuous scrolling (`pageLayout.ts`), operation bounds (`bounds.ts`;
  a fill's bounds come with its rings, computed where the rings are made)
  and what a change redraws (`sceneChange.ts`); hit testing; replay; `liveInk.ts` draws the stroke being written on two
  canvases over the page; `pdfPages.ts` renders the PDF pages of notes imported from a PDF with
  pdf.js (loaded on first use; bitmaps sized to the view, dropped least recently used past a
  pixel budget). PDF export and printing embed those pages as vectors (`pdf.ts`), SVG export as
  PNG images. `vite.config.ts` serves pdf.js's helper files at `pdfjs/` and copies them into the
  build, so no file comes from another site.
- `src/lib/studio.svelte.ts` — application state, with undo and redo and per-note edit
  revisions; `src/lib/autosave.svelte.ts` — per-notebook autosave, to a file or into the
  browser; `src/lib/recent.svelte.ts` — recent notebooks, covers and autosave's kept copies in
  IndexedDB; `src/lib/userFonts.svelte.ts` — user-supplied `.ttf`/`.otf` fonts in IndexedDB;
  `src/lib/saveFile.ts` — downloads and the save dialog; `src/lib/layout.ts` — panel widths;
  `src/lib/pageRange.ts` — page range text; `src/lib/storageMigration.ts` — copies settings
  saved under the old name (Inkstar).
- `src/components/` — Svelte 5 components (runes). `SidePanel.svelte` holds the sections
  (`ColourPanel`, `WritePanel`, `ExportPanel` and others); `Logo` draws the header mark in
  Mocha or Latte (kept in sync with `public/icon.svg`, which stays Mocha for the browser icon);
  `PenSample` draws a pen's sample stroke; `AutosaveControls` is shared by the Write and Export
  sections; `Welcome` is the start page with the recent notebooks. Right-click menus: `src/lib/contextMenu.svelte.ts` (state and
  the `menu()` attachment), `ContextMenu.svelte` (mounted once in `App.svelte`, which also has the
  general menu), and `pageActions.svelte.ts` for actions several menus share.
- `tests/` — Vitest: polygon properties, scene building, text boxes, tables, tags and tape
  (`items.test.ts`), themes, print layout, panel layout and page ranges, `.note`
  writing, writing strokes (`drawing.test.ts`), what the page view redraws
  (`sceneChange.test.ts`), the continuous page column (`pageLayout.test.ts`), format markers (`formatVersion.test.ts`), PDF import and its vector
  export (`pdfImport.test.ts`), settings migration, and
  parity with the Python reference. `noteFixture.ts` builds
  small synthetic notes.
- `scripts/parity/` — dumps reference outlines for the parity test.

## Commands

```sh
npm ci
npm run dev
npm run check
npm run lint     # ESLint and Prettier; run `npx prettier --write <files>` on changed files
npm test         # set NOTE_PARITY_DIR to include the parity test
npm run build
```

## Commits

Use `type(scope): concise description`, one primary type and scope per commit, with short factual
detail lines when useful.
