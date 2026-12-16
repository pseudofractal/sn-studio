<script lang="ts">
  import { siteUrl } from '../../src/lib/platform';
</script>

<p class="docs-lead">
  SN Studio is an unofficial desktop app and browser viewer for StarNote <code>.note</code>
  notebooks. These pages explain how it works and what a StarNote notebook contains. For step-by-step
  help with a task, use the <a href={siteUrl('/help/start/overview')}>Help pages</a>.
</p>

<div class="docs-cards">
  <a class="docs-card" href={siteUrl('/docs/how-it-works')}>
    <h2>How the app works</h2>
    <p>
      The desktop app, browser viewer, reading pipeline, edit layers, StarNote sync, export, and
      local storage.
    </p>
    <span class="docs-card-link">Read the guide</span>
  </a>
  <a class="docs-card" href={siteUrl('/docs/note-format')}>
    <h2>The .note format</h2>
    <p>
      The zip archive, notebook records, object lists, points files, templates, and format markers
      inside a StarNote notebook.
    </p>
    <span class="docs-card-link">Read the format reference</span>
  </a>
</div>

<h2>At a glance</h2>
<dl class="docs-key-value">
  <dt>Desktop app</dt>
  <dd>
    An Electron window with a Svelte 5 interface. It opens local <code>.note</code> files and a local
    copy of a StarNote sync folder. The window blocks network requests and has no in-app updater.
  </dd>
  <dt>Browser viewer</dt>
  <dd>
    A static site in <code>web/</code> that shares the desktop reading, colour, print and export interface.
    It reads files in the browser, keeps recents and settings in browser storage, and uploads nothing.
  </dd>
  <dt>Notebook format</dt>
  <dd>
    A zip archive holding protocol buffer records, JSON templates and object lists, and binary
    points files. SN Studio has been checked against exports from StarNote 1.5.4.1.
  </dd>
  <dt>Repository layout</dt>
  <dd>
    <code>src/</code> holds the shared Svelte app and format code. <code>desktop/</code> holds the
    Electron main process and preload script. <code>web/</code> holds the website and browser viewer
    adapter. See the <a href={siteUrl('/docs/note-format')}>.note format page</a> for the archive layout.
  </dd>
</dl>

<h2>How to use these pages</h2>
<p>
  The <a href={siteUrl('/docs/how-it-works')}>How the app works</a> page is an explanation of the
  design and data flow. The <a href={siteUrl('/docs/note-format')}>.note format page</a> is a
  reference for the file layout and records. Task recipes live in the
  <a href={siteUrl('/help/start/overview')}>Help pages</a>, which are also built into the desktop
  app so they work offline.
</p>

<div class="docs-callout is-warning">
  <p class="docs-callout-title">Unofficial documentation</p>
  <p>
    SN Studio is not made by or affiliated with the makers of StarNote. The format description comes
    from studying `.note` files written by StarNote 1.5.4.1 and how StarNote displays them. Field
    names are descriptive names used by SN Studio, not names published by StarNote. Treat the format
    description as a guide to what the files contain, not as an official specification. StarNote is
    governed by its own <a href={siteUrl('/terms')}>user agreement</a>, which SN Studio is not part
    of.
  </p>
</div>
