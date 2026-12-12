# SN Studio

An unofficial desktop studio for StarNote `.note` notebooks: recolour, filter, write, print, and
export to PDF, PNG, SVG, or JSON, and follow StarNote's Google Drive sync folder as it changes.
Everything runs on your computer; the window makes no network requests.

SN Studio is not made by or affiliated with the makers of StarNote.

## Install

Downloads are on the [releases page](https://github.com/pseudofractal/sn-studio/releases). The
builds are not signed, so Windows and macOS warn the first time they open.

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

## Getting started

```sh
npm ci
npm run desktop       # build the page and the desktop shell, then open the window
npm run desktop:dev   # with `npm run dev` running: load the dev server instead
npm run package       # installers for this platform in release/
npm run package:dir   # an unpacked app only (Linux: release/linux-unpacked/), quicker to build
npm run icons         # redraw build/icon*.png and public/icon.png from the SVG sources
```

`npm run package -- --win` builds the Windows installers on Linux when Wine is installed. The macOS
build needs a Mac. Pushing a tag `v<version>` that matches `package.json` runs
`.github/workflows/release.yml`, which builds all three platforms and drafts a release with them.

Open `.note` files with **Open notes**, by dropping them on the window, or from the recent shelf.
Several notebooks can be open at once.

## The sync folder

SN Studio can follow StarNote's Google Drive sync folder. Bring the folder to your computer
yourself, with Google Drive for desktop, rclone, or a similar tool, then choose it on the start
page (the `StarNote` folder, or any folder above `sync/v1/<account>/document`). **Set up Google
Drive sync** on the start page walks through it:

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

The folder holds no notebook titles. A notebook takes the title of its newest manual backup
(`<title>_<date>.note` in the `StarNote` folder), else the name of its PDF, else a short ID.

## Where your edits go

Edits are kept in a save folder, `StarNote/SN Studio` by default (`Documents/SN Studio` before a
sync folder is chosen); **Settings** changes it.

- **Journal:** every stroke written or erased is kept within a second, as a small dated entry
  under `journal/<notebook>/<yyyy-mm>/`. Opening the notebook again replays them, so nothing is
  lost when the window closes.
- **Dated copies:** **Save .note copy** writes the whole notebook with its edits as
  `<title>_<yyyy-mm-dd_hh_mm_ss>.note`, named like StarNote's backups. A notebook from the sync
  folder is written as a new `.note` from the folder, with the title, page order and library
  record of its newest backup; the sync folder itself is never written to.

If the save folder is inside the synced `StarNote` folder, your sync tool decides whether those
files reach Drive: a two-way tool uploads them, `rclone sync` from Drive deletes them. Settings
warns about this.

## Privacy

Nothing leaves your computer: no uploads, analytics, remote fonts, or network requests (the window
blocks them). SN Studio stores:

- **Settings** (theme, layout, pens, colours, presets, print options) in the window's
  `localStorage`, and the sync, save and export folders in `settings.json` in its user data
  folder.
- **The recent shelf, its covers, and fonts** you add in the user data folder. Turning off
  **List notebooks opened here on the start page** in Settings forgets the shelf.
- **Your edits** in the save folder (see above).

## What it does

- **Recolour:** Replace page, template, ink, shape, text box, table, tag, and tape colours (pictures
  and stickers keep their own colours). Apply 30 built-in themes or import your own.
- **PDF imports:** Notebooks made from a PDF show its pages under the ink, on screen and in every
  export. PDF export and printing keep the PDF's text and drawings as vectors.
- **Show and hide:** Toggle page colour, template dots/lines, PDF pages, pictures, text boxes, stickers,
  tables, tags, tape, pen kinds, ink colours, or stroke widths. Show erased ink in red or play/save
  voice recordings in Info.
- **Read:** Scroll through every page in one column, or turn off continuous scrolling to show one
  page at a time. The page counter and page list follow the page that fills most of the view.
- **Write and arrange:** Draw with six pens (stylus pressure-sensitive) and your own colour palette,
  erase by stroke or selection (click, freeform lasso, or rectangle) with undo, combine notebooks,
  reorder/crop/delete pages, and change templates. Right-click (or Shift+F10 / Menu key) for
  context menus.
- **Print and export:** Preview and print on standard or page sizes with margins, trimming, page
  numbers, and colour/greyscale/print/black-ink modes. Export PDF, PNG, layered SVG, JSON, replay
  video, or `.note` (keep your original `.note` as a backup).
- **Export a StarNote folder as PDFs:** Choose the StarNote folder from your Drive and an empty
  folder, and every notebook in its backups becomes a PDF in a subfolder named after its library
  folder in StarNote (`Classes/Thesis.pdf`). Notebooks' own backups and whole-library backups are
  both read, and the newest backup of each notebook is used. Open it from the folder button in the
  header or **Export as PDFs** on the start page.
- **Keep your work:** An edit journal that keeps every change as you make it, dated `.note`
  copies, a recent notebooks shelf, presets, and resizable panels.

## Keyboard shortcuts

| Keys                             | Action                            |
| -------------------------------- | --------------------------------- |
| `V`, `P`, `E`, `L`               | Move, write, erase, select tools  |
| `1`–`6`                          | Pick a pen                        |
| `[` / `]`                        | Thinner / thicker pen             |
| `←`, `→`, `Page Up`, `Page Down` | Previous / next page              |
| `Ctrl+Z` / `Ctrl+Shift+Z`, `Y`   | Undo / redo                       |
| `Ctrl+S`                         | Save as `.note`                   |
| `Delete` / `Backspace`           | Delete picked pages (in the list) |
| `Menu` / `Shift+F10`             | Context menu for focused item     |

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
- Saving to `.note` does not save template replacements, hidden page colours/templates, width scale,
  cropping, or page order. Importing edited `.note` files (including added strokes) back into
  StarNote is untested, as is importing a `.note` written from the sync folder; one written without
  a backup of the notebook gets a minimal library record that StarNote may refuse.

## Credits & Licence

- Interface font: [Inter](https://rsms.me/inter/) (`@fontsource-variable/inter`, SIL Open Font
  License 1.1).
- PDF rendering: [PDF.js](https://mozilla.github.io/pdf.js/) (`pdfjs-dist`, Apache 2.0), with its
  bundled standard fonts, image decoders and character maps under their own licences.
- Licence: MIT ([LICENSE](LICENSE)).

SN Studio is an unofficial project and is not affiliated with the makers of StarNote.
