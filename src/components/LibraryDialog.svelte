<script lang="ts">
  import { X } from '@lucide/svelte';
  import type { SyncNotebookSummary } from '../lib/desktop/api';
  import { notebookTitle, syncLibrary } from '../lib/desktop/syncLibrary.svelte';
  import { fuzzyFilter } from '../lib/fuzzy';
  import { shortWhen } from '../lib/when';
  import NotebookCover from './NotebookCover.svelte';

  const { onClose }: { onClose: () => void } = $props();

  /** Groups besides StarNote's own folders. */
  const ALL = 'all';
  const TOP_LEVEL = 'top';
  const NO_BACKUP = 'none';

  let dialog: HTMLDialogElement;
  let query = $state('');
  let chosen = $state<string>(ALL);

  $effect(() => {
    dialog.showModal();
    void syncLibrary.readFolders();
  });

  /** The group a notebook belongs to: its folder's name, or one of the groups above. */
  function groupOf(notebook: SyncNotebookSummary): string {
    const folders = syncLibrary.folders;
    if (!folders?.has(notebook.id)) return NO_BACKUP;
    return folders.get(notebook.id) ?? TOP_LEVEL;
  }

  const groups = $derived.by(() => {
    const counts = new Map<string, number>();
    for (const notebook of syncLibrary.notebooks) {
      const group = groupOf(notebook);
      counts.set(group, (counts.get(group) ?? 0) + 1);
    }
    const folderNames = [...counts.keys()]
      .filter((group) => group !== TOP_LEVEL && group !== NO_BACKUP)
      .sort((first, second) => first.localeCompare(second));
    return [
      { id: ALL, label: 'All notebooks', count: syncLibrary.notebooks.length },
      ...folderNames.map((name) => ({ id: name, label: name, count: counts.get(name)! })),
      { id: TOP_LEVEL, label: 'Not in a folder', count: counts.get(TOP_LEVEL) ?? 0 },
      { id: NO_BACKUP, label: 'No backup yet', count: counts.get(NO_BACKUP) ?? 0 },
    ].filter((group) => group.id === ALL || group.count > 0);
  });

  const shown = $derived(
    fuzzyFilter(
      syncLibrary.notebooks.filter((notebook) => chosen === ALL || groupOf(notebook) === chosen),
      query,
      notebookTitle,
    ),
  );

  function folderLabel(notebook: SyncNotebookSummary): string {
    const group = groupOf(notebook);
    if (group === NO_BACKUP) return shortWhen(notebook.lastChangeMs);
    return group === TOP_LEVEL ? 'Not in a folder' : group;
  }

  function open(notebook: SyncNotebookSummary) {
    dialog.close();
    void syncLibrary.open(notebook);
  }
</script>

<dialog bind:this={dialog} class="modal" onclose={onClose}>
  <div class="modal-box library">
    <header class="dialog-head">
      <h2>StarNote library</h2>
      <input
        class="input input-sm flex-1"
        type="search"
        placeholder="Find a notebook"
        aria-label="Find a notebook"
        bind:value={query}
      />
      <button
        class="btn btn-ghost btn-sm btn-square"
        aria-label="Close"
        title="Close (Esc)"
        onclick={() => dialog.close()}
      >
        <X size={18} />
      </button>
    </header>
    <nav aria-label="Folders">
      {#each groups as group (group.id)}
        <button
          class={['folder', chosen === group.id && 'is-chosen']}
          aria-pressed={chosen === group.id}
          onclick={() => (chosen = group.id)}
        >
          <span class="truncate">{group.label}</span>
          <span class="muted">{group.count}</span>
        </button>
      {/each}
      {#if !syncLibrary.folders}
        <p class="muted px-2">Reading folders from your backups…</p>
      {/if}
    </nav>
    <ul class="grid" aria-label="Notebooks">
      {#each shown as notebook (notebook.id)}
        <li>
          <button
            class="book"
            title={`Open ${notebookTitle(notebook)}`}
            onclick={() => open(notebook)}
          >
            <NotebookCover url={notebook.thumbnailUrl} class="cover" />
            <span class="name">{notebookTitle(notebook)}</span>
            <span class="muted">{folderLabel(notebook)}</span>
          </button>
        </li>
      {:else}
        <li class="muted">No notebook matches.</li>
      {/each}
    </ul>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button>close</button>
  </form>
</dialog>

<style>
  .library {
    display: grid;
    grid-template-columns: 14rem minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    width: min(56rem, 92vw);
    max-width: none;
    height: min(40rem, 86vh);
    padding: 0;
    overflow: hidden;
  }

  header {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem 1rem;
    border-bottom: 1px solid var(--line);
  }

  nav {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    padding: 0.5rem;
    overflow-y: auto;
    border-right: 1px solid var(--line);
    background: var(--color-base-200);
  }

  .folder {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.375rem 0.625rem;
    border-radius: 0.5rem;
    text-align: left;
    transition: background-color 120ms ease;
  }

  .folder:hover {
    background: var(--color-base-300);
  }

  .folder.is-chosen {
    background: var(--color-base-300);
    color: var(--color-primary);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
    align-content: start;
    gap: 1.25rem 1rem;
    padding: 1rem;
    overflow-y: auto;
  }

  .book {
    display: flex;
    width: 100%;
    flex-direction: column;
    gap: 0.25rem;
    text-align: left;
  }

  .book :global(.cover) {
    margin-bottom: 0.25rem;
  }

  .book:hover :global(.cover) {
    translate: 0 -0.125rem;
    border-color: var(--color-primary);
  }

  .name {
    display: -webkit-box;
    overflow: hidden;
    line-height: 1.3;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
</style>
