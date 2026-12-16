# SN Studio

An unofficial desktop app and browser viewer for StarNote `.note` notebooks. SN Studio reads,
recolours, prints and exports notebooks, and the desktop app can also write and edit them. The
desktop app follows StarNote's Google Drive sync folder through a local copy. Everything runs on
your computer, and the desktop window makes no network requests. With the Linux setup, the app
starts rclone to update an open notebook (see Privacy).

The website in `web/` is published with GitHub Pages. It has a home page, download and changelog
pages, 16 help pages and a read-only browser viewer that opens `.note` files without installing
anything. The site uploads no files and uses no analytics.

SN Studio is not made by or affiliated with the makers of StarNote.

## Install

Downloads are on the website's download page and the
[releases page](https://github.com/pseudofractal/sn-studio/releases). The website offers a
**Stable** channel and dated **Nightly** prereleases, selects a likely platform and marks the
recommended installer. Builds are not signed, so Windows and macOS warn the first time they open.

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

  `sync.enable` installs rclone and adds the systemd user timer from the Linux sync guide. The
  `starnote` rclone remote is still made once by hand, as the guide shows, because rclone rewrites
  its config whenever the Drive token is refreshed. The NixOS module starts the timer for every
  user who logs in, so the Home Manager module suits a computer where only some users sync.
  `overlays.default` adds `pkgs.sn-studio`. Set `NIXOS_OZONE_WL=1` to run it on Wayland.

Installed builds offer to open `.note` files without taking over StarNote's own association.
Opening a `.note` file while SN Studio is running adds it to the open window.

## Website and browser viewer

The static website lives in `web/` and builds with Vite through `vite.web.config.ts`. It deploys to
GitHub Pages with `SN_WEB_BASE=/sn-studio/`. In the repository settings, set GitHub Pages source to
**GitHub Actions**. Change the base path for a custom domain or a root deployment. The routes are
`/` (about and features), `/download` and `/download/changelog`, `/docs` (with `/docs/how-it-works`
and `/docs/note-format`), `/help` and `/help/<group>/<topic>` for all 16 help topics, and `/viewer`.

The site is a single-page app over real per-route HTML files. Internal links use `pushState`. The
main tabs are prefetched in idle time and kept mounted in the background, so switching tabs does not
reload the page or lose viewer state. In the browser viewer, the **SN Studio** link in the top strip
returns to the website home, and **+** opens the viewer's start page.

The browser viewer shares the desktop app's reading, colour, show and hide, page, template, presets,
print, PDF, PNG, SVG and JSON export, replay and settings code. Compile-time `IS_WEB` guards remove
desktop-only features.

- **Available in the browser:** page thumbnails, contents, search, zoom, two-page view, dark pages
  and full screen. Colour themes, preset themes, show and hide, template spacing and counts, cover
  pictures and cropping. Presets, print, PDF, PNG, SVG and JSON export, replay video and settings.
- **Desktop only:** StarNote sync and library browsing, writing and editing, edit layers and
  conflicts, saving `.note` copies, archive export and whole-folder PDF export. Help topics for these
  features are marked **Desktop app**.

The browser keeps recent notebook metadata, page covers and `.note` file bytes in versioned
IndexedDB (`sn-studio-web`). Settings stay in a versioned `localStorage` envelope. Right-click a
recent notebook to **Forget** it. Use **Forget all** on the start page or in **Settings > Start
page**, or turn off **List notebooks opened here on the start page** in Settings. Settings also
shows approximate storage usage and lets you clear saved notebooks. Records carry schema versions so
a later release can migrate them without discarding newer data. Exports download through the
browser. Nothing is uploaded, and the site has no tracking or analytics.

The download page reads `web/generated/releases.json`, which the build refreshes from GitHub
Releases with `scripts/fetch-web-releases.mjs`. If the API cannot be reached, the previous file is
kept. Stable release notes are written by hand in `web/content/changelog.ts`. Nightly entries list
the commits in each nightly prerelease body.

## Using the desktop app

### Start page

The start page shows the notebook you opened last as a large picture of the page you left it on.
**Continue** opens it there. Beside it are other recent notebooks and the StarNote sync folder's
notebooks. **Browse folders** groups those notebooks by StarNote library folder, using their
backups. Along the bottom are local `.note` files and an open box: click it, or drop a `.note` file
anywhere on the window. The info button at the top right opens **About**.

### Tabs, toolbar and panels

Each open notebook is a tab along the top. In the desktop app, the star tab at the left and the
**+** beside the tabs both open the start page. Open a `.note` file with `Ctrl+O`, the start page
box, or by dropping it on the window. Under the tabs, the reading toolbar has the side bar, page
field, zoom and reading options on the left. On the right it has search, the sync and edits status,
**Studio** (colours, show and hide, page, write, edits and info panels) and **Export** (PDF or
images, print, `.note` copy, replay video).

The round button at the bottom of the page opens the pens, and `Esc` puts them away. The pen bar
holds up to ten inks and ten line widths. Click a slot to use it, double-click or right-click it to
edit it, and use **+** to add one. Its palette button fills inks from your colours, the notebook's
inks, a colour theme or a palette file. Ink pens and the highlighter keep separate inks, and each pen
keeps its own widths.

### Help and settings

Help is built into the desktop app. Click the question mark button at the top right, or press `?`
for **Keyboard shortcuts** or `Ctrl+/` for Help. The 16 searchable, illustrated pages cover
shortcuts, the start page and tabs, getting around, reading options, where edits go, resolving
conflicts, sync and StarNote, writing, export and print recipes, export formats, colours, files and
troubleshooting. The sync pages have separate **Windows**, **macOS** and **Linux** tabs that open on
this computer's platform: **Sync and StarNote** explains what changes on each system, **Set up
Google Drive sync** gives the full setup steps, and **Sync troubleshooting** has checks for each.
Help works offline, and the status button and About link to related pages. The same 16 pages are on
the website at `/help`. The website also has longer explanations of the app design and the `.note`
format at `/docs`.

Between **Settings** and the theme button is the **− 100% +** interface size control. It scales
text, buttons, panels and dialogs from 80% to 200%. It is separate from page zoom in the reading
toolbar, and the same control is under **Settings > Appearance**. `Ctrl+Shift+=` grows the
interface, `Ctrl+Shift+-` shrinks it and `Ctrl+Shift+0` resets it to 100% (`Cmd` instead of `Ctrl` on
macOS). These shortcuts also work while a dialog is open.

Settings is laid out like Help, with tabs on the left for **Appearance**, **Reading**, **Folders**,
**Sync**, **Writing**, **Start page** and **Panels**, and the selected tab on the right. The browser
viewer has the Appearance, Reading, Start page and Panels tabs. The search box above the tabs finds
settings by name, description or keyword and opens the matching tab and control. For example,
**night** finds Dark pages and **folder** finds the folder settings. The Reading tab holds the side
bar, scrolling, two pages and dark pages. Sync controls whether opening a synced notebook checks
Google Drive automatically.

## The sync folder

SN Studio can follow StarNote's Google Drive sync folder. Bring the folder to your computer with
Google Drive for desktop, rclone or a similar tool, then choose it in the setup guide or in
**Settings**. Choose the `StarNote` folder, or any folder above `sync/v1/<account>/document`. **Set
up sync** on the start page opens the guide.

- **Windows and macOS:** Turn on sync in StarNote, install Drive for desktop, make the `StarNote`
  folder available offline, and find it on this computer.
- **Linux:** Google does not make Drive for desktop for Linux, and GNOME 50 dropped its Drive
  integration, so the guide sets up rclone. It reads `os-release` to show commands for Arch, Ubuntu
  or Debian, Fedora, NixOS or Home Manager. The steps create your own Google sign-in client (rclone's
  shared one is being retired), create a read-only `starnote` remote, copy the folder to
  `~/StarNote` with `rclone copy`, and repeat the copy every 2 minutes with a systemd user timer. The
  app can write the timer's two files, or you can use the Nix module shown in the guide. It uses a
  copy instead of `rclone mount` because a FUSE mount reports no changes to the app's file watcher.

The guide's links open in your browser. The app itself makes no requests. **Copy guide** copies the
guide as shown, including its links and commands, as Markdown for a chat or AI agent. A pasted
client secret is replaced by a placeholder. Notebooks update when the copy on your computer changes,
which depends on how often your sync tool pulls from Drive.

With the Linux guide's copy in `~/StarNote`, a ring sits beside the notebook status button in the
reading toolbar. It shows where an open synced notebook stands with Drive, and clicking it syncs
that notebook now. The app runs `rclone copy` for that notebook's folder when the notebook opens and
when you click the ring. A short turning arc means rclone is checking Drive. A growing arc shows how
much of the new files it has copied. A green ring means the notebook was up to date at the last
check, and a red ring with an exclamation mark means the sync failed. Hover over the ring for the
last sync time, the reason for a failure, and a countdown to the copy timer's next run (asked of
systemd). The ring is not shown for other sync folders, on Windows and macOS, or in the Flatpak
build.

The folder holds no notebook titles. A notebook takes the title of its newest manual backup
(`<title>_<date>.note` in the `StarNote` folder), else the name of its PDF, else a short ID.

## Where your edits go

The notebook from Drive is read-only. Each edit made here is a layer on top of it, kept in order,
including a stroke written, an object erased, moved, resized or recoloured, and each undo and redo.
The page you see is the notebook with every layer applied.

When StarNote changes the notebook after you edit it, SN Studio applies the layers to the new
version.

- If StarNote made the same change (you erased a stroke and StarNote deleted it too), your edit goes
  away silently.
- If StarNote changed or deleted an object you edited, the page shows the StarNote version. The
  **Edits** panel and the status button list the clash. Apply your edit again to the new version, or
  keep the StarNote version and drop your edit.

The **Edits** panel lists edits as a history, newest first, with a heading for each day. Writing on
one page with one pen and no pause longer than two minutes is one entry ("Wrote 24 strokes with the
ballpoint"). Pick an entry to scroll to it, and the page view outlines it. Its dropdown shows the
pen, ink and width, how far something moved, the colour before and after, and whether the edit is
shown, undone or discarded. A conflict compares your edit with the StarNote version line by line:
yours in red and StarNote's in green. The page outlines both, labelled **Yours** and **StarNote**.
Filter by kind of edit, by status or to the current page, and switch between newest and oldest
first.

Edits are kept in a save folder, `StarNote/SN Studio` by default (`Documents/SN Studio` before a
sync folder is chosen). **Settings** changes it.

- **Journal:** SN Studio keeps every layer within a second as a small dated entry under
  `journal/<notebook>/<yyyy-mm>/`. Opening the notebook again replays them with the undo history, so
  closing the window does not lose them.
- **Dated copies:** **Save .note copy** writes the whole notebook with its edits as
  `<title>_<yyyy-mm-dd_hh_mm_ss>.note`, named like StarNote's backups. A notebook from the sync
  folder is written as a new `.note` from the folder, with the title, page order and library record
  of its newest backup. The sync folder itself is never written to.

If the save folder is inside the synced `StarNote` folder, your sync tool decides whether those
files reach Drive. A two-way tool uploads them, and `rclone sync` from Drive deletes them. Settings
warns about this.

## Privacy

Nothing leaves your computer: no uploads, analytics, remote fonts or network requests (the window
blocks them). The one exception is rclone. With the Linux guide's copy, the app runs `rclone copy`
for a synced notebook when it opens and when you click the sync ring, and rclone downloads from your
Drive with its read-only sign-in. The app does not read rclone's config. The desktop app stores:

- **Settings** (theme, layout, pens, colours, presets, print options) in the window's `localStorage`,
  and the sync, save and export folders in `settings.json` in its user data folder.
- **The recent shelf, its covers and fonts** in the user data folder. Turning off **List notebooks
  opened here on the start page** in Settings forgets the shelf.
- **Your edits** in the save folder (see above).
- **A diagnostic log and reports** in the user data folder's `logs/` folder (keeping the last 1 MB
  and three backups). Crash dialogs, **About > Report a problem…**, error messages and the
  right-click menu can save `report.txt` in `Downloads/SN Studio reports` and open a prefilled new
  GitHub issue in your browser. The **Anonymize log** checkbox is on by default and hides the home
  folder, user name, computer name, open notebook name, email addresses, links, tokens and
  UUID-style IDs where matched. Issues are public and need a GitHub account. Nothing is sent
  automatically.

The website and browser viewer keep data in the browser, never on a server. Recent notebook
metadata, page covers and `.note` file bytes live in IndexedDB (`sn-studio-web`), and settings live
in `localStorage`. **Forget**, **Forget all** and **List notebooks opened here on the start page**
remove or disable the recent shelf. The website has no cookies, accounts, analytics, tracking
scripts or remote fonts. PDF.js assets, fonts and scripts come from the same site. GitHub Pages hosts
the site and receives ordinary web requests under GitHub's privacy statement. Links to GitHub
Releases open GitHub in your browser. The build reads public release metadata from GitHub at build
time and does not track visitors. The browser viewer's **Privacy and files** help page covers this
too.

## What it does

- **Recolour:** Replace page, template, ink, shape, text box, table, tag and tape colours (pictures
  and stickers keep their own colours). Apply 30 built-in themes or import your own.
- **PDF imports:** Notebooks made from a PDF show its pages under the ink on screen and in every
  export. PDF export and printing keep the PDF's text and drawings as vectors.
- **Show and hide:** Toggle page colour, template dots and lines, cover pictures, PDF pages,
  pictures, text boxes, stickers, tables, tags, tape, pen kinds, ink colours and stroke widths. Show
  erased ink in red or play and save voice recordings in Info.
- **Read:** Scroll through pages in one column, show two pages side by side like an open book, or
  turn off continuous scrolling to show one page at a time. Dark pages invert page colours for night
  reading, and full screen hides everything but the pages. The side bar holds page thumbnails (one
  large column or two columns, picked beside the Pages heading), the contents of an imported PDF
  (its bookmarks), and search through the PDF's text and typed text boxes. The page field takes a
  page number, a contents heading or search words. The bar at the right edge shows your place, with
  marks at chapters and search matches, and you can drag it to move through the notebook.
- **Write and arrange:** Draw with six pressure-sensitive pens and your own colour palette. Select
  strokes, shapes, tape, pictures and stickers with a click, freeform lasso or rectangle to erase,
  move, resize or recolour them. Undo, combine notebooks, reorder, crop or delete pages, and change
  templates. Template backgrounds can be sized by exact spacing or by line and box counts, with
  separate vertical and horizontal grid values. Counted patterns run edge to edge. Right-click or
  press Shift+F10 or the Menu key for context menus.
- **Print and export:** Preview and print on standard or page sizes with margins, trimming, page
  numbers, and colour, greyscale, print or black-ink modes. Export PDF, PNG, layered SVG, JSON,
  replay video or `.note` (keep your original `.note` as a backup). Each export and print uses the
  notebook with your edits by default, or the StarNote copy without them.
- **Export a StarNote folder as PDFs:** Choose the StarNote folder from your Drive and an empty
  folder. Every notebook in its backups becomes a PDF in a subfolder named after its library folder
  in StarNote (`Classes/Thesis.pdf`). Notebooks' own backups and whole-library backups are both read,
  and the newest backup of each notebook is used. Open it from the folder button at the top right.
- **Keep your work:** An edit journal keeps every change as you make it, alongside dated `.note`
  copies, a start page that reopens notebooks where you left them, presets and resizable panels.
- **Interface size:** Grow or shrink the whole interface from 80% to 200% with the `− 100% +`
  control at the top right, the same control in Settings, or `Ctrl+Shift+=`, `Ctrl+Shift+-` and
  `Ctrl+Shift+0`. The choice is remembered between sessions.
- **Help:** A built-in searchable Help dialog with 16 illustrated pages on shortcuts, the start page
  and tabs, getting around, reading options, edits and conflicts, writing, export recipes and
  formats, colours, files and troubleshooting. Sync and StarNote has three pages with Windows, macOS
  and Linux tabs for how syncing works, setup steps and troubleshooting.

## Keyboard shortcuts

| Keys                                         | Action                                   |
| -------------------------------------------- | ---------------------------------------- |
| `Ctrl+O`                                     | Open a `.note` file                      |
| `Ctrl+Tab`, `Ctrl+Page Down`, `Ctrl+Page Up` | Next or previous notebook tab            |
| `Ctrl+W`                                     | Close the notebook                       |
| `Alt+Home`                                   | Start page                               |
| `?`                                          | Keyboard shortcuts (outside text fields) |
| `Ctrl+/`                                     | Help                                     |
| `←`, `→`, `Page Up`, `Page Down`             | Previous or next page                    |
| `Home`, `End`                                | First or last page                       |
| `Ctrl+G`                                     | Page field: a number, heading or words   |
| `Ctrl+F`                                     | Search the notebook                      |
| `Ctrl+B`                                     | Show or hide the side bar                |
| `Ctrl+=`, `Ctrl+-`, `Ctrl+0`                 | Page zoom in, out or printed size        |
| `Ctrl+Shift+=`, `Ctrl+Shift+-`               | Larger or smaller interface              |
| `Ctrl+Shift+0`                               | Reset interface size to 100%             |
| `W`, `Shift+W`                               | Fit width or fit page                    |
| `T`, `D`, `F`                                | Two pages, dark pages, full screen       |
| `V`, `P`, `E`, `L`                           | Move, write, erase or select tools       |
| `1` to `6`                                   | Pick a pen                               |
| `[`, `]`                                     | Thinner or thicker pen                   |
| `Esc`                                        | Put the pens away                        |
| `Ctrl+Z`, `Ctrl+Shift+Z`, `Y`                | Undo or redo                             |
| `Ctrl+.`                                     | Show or hide the studio panels           |
| `Ctrl+E`, `Ctrl+P`, `Ctrl+S`                 | Export, print or save a `.note` copy     |
| `Delete`, `Backspace`                        | Delete picked pages in the side bar      |
| `Menu`, `Shift+F10`                          | Context menu for the focused item        |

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

Pages take the theme's `page` colour. Matching colour names map directly, and other colours map to
the nearest theme colour in OKLab, with Auto, Swap or Keep lightness inversion for light and dark
changes.

## Development

SN Studio needs Node.js 24 and npm.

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

`npm run package -- --win` builds Windows installers on Linux when Wine is installed. The macOS
build needs a Mac.

Releases use dated semantic versions `YYYY.MMDD.N` (for example `2026.1216.0`). Pushing a tag
`v<version>` that matches `package.json` runs `.github/workflows/release.yml`. The workflow builds
all three platforms and publishes a GitHub release with the versioned installers and stable download
aliases from `scripts/release-assets.mjs`, such as `sn-studio-linux-x86_64.AppImage` and
`sn-studio-windows-x64-setup.exe`.

Nightly builds use dated prereleases such as `v2026.1216.0-nightly.<run>`. The workflow in
`.github/workflows/nightly.yml` always builds on manual dispatch. Its daily schedule builds only
when the previous nightly is more than 7 days old and `main` has commits since that nightly's tag.
The first nightly is manual. Nightly release bodies list the commits since the previous nightly, and
the website changelog reads that list.

`.github/workflows/pages.yml` builds and deploys the website on pushes to `main` and daily to pick
up new releases.

## How it works

`.note` zip and protobuf records are decoded on your computer. Pen and shape outlines are computed
in Web Workers, and one shared draw list feeds the tiled canvas, vector PDF and SVG exporters. Text
boxes use Android-style line layout in the default sans-serif font or in `.ttf` and `.otf` files you
supply in **Info** (kept in SN Studio's user data folder).

SN Studio has been checked against StarNote 1.5.4.1 exports. If a file contains newer format markers
in areas the writer modifies, `.note` saving is disabled while other exports stay available.

## Limitations

- Fountain, pencil and soft-paint pens approximate the app's output. Pencil grain becomes uniform
  opacity in PDF and SVG, and SVG layer mode groups strokes by pen rather than paint order.
- Colour changes apply per colour across the notebook, not per individual stroke.
- PDF pages are drawn without their annotations or form fields. On screen they are rendered at most
  3072 pixels wide, so they soften at very high zoom. SVG export shows them as 300 dpi images. An
  encrypted PDF is printed and exported as 300 dpi images, not vectors.
- Text boxes using custom font files fall back to the default sans-serif font unless you supply
  their `.ttf` or `.otf` file in **Info**. WebP images convert to PNG in PDFs.
- Saving to `.note` does not save template replacements, hidden page colours, template backgrounds
  or cover pictures, width scale, cropping or page order. Importing edited `.note` files (including
  added strokes) back into StarNote is untested, as is importing a `.note` written from the sync
  folder. One written without a backup of the notebook gets a minimal library record that StarNote
  may refuse.

## StarNote's terms

StarNote is made by BOOX CO., LIMITED (Onyx International Inc. on the App Store) and has its own
[User Service Agreement](https://starnote.ai/webview?type=service), last updated 3 April 2026, and
[Privacy Policy](https://starnote.ai/webview?type=privacy). The agreement grants a limited personal
licence and restricts copying, modifying, reverse engineering, decompiling or creating derivative
works from StarNote's service, copying or republishing its app, logos and other content,
redistributing the service, and commercial use without prior written permission.

SN Studio is an independent, open-source project under the MIT License. It is not made, sponsored,
endorsed by or affiliated with BOOX or the makers of StarNote. It is not an official StarNote product
and does not include or install the StarNote app or use StarNote's logos. It works on `.note` files
and local copies of a StarNote sync folder that you already have, and does not connect to StarNote's
servers. Using StarNote remains subject to StarNote's own agreement. Review it before using SN Studio
with StarNote files. [STARNOTE_TERMS.md](STARNOTE_TERMS.md) and the website's `/terms` page give a
plain-language summary, not legal advice.

## Credits and licence

- Interface font: [Inter](https://rsms.me/inter/) (`@fontsource-variable/inter`, SIL Open Font
  License 1.1).
- PDF rendering: [PDF.js](https://mozilla.github.io/pdf.js/) (`pdfjs-dist`, Apache 2.0), with its
  bundled standard fonts, image decoders and character maps under their own licences.
- Licence: MIT ([LICENSE](LICENSE)).

SN Studio is an unofficial project and is not affiliated with or endorsed by BOOX or the makers of StarNote. StarNote's own terms apply to StarNote.
