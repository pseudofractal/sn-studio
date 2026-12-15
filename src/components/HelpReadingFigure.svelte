<script lang="ts">
  /** Illustrations for reading, edits, export and files help pages, drawn with the app's own shapes. */
  import {
    BookMarked,
    BookOpen,
    Check,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Download,
    Eraser,
    Expand,
    FileClock,
    FileText,
    Film,
    Folder,
    FolderOpen,
    Hand,
    Highlighter,
    Lasso,
    Moon,
    PanelLeft,
    Palette,
    PenLine,
    Plus,
    Printer,
    Redo2,
    Save,
    Search,
    Undo2,
    ZoomIn,
  } from '@lucide/svelte';

  const {
    figure,
  }: {
    figure:
      | 'toolbar'
      | 'start-page'
      | 'page-field'
      | 'position-rail'
      | 'reading-options'
      | 'conflict'
      | 'edits-panel'
      | 'status-spot'
      | 'export-menu'
      | 'save-layout'
      | 'pen-bar';
  } = $props();
</script>

{#if figure === 'toolbar'}
  <div class="mock-toolbar">
    <span class="mock-tool"><PanelLeft size={18} /></span>
    <span class="mock-tool"><ChevronLeft size={18} /></span>
    <span class="mock-field">14 / 235</span>
    <span class="mock-tool"><ChevronRight size={18} /></span>
    <span class="sep"></span>
    <span class="mock-tool"><ZoomIn size={18} /></span>
    <span class="mock-tool">100%</span>
    <span class="mock-tool"><BookOpen size={18} /><ChevronDown size={14} /></span>
    <span class="grow"></span>
    <span class="mock-tool"><Search size={18} /></span>
    <span class="mock-status"><i></i>Synced</span>
    <span class="mock-tool">Studio</span>
    <span class="mock-export">Export</span>
  </div>
{:else if figure === 'start-page'}
  <div class="start-mock">
    <div class="start-body">
      <div class="hero-card">
        <div class="hero-page">
          <span class="page-line"></span>
          <span class="page-line is-short"></span>
          <span class="page-line"></span>
          <span class="page-line is-short"></span>
          <span class="page-line"></span>
        </div>
        <div class="hero-meta">
          <div>
            <strong>Thesis draft</strong>
            <span class="muted">Page 12 of 86 · 2 h ago</span>
          </div>
          <span class="mock-primary">Continue</span>
        </div>
      </div>
      <div class="start-side">
        <div class="shelf-card">
          <p class="shelf-head"><strong>Also recent</strong></p>
          <div class="mini-shelf">
            <span class="mini-cover"></span>
            <span class="mini-cover"></span>
            <span class="mini-cover"></span>
            <span class="mini-cover"></span>
          </div>
        </div>
        <div class="shelf-card">
          <p class="shelf-head"><strong>StarNote</strong><span class="muted">51 notebooks</span></p>
          <div class="mini-shelf">
            <span class="mini-cover"></span>
            <span class="mini-cover"></span>
            <span class="mini-cover"></span>
            <span class="mini-cover"></span>
            <span class="mini-cover"></span>
            <span class="mini-cover"></span>
          </div>
          <div class="mini-row">
            <span class="mock-chip"><Search size={14} /> Find</span>
            <span class="mock-chip">Browse folders</span>
          </div>
        </div>
      </div>
    </div>
    <div class="start-deck">
      <div class="deck-card">
        <span class="muted">On this computer</span>
        <div class="mini-shelf">
          <span class="mini-cover"></span><span class="mini-cover"></span>
        </div>
      </div>
      <div class="deck-card is-dashed">
        <Plus size={18} />
        <strong>Open a .note file</strong>
      </div>
    </div>
  </div>
{:else if figure === 'page-field'}
  <div class="field-mock">
    <div class="mock-toolbar is-slim">
      <span class="mock-tool"><PanelLeft size={18} /></span>
      <span class="mock-tool"><ChevronLeft size={18} /></span>
      <span class="mock-field is-wide">harmonic <span class="muted">/ 235</span></span>
      <span class="mock-tool"><ChevronRight size={18} /></span>
      <span class="sep"></span>
      <span class="mock-tool"><ZoomIn size={18} /></span>
      <span class="mock-tool">100%</span>
    </div>
    <div class="field-suggest">
      <div class="suggest-row is-query"><Search size={16} /><span>harmonic</span></div>
      <div class="suggest-row">
        <BookMarked size={18} /><span class="grow">Harmonic slicing</span><span class="muted"
          >p. 66</span
        >
      </div>
      <div class="suggest-row">
        <BookMarked size={18} /><span class="grow">HARMONIC analysis</span><span class="muted"
          >p. 112</span
        >
      </div>
      <div class="suggest-row is-action">
        <Search size={18} /><span class="grow">Find “harmonic” in this notebook</span>
      </div>
    </div>
  </div>
{:else if figure === 'position-rail'}
  <div class="rail-mock">
    <div class="rail-demo">
      <span class="spine"></span>
      <span class="thumb"></span>
      <span class="tick" style="top: 12%"></span>
      <span class="tick" style="top: 36%"></span>
      <span class="dot" style="top: 48%"></span>
      <span class="tick" style="top: 62%"></span>
      <span class="dot" style="top: 76%"></span>
      <span class="tick" style="top: 88%"></span>
      <span class="flag">Page 66 · 4.2 Harmonic slicing</span>
    </div>
    <ul class="rail-legend">
      <li>
        <span class="legend-tick"></span><span><strong>Ticks</strong> mark contents headings.</span>
      </li>
      <li>
        <span class="legend-dot"></span><span
          ><strong>Dots</strong> mark pages with search hits.</span
        >
      </li>
      <li>
        <span class="legend-thumb"></span><span
          ><strong>Thumb</strong> shows the part on screen. Drag, click or use the arrow keys.</span
        >
      </li>
    </ul>
  </div>
{:else if figure === 'reading-options'}
  <div class="spread-mock">
    <div class="spread-pages">
      <div class="spread-page">
        <span class="page-line is-title"></span>
        <span class="page-line"></span>
        <span class="page-line"></span>
        <span class="page-line is-short"></span>
        <span class="page-line"></span>
        <span class="page-line is-short"></span>
        <span class="ink-stroke is-red"></span>
        <span class="ink-stroke is-blue"></span>
      </div>
      <div class="spread-page">
        <span class="page-line is-title"></span>
        <span class="page-line is-short"></span>
        <span class="page-line"></span>
        <span class="page-line"></span>
        <span class="page-line is-short"></span>
        <span class="ink-stroke is-green"></span>
      </div>
    </div>
    <div class="option-chips">
      <span class="option-chip"><BookOpen size={16} /> Two pages</span>
      <span class="option-chip is-dark"><Moon size={16} /> Dark pages</span>
      <span class="option-chip"><Expand size={16} /> Full screen</span>
      <span class="option-chip">Scroll through pages</span>
    </div>
  </div>
{:else if figure === 'conflict'}
  <div class="conflict-stage">
    <div class="mock-page">
      <span class="page-line"></span>
      <span class="page-line is-short"></span>
      <span class="page-line"></span>
      <span class="page-line is-short"></span>
      <div class="mark-box ours">Yours</div>
      <div class="mark-box theirs">StarNote</div>
    </div>
    <div class="mock-diff">
      <p class="diff-row ours"><span class="diff-sign">−</span> Yours: red, at the old place</p>
      <p class="diff-row theirs"><span class="diff-sign">+</span> StarNote: blue, moved right</p>
    </div>
  </div>
{:else if figure === 'edits-panel'}
  <div class="edits-mock">
    <p class="edits-note muted">
      The notebook stays as StarNote left it. Edits made here are layered on top.
    </p>
    <p class="day-label">Today</p>
    <div class="edit-row is-selected">
      <span class="edit-icon"><PenLine size={18} /></span>
      <div class="edit-text">
        <strong>Wrote 24 strokes with the ballpoint</strong>
        <span class="muted">Page 22 · 05:43</span>
      </div>
      <span class="edit-chevron"><ChevronDown size={18} /></span>
    </div>
    <div class="edit-row">
      <span class="edit-icon"><Palette size={18} /></span>
      <div class="edit-text">
        <strong>Recoloured a stroke</strong>
        <span class="muted">Page 12 · 05:20</span>
        <span class="mock-badge is-conflict">Conflict</span>
      </div>
      <span class="edit-chevron"><ChevronDown size={18} /></span>
    </div>
    <div class="edit-row">
      <span class="edit-icon"><Eraser size={18} /></span>
      <div class="edit-text">
        <strong>Erased 2 strokes and an image</strong>
        <span class="muted">Page 4 · 04:58</span>
        <span class="mock-badge">Undone</span>
      </div>
      <span class="edit-chevron"><ChevronDown size={18} /></span>
    </div>
    <p class="day-label">Yesterday</p>
    <div class="edit-row">
      <span class="edit-icon"><Palette size={18} /></span>
      <div class="edit-text">
        <strong>Recoloured 2 strokes</strong>
        <span class="muted">Page 7 · 21:14</span>
        <span class="mock-badge">Discarded</span>
      </div>
      <span class="edit-chevron"><ChevronDown size={18} /></span>
    </div>
  </div>
{:else if figure === 'status-spot'}
  <div class="spot-mock">
    <div class="spot-row">
      <span class="spot-icon"><Check size={20} /></span>
      <div>
        <strong>StarNote sync</strong>
        <p class="muted">Up to date with Google Drive as of 09:42.</p>
        <span class="spot-link">How sync works</span>
      </div>
    </div>
    <div class="spot-row">
      <span class="spot-icon"><FileClock size={20} /></span>
      <div>
        <strong>Edits</strong>
        <p class="muted">Edits kept at 09:41, as you make them.</p>
        <span class="mock-chip"><Save size={15} /> Save .note copy</span>
        <span class="spot-link">How edits are kept</span>
      </div>
    </div>
    <div class="spot-row">
      <span class="spot-icon"><Check size={20} /></span>
      <div>
        <strong>Conflicts</strong>
        <p class="muted">None.</p>
      </div>
    </div>
  </div>
{:else if figure === 'export-menu'}
  <div class="menu-mock">
    <div class="menu-row is-first">
      <Download size={18} /><span class="grow">Export PDF or images</span>
      <span class="menu-keys"><kbd class="kbd">Ctrl</kbd><kbd class="kbd">E</kbd></span>
    </div>
    <div class="menu-row">
      <Printer size={18} /><span class="grow">Print</span>
      <span class="menu-keys"><kbd class="kbd">Ctrl</kbd><kbd class="kbd">P</kbd></span>
    </div>
    <div class="menu-row">
      <Save size={18} /><span class="grow">Save .note copy</span>
      <span class="menu-keys"><kbd class="kbd">Ctrl</kbd><kbd class="kbd">S</kbd></span>
    </div>
    <div class="menu-row">
      <Film size={18} /><span class="grow">Replay as video</span>
    </div>
  </div>
{:else if figure === 'save-layout'}
  <div class="tree-mock">
    <div class="tree-row">
      <span class="tree-icon"><FolderOpen size={18} /></span>
      <strong>StarNote</strong><span class="muted">StarNote folder on this computer</span>
    </div>
    <div class="tree-children">
      <div class="tree-row">
        <span class="tree-icon"><Folder size={18} /></span><code>sync/</code><span class="muted"
          >read only; never written to</span
        >
      </div>
      <div class="tree-row">
        <span class="tree-icon"><FileText size={18} /></span><code>Thesis_2026-…_09_05_03.note</code
        ><span class="muted">StarNote backup</span>
      </div>
      <div class="tree-row">
        <span class="tree-icon"><Folder size={18} /></span><code>SN Studio/</code><span
          class="muted">save folder by default</span
        >
      </div>
      <div class="tree-children">
        <div class="tree-row">
          <span class="tree-icon"><Folder size={18} /></span><code>journal/</code><span
            class="muted">kept edits, by notebook and month</span
          >
        </div>
        <div class="tree-row">
          <span class="tree-icon"><FileText size={18} /></span><code
            >Thesis_2026-…_10_14_22.note</code
          ><span class="muted">dated copy</span>
        </div>
      </div>
    </div>
  </div>
{:else if figure === 'pen-bar'}
  <div class="mock-penbar">
    <span class="mock-tool"><Hand size={18} /></span>
    <span class="mock-tool is-on"><PenLine size={18} /></span>
    <span class="mock-tool"><Highlighter size={18} /></span>
    <span class="mock-tool"><Eraser size={18} /></span>
    <span class="mock-tool"><Lasso size={18} /></span>
    <span class="sep"></span>
    <span class="swatch" style:background="#1e66f5"></span>
    <span class="swatch" style:background="#d20f39"></span>
    <span class="swatch" style:background="#40a02b"></span>
    <span class="swatch" style:background="#8839ef"></span>
    <span class="swatch" style:background="#df8e1d"></span>
    <span class="add-slot"><Plus size={15} /></span>
    <span class="sep"></span>
    <span class="width-dot" style:width="7px;height:7px"></span>
    <span class="width-dot" style="width:12px;height:12px"></span>
    <span class="width-dot" style="width:18px;height:18px"></span>
    <span class="add-slot"><Plus size={15} /></span>
    <span class="sep"></span>
    <span class="mock-tool"><Undo2 size={18} /></span>
    <span class="mock-tool"><Redo2 size={18} /></span>
  </div>
{/if}

<style>
  .mock-toolbar,
  .mock-penbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.125rem;
    padding: 0.375rem;
    border-radius: var(--radius-field);
    background: var(--color-base-100);
    box-shadow: var(--float-shadow);
  }

  .mock-toolbar.is-slim {
    flex-wrap: nowrap;
    width: fit-content;
    max-width: 100%;
    margin: 0 auto;
  }

  .mock-tool {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.2rem;
    min-width: 2rem;
    height: 2rem;
    padding: 0 0.375rem;
    border-radius: var(--radius-field);
    white-space: nowrap;
  }

  .mock-tool.is-on {
    background: var(--pressed);
  }

  .mock-field {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    height: 2rem;
    padding: 0 0.625rem;
    border-radius: var(--radius-field);
    background: var(--hover);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .mock-field.is-wide {
    outline: 2px solid color-mix(in oklab, var(--color-primary) 60%, transparent);
  }

  .sep {
    flex: none;
    width: 1px;
    height: 1.25rem;
    margin: 0 0.25rem;
    background: var(--line);
  }

  .grow {
    flex: 1;
    min-width: 0;
  }

  .mock-status {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    height: 2rem;
    padding: 0 0.5rem;
    border-radius: var(--radius-field);
    white-space: nowrap;
  }

  .mock-status i {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 999px;
    background: var(--color-success);
  }

  .mock-export,
  .mock-primary {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 2rem;
    padding: 0 0.75rem;
    border-radius: var(--radius-field);
    background: var(--color-primary);
    color: var(--color-primary-content);
    font-weight: 600;
    white-space: nowrap;
  }

  .mock-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    width: fit-content;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-100);
    line-height: 1.3;
    white-space: nowrap;
  }

  /* Start page */
  .start-mock {
    display: grid;
    gap: 0.75rem;
    padding: 0.875rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-100);
  }

  .start-body {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
    gap: 0.75rem;
  }

  .hero-card {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-200);
  }

  .hero-page {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 0.5rem;
    width: 6.25rem;
    height: 8rem;
    padding: 0.875rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: 0.25rem;
    background: var(--color-base-100);
    box-shadow: 0 0.25rem 0.75rem -0.25rem rgb(0 0 0 / 0.25);
  }

  .hero-meta {
    display: grid;
    justify-items: start;
    gap: 0.75rem;
    min-width: 0;
  }

  .hero-meta strong {
    display: block;
    line-height: 1.3;
  }

  .hero-meta .muted {
    line-height: 1.4;
  }

  .start-side {
    display: grid;
    gap: 0.75rem;
    align-content: start;
  }

  .shelf-card {
    display: grid;
    gap: 0.5rem;
    padding: 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-200);
  }

  .shelf-head {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    margin: 0;
  }

  .shelf-head strong {
    font-weight: 600;
  }

  .mini-shelf {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .mini-cover {
    position: relative;
    flex: none;
    width: 2rem;
    height: 2.5rem;
    border: 1px solid var(--line);
    border-radius: 0.25rem;
    background: var(--color-base-100);
  }

  .mini-cover::after {
    content: '';
    position: absolute;
    left: 0.375rem;
    right: 0.375rem;
    top: 0.75rem;
    height: 0.25rem;
    border-radius: 999px;
    background: var(--line);
    box-shadow: 0 0.5rem 0 var(--line);
  }

  .mini-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
  }

  .start-deck {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
    gap: 0.75rem;
  }

  .deck-card {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    min-height: 3.5rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-200);
  }

  .deck-card.is-dashed {
    justify-content: center;
    border-style: dashed;
    background: transparent;
    color: var(--muted);
  }

  .deck-card.is-dashed strong {
    color: var(--color-base-content);
  }

  /* Page field */
  .field-mock {
    display: grid;
    gap: 0.5rem;
    max-width: 28rem;
    margin: 0 auto;
  }

  .field-suggest {
    display: grid;
    gap: 0.125rem;
    padding: 0.375rem;
    border: 1px solid var(--line);
    border-radius: calc(var(--radius-field) + 0.25rem);
    background: var(--color-base-100);
    box-shadow: var(--float-shadow);
  }

  .suggest-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0.625rem;
    border-radius: var(--radius-field);
    line-height: 1.35;
  }

  .suggest-row.is-query {
    color: var(--muted);
  }

  .suggest-row.is-action {
    background: color-mix(in oklab, var(--color-primary) 12%, transparent);
    color: var(--color-primary);
    font-weight: 500;
  }

  /* Position rail */
  .rail-mock {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 1.25rem;
  }

  .rail-demo {
    position: relative;
    flex: 1 1 19rem;
    max-width: 24rem;
    height: 10.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background:
      radial-gradient(circle, var(--line) 1px, transparent 1.5px) 0 0 / 1rem 1rem,
      var(--color-base-100);
    overflow: hidden;
  }

  .spine {
    position: absolute;
    top: 0.875rem;
    right: 1.25rem;
    bottom: 0.875rem;
    width: 0.25rem;
    border-radius: 999px;
    background: var(--line);
  }

  .thumb {
    position: absolute;
    top: 20%;
    right: 1.125rem;
    width: 0.5rem;
    height: 22%;
    border-radius: 999px;
    background: var(--muted);
  }

  .tick {
    position: absolute;
    right: 1.5rem;
    width: 0.75rem;
    height: 2px;
    border-radius: 1px;
    background: var(--color-base-content);
    opacity: 0.6;
  }

  .dot {
    position: absolute;
    right: 1.125rem;
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 999px;
    background: var(--color-primary);
  }

  .flag {
    position: absolute;
    top: 54%;
    right: 2.5rem;
    translate: 0 -50%;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-100);
    box-shadow: var(--float-shadow);
    font-weight: 500;
    line-height: 1.3;
    white-space: nowrap;
  }

  .rail-legend {
    display: grid;
    flex: 1 1 14rem;
    gap: 0.5rem;
    max-width: 22rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .rail-legend li {
    display: flex;
    align-items: flex-start;
    gap: 0.625rem;
    line-height: 1.4;
  }

  .legend-tick,
  .legend-dot,
  .legend-thumb {
    flex: none;
    margin-top: 0.35rem;
  }

  .legend-tick {
    width: 0.75rem;
    height: 2px;
    background: var(--color-base-content);
    opacity: 0.6;
  }

  .legend-dot {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 999px;
    background: var(--color-primary);
  }

  .legend-thumb {
    width: 0.375rem;
    height: 0.875rem;
    border-radius: 999px;
    background: var(--muted);
  }

  /* Reading options */
  .spread-mock {
    display: grid;
    gap: 1rem;
    justify-items: center;
  }

  .spread-pages {
    display: flex;
    justify-content: center;
  }

  .spread-page {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
    width: 7.5rem;
    height: 9.25rem;
    padding: 0.875rem 0.75rem;
    border: 1px solid var(--line);
    background: var(--color-base-100);
  }

  .spread-page:first-child {
    border-radius: 0.375rem 0 0 0.375rem;
  }

  .spread-page:last-child {
    border-left: 0;
    border-radius: 0 0.375rem 0.375rem 0;
    box-shadow: inset 0.75rem 0 0.875rem -0.75rem rgb(0 0 0 / 0.35);
  }

  .page-line {
    display: block;
    height: 0.375rem;
    border-radius: 999px;
    background: var(--line);
  }

  .page-line.is-short {
    width: 60%;
  }

  .page-line.is-title {
    width: 70%;
    background: color-mix(in oklab, var(--color-base-content) 30%, transparent);
  }

  .ink-stroke {
    position: absolute;
    height: 0.375rem;
    border-radius: 999px;
    rotate: -4deg;
  }

  .ink-stroke.is-red {
    left: 1rem;
    top: 5.25rem;
    width: 4rem;
    background: var(--color-error);
    opacity: 0.75;
  }

  .ink-stroke.is-blue {
    left: 1.5rem;
    top: 6.5rem;
    width: 3.5rem;
    background: var(--color-info);
    opacity: 0.8;
  }

  .ink-stroke.is-green {
    left: 1.25rem;
    top: 5.75rem;
    width: 4rem;
    background: var(--color-success);
    opacity: 0.8;
  }

  .option-chips {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.5rem;
  }

  .option-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.375rem 0.625rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-100);
    line-height: 1.3;
  }

  .option-chip.is-dark {
    border-color: #45475a;
    background: #1e1e2e;
    color: #cdd6f4;
  }

  /* Conflict */
  .conflict-stage {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1.25rem;
  }

  .mock-page {
    position: relative;
    flex: none;
    width: 10rem;
    height: 12rem;
    padding: 1rem 0.875rem;
    border: 1px solid var(--line);
    border-radius: 0.375rem;
    background: var(--color-base-100);
    box-shadow: 0 0.25rem 0.75rem -0.25rem rgb(0 0 0 / 0.25);
  }

  .mock-page .page-line {
    margin-bottom: 0.75rem;
  }

  .mark-box {
    position: absolute;
    display: flex;
    align-items: flex-start;
    justify-content: flex-end;
    padding: 0.125rem 0.375rem;
    border-radius: 0.25rem;
    font-weight: 600;
    line-height: 1.2;
  }

  .mark-box.ours {
    left: 0.75rem;
    top: 3.6rem;
    width: 5.25rem;
    height: 3.6rem;
    border: 2px dashed var(--color-error);
    background: color-mix(in oklab, var(--color-error) 12%, transparent);
    color: var(--color-error);
  }

  .mark-box.theirs {
    left: 4.25rem;
    top: 7rem;
    width: 5.25rem;
    height: 3.6rem;
    border: 2px solid var(--color-success);
    background: color-mix(in oklab, var(--color-success) 14%, transparent);
    color: var(--color-success);
  }

  .mock-diff {
    display: grid;
    flex: 1 1 14rem;
    gap: 0.5rem;
    min-width: 0;
  }

  .diff-row {
    display: flex;
    gap: 0.5rem;
    margin: 0;
    padding: 0.5rem 0.625rem;
    border-left: 3px solid;
    border-radius: 0.25rem;
    line-height: 1.35;
  }

  .diff-row.ours {
    border-color: var(--color-error);
    background: color-mix(in oklab, var(--color-error) 14%, var(--color-base-100));
  }

  .diff-row.theirs {
    border-color: var(--color-success);
    background: color-mix(in oklab, var(--color-success) 14%, var(--color-base-100));
  }

  .diff-sign {
    flex: none;
    font-weight: 700;
  }

  .ours .diff-sign {
    color: var(--color-error);
  }

  .theirs .diff-sign {
    color: var(--color-success);
  }

  /* Edits panel */
  .edits-mock {
    display: grid;
    gap: 0.375rem;
    max-width: 30rem;
    margin: 0 auto;
    padding: 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-100);
  }

  .edits-note {
    margin: 0 0 0.25rem;
    line-height: 1.4;
  }

  .day-label {
    margin: 0.5rem 0.25rem 0.125rem;
    color: var(--muted);
    font-weight: 600;
  }

  .edit-row {
    display: grid;
    grid-template-columns: 2rem minmax(0, 1fr) 1.25rem;
    gap: 0.5rem;
    align-items: start;
    padding: 0.5rem;
    border: 1px solid transparent;
    border-radius: var(--radius-field);
  }

  .edit-row.is-selected {
    border-color: color-mix(in oklab, var(--color-primary) 45%, var(--line));
    background: color-mix(in oklab, var(--color-primary) 10%, transparent);
  }

  .edit-icon {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border-radius: var(--radius-field);
    background: var(--color-base-200);
    color: var(--muted);
  }

  .edit-text {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.25rem 0.5rem;
    min-width: 0;
    line-height: 1.4;
  }

  .edit-text strong {
    flex-basis: 100%;
    font-weight: 600;
  }

  .edit-chevron {
    display: flex;
    margin-top: 0.2rem;
    color: var(--muted);
  }

  .mock-badge {
    padding: 0 0.5rem;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--color-base-200);
    color: var(--muted);
    line-height: 1.4;
  }

  .mock-badge.is-conflict {
    border-color: transparent;
    background: color-mix(in oklab, var(--color-warning) 28%, transparent);
    color: var(--color-base-content);
  }

  /* Status popover */
  .spot-mock {
    display: grid;
    max-width: 23rem;
    margin: 0 auto;
    padding: 0.375rem;
    border: 1px solid var(--line);
    border-radius: calc(var(--radius-field) + 0.25rem);
    background: var(--color-base-100);
    box-shadow: var(--float-shadow);
  }

  .spot-row {
    display: grid;
    grid-template-columns: 1.75rem minmax(0, 1fr);
    gap: 0.625rem;
    padding: 0.5rem;
    line-height: 1.4;
  }

  .spot-row + .spot-row {
    border-top: 1px solid var(--line);
  }

  .spot-icon {
    padding-top: 0.15rem;
  }

  .spot-row strong {
    display: block;
    font-weight: 600;
  }

  .spot-row p {
    margin: 0;
  }

  .spot-link {
    display: block;
    margin-top: 0.375rem;
    color: var(--color-primary);
  }

  .spot-row .mock-chip {
    margin-top: 0.375rem;
    padding: 0.15rem 0.5rem;
    font-weight: 500;
  }

  /* Export menu */
  .menu-mock {
    display: grid;
    gap: 0.125rem;
    max-width: 23rem;
    margin: 0 auto;
    padding: 0.375rem;
    border: 1px solid var(--line);
    border-radius: calc(var(--radius-field) + 0.25rem);
    background: var(--color-base-100);
    box-shadow: var(--float-shadow);
  }

  .menu-row {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0.5rem 0.625rem;
    border-radius: var(--radius-field);
    line-height: 1.35;
  }

  .menu-row.is-first {
    background: var(--hover);
  }

  .menu-keys {
    display: flex;
    flex: none;
    gap: 0.25rem;
  }

  /* File layout */
  .tree-mock {
    display: grid;
    gap: 0.375rem;
    max-width: 36rem;
    margin: 0 auto;
    padding: 0.875rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-100);
    line-height: 1.45;
  }

  .tree-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.375rem 0.5rem;
  }

  .tree-icon {
    display: inline-grid;
    place-items: center;
    flex: none;
    color: var(--muted);
  }

  .tree-children {
    display: grid;
    gap: 0.375rem;
    margin-left: 0.875rem;
    padding-left: 1rem;
    border-left: 1px dashed var(--line);
  }

  code {
    font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
    font-size: 1rem;
    overflow-wrap: anywhere;
  }

  /* Pen bar */
  .mock-penbar {
    justify-content: center;
  }

  .swatch {
    flex: none;
    width: 1.375rem;
    height: 1.375rem;
    margin: 0 0.0625rem;
    border: 1px solid var(--line);
    border-radius: 999px;
  }

  .add-slot {
    display: grid;
    place-items: center;
    flex: none;
    width: 1.5rem;
    height: 1.5rem;
    margin: 0 0.125rem;
    border: 1px dashed var(--line);
    border-radius: 999px;
    color: var(--muted);
  }

  .width-dot {
    flex: none;
    margin: 0 0.3125rem;
    border-radius: 999px;
    background: var(--color-base-content);
  }
</style>
