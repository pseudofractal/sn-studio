<script lang="ts">
  import { FolderOpen, Save } from '@lucide/svelte';
  import { APP_NAME } from '../lib/brand';
  import { mainProcessMessage, settings } from '../lib/desktop/settings.svelte';
  import { journal } from '../lib/journal.svelte';
  import { notebooks } from '../lib/notebooks.svelte';
  import { savesAsNote } from '../lib/render/scene';
  import { studio } from '../lib/studio.svelte';

  const { noteKeys }: { noteKeys: string[] } = $props();

  /** The notebook being saved, and what the last save said, by noteKey. */
  let saving = $state<string | null>(null);
  let results = $state<Record<string, { path: string; problems: string[] } | { error: string }>>(
    {},
  );

  function clockTime(ms: number): string {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  async function saveCopy(noteKey: string) {
    saving = noteKey;
    try {
      results[noteKey] = await notebooks.saveCopy(noteKey);
    } catch (error) {
      results[noteKey] = { error: mainProcessMessage(error) };
    } finally {
      saving = null;
    }
  }

  $effect(() => {
    if (!settings.current) void settings.load();
  });
</script>

<ul class="space-y-3">
  {#each noteKeys as noteKey (noteKey)}
    {@const open = studio.note(noteKey)}
    {@const status = journal.status[noteKey]}
    {@const result = results[noteKey]}
    {#if open}
      <li class="space-y-1">
        <p class="break-all font-medium">{open.fileName}</p>
        <p class="muted">
          {#if !status}
            Edits are not being kept.
          {:else if status.error}
            <span class="text-error">Edits could not be kept: {status.error}</span>
          {:else if status.isWriting}
            Keeping edits…
          {:else if status.savedAt !== null}
            Edits kept at {clockTime(status.savedAt)}, as you make them.
          {:else}
            Edits are kept as you make them.
          {/if}
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            class="btn btn-sm"
            disabled={!savesAsNote(open) || saving === noteKey}
            title={savesAsNote(open)
              ? 'Write the notebook with its edits as a dated .note in the save folder'
              : `Notebooks from a StarNote newer than ${APP_NAME} knows cannot be saved as .note yet`}
            onclick={() => saveCopy(noteKey)}
          >
            <Save size={16} />
            {saving === noteKey ? 'Saving…' : 'Save .note copy'}
          </button>
          {#if settings.current}
            <button
              class="btn btn-sm btn-ghost"
              onclick={() => settings.showFolder(settings.current!.saveFolder)}
            >
              <FolderOpen size={16} /> Show folder
            </button>
          {/if}
        </div>
        {#if result && 'error' in result}
          <p class="text-error">Not saved: {result.error}</p>
        {:else if result}
          <p class="muted break-all">Saved {result.path}.</p>
          {#each result.problems as problem, index (index)}
            <p class="text-warning">{problem}</p>
          {/each}
        {/if}
      </li>
    {/if}
  {/each}
</ul>
