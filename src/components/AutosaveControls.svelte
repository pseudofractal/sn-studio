<script lang="ts">
  import { autosave, AUTOSAVE_INTERVALS_MINUTES } from '../lib/autosave.svelte';
  import { studio } from '../lib/studio.svelte';

  const { noteKeys }: { noteKeys: string[] } = $props();

  /** The notebook whose save dialog is open. */
  let starting = $state<string | null>(null);
  let startError = $state('');

  function clockTime(ms: number): string {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  /** Where the autosaved copy goes, as the status line names it: "to x.note" or "in this browser". */
  function placeOf(file: FileSystemFileHandle | null): string {
    return file ? `to ${file.name}` : 'in this browser';
  }

  async function toggle(noteKey: string, checkbox: HTMLInputElement) {
    startError = '';
    if (!checkbox.checked) {
      autosave.disable(noteKey);
      return;
    }
    starting = noteKey;
    try {
      await autosave.enable(noteKey);
    } catch (error) {
      startError = `Could not open the save dialog: ${(error as Error).message}`;
    } finally {
      starting = null;
      // Closing the dialog leaves autosave off; the switch shows that again.
      checkbox.checked = noteKey in autosave.notes;
    }
  }
</script>

{#if !autosave.isAvailable}
  <p class="muted">
    Autosave needs either a Chromium browser, which lets a page write to the same file again, or
    storage for pages (IndexedDB), which this browser does not offer here. Save the notebook with
    Download.
  </p>
{:else}
  <ul class="space-y-3">
    {#each noteKeys as noteKey (noteKey)}
      {@const open = studio.note(noteKey)}
      {@const entry = autosave.notes[noteKey]}
      {#if open}
        <li>
          <label class="flex cursor-pointer items-start gap-2">
            <input
              type="checkbox"
              class="toggle toggle-primary toggle-sm mt-0.5 shrink-0"
              checked={Boolean(entry)}
              disabled={!open.note.format.canSave || starting === noteKey}
              onchange={(event) => toggle(noteKey, event.currentTarget)}
            />
            <span class="min-w-0">
              Autosave <span class="break-all font-medium">{open.fileName}</span>
              <span class="muted block">
                {#if !open.note.format.canSave}
                  Off: notebooks from a newer StarNote cannot be saved as .note yet.
                {:else if !entry && autosave.writesFiles}
                  Off. Turning it on asks once where to save, then saves there while you work.
                {:else if !entry}
                  Off. Turning it on keeps a copy with your edits in this browser while you work;
                  the start page offers it again. This browser cannot write to a file again by
                  itself, so download the notebook to have a file.
                {:else if entry.isSaving}
                  Saving {placeOf(entry.file)}…
                {:else if entry.error}
                  <span class="text-error">Not saved {placeOf(entry.file)}: {entry.error}</span>
                {:else if entry.savedAt !== null}
                  Saved {placeOf(entry.file)} at {clockTime(entry.savedAt)}.
                  {autosave.isBehind(noteKey)
                    ? `Newer changes follow within ${entry.intervalMinutes} min.`
                    : 'Up to date.'}
                {/if}
              </span>
            </span>
          </label>
          {#if entry}
            <div class="mt-2 flex items-center gap-2 pl-11">
              <select
                class="select select-sm w-auto"
                aria-label={`How often to autosave ${open.fileName}`}
                value={String(entry.intervalMinutes)}
                onchange={(event) =>
                  autosave.setInterval(noteKey, Number(event.currentTarget.value))}
              >
                {#each AUTOSAVE_INTERVALS_MINUTES as minutes (minutes)}
                  <option value={String(minutes)}>Every {minutes} min</option>
                {/each}
              </select>
              <button
                class="btn btn-sm"
                disabled={entry.isSaving}
                onclick={() => autosave.save(noteKey)}
              >
                Save now
              </button>
            </div>
            {#if entry.problems.length}
              <details class="mt-1 pl-11">
                <summary class="cursor-pointer text-warning">
                  {entry.problems.length} thing{entry.problems.length === 1 ? '' : 's'} not saved
                </summary>
                <ul class="mt-1 list-disc pl-5">
                  {#each entry.problems as problem, index (index)}
                    <li>{problem}</li>
                  {/each}
                </ul>
              </details>
            {/if}
          {/if}
        </li>
      {/if}
    {/each}
  </ul>
  {#if startError}<p class="mt-1 text-error">{startError}</p>{/if}
{/if}
