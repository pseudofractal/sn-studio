<script lang="ts">
  import { FolderOpen, Plus, Trash2 } from '@lucide/svelte';
  import { onMount } from 'svelte';
  import { DISCLAIMER } from '../lib/brand';
  import { menu, type MenuEntry } from '../lib/contextMenu.svelte';
  import type { RecentNotebook } from '../lib/desktop/api';
  import { notebookTitle, syncLibrary } from '../lib/desktop/syncLibrary.svelte';
  import { fuzzyFilter } from '../lib/fuzzy';
  import { notebooks } from '../lib/notebooks.svelte';
  import { IS_WEB } from '../lib/platform';
  import { shortWhen } from '../lib/when';
  import LibraryDialog from './LibraryDialog.svelte';
  import NotebookCover from './NotebookCover.svelte';

  let {
    onOpen,
    onSetUpSync,
    dragging,
  }: {
    onOpen: () => void;
    /** Open the guide to setting up Google Drive sync. */
    onSetUpSync: () => void;
    dragging: boolean;
  } = $props();

  let isLibraryOpen = $state(false);
  let shelfQuery = $state('');

  onMount(() => {
    if (!IS_WEB) void syncLibrary.restore();
  });

  const hero = $derived(notebooks.recent[0]);
  const alsoRecent = $derived(notebooks.recent.slice(1));
  const localNotebooks = $derived(notebooks.recent.filter((entry) => entry.origin.kind === 'file'));
  const isSyncReady = $derived(syncLibrary.folder !== null);
  /** Newest change first, as the folder lists them, or the best matches for the search. */
  const shownSynced = $derived(fuzzyFilter(syncLibrary.notebooks, shelfQuery, notebookTitle));

  function onShelfSearchKey(event: KeyboardEvent) {
    if (event.key === 'Enter' && shownSynced[0]) void syncLibrary.open(shownSynced[0]);
    if (event.key === 'Escape') shelfQuery = '';
  }

  function recentMenu(notebook: RecentNotebook): MenuEntry[] {
    return [
      {
        label: 'Open',
        icon: FolderOpen,
        disabled: notebook.isMissing,
        action: () => void notebooks.openRecent(notebook),
      },
      'separator',
      {
        label: 'Forget',
        icon: Trash2,
        danger: true,
        action: () => void notebooks.forget(notebook.id),
      },
    ];
  }

  function place(notebook: RecentNotebook): string {
    const opened = shortWhen(notebook.openedAt);
    if (notebook.isMissing) return 'File moved or deleted';
    if (!notebook.lastPage) return opened;
    return `Page ${notebook.lastPage.number} of ${notebook.pageCount}, ${opened}`;
  }

  function openTitle(notebook: RecentNotebook): string {
    if (!notebook.isMissing) return `Open ${notebook.title}`;
    if (IS_WEB) return `${notebook.title} is no longer in this browser`;
    const place =
      notebook.origin.kind === 'file' ? notebook.origin.path : 'the StarNote sync folder';
    return `${notebook.title} is no longer at ${place}`;
  }
</script>

{#snippet syncSetupCard(isLarge: boolean)}
  <section class={['sync-setup', isLarge && 'is-large']} aria-labelledby="sync-setup-heading">
    {#if isLarge}
      <h2 id="sync-setup-heading">Sync with StarNote</h2>
      <p class="muted">
        Bring notebooks from your StarNote Google Drive folder to this shelf. The setup guide walks
        through connecting the folder on this computer.
      </p>
    {:else}
      <h3 id="sync-setup-heading">Sync with StarNote</h3>
      <p class="muted">
        Not set up yet. Connect your StarNote Google Drive folder to see its notebooks here.
      </p>
    {/if}
    <button class={['btn btn-primary', !isLarge && 'btn-sm']} onclick={onSetUpSync}>
      Set up sync
    </button>
  </section>
{/snippet}

{#snippet syncedShelf(isLarge: boolean)}
  {#if !IS_WEB}
    {#if !isSyncReady && !syncLibrary.isRestoring}
      {@render syncSetupCard(isLarge)}
    {:else}
      <section class={['synced', isLarge && 'is-large']} aria-labelledby="synced-heading">
        <h3 id="synced-heading">
          StarNote
          {#if isSyncReady}
            <span class="muted count">{syncLibrary.notebooks.length} notebooks</span>
            <span class="spacer"></span>
            <input
              class="input input-sm shelf-search"
              type="search"
              placeholder="Find"
              aria-label="Find a StarNote notebook"
              title="Find by title. Enter opens the best match."
              bind:value={shelfQuery}
              onkeydown={onShelfSearchKey}
            />
            <button class="btn btn-sm" onclick={() => (isLibraryOpen = true)}>Browse folders</button
            >
          {/if}
        </h3>
        {#if isSyncReady}
          {#if shownSynced.length}
            <ul class="shelf">
              {#each shownSynced as notebook (notebook.id)}
                <li>
                  <button
                    class="book"
                    title={`Open ${notebookTitle(notebook)}`}
                    onclick={() => syncLibrary.open(notebook)}
                  >
                    <NotebookCover url={notebook.thumbnailUrl} class="cover" />
                    {#if isLarge}<span class="name">{notebookTitle(notebook)}</span>{/if}
                  </button>
                </li>
              {/each}
            </ul>
          {:else if shelfQuery.trim()}
            <p class="muted">No notebook matches “{shelfQuery.trim()}”.</p>
          {:else}
            <p class="muted">No notebooks in the sync folder yet.</p>
          {/if}
        {:else}
          <p class="muted">Opening the StarNote folder chosen last time…</p>
        {/if}
      </section>
    {/if}
  {/if}
{/snippet}

<section class="start">
  <div class="top">
    {#if hero}
      <button
        class="hero"
        title={openTitle(hero)}
        disabled={hero.isMissing}
        onclick={() => notebooks.openRecent(hero)}
        {@attach menu(() => recentMenu(hero))}
      >
        <NotebookCover url={hero.coverUrl} class="hero-page" />
        <span class="hero-meta">
          <span class="hero-text">
            <span class="hero-title">{hero.title}</span>
            <span class="muted">{place(hero)}</span>
          </span>
          <span class="btn btn-primary">Continue</span>
        </span>
      </button>
      <div class="side">
        {#if alsoRecent.length}
          <section aria-labelledby="recent-heading">
            <h3 id="recent-heading">Also recent</h3>
            <ul class="shelf is-recent">
              {#each alsoRecent as notebook (notebook.id)}
                <li {@attach menu(() => recentMenu(notebook))}>
                  <button
                    class="recent"
                    title={openTitle(notebook)}
                    disabled={notebook.isMissing}
                    onclick={() => notebooks.openRecent(notebook)}
                  >
                    <NotebookCover url={notebook.coverUrl} class="recent-page" />
                    <span class="name">{notebook.title}</span>
                    <span class="meta muted">
                      <span
                        class={['dot', notebook.origin.kind === 'file' && 'is-local']}
                        title={notebook.origin.kind === 'file'
                          ? 'A file on this computer'
                          : 'From the StarNote sync folder'}
                      ></span>
                      {notebook.isMissing ? 'Moved or deleted' : shortWhen(notebook.openedAt)}
                    </span>
                  </button>
                </li>
              {/each}
            </ul>
          </section>
        {/if}
        {#if !IS_WEB}
          {@render syncedShelf(false)}
        {/if}
      </div>
    {:else if IS_WEB}
      <div class="side is-alone is-intro">
        <section class="web-intro" aria-labelledby="web-intro-heading">
          <h2 id="web-intro-heading">Read a StarNote notebook in your browser</h2>
          <p class="muted">
            Open or drop a <code>.note</code> file to read, recolour, print and export it. Files stay
            on this device; saved notebooks and recent pages are kept only in this browser.
          </p>
          <button class="btn btn-primary" onclick={onOpen}>
            <FolderOpen size={18} /> Open a .note file
          </button>
        </section>
      </div>
    {:else}
      <div class="side is-alone">{@render syncedShelf(true)}</div>
    {/if}
  </div>

  {#if !IS_WEB || localNotebooks.length}
    <div class={['deck', localNotebooks.length === 0 && 'is-bare']}>
      {#if localNotebooks.length}
        <section class="local" aria-labelledby="local-heading">
          <h3 id="local-heading">
            {IS_WEB ? 'Recent notebooks' : 'On this computer'}
            {#if IS_WEB}
              <span class="spacer"></span>
              <button class="btn btn-ghost btn-sm" onclick={() => void notebooks.forgetAll()}>
                Forget all
              </button>
            {/if}
          </h3>
          <ul class="row">
            {#each localNotebooks as notebook (notebook.id)}
              <li {@attach menu(() => recentMenu(notebook))}>
                <button
                  class="file"
                  title={openTitle(notebook)}
                  disabled={notebook.isMissing}
                  onclick={() => notebooks.openRecent(notebook)}
                >
                  <NotebookCover url={notebook.coverUrl} class="file-page" />
                  <span class="file-text">
                    <span class="name">{notebook.title}</span>
                    <span class="muted">
                      {notebook.isMissing ? 'Moved or deleted' : shortWhen(notebook.openedAt)}
                    </span>
                  </span>
                </button>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
      <button class={['drop', dragging && 'is-target']} onclick={onOpen}>
        <Plus size={28} aria-hidden="true" />
        <span class="drop-text">
          <strong>Open a .note file</strong>
          <span class="muted">Drop it on this window, or click to choose</span>
        </span>
      </button>
    </div>
  {/if}
  <p class="disclaimer muted">{DISCLAIMER}</p>
</section>

{#if isLibraryOpen && !IS_WEB}
  <LibraryDialog onClose={() => (isLibraryOpen = false)} />
{/if}

<style>
  .web-intro {
    width: 100%;
    max-width: 34rem;
    padding: 1.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-box);
    background: var(--color-base-100);
  }

  .web-intro h2 {
    margin: 0 0 0.5rem;
    font-size: 1.375rem;
    font-weight: 650;
  }

  .web-intro p {
    margin: 0 0 1rem;
    line-height: 1.5;
  }

  .start {
    --start-pad: 2rem;
    --start-card: 34rem;
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto auto;
    background: var(--color-base-100);
  }

  h3 {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    margin-bottom: 0.625rem;
    font-weight: 600;
  }

  .count {
    font-weight: 400;
  }

  .spacer {
    flex: 1;
  }

  .row {
    display: flex;
    gap: 0.875rem;
    overflow-x: auto;
    padding-bottom: 0.375rem;
  }

  .row > li {
    flex: none;
  }

  /*
   * Two rows at most: what does not fit goes to rows of no height. Rows are spaced by the items'
   * own padding, since a row gap would also open between the hidden rows.
   */
  .shelf {
    --item: 4.75rem;
    display: grid;
    grid-template-columns: repeat(auto-fill, var(--item));
    grid-template-rows: repeat(2, auto);
    grid-auto-rows: 0;
    column-gap: 0.875rem;
    overflow: hidden;
  }

  .shelf > li {
    overflow: hidden;
    padding-bottom: 0.75rem;
  }

  .shelf.is-recent {
    --item: 8rem;
  }

  .is-large .shelf {
    --item: 10rem;
  }

  .shelf-search {
    width: 11rem;
    font-weight: 400;
  }

  .name {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .top {
    display: grid;
    grid-template-columns: minmax(16rem, 27rem) minmax(0, 1fr);
    gap: 2rem;
    min-height: 0;
    padding: 1.75rem var(--start-pad) 1.25rem;
  }

  /* The notebook opened last: a large picture of the page it was left on. */
  /* A long title is cut short rather than widening the hero past its column. */
  .hero {
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.875rem;
    min-width: 0;
    min-height: 0;
    text-align: left;
  }

  /* Fit the page picture inside the hero column at its own proportions, never cropped. */
  .hero :global(.hero-page) {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    min-height: 0;
    aspect-ratio: auto;
    border: 0;
    border-radius: 0;
    background: transparent;
    overflow: visible;
  }

  .hero :global(.hero-page img) {
    width: auto;
    height: auto;
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
    border: 1px solid var(--line);
    border-radius: 0.25rem;
    background: var(--color-base-200);
    box-shadow: 0 1.25rem 2.5rem -1.25rem rgb(0 0 0 / 0.6);
    transition: border-color 150ms ease-out;
  }

  .hero:hover:not(:disabled) :global(.hero-page img) {
    border-color: var(--color-primary);
  }

  .hero-meta {
    display: flex;
    align-items: center;
    gap: 1rem;
  }

  .hero-text {
    display: flex;
    min-width: 0;
    flex: 1;
    flex-direction: column;
  }

  .hero-title {
    overflow: hidden;
    font-size: 1.625rem;
    font-weight: 650;
    letter-spacing: -0.015em;
    line-height: 1.2;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .side {
    display: flex;
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
    flex-direction: column;
    gap: 1rem;
  }

  /* Without recent notebooks, StarNote has the top to itself, centred so the space looks meant. */
  .side.is-alone {
    grid-column: 1 / -1;
    justify-content: center;
  }

  .side.is-intro {
    align-items: center;
  }

  .recent {
    display: flex;
    width: 100%;
    flex-direction: column;
    gap: 0.25rem;
    text-align: left;
  }

  .recent :global(.recent-page) {
    width: 100%;
    margin-bottom: 0.25rem;
  }

  .recent:hover:not(:disabled) :global(.recent-page),
  .book:hover :global(.cover) {
    border-color: var(--color-primary);
  }

  .meta {
    display: flex;
    align-items: center;
    gap: 0.375rem;
  }

  .dot {
    width: 0.5rem;
    height: 0.5rem;
    flex: none;
    border-radius: 50%;
    background: var(--color-success);
  }

  .dot.is-local {
    background: var(--color-warning);
  }

  .book {
    display: flex;
    width: 100%;
    flex-direction: column;
    gap: 0.375rem;
    text-align: left;
  }

  .book :global(.cover) {
    width: 100%;
  }

  .is-large h3 {
    font-size: 1.375rem;
    font-weight: 650;
  }

  .sync-setup {
    display: flex;
    width: 100%;
    max-width: var(--start-card);
    flex-direction: column;
    align-items: flex-start;
    gap: 0.5rem;
    padding: 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-box);
    background: var(--color-base-100);
  }

  .sync-setup h3 {
    margin: 0;
    font-size: 1.0625rem;
    font-weight: 650;
  }

  .sync-setup p {
    margin: 0;
    line-height: 1.5;
  }

  .sync-setup .btn {
    margin-top: 0.375rem;
  }

  .sync-setup.is-large {
    margin-inline: auto;
    gap: 0.625rem;
    padding: 1.5rem;
  }

  .sync-setup.is-large h2 {
    margin: 0;
    font-size: 1.375rem;
    font-weight: 650;
  }

  .sync-setup.is-large p {
    line-height: 1.55;
  }

  /* A fixed strip: local files on the left, the drop target on the right. */
  .deck {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 24rem;
    align-items: stretch;
    gap: 1.25rem;
    height: 8.5rem;
    padding: 0.75rem var(--start-pad);
    border-top: 1px solid var(--line);
    background: var(--color-base-200);
  }

  .deck.is-bare {
    grid-template-columns: minmax(0, var(--start-card));
    justify-content: center;
  }

  .local {
    min-width: 0;
    align-self: center;
    padding: 0;
  }

  .file {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    max-width: 18rem;
    padding: 0.375rem 0.75rem 0.375rem 0.375rem;
    border: 1px solid var(--line);
    border-radius: 0.5rem;
    background: var(--color-base-100);
    text-align: left;
    transition:
      border-color 140ms ease,
      background-color 140ms ease;
  }

  .file:hover:not(:disabled) {
    border-color: var(--color-primary);
    background: color-mix(in srgb, var(--color-primary) 6%, var(--color-base-100));
  }

  .file :global(.file-page) {
    width: 2.25rem;
    flex: none;
  }

  .file-text {
    display: flex;
    min-width: 0;
    flex-direction: column;
    line-height: 1.3;
  }

  .drop {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.875rem;
    width: 100%;
    height: 100%;
    border: 2px dashed var(--line);
    border-radius: 0.75rem;
    color: var(--color-primary);
    text-align: left;
    transition:
      border-color 140ms ease,
      background-color 140ms ease;
  }

  .drop-text {
    display: flex;
    flex-direction: column;
    color: var(--color-base-content);
  }

  .drop strong {
    font-weight: 600;
  }

  .drop:hover,
  .drop.is-target {
    border-color: var(--color-primary);
    background: color-mix(in srgb, var(--color-primary) 8%, transparent);
  }

  .hero:focus-visible,
  .recent:focus-visible,
  .book:focus-visible,
  .file:focus-visible,
  .drop:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 3px;
  }

  .disclaimer {
    padding: 0.5rem var(--start-pad) 0.625rem;
  }

  button:disabled {
    cursor: default;
    opacity: 0.6;
  }

  @media (prefers-reduced-motion: reduce) {
    .file,
    .drop {
      transition: none;
    }
  }

  @media (max-width: 52rem) {
    .start {
      --start-pad: 1.25rem;
    }

    .top {
      grid-template-columns: 1fr;
      overflow-y: auto;
    }

    .hero {
      min-height: 18rem;
    }
  }

  @media (max-width: 44rem) {
    .deck {
      grid-template-columns: minmax(0, 1fr);
      align-content: center;
      height: auto;
      gap: 0.75rem;
    }

    .drop {
      min-height: 4.5rem;
    }
  }
</style>
