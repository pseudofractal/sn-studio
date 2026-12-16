# SN Studio

An unofficial desktop studio and browser viewer for StarNote `.note` notebooks: recolour, filter,
write, print, and export to PDF, PNG, SVG, or JSON, and follow StarNote's Google Drive sync folder as
it changes. The desktop app runs on your computer and its window makes no network requests. With the
Linux guide's rclone copy, the app starts rclone to bring an open notebook up to date (see Privacy).

The website in `web/` is published with GitHub Pages. It has a home page, a download page with a
dated stable/nightly changelog, all 16 help pages, and a read-only browser viewer that opens
`.note` files without installing anything. Nothing in the website uploads files or uses analytics.

SN Studio is not made by or affiliated with the makers of StarNote.

## Install

Downloads are on the website's download page and the
[releases page](https://github.com/pseudofractal/sn-studio/releases). The website offers a
**Stable** channel and dated **Nightly** prereleases, chooses the likely platform and picks the
recommended installer for it. The builds are not signed, so Windows and macOS warn the first time
they open.

- **Linux.** Make `sn-studio-<version>-linux-x86_64.AppImage` executable and run it. To add it to
  the application menu and let it open `.note` files, run
  `./install-desktop-entry.sh path/to/the.AppImage` (the script is attached to each release). The
  `.tar.gz` build has the script inside: unpack it anywhere and run `./install-desktop-entry.sh`.
  `--uninstall` removes the menu entry. Both builds start Chromium with `--no-sandbox`, as
  electron-builder's Linux builds do by default.
- **Windows.** Run `sn-studio-<version>-windows-x64-setup.exe` (or `arm64` for ARM PCs). It installs
  for the current user, with no administrator rights. If SmartScreen stops it, choose **More info**,
  then **Run anyway**.
- **macOS.** Open `sn-studio-<version>-macos-arm64.dmg` (Apple silicon) or `-x64.dmg` (Intel) and
  drag SN Studio to Applications. The first time, right-click the app and choose **Open**, or allow
  it under **System Settings, Privacy & Security**.

- **Nix.** The flake builds SN Studio from source and runs it with nixpkgs' Electron.
  `nix run github:pseudofractal/sn-studio` tries it. To install it with the menu entry, the icon and
  the `.note` file type, add the flake as an input and import a module:

  ```nix
  # flake.nix
  inputs.sn-studio.url = "github:pseudofractal/sn-studio";

  # Home Manager (homeManagerModules.default) or NixOS (nixosModules.default)
  imports = [ inputs.sn-studio.homeManagerModules.default ];
  programs.sn-studio = {
    enable = true;
    sync.enable = true; # copy Drive's StarNote folder to ~/StarNote every 2 minutes
  };
  ```

  `sync.enable` installs rclone and adds the systemd user timer from the Linux sync guide (below).
  The `starnote` rclone remote is still made once by hand, as the guide shows, because rclone
  rewrites its config whenever the Drive token is refreshed. The NixOS module starts the timer for
  every user who logs in, so the Home Manager module suits a computer where only some users sync.
  `overlays.default` adds `pkgs.sn-studio`. Set `NIXOS_OZONE_WL=1` to run it on Wayland.

Installed builds offer to open `.note` files, without taking over StarNote's own association.
Opening a `.note` file while SN Studio is running adds it to the open window.

## Website and browser viewer

The static website lives in `web/` (built with Vite through `vite.web.config.ts`) and deploys to
GitHub Pages with `SN_WEB_BASE=/sn-studio/`; enable GitHub Pages with **GitHub Actions** as the
source in the repository settings, and change the base path for a custom domain or a root
deployment. Its routes are `/` (about and features), `/download` and `/download/changelog`,
`/help` and `/help/<group>/<topic>` for all 16 help topics, and `/viewer`.

The site is a single-page app over real per-route HTML files: internal links use `pushState`, the
main tabs are prefetched in idle time and kept mounted in the background, and switching tabs swaps
them without a reload or losing viewer state. The viewer's top strip has an **SN Studio** link back
to the home page.

The browser viewer shares the desktop app's reading, colour, show/hide, page, template, presets,
print, PDF/PNG/SVG/JSON export, replay and settings code, with compile-time `IS_WEB` guards removing
desktop-only features:

- **Kept in the browser:** reading with page thumbnails, contents, search, zoom, two-page view, dark
  pages and full screen; colour themes, preset themes and show/hide; template spacing/counts and
  cover pictures; cropping; presets; print; PDF, PNG, SVG and JSON export; replay video; settings.
- **Desktop only:** StarNote sync and library browsing, writing and editing, edit layers and
  conflicts, saving `.note` copies, archives and whole-folder PDF export. Help topics for those
  features are marked **Desktop app**.

The browser keeps recent notebook metadata, page covers and the `.note` file bytes in versioned
IndexedDB (`sn-studio-web`), and settings in a versioned `localStorage` envelope. Right-click a
recent notebook to **Forget** it, use **Forget all** on the start page or in **Settings > Start
page**, or turn off the **Remember** toggle; Settings also shows approximate storage usage and lets
you clear saved notebooks. Records carry schema versions so a later release can migrate them without
discarding newer data. Exports are downloaded through the browser; nothing is uploaded and the site
has no tracking or analytics.

The download page reads `web/generated/releases.json`, which the build refreshes from GitHub
Releases (`scripts/fetch-web-releases.mjs`); if the API cannot be reached, the previous file is
kept. Stable release notes are handwritten in `web/content/changelog.ts`; nightly entries list the
commits in each nightly prerelease's body.

## Getting started

## Getting started

```sh
npm ci
npm run desktop       # build the page and the desktop shell, then open the window
npm run desktop:dev   # with `npm run dev` running: load the dev server instead
npm run package       # installers for this platform in release/
npm run package:dir   # an unpacked app only (Linux: release/linux-unpacked/), quicker to build
npm run icons         # redraw build/icon*.png and public/icon.png from the SVG sources
npm run dev:web       # website and browser viewer at http://127.0.0.1:5173
npm run build:web     # refresh releases and build the static site into dist-web/
npm run preview:web   # preview the built site
```

`npm run package -- --win` builds the Windows installers on Linux when Wine is installed. The macOS
build needs a Mac.

Versions use `YYYY.MMDD.N` (for example `2026.1216.0`, valid semantic versioning). Pushing a tag
`v<version>` that matches `package.json` runs `.github/workflows/release.yml`, builds all three
platforms and publishes a GitHub release with the versioned installers and stable download aliases
(`sn-studio-linux-x86_64.AppImage`, `sn-studio-windows-x64-setup.exe`, and so on; see
`scripts/release-assets.mjs`). Nightly builds use dated prereleases such as
`v2026.1216.0-nightly.<run>`. `.github/workflows/nightly.yml` always builds on manual dispatch and
on its daily schedule builds only when the previous nightly is more than 7 days old and `main` has
commits since that nightly's tag; the first nightly is made by hand. Nightly releases list the
commits since the previous nightly in their body, which the website changelog reads.
`.github/workflows/pages.yml` builds and deploys the website on pushes to `main` and daily to pick up
new releases.

The start page shows the notebook you opened last, as a large picture of the page you left it on;
**Continue** opens it there. Beside it are your other recent notebooks and the StarNote sync
folder's notebooks, with **Browse folders** to find any of them by its StarNote library folder
(read from your backups). Along the bottom are the `.note` files you opened from this computer and
a box to open another: click it, or drop a file anywhere on the window. What the app can do is
under **About** (the info button at the top right).

Help is built into the app: click the question mark button at the top right, or press `?` for
**Keyboard shortcuts** or `Ctrl+/` for Help. The dialog has 16 searchable, illustrated pages
covering shortcuts, the start page and tabs, getting around, reading options, where edits go,
resolving conflicts, sync and StarNote, writing, export and print recipes, export formats, colours,
files and troubleshooting. The sync pages have separate **Windows**, **macOS** and **Linux** tabs
that open on this computer's tab: **Sync and StarNote** explains what changes on each system,
**Set up Google Drive sync** gives the full setup steps, and **Sync troubleshooting** has checks
for each. Help ships with the app, so it works offline. The status button and About link to the
relevant pages.

At the top right, beside the theme button, a small **− 100% +** control changes the size of the
whole interface: text, buttons, panels and dialogs, from 80% to 200%. It is separate from the
reading zoom for pages in the toolbar, and the same control is under **Settings > Appearance**.
`Ctrl+Shift+=` grows the interface, `Ctrl+Shift+-` shrinks it and `Ctrl+Shift+0` resets it to 100%
(`Cmd` instead of `Ctrl` on macOS); these also work while a dialog is open. Settings itself is
laid out like Help, with tabs down the left for **Appearance**, **Reading**, **Folders**, **Sync**,
**Writing**, **Start page** and **Panels**, and the chosen tab's settings on the right. A fuzzy
search at the top of the tabs finds settings by name, description or keyword and opens the tab at
the matching control; for example, **night** finds Dark pages and **folder** finds all the folder
settings. The Reading tab brings the side bar, scrolling, two pages and dark pages into Settings,
and Sync controls whether opening a synced notebook checks Google Drive automatically.

Each open notebook is a tab along the top, like a browser's; the star at the left end of the tabs
and the **+** beside them both go back to the start page. Open a `.note` file with **Ctrl+O**, the
open box on the start page, or by dropping it on the window. Under the tabs is the reading toolbar:
the side bar, the page field, zoom and the reading options on the left; search, the sync and edits
status, **Studio** (the recolour, show and hide, page, write, edits and info panels) and **Export**
(PDF or images, print, a `.note` copy, replay video) on the right. The round button at the bottom of
the page opens the pens; Esc puts them away. The pen bar holds up to ten inks and ten line
widths: click one to use it, double-click it (or right-click) to change it with a colour wheel, a
hex code or a width slider, and **+** adds one. Its palette button fills the inks from your colours,
the notebook's inks, a colour theme or a palette file. Ink pens and the highlighter keep their own
inks, and each pen its own widths.

## The sync folder

SN Studio can follow StarNote's Google Drive sync folder. Bring the folder to your computer
yourself, with Google Drive for desktop, rclone, or a similar tool, then choose it in the setup
guide or in **Settings** (the `StarNote` folder, or any folder above
`sync/v1/<account>/document`). **Set up sync** on the start page opens the guide:

- **Windows and macOS:** turn on sync in StarNote, install Drive for desktop, make the `StarNote`
  folder available offline, and find it on this computer.
- **Linux:** Google makes no Drive for desktop for Linux, and GNOME 50 dropped its Drive
  integration, so the guide sets up rclone. It reads `os-release` to show commands for Arch,
  Ubuntu or Debian, Fedora, NixOS or Home Manager. The steps make a Google sign-in client of your
  own (rclone's shared one is being retired), create a read-only `starnote` remote, copy the
  folder to `~/StarNote` with `rclone copy`, and repeat the copy every 2 minutes with a systemd
  user timer. The app can write the timer's two files, or you can use the Nix module it shows. It
  uses a copy rather than `rclone mount`, because a FUSE mount reports no changes to the app's
  file watcher.

The guide's links open in your browser; the app itself still makes no requests. **Copy guide**
copies the guide as shown, with its links and commands, as Markdown to paste into a chat or an
AI agent. A pasted client secret is replaced by a placeholder. Notebooks update as
soon as the copy on your computer changes, which depends on how often your sync tool pulls from
Drive.

With the Linux guide's copy in `~/StarNote`, a ring next to undo and redo shows where an open
synced notebook stands with Drive, and a click syncs it now. The app runs `rclone copy` for that
one notebook's folder when the notebook opens and when the ring is clicked. A short turning arc
means rclone is checking Drive. A growing arc shows how much of the new files it has copied. A
green ring means the notebook was up to date at the last check, and a red ring with an
exclamation mark means the sync failed. Hover over the ring for the time of the last sync, the
reason for a failure, and a countdown to the copy timer's next run (asked of systemd). The ring is
not shown for other sync folders, on Windows and macOS, or in the Flatpak build.

The folder holds no notebook titles. A notebook takes the title of its newest manual backup
(`<title>_<date>.note` in the `StarNote` folder), else the name of its PDF, else a short ID.

## Where your edits go

The notebook from Drive is read-only. Each edit made here (a stroke written, an object erased,
moved, resized or recoloured, and each undo and redo) is a layer on top of it, kept in order.
The page you see is the notebook with every layer applied.

When StarNote changes the notebook after you edit it, the layers are applied to the new version:

- If StarNote made the same change (you erased a stroke and it was deleted in StarNote too), your
  edit goes away silently.
- If StarNote changed or deleted an object you edited, the StarNote version is shown and the
  **Edits** panel (and the status button in the toolbar) lists the clash. Apply your edit again
  to the new version, or keep the StarNote version and drop your edit.

The **Edits** panel lists the edits as a history, newest first, with a heading for each day.
Writing on one page with one pen and no pause longer than two minutes is one entry ("Wrote 24
strokes with the ballpoint"). Pick an entry to scroll to it; the page view outlines it. Its
dropdown gives the details: the pen, ink and width, how far something moved, the colour before
and after, and whether the edit is shown, undone or discarded. A conflict shows your edit and the
StarNote version line by line, like a diff: yours in red, StarNote's in green. The page outlines
both, labelled **Yours** and **StarNote**. Filter by kind of edit, by status or to the current
page, and switch between newest and oldest first.

Edits are kept in a save folder, `StarNote/SN Studio` by default (`Documents/SN Studio` before a
sync folder is chosen); **Settings** changes it.

- **Journal:** every layer is kept within a second, as a small dated entry under
  `journal/<notebook>/<yyyy-mm>/`. Opening the notebook again replays them, with the undo history,
  so nothing is lost when the window closes.
- **Dated copies:** **Save .note copy** writes the whole notebook with its edits as
  `<title>_<yyyy-mm-dd_hh_mm_ss>.note`, named like StarNote's backups. A notebook from the sync
  folder is written as a new `.note` from the folder, with the title, page order and library
  record of its newest backup; the sync folder itself is never written to.

If the save folder is inside the synced `StarNote` folder, your sync tool decides whether those
files reach Drive: a two-way tool uploads them, `rclone sync` from Drive deletes them. Settings
warns about this.

## Privacy

Nothing leaves your computer: no uploads, analytics, remote fonts, or network requests (the window
blocks them). The one exception is rclone. With the Linux guide's copy, the app runs `rclone copy`
for a synced notebook when it opens and when you click the sync ring, and rclone downloads from
your Drive with its read-only sign-in. The app does not read rclone's config. SN Studio stores:

- **Settings** (theme, layout, pens, colours, presets, print options) in the window's
  `localStorage`, and the sync, save and export folders in `settings.json` in its user data
  folder.
- **The recent shelf, its covers, and fonts** you add in the user data folder. Turning off
  **List notebooks opened here on the start page** in Settings forgets the shelf.
- **Your edits** in the save folder (see above).

The website and browser viewer keep their data in the browser, never on a server: recent notebook
metadata, page covers and `.note` file bytes in IndexedDB (`sn-studio-web`), and settings in
`localStorage`. **Forget**, **Forget all** and the **Remember** toggle clear or disable the recent
shelf from the start page or Settings. The website has no cookies, accounts, analytics, tracking
scripts or remote fonts; PDF.js assets, fonts and scripts are served from the same site. GitHub Pages
hosts the site and, like any host, receives ordinary web requests under GitHub's privacy statement.
Links to GitHub Releases open GitHub in your browser. The build reads public release metadata from
GitHub at build time; visitors are not tracked. The browser viewer's Privacy and files help page
covers this in the app's Help as well.

## What it does

- **Recolour:** Replace page, template, ink, shape, text box, table, tag, and tape colours (pictures
  and stickers keep their own colours). Apply 30 built-in themes or import your own.
- **PDF imports:** Notebooks made from a PDF show its pages under the ink, on screen and in every
  export. PDF export and printing keep the PDF's text and drawings as vectors.
- **Show and hide:** Toggle page colour, template dots/lines, cover pictures, PDF pages, pictures,
  text boxes, stickers, tables, tags, tape, pen kinds, ink colours, or stroke widths. Show erased
  ink in red or play/save voice recordings in Info.
- **Read:** Scroll through every page in one column, show two pages side by side like an open
  book, or turn off continuous scrolling to show one page at a time. Dark pages invert the page
  colours for reading at night, and full screen hides everything but the pages. The side bar has the
  page thumbnails (in one large column or two columns, picked beside the Pages heading), the
  contents of an imported PDF (its bookmarks), and search through the PDF's text and typed text
  boxes. The page field takes a page number, a heading from the contents, or
  words to search for. The bar at the right edge shows where you are, with marks at chapters and
  search matches; drag it to move through the notebook.
- **Write and arrange:** Draw with six pens (stylus pressure-sensitive) and your own colour palette,
  select strokes, shapes, tape, pictures and stickers (click, freeform lasso, or rectangle) to
  erase, move, resize or recolour them, with undo, combine notebooks,
  reorder/crop/delete pages, and change templates. Template backgrounds can be sized by exact
  spacing or by line and box counts, with separate vertical and horizontal grid values; counted
  patterns run edge to edge. Right-click (or Shift+F10 / Menu key) for context menus.
- **Print and export:** Preview and print on standard or page sizes with margins, trimming, page
  numbers, and colour/greyscale/print/black-ink modes. Export PDF, PNG, layered SVG, JSON, replay
  video, or `.note` (keep your original `.note` as a backup). Each export and print takes the
  notebook with your edits (the default) or the StarNote copy without them.
- **Export a StarNote folder as PDFs:** Choose the StarNote folder from your Drive and an empty
  folder, and every notebook in its backups becomes a PDF in a subfolder named after its library
  folder in StarNote (`Classes/Thesis.pdf`). Notebooks' own backups and whole-library backups are
  both read, and the newest backup of each notebook is used. Open it from the folder button at the
  top right.
- **Keep your work:** An edit journal that keeps every change as you make it, dated `.note`
  copies, a start page that reopens notebooks where you left them, presets, and resizable panels.
- **Interface size:** Grow or shrink the whole interface from 80% to 200% with the `− 100% +`
  control at the top right, the same control in Settings, or `Ctrl+Shift+=`, `Ctrl+Shift+-` and
  `Ctrl+Shift+0`. The choice is remembered between sessions.
- **Help:** A built-in searchable Help dialog with 16 illustrated pages on shortcuts, the start
  page and tabs, getting around, reading options, edits and conflicts, writing, export recipes and
  formats, colours, files and troubleshooting. Sync and StarNote has three pages with Windows,
  macOS and Linux tabs for how syncing works, full setup steps and troubleshooting.

## Keyboard shortcuts

| Keys                                | Action                                   |
| ----------------------------------- | ---------------------------------------- |
| `Ctrl+O`                            | Open a `.note` file                      |
| `Ctrl+Tab`, `Ctrl+Page Down` / `Up` | Next / previous notebook tab             |
| `Ctrl+W`                            | Close the notebook                       |
| `Alt+Home`                          | Start page                               |
| `?`                                 | Keyboard shortcuts (outside text fields) |
| `Ctrl+/`                            | Help                                     |
| `←`, `→`, `Page Up`, `Page Down`    | Previous / next page                     |
| `Home` / `End`                      | First / last page                        |
| `Ctrl+G`                            | Page field: a number, heading or words   |
| `Ctrl+F`                            | Search the notebook                      |
| `Ctrl+B`                            | Show or hide the side bar                |
| `Ctrl+=` / `Ctrl+-` / `Ctrl+0`      | Page zoom in / out / printed size        |
| `Ctrl+Shift+=` / `Ctrl+Shift+-`     | Larger / smaller interface               |
| `Ctrl+Shift+0`                      | Reset interface size to 100%             |
| `W` / `Shift+W`                     | Fit width / fit page                     |
| `T`, `D`, `F`                       | Two pages, dark pages, full screen       |
| `V`, `P`, `E`, `L`                  | Move, write, erase, select tools         |
| `1`–`6`                             | Pick a pen                               |
| `[` / `]`                           | Thinner / thicker pen                    |
| `Esc`                               | Put the pens away                        |
| `Ctrl+Z` / `Ctrl+Shift+Z`, `Y`      | Undo / redo                              |
| `Ctrl+.`                            | Show or hide the studio panels           |
| `Ctrl+E` / `Ctrl+P` / `Ctrl+S`      | Export / print / save a `.note` copy     |
| `Delete` / `Backspace`              | Delete picked pages (in the side bar)    |
| `Menu` / `Shift+F10`                | Context menu for focused item            |

On macOS, use `Cmd` instead of `Ctrl`.

## Theme files

Import or paste TOML or JSON themes (`#rgb` or `#rrggbb`):

```toml
name = "Sepia"
page = "paper"

[colors]
paper = "#f4ecd8"
ink = "#3b2f2f"
red = "#a63d40"
```

Pages take the theme's `page` colour; matching colour names map directly, and other colours map to
the nearest theme colour in OKLab (with Auto/Swap/Keep lightness inversion for light↔dark changes).

## How it works

`.note` zip/protobuf records are decoded on your computer, pen and shape outlines are computed in Web
Workers, and one shared draw list feeds the tiled canvas, vector PDF, and SVG exporters. Text boxes
use Android-style line layout in the default sans-serif font, or in `.ttf`/`.otf` font files you
supply in **Info** (kept in SN Studio's user data folder).

Checked against StarNote 1.5.4.1 exports. If a file contains newer format markers in areas the
writer modifies, `.note` saving is disabled while other exports stay available.

## Limitations

- Fountain, pencil, and soft-paint pens approximate the app's output; pencil grain becomes uniform
  opacity in PDF/SVG, and SVG layer mode groups strokes by pen rather than paint order.
- Colour changes apply per colour across the notebook, not per individual stroke.
- PDF pages are drawn without their annotations or form fields. On screen they are rendered at
  most 3072 pixels wide, so they soften at very high zoom; SVG export shows them as 300 dpi
  images. An encrypted PDF is printed and exported as 300 dpi images, not vectors.
- Text boxes using custom font files fall back to the default sans-serif font unless you supply
  their `.ttf`/`.otf` file in **Info**, and WebP images convert to PNG in PDFs.
- Saving to `.note` does not save template replacements, hidden page colours, template backgrounds
  or cover pictures, width scale, cropping, or page order. Importing edited `.note` files (including
  added strokes) back into StarNote is untested, as is importing a `.note` written from the sync
  folder; one written without a backup of the notebook gets a minimal library record that StarNote
  may refuse.

## Credits & Licence

- Interface font: [Inter](https://rsms.me/inter/) (`@fontsource-variable/inter`, SIL Open Font
  License 1.1).
- PDF rendering: [PDF.js](https://mozilla.github.io/pdf.js/) (`pdfjs-dist`, Apache 2.0), with its
  bundled standard fonts, image decoders and character maps under their own licences.
- Licence: MIT ([LICENSE](LICENSE)).

SN Studio is an unofficial project and is not affiliated with the makers of StarNote.
