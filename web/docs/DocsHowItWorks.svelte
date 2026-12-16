<script lang="ts">
  import { siteUrl } from '../../src/lib/platform';
</script>

<p class="docs-lead">
  SN Studio has two builds that share one interface. The desktop app handles local files, writing,
  edit layers, the journal and StarNote sync. The browser viewer keeps the reading, colour, print
  and export tools and stores its data in the browser.
</p>

<h2>Two builds, one interface</h2>
<p>
  Both builds use the same Svelte 5 components in <code>src/</code>. Two Vite configurations compile
  the app with a different value for <code>IS_WEB</code>:
</p>
<ul>
  <li>
    The desktop build uses <code>vite.config.ts</code> and sets <code>__SN_WEB__</code> to false. It runs
    inside Electron and reaches the system through the preload API.
  </li>
  <li>
    The website build uses <code>vite.web.config.ts</code> and sets <code>__SN_WEB__</code> to true.
    The entry point in <code>web/main.ts</code> installs a browser adapter before mounting the shared
    app.
  </li>
</ul>
<p>
  Desktop-only paths are guarded at compile time or runtime. The browser hides sync, writing, edit
  history, conflict resolution, <code>.note</code> saving, folder settings and whole-folder export.
  Components that remain shared call the same <code>desktop()</code> API. On the website,
  <code>web/lib/desktop.ts</code> provides that API with browser file pickers, IndexedDB, browser downloads
  and no-op stubs for desktop-only actions.
</p>

<div class="docs-table-wrap">
  <table>
    <thead>
      <tr>
        <th>Area</th>
        <th>Desktop app</th>
        <th>Browser viewer</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Shell</td>
        <td>Electron window with a custom <code>app://</code> protocol</td>
        <td>Static website built with Vite and served from GitHub Pages</td>
      </tr>
      <tr>
        <td>Opening files</td>
        <td
          >Local <code>.note</code> files, file associations, drag and drop, StarNote sync folder</td
        >
        <td>File picker and drag and drop</td>
      </tr>
      <tr>
        <td>Edits</td>
        <td>Layers, undo and redo, journal, conflicts, dated <code>.note</code> copies</td>
        <td>Not available</td>
      </tr>
      <tr>
        <td>Sync</td>
        <td>Reads a local copy kept by Drive for desktop or rclone</td>
        <td>Not available</td>
      </tr>
      <tr>
        <td>Exports</td>
        <td>PDF, PNG, SVG, JSON, replay video, <code>.note</code> copies, folder PDF archive</td>
        <td>PDF, PNG, SVG, JSON, replay video and browser downloads</td>
      </tr>
      <tr>
        <td>Storage</td>
        <td>User data folder and save folder on this computer</td>
        <td>IndexedDB and <code>localStorage</code> in this browser</td>
      </tr>
    </tbody>
  </table>
</div>

<h2>Desktop app architecture</h2>
<pre class="docs-diagram">+------------------------------------------------------+
| Electron main process (desktop/main.cts)             |
| app:// protocol, local files, IPC, settings, journal |
| sync folder watcher, rclone copy, request blocking   |
+---------------------------+--------------------------+
                            | preload: window.snDesktop
+---------------------------v--------------------------+
| Svelte page (src/)                                   |
| reading view, studio panels, export, print, replay   |
+----+----------------------+--------------------------+
     |                      |
+----v----+          +------v---------+
| workers |          | save folders   |
| unzip   |          | user data,     |
| geometry|          | save folder,   |
| PDF     |          | StarNote copy  |
+---------+          +----------------+</pre>

<h3>The main process</h3>
<p>
  <code>desktop/main.cts</code> owns the window and the system access behind it. It registers the
  <code>app://studio/</code> scheme that serves the built page and streams local files to it. It
  also blocks network requests from the window, handles file and folder dialogs, reads and writes
  settings, manages the recent shelf and user fonts, keeps the edit journal, watches the StarNote
  folder, runs <code>rclone copy</code> on Linux, and opens external links in the system browser. The
  app has no in-app updater.
</p>

<h3>The preload bridge</h3>
<p>
  <code>desktop/preload.cts</code> exposes a typed <code>window.snDesktop</code> object to the page.
  The renderer has no Node.js access. It asks the main process to open files, save exports, read
  settings and watch folders. Each call has a matching entry in
  <code>src/lib/desktop/types.d.ts</code> and in the browser adapter.
</p>

<h3>The renderer and workers</h3>
<p>
  The page contains the reading view, the studio panels, export and print previews, replay, and
  dialogs. Work that takes long enough to interrupt scrolling runs in Web Workers: zip unpacking,
  pen and shape geometry, and PDF page rendering with pdf.js. The pdf.js helper files, standard
  fonts and character maps are served from the app itself by the shared plugin in
  <code>vite.pdfjs.ts</code>. Nothing comes from another site.
</p>

<h2>Reading a notebook</h2>
<p>
  When a notebook opens, the archive is unpacked and decoded into a plain object model:
  <code>Note</code> to <code>Page</code> to <code>PageObject</code>. Coordinates are page units of
  0.1 mm. An A4 page is 2100 by 2970 units, with x growing right and y growing down. Every object
  stores local geometry and an affine transform.
</p>
<p>
  The scene builder turns the visible objects into one draw list for each page. That list feeds the
  tiled canvas renderer on screen and the PDF, SVG, PNG and print exporters. A page is drawn in
  tiles sized to fit the frame budget. Tiles share a memory budget, and least recently shown tiles
  are dropped first. Continuous scrolling, one page at a time, and two-page view only change how
  page rectangles are placed in the view.
</p>
<ul>
  <li>
    Text boxes are laid out with the same Android-style line rules as StarNote. They use the bundled
    sans-serif metrics unless a matching <code>.ttf</code> or <code>.otf</code> font file is supplied
    in the Info panel. Custom fonts are parsed in the renderer.
  </li>
  <li>
    Imported PDF pages render with pdf.js at the width needed on screen, up to 3072 pixels. PDF and
    print export embed the original PDF pages as vectors when possible. SVG export places them as
    300 dpi images, and encrypted PDF pages stay raster images in every export.
  </li>
  <li>
    Search covers text in imported PDFs and typed text boxes. Handwriting is stored as vector
    strokes, so it has no text to search. Page contents come from the bookmarks of an imported PDF.
  </li>
  <li>
    Dark pages and colour themes, hidden items, replacement templates, width scale and cropping are
    view settings. They are applied when building the draw list and do not change the stored
    notebook.
  </li>
</ul>

<h2>Editing and saving</h2>
<p>
  Writing, erasing, moving, resizing and recolouring are available in the desktop app. The notebook
  read from disk or from the StarNote folder is never changed in place. Each action is stored as a
  layer on top of the read-only base.
</p>
<ol class="docs-steps">
  <li>
    <strong>Layer model.</strong> Draw, erase, transform and recolour edits name the objects they acted
    on and the modification time they saw. Undo, redo, drop and rebase act on layer entries. Composing
    the layers on the base produces the notebook shown on screen.
  </li>
  <li>
    <strong>Journal.</strong> Each layer is written within about a second as a small dated gzip
    entry under <code>journal/&lt;notebook&gt;/&lt;yyyy-mm&gt;/</code> in the save folder. Opening the
    notebook again replays the journal, including the undo history.
  </li>
  <li>
    <strong>Conflicts.</strong> When StarNote changes or deletes an object that an edit targets, composing
    the layers reports a conflict. The page shows StarNote's version until you apply your edit again,
    keep StarNote's version, or dismiss the edit when the object is gone.
  </li>
  <li>
    <strong>Writing a copy.</strong> A <code>.note</code> copy is written by patching the original archive.
    Only edited shape lists and page templates are rewritten, and inside them only the edited fields change.
    Removing an object sets its deleted flag as StarNote's eraser does, so its points remain in the file.
    New strokes are added as new records with new points files.
  </li>
  <li>
    <strong>Verification.</strong> The written archive is decoded again and checked against the edit plan
    before it is offered. The writer preserves unchanged zip entries, protobuf fields and JSON text.
  </li>
</ol>
<p>
  The writer only handles parts of the format it has been checked against. Replaced templates,
  hidden page colours, hidden PDF pages, width scale, cropping, page order and deleted pages stay
  view settings and are not written into a <code>.note</code> copy. A notebook saved by a newer
  StarNote version can still be read, but saving <code>.note</code> is turned off when an unknown format
  marker appears in a part the writer modifies. Other exports stay available.
</p>

<h2>StarNote sync</h2>
<p>
  SN Studio never connects to Google Drive. It reads a copy of the StarNote folder that another tool
  keeps on this computer.
</p>
<ol class="docs-steps">
  <li>
    <strong>StarNote uploads.</strong> With syncing on in StarNote and the tablet or phone online, StarNote
    writes notebook changes to the StarNote folder in your Google Drive.
  </li>
  <li>
    <strong>The sync tool copies.</strong> Google Drive for desktop does this on Windows and macOS.
    On Linux the setup guide creates a read-only rclone remote and a systemd user timer that runs
    <code>rclone copy</code> about every two minutes.
  </li>
  <li>
    <strong>SN Studio reads.</strong> A folder watcher notices changed files. An open notebook updates
    within a moment. Other notebooks pick up the new version when you open them. Your edit layers are
    applied to the new version, and any clash becomes a conflict.
  </li>
</ol>
<p>
  On Linux with the guide's copy in <code>~/StarNote</code>, a sync ring appears beside the notebook
  status button in the reading toolbar. Clicking it runs <code>rclone copy</code> for that notebook
  only. The ring shows checking, copying, up to date, or failed, and its tooltip lists the last sync
  time, any failure reason and the next timer run. Opening a synced notebook can also check Drive
  automatically. This check can be turned off in <strong>Settings &gt; Sync</strong>.
</p>
<p>
  The sync folder holds no notebook titles. SN Studio takes a title from the notebook's newest
  manual backup, then from its PDF name, then from a short ID. The library folder comes from the
  backup's library record. The StarNote folder itself is never written to.
</p>

<h2>Export and print</h2>
<p>
  All page exporters start from the same draw list, so the screen preview, PDF, PNG, SVG and print
  sheets share the same geometry and colours. The Export panel selects pages, a colour mode, a base
  name and an output format. Print uses the print settings for paper size, orientation, scaling,
  margins, trimming, page colour, template, page numbers and ink scale.
</p>
<ul>
  <li>
    <strong>PDF:</strong> vector pages. Text boxes are real text whenever the PDF can supply the font.
    Imported PDF pages stay vectors. A custom text run that PDF cannot supply is rasterised, and scanned
    or encrypted PDF pages are embedded as images.
  </li>
  <li>
    <strong>PNG:</strong> chosen pages at 150, 300 or 600 dpi, or a custom value from 36 to 1200. One
    page saves a single file. Several pages save a zip of PNGs.
  </li>
  <li>
    <strong>SVG:</strong> vector drawings with an option to group strokes into one layer per pen. Imported
    PDF pages are placed as PNG images and SVG stickers are rasterised.
  </li>
  <li>
    <strong>JSON:</strong> decoded strokes, points, colours and timing for other tools, with no page rendering.
  </li>
  <li>
    <strong>Replay video:</strong> draws one page in the order its items were written and shortens long
    pauses.
  </li>
  <li>
    <strong>.note copy (desktop app):</strong> writes the whole notebook with edit layers applied. The
    Export panel previews what will change and lists anything a notebook cannot store.
  </li>
</ul>
<p>
  In the desktop app, exports go through a save dialog and the export folder is remembered in
  Settings. In the browser viewer, the browser downloads the generated file. Printing in the browser
  opens the generated PDF in a new tab so you can print it from the PDF viewer.
</p>
<p>
  See <a href={siteUrl('/help/more/formats')}>Export formats</a> in Help for the format comparison and
  recipes.
</p>

<h2>Browser viewer and website</h2>
<p>
  The website is a static site built from <code>web/</code>. It has a home page, download and
  changelog pages, 16 help pages, the viewer and these documentation pages. The viewer uses the
  shared app with <code>IS_WEB</code> guards. Files chosen with the picker or dropped on the window are
  read into browser memory. Colour, page, template, print, export and replay controls work the same way
  as in the desktop app.
</p>
<p>
  Browser storage is versioned. IndexedDB <code>sn-studio-web</code> has stores for recent notebook
  metadata and covers, saved <code>.note</code> file bytes and user fonts. Records carry a schema
  version, and migration helpers read older records while skipping records written by a newer
  schema. Settings use a versioned <code>localStorage</code> envelope. The start page lists recent
  notebooks with covers and the last page read. Right-click a recent notebook to
  <strong>Forget</strong>
  it, use <strong>Forget all</strong> to clear the shelf, or turn off
  <strong>List notebooks opened here on the start page</strong> in Settings.
</p>
<p>
  Navigation is client-side over real per-route HTML files. The build emits an
  <code>index.html</code> for every route and a <code>404.html</code> for unknown paths, so GitHub Pages
  serves the right file when a page is opened directly. The browser router intercepts internal links,
  pushes history entries, mounts the main tabs in idle time and keeps visited pages mounted hidden behind
  the active page. Switching tabs does not reload the page or lose viewer state.
</p>
<p>
  The download page reads <code>web/generated/releases.json</code>. The website build refreshes that
  file from the GitHub Releases API using <code>scripts/fetch-web-releases.mjs</code>. If the API
  cannot be reached, the previous file is kept. Stable changelog entries are written by hand in
  <code>web/content/changelog.ts</code>. Nightly entries are built from the commit list in each
  nightly prerelease body. The site has no analytics, tracking scripts, remote fonts or accounts.
</p>

<h2>Where data lives</h2>
<div class="docs-table-wrap">
  <table>
    <thead>
      <tr>
        <th>Data</th>
        <th>Desktop app</th>
        <th>Browser viewer</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Settings and preferences</td>
        <td>
          Window <code>localStorage</code> for interface preferences, and
          <code>settings.json</code> in the user data folder for sync, save and export folders
        </td>
        <td>Versioned <code>localStorage</code> envelope</td>
      </tr>
      <tr>
        <td>Recent notebooks and covers</td>
        <td>User data folder</td>
        <td>IndexedDB store <code>recents</code> and cover bytes</td>
      </tr>
      <tr>
        <td>Open notebooks</td>
        <td>Local files or the StarNote folder, read-only base</td>
        <td>Loaded into browser memory from the chosen file</td>
      </tr>
      <tr>
        <td>Saved notebook copies</td>
        <td>Save folder as dated <code>.note</code> copies</td>
        <td>IndexedDB store <code>files</code> holds the <code>.note</code> bytes</td>
      </tr>
      <tr>
        <td>Edit journal and layers</td>
        <td>Save folder <code>journal/</code></td>
        <td>Not available</td>
      </tr>
      <tr>
        <td>User fonts</td>
        <td>User data folder</td>
        <td>IndexedDB store <code>fonts</code></td>
      </tr>
      <tr>
        <td>Exports</td>
        <td>Chosen in the save dialog, starting in the export folder</td>
        <td>Downloaded through the browser</td>
      </tr>
      <tr>
        <td>Sync source</td>
        <td>Local copy of the StarNote folder, kept by Drive for desktop or rclone</td>
        <td>Not available</td>
      </tr>
    </tbody>
  </table>
</div>

<div class="docs-callout is-note">
  <p class="docs-callout-title">Privacy boundary</p>
  <p>
    The desktop window blocks network requests. The only outside program it starts is rclone on
    Linux, and only for the guide's copy of StarNote. The website has no uploads, tracking scripts
    or analytics. GitHub Pages, like any host, receives ordinary web requests under GitHub's privacy
    statement. See <a href="https://github.com/pseudofractal/sn-studio/blob/main/PRIVACY.md"
      >PRIVACY.md</a
    >
    and <a href={siteUrl('/help/care/files')}>Privacy and files</a>.
  </p>
</div>
