<script lang="ts">
  import { Bookmark, FileDown, FileUp, Trash2 } from '@lucide/svelte';
  import { studio } from '../lib/studio.svelte';
  import { saveToDisk } from '../lib/export';
  import { APP_SLUG } from '../lib/brand';
  import Popover from './Popover.svelte';

  let name = $state('');
  let importInput: HTMLInputElement;

  const names = $derived(Object.keys(studio.presets).sort((a, b) => a.localeCompare(b)));

  function save(event: SubmitEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    studio.savePreset(trimmed);
    name = '';
  }

  function exportPresets() {
    const json = JSON.stringify($state.snapshot(studio.presets), null, 2);
    void saveToDisk(new Blob([json]), `${APP_SLUG}-presets.json`, {
      extension: 'json',
      description: 'Presets',
    });
  }

  async function importPresets(file: File | undefined) {
    if (!file) return;
    try {
      studio.importPresets(await file.text());
      studio.report('info', `Imported presets from ${file.name}.`);
    } catch (error) {
      studio.report('error', `Could not import ${file.name}: ${(error as Error).message}`);
    }
  }
</script>

<div class="presets-anchor">
  <Popover label="Presets" triggerClass="btn btn-sm" panelClass="presets-panel">
    {#snippet trigger()}
      <Bookmark size={16} /> Presets
    {/snippet}
    {#snippet children(close)}
      <p class="muted mb-2">
        A preset keeps colour changes, print mode, filters and page settings, to reuse on other
        notes.
      </p>
      {#if names.length}
        <ul class="mb-3 space-y-1">
          {#each names as preset (preset)}
            <li class="flex items-center gap-1">
              <button
                class="btn btn-ghost btn-sm flex-1 justify-start truncate"
                onclick={() => {
                  studio.applyPreset(preset);
                  close();
                }}
              >
                {preset}
              </button>
              <button
                class="btn btn-ghost btn-sm btn-square"
                aria-label={`Delete preset ${preset}`}
                onclick={() => studio.deletePreset(preset)}
              >
                <Trash2 size={16} />
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="muted mb-3">No presets yet.</p>
      {/if}
      <form class="join mb-2 w-full" onsubmit={save}>
        <input
          class="input input-sm join-item flex-1"
          placeholder="Name for current settings"
          bind:value={name}
        />
        <button class="btn btn-sm btn-primary join-item" disabled={!name.trim()}>Save</button>
      </form>
      <div class="flex gap-1">
        <button class="btn btn-ghost btn-sm" onclick={exportPresets} disabled={!names.length}>
          <FileDown size={16} /> Export
        </button>
        <button class="btn btn-ghost btn-sm" onclick={() => importInput.click()}>
          <FileUp size={16} /> Import
        </button>
        <input
          bind:this={importInput}
          type="file"
          accept=".json,application/json"
          class="hidden"
          onchange={(event) => {
            void importPresets(event.currentTarget.files?.[0]);
            event.currentTarget.value = '';
          }}
        />
      </div>
    {/snippet}
  </Popover>
</div>

<style>
  .presets-anchor :global(.presets-panel) {
    width: 20rem;
    max-width: calc(100vw - 1.5rem);
    padding: 0.75rem;
  }
</style>
