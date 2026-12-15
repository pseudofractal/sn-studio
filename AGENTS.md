# AGENTS.md

SN Studio (see `src/lib/brand.ts`) is an unofficial desktop app (Electron) that recolours,
filters, prints and exports StarNote `.note` notebooks and follows StarNote's Drive sync folder.
There is no browser build: the page always runs inside the desktop shell, so code calls
`desktop()` directly and never branches on where it runs. Read `README.md` before changing code.

## Working rules

- Match the surrounding code, naming, formatting and test patterns. Keep changes focused; do not
  refactor unrelated code, reformat whole files or upgrade dependencies.
- Never claim a check passed without running it. Report the command and result.
- Never commit `.note` files, reference dumps or exports: they contain private writing.
- The app must not send note content anywhere. Do not add network requests, analytics or remote
  fonts.
- Launch a packaged build with a scratch `--user-data-dir` after changing the main process, and
  check that nothing was downloaded into it (for example `Dictionaries/`): requests from
  Electron's browser process skip the `webRequest` block.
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
- `src/lib/format/syncFolder.ts` — replays a notebook's change sets from StarNote's Drive sync
  folder into a `Note` (see `assembleNote` in `note.ts`); `SyncChange.objects` lists what each
  change set touched, so the page view redraws only that. `syncNoteWriter.ts` writes the replay
  as a `.note` laid out like a backup, with the library record of the newest backup, so edits
  are saved into it by `noteWriter.ts` like any other note.
- `desktop/` — the Electron main process (`main.cts`: `app://` scheme that streams files, network
  block, IPC, flushing edits before the window closes), its preload (`preload.cts`), the sync
  folder's listing, reading and watching (`syncFolder.cts`), backups found by reading only zip
  directories (`backups.cts`; a library backup counts as a backup of every notebook in it),
  exporting a StarNote folder's backups as PDFs (`pdfArchive.cts`, with `src/lib/pdfArchive.svelte.ts`,
  `archivePaths.ts` and `ArchiveDialog.svelte` on the page's side), settings (`settings.cts`), the recent shelf, local files and user
  fonts (`library.cts`), the edit journal and dated copies on disk (`journal.cts`), and shared
  helpers: path guards (`paths.cts`), version-7 UUIDs (`uuid7.cts`) and the app's name
  (`brand.cts`, which repeats `src/lib/brand.ts` because the main process cannot import `src/`);
  `tsc -p desktop` builds them into `dist-desktop/`. `src/lib/desktop/` is the page's side: the
  shared types, `desktop()`, settings state, and `syncLibrary.svelte.ts`, which opens synced
  notebooks and applies new change sets as they arrive.
- `src/lib/geometry/` — pen engines, stroke outlines, tape outlines (`tapes.ts`), every shape
  geometry the app stores (`shapes.ts`, with the measured arrowhead and bracket sizes), polygon
  conversion (`polygons.ts`), `clipper2-ts` union (`union.ts`, kept apart so the main thread does
  not bundle `clipper2-ts`), the lazy worker pool (`service.ts`) and cache. The engines and path
  smoothing are streams (`push`, `finish`, `clone`); `liveOutline` in `pens.ts` builds a stroke
  being written piece by piece, and `tests/liveOutline.test.ts` checks the pieces make the finished
  outline.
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
  build, so no file comes from another site. Template backgrounds (dots, lines or grid) and
  full-page cover pictures are separate layers in the view settings, so Show and hide can control
  them independently. Replacement backgrounds are sized by spacing or by line/box counts, use the
  page edges when they fit, and center only the leftover when they do not.
- `src/lib/studio.svelte.ts` — application state: each note's read-only base, its edit layers and
  their composition, undo and redo, and what exports take (`exportSource`, `editedSource`);
  `src/lib/edit/layers.ts` — the layer model: draw, erase, transform and recolour edits, each
  naming the `modifiedMs` of the objects it acted on, and undo, redo, drop and rebase layers that
  act on an edit; `composeLayers` stacks them on the base and reports conflicts where StarNote
  changed or deleted an edited object since (an erase of a deleted object is dropped silently);
  `src/lib/edit/conflicts.ts` — conflicts as Edits panel items; `src/lib/edit/objectEdits.ts` —
  which objects can be moved or recoloured, and the move and resize matrices;
  `src/lib/notebooks.svelte.ts` — opening, the recent shelf, saving dated `.note`
  copies and closing; `src/lib/journal.svelte.ts` — the edit journal: small dated gzip entries
  per notebook in the save folder, replayed when the notebook opens again (version 2 entries
  hold layers; version 1 entries, from before layers, are read as erase and draw layers by
  `layersFromEntries`; the v1 format is in `src/lib/journalEntries.ts`);
  `src/lib/userFonts.svelte.ts` — user-supplied `.ttf`/`.otf` fonts kept by the desktop app;
  `src/lib/saveFile.ts` — the save dialog; `src/lib/layout.ts` — panel widths;
  `src/lib/appearance.svelte.ts` — the dark, light or system theme;
  `src/lib/pageRange.ts` — page range text; `src/lib/storageMigration.ts` — copies settings
  saved under the old name (Inkstar); `src/lib/help/` — the built-in, offline help (`types.ts`
  for topics, groups and blocks including `code` and platform `tabs`; `inline.ts` for `[[key]]`,
  `code` and `**bold**` tokens; `topics/` split into `start.ts`, `sync.ts`, `work.ts`, `more.ts`
  and `care.ts`, combined by `content.ts` into 16 pages; `platform.ts` picks the first platform
  tab from the user agent; `search.ts` for all-words prefix search with shortcut-row ranking and
  snippets, including text inside tabs and code blocks), with `src/lib/help.svelte.ts` for whether
  Help is open and which topic it shows; `src/lib/uiScale.ts` — allowed interface sizes (80% to
  200%), stepping and the Ctrl/Cmd+Shift shortcut detection, with `src/lib/uiScale.svelte.ts`
  holding the chosen size (local storage, applied to the Electron window as its zoom factor while
  page zoom stays separate in `reader.svelte.ts`).
- `src/components/` — Svelte 5 components (runes). The reading view: `TabStrip` (notebook tabs,
  the start page tab, and the export folder, Help, About, Settings and theme buttons), `ReaderToolbar`
  (with `PageField`, `StatusSpot`, `Popover` menus and the actions in `readerActions.ts`),
  `ReaderRail` (the side bar: `PageList`, `ContentsView`, `SearchView`; its Pages heading has
  one-large-column / two-column buttons for `reader.pageColumns`), `PageView` (the pages,
  with `PagePositionRail`) and `PenPalette`, laid out by `EditorWorkspace`; their shared state
  (side bar, two pages, dark pages, full screen, zoom, search) is `src/lib/reader.svelte.ts`, and
  contents and text search live in `src/lib/reading/`. `SidePanel.svelte` (the studio panels)
  holds the sections (`ColourPanel`, `WritePanel`, `ExportPanel` and others); `Logo` draws the mark in
  Mocha or Latte (kept in sync with `public/icon.svg`, which stays Mocha for the browser icon);
  `PenSample` draws a pen's sample stroke; `EditsPanel` lists each notebook's edits and
  conflicts; `SelectionFrame` moves and resizes the selection; `ExportEditsChoice` picks the
  edited or StarNote notebook for export and print; `EditsStatus` (journal state and "Save .note copy") is
  shared by the Write and Export sections; `SettingsDialog` is laid out like `HelpDialog`:
  left-side tabs (Appearance, Reading, Folders, Sync, Writing, Start page, Panels) with arrow-key
  navigation, a heading and summary per tab, one scrollable pane, and a fuzzy search
  (`src/lib/settingsSearch.ts`) over every setting's title, description and keywords. A result
  opens its tab and focuses/scrolls to the control's anchor. Folders renders `SettingsFolders`
  (sync, StarNote, save and export folders, each a `FolderSetting`); `SettingsReading` holds the
  side bar and page-layout toggles; `SettingsSync` holds the on-open Drive check;
  `SettingsPreferences` takes a `tab` prop and renders the other preference tabs (theme and
  interface size, finger writing, recent shelf, panel widths), each setting a `SettingsSection`;
  `Welcome` is the start page: the notebook opened last (`notebooks.notePlace` keeps the page each notebook was left on, with a picture of it), other recent notebooks, the synced notebooks with `LibraryDialog` grouping them by StarNote library folder (read from backups by `syncLibrary.readFolders`), local files, and the open-file box; `AboutDialog` holds what the app does and links each group to its help topic; `HelpDialog` is the searchable Help dialog (sidebar topics, search, card overview, recursive block renderer with `tabs` and `code`, roving arrow-key platform tabs that start on this computer's platform, action buttons for the sync setup guide and Settings). `HelpText` renders inline key/code/bold markup. `HelpFigure` adds the caption and picks `HelpSyncFigure` (sync flow, sync ring, Windows/macOS folder paths, Linux rclone path) or `HelpReadingFigure` (toolbar, start page, page field, position rail, reading options, conflict, edits panel, status popover, export menu, save folder tree, pen bar). `InterfaceSizeControl` (the − / percentage / + group) sits in `TabStrip` beside the theme button and in `SettingsPreferences`. `?` and `Ctrl+/` open Keyboard shortcuts from `App.svelte`, which also handles the interface-size shortcuts and applies the saved zoom from `main.ts` before the first frame; the status popover's sync, edits and conflict rows also link into Help.
  `SyncSetupDialog` is the Google Drive setup guide (`SyncSetupWindows`, `SyncSetupMac`, and for
  Linux `LinuxSetupSummary`, `SyncSetupLinux`, `LinuxGoogleClient`, `LinuxInstallRclone`,
  `LinuxKeepCopied`; shared `SetupStep`, `GuideLink`, `CommandBlock`, `FindStarNoteFolder`;
  state in `src/lib/desktop/syncSetup.svelte.ts`, Linux commands in
  `src/lib/desktop/linuxGuide.ts`). **Copy guide** copies the guide as shown as Markdown
  (`src/lib/guideMarkdown.ts`, driven by `data-guide-*` attributes on the guide's elements; a
  command block's `guideText` keeps pasted secrets out). `src/lib/copyFeedback.svelte.ts` is the
  shared "Copied" state of copy buttons. The main process side is `desktop/driveSetup.cts`, which holds
  the only external links and opens them with `shell.openExternal`, and `desktop/linuxSetup.cts`,
  which reads `os-release`, finds rclone and Nix, and writes the copy timer's unit files. It runs
  no programs and never reads rclone's config, which holds the Drive token. Right-click menus: `src/lib/contextMenu.svelte.ts` (state and
  the `menu()` attachment), `ContextMenu.svelte` (mounted once in `App.svelte`, which also has the
  general menu), and `pageActions.svelte.ts` for actions several menus share.
- `flake.nix` and `nix/` — the Nix package (`package.nix`: `buildNpmPackage` from
  `package-lock.json` through `importNpmLock`, so no hash to update, wrapped with nixpkgs'
  Electron), the home-manager and NixOS modules, and `sync.nix`, the copy timer they share.
  `sync.nix` repeats the values in `desktop/linuxSetup.cts`; `tests/nixFlake.test.ts` fails when
  they differ. A new top-level source file the build needs goes in `package.nix`'s fileset.
- `tests/` — Vitest: polygon properties, scene building, text boxes, tables, tags and tape
  (`items.test.ts`), themes, print layout, panel layout and page ranges, `.note`
  writing, writing strokes (`drawing.test.ts`), what the page view redraws
  (`sceneChange.test.ts`), the continuous page column (`pageLayout.test.ts`), format markers (`formatVersion.test.ts`), PDF import and its vector
  export (`pdfImport.test.ts`), settings migration, sync folder replay and its `.note` writer
  (`syncFolder.test.ts`; `syncParity.test.ts` checks both against real backups), and
  parity with the Python reference. `noteFixture.ts` builds
  small synthetic notes. `shapes.test.ts` covers every shape geometry. `help.test.ts` covers the
  help content (unique topics, valid related links, balanced inline markup, the help shortcuts
  listed, Windows/macOS/Linux tabs with content on each sync page), inline parsing, platform
  detection and search ranking including text inside tabs and code blocks. `uiScale.test.ts`
  covers interface-size levels, snapping, stepping and shortcut detection.
  `settingsSearch.test.ts` covers the Settings tabs, anchors and fuzzy search across titles,
  descriptions and keywords. `layers.test.ts`
  covers stacking edit layers, undo and redo, conflicts and their resolution, and reading version
  1 journals. `desktop.test.ts` covers the main process (path guards, the journal,
  reading plain, wrapped, library and zip64 backups) through the compiled modules:
  `buildDesktop.ts` runs `tsc -p desktop` before the tests and `desktopModules.ts` loads
  `dist-desktop/`, because Vite cannot load `.cts` files.
- `scripts/parity/` — dumps reference outlines for the parity test.
- `scripts/bench/` — deterministic synthetic notebook and sync-folder benchmarks: `pipeline.ts`
  (run via `run-pipeline.mjs` / `npm run bench`) measures unpack, decode, sync replay, geometry,
  scene building, `.note` write/verify and PDF export; `electron.mjs` (`npm run bench:electron`)
  launches the built Electron app over CDP to measure cold start, Welcome idle, dense notebook
  opening, scroll/zoom/restyle/eraser frame timings, and process-tree PSS/RSS memory.
- `build/` — packaging resources: the icons (`npm run icons` redraws them from `public/icon.svg`
  and `build/icon-mac.svg`) and `linux/install-desktop-entry.sh`, which adds the menu entry and
  the `.note` file type for the AppImage and `.tar.gz` builds. The electron-builder settings are
  under `build` in `package.json`; `.github/workflows/release.yml` builds every platform from a
  `v<version>` tag and drafts a release.

## Commands

```sh
npm ci
npm run desktop:dev  # with `npm run dev` running: the window loads the dev server
npm run check
npm run lint     # ESLint and Prettier; run `npx prettier --write <files>` on changed files
npm test         # set NOTE_PARITY_DIR to include the parity test
npm run bench    # core pipeline micro/meso benchmark (synthetic 12-page notebook)
npm run bench:electron  # built Electron E2E benchmark over CDP
npm run build
npm run desktop  # the Electron window; set SYNC_PARITY_DIR for the sync parity test
npm run package  # installers in release/: only dist/ and dist-desktop/ in an asar, en-US locale
nix build        # the Nix package in result/; `nix flake check` evaluates every output
```

Electron checks (`bench:electron`, Playwright `_electron` runs) on a Linux desktop: run them on a
virtual display from the dev shell. Wayland compositors such as niri send no frame callbacks to a
window outside the visible view, so screenshots and `requestAnimationFrame` waits stall there, and
benchmark numbers pick up compositor noise.

```sh
env -u WAYLAND_DISPLAY XDG_SESSION_TYPE=x11 xvfb-run -a -s "-screen 0 1920x1200x24" npm run bench:electron
```

Electron chooses Wayland from `XDG_SESSION_TYPE`, hence the override. `xvfb-run`'s default 640x480
screen is too small for the page view.

## Commits

Use `type(scope): concise description`, one primary type and scope per commit, with short factual
detail lines when useful.
