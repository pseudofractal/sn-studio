<script lang="ts">
  /**
   * One place that says whether the notebook on screen can be trusted: where it stands with
   * StarNote (the sync ring, which syncs when clicked), whether the edits made here are kept, and
   * whether any of them clash with changes made in StarNote. The details open under it.
   */
  import { Check, CircleQuestionMark, FileClock, RotateCcw, TriangleAlert } from '@lucide/svelte';
  import { notebookSync, syncLabel } from '../lib/desktop/notebookSync.svelte';
  import { help } from '../lib/help.svelte';
  import { studio } from '../lib/studio.svelte';
  import EditsStatus from './EditsStatus.svelte';
  import Popover from './Popover.svelte';
  import SyncRing from './SyncRing.svelte';

  const open = $derived(studio.shownNotes[0]);
  const notebookId = $derived(open?.origin.kind === 'sync' ? open.origin.notebookId : null);
  const canSync = $derived(notebookId !== null && notebookSync.availability?.isAvailable === true);
  const record = $derived(notebookId ? notebookSync.record(notebookId) : undefined);
  const conflictCount = $derived(open ? studio.conflictsFor(open.key).length : 0);
  const erasedCount = $derived(open ? studio.removedFor(open.key).size : 0);

  const SYNC_WORDS = {
    checking: 'Checking',
    copying: 'Copying',
    synced: 'Synced',
    failed: 'Sync failed',
  } as const;

  const summary = $derived.by(() => {
    if (!open) return '';
    if (open.origin.kind === 'file') return 'Local file';
    const kind = record?.state.kind;
    return kind ? SYNC_WORDS[kind] : 'StarNote folder';
  });

  const conflictsText = $derived(conflictCount === 1 ? '1 conflict' : `${conflictCount} conflicts`);
  const statusLabel = $derived(
    conflictCount
      ? `${summary}, ${conflictsText}. Show sync and edit details.`
      : `${summary}. Show sync and edit details.`,
  );
</script>

{#if open}
  <div class="status-spot">
    {#if canSync && notebookId}
      <SyncRing {notebookId} />
    {/if}
    <Popover
      label={statusLabel}
      triggerClass="tool status-button"
      role="dialog"
      panelClass="status-panel"
    >
      {#snippet trigger()}
        <span class="status-text">{summary}</span>
        {#if conflictCount}
          <span class="conflict-count" aria-hidden="true">{conflictCount}</span>
        {/if}
      {/snippet}
      {#snippet children(close)}
        {#if notebookId}
          <section class="status-row">
            <span class="row-icon">
              {#if record?.state.kind === 'failed'}
                <TriangleAlert size={20} class="text-error" />
              {:else}
                <Check size={20} />
              {/if}
            </span>
            <div>
              <h3>StarNote sync</h3>
              <p>
                {#if canSync}
                  <span class="whitespace-pre-line">{syncLabel(record, new Date(), null)}</span>
                {:else}
                  Read from your StarNote folder. Changes made in StarNote show up here once Google
                  Drive has copied them.
                {/if}
              </p>
              <button
                class="help-link"
                onclick={() => {
                  close();
                  help.open('sync');
                }}
              >
                <CircleQuestionMark size={16} /> How sync works
              </button>
            </div>
          </section>
        {/if}
        <section class="status-row">
          <span class="row-icon"><FileClock size={20} /></span>
          <div>
            <h3>Edits</h3>
            <EditsStatus noteKeys={[open.key]} />
            {#if erasedCount}
              <button
                class="btn btn-sm mt-2"
                onclick={() => {
                  studio.restoreAll();
                  close();
                }}
              >
                <RotateCcw size={16} /> Bring back {erasedCount} erased
              </button>
            {/if}
            <button
              class="help-link"
              onclick={() => {
                close();
                help.open('edits');
              }}
            >
              <CircleQuestionMark size={16} /> How edits are kept
            </button>
          </div>
        </section>
        <section class="status-row">
          <span class="row-icon">
            {#if conflictCount}
              <TriangleAlert size={20} class="text-warning" />
            {:else}
              <Check size={20} />
            {/if}
          </span>
          <div>
            <h3>Conflicts</h3>
            {#if conflictCount}
              <p>
                {conflictsText} with changes made in StarNote since. Each needs you to keep your edit
                or StarNote's.
              </p>
              <div class="flex flex-wrap gap-2">
                <button
                  class="btn btn-sm btn-primary mt-2"
                  onclick={() => {
                    studio.sidePanelSection = 'edits';
                    close();
                  }}
                >
                  Show conflicts
                </button>
                <button
                  class="help-link mt-2"
                  onclick={() => {
                    close();
                    help.open('edits');
                  }}
                >
                  <CircleQuestionMark size={16} /> What conflicts mean
                </button>
              </div>
            {:else}
              <p>None.</p>
            {/if}
          </div>
        </section>
      {/snippet}
    </Popover>
  </div>
{/if}

<style>
  .status-spot {
    display: flex;
    align-items: center;
    gap: 0.125rem;
  }

  :global(.status-button) {
    padding: 0 0.625rem;
  }

  .conflict-count {
    display: inline-grid;
    place-items: center;
    min-width: 1.5rem;
    height: 1.5rem;
    padding: 0 0.375rem;
    border-radius: 999px;
    background: color-mix(in oklab, var(--color-warning) 28%, transparent);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  :global(.status-panel) {
    width: 24rem;
    padding: 0.5rem;
  }

  .status-row {
    display: grid;
    grid-template-columns: 1.75rem 1fr;
    gap: 0.625rem;
    padding: 0.625rem 0.5rem;
  }

  .status-row + .status-row {
    border-top: 1px solid var(--line);
  }

  .row-icon {
    padding-top: 0.125rem;
  }

  h3 {
    margin: 0 0 0.125rem;
    font-weight: 600;
  }

  p {
    margin: 0;
    color: var(--muted);
    line-height: 1.45;
  }

  .help-link {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    margin-top: 0.5rem;
    padding: 0.25rem 0;
    border: 0;
    border-radius: 0.25rem;
    background: transparent;
    color: var(--color-primary);
    font: inherit;
    line-height: 1.35;
    text-align: left;
    transition: color 120ms ease;
  }

  .help-link:hover {
    text-decoration: underline;
  }

  .help-link:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }
</style>
