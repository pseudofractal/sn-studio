<script lang="ts">
  import { FolderOpen, X } from '@lucide/svelte';
  import { settings } from '../lib/desktop/settings.svelte';
  import { syncLibrary } from '../lib/desktop/syncLibrary.svelte';
  import { notebooks } from '../lib/notebooks.svelte';
  import { APP_NAME, DISCLAIMER } from '../lib/brand';

  const { onClose }: { onClose: () => void } = $props();

  let dialog: HTMLDialogElement;

  $effect(() => {
    dialog.showModal();
    void settings.load();
  });

  const current = $derived(settings.current);
</script>

<dialog bind:this={dialog} class="modal" onclose={onClose}>
  <div class="modal-box flex max-h-[90vh] max-w-2xl flex-col gap-6">
    <div class="flex items-center justify-between">
      <h2 class="text-lg font-semibold">Settings</h2>
      <button
        class="btn btn-ghost btn-sm btn-square"
        aria-label="Close"
        onclick={() => dialog.close()}
      >
        <X size={18} />
      </button>
    </div>

    {#if current}
      <section class="flex flex-col gap-2" aria-labelledby="settings-sync">
        <h3 id="settings-sync" class="font-semibold">StarNote sync folder</h3>
        <p class="muted">
          The StarNote folder from your Google Drive, kept on this computer by Drive for desktop,
          rclone or a similar tool. {APP_NAME} only reads it.
        </p>
        <p class="folder" title={current.syncFolder ?? undefined}>
          {current.syncFolder ?? 'None chosen'}
        </p>
        <div class="flex flex-wrap gap-2">
          <button class="btn btn-sm" onclick={() => syncLibrary.choose()}>
            {current.syncFolder ? 'Change…' : 'Choose…'}
          </button>
          {#if current.syncFolder}
            <button
              class="btn btn-sm btn-ghost"
              onclick={() => settings.showFolder(current.syncFolder!)}
            >
              <FolderOpen size={16} /> Show
            </button>
          {/if}
        </div>
      </section>

      <section class="flex flex-col gap-2" aria-labelledby="settings-save">
        <h3 id="settings-save" class="font-semibold">Where your edits are kept</h3>
        <p class="muted">
          Every stroke written or erased here is kept in this folder a moment later, as small dated
          entries in <code>journal/</code>, and comes back when the notebook is opened again. Saving
          a notebook as .note writes a whole copy here too, named like StarNote's backups:
          <code>&lt;title&gt;_2026-12-11_09_05_03.note</code>.
        </p>
        <p class="folder" title={current.saveFolder}>{current.saveFolder}</p>
        <div class="flex flex-wrap gap-2">
          <button class="btn btn-sm" onclick={() => settings.chooseSaveFolder()}>Change…</button>
          {#if !current.isSaveFolderDefault}
            <button class="btn btn-sm btn-ghost" onclick={() => settings.resetSaveFolder()}>
              Use the default
            </button>
          {/if}
          <button
            class="btn btn-sm btn-ghost"
            onclick={() => settings.showFolder(current.saveFolder)}
          >
            <FolderOpen size={16} /> Show
          </button>
        </div>
        {#if current.isSaveFolderInsideStarNote}
          <div role="note" class="alert alert-warning alert-soft flex-col items-start gap-1">
            <p>This folder is inside your StarNote folder, so your sync tool sees it.</p>
            <ul class="list-disc pl-5">
              <li>
                Drive for desktop uploads it to your Google Drive, beside StarNote's own files.
              </li>
              <li>
                <code>rclone sync</code> from Drive deletes it on the next sync. Use
                <code>rclone copy</code> or <code>rclone bisync</code>, or choose a folder outside
                StarNote.
              </li>
            </ul>
          </div>
        {/if}
      </section>

      <section class="flex flex-col gap-2" aria-labelledby="settings-recent">
        <h3 id="settings-recent" class="font-semibold">Recent notebooks</h3>
        <label class="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            class="checkbox checkbox-primary checkbox-sm"
            checked={current.remembersRecent}
            onchange={async (event) => {
              await settings.setRemembersRecent(event.currentTarget.checked);
              await notebooks.load();
            }}
          />
          <span>List notebooks opened here on the start page</span>
        </label>
        <div>
          <button
            class="btn btn-sm btn-ghost"
            disabled={!notebooks.recent.length}
            onclick={() => notebooks.forgetAll()}
          >
            Forget all {notebooks.recent.length || ''}
          </button>
        </div>
      </section>
    {/if}
    <p class="muted">{DISCLAIMER}</p>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button>close</button>
  </form>
</dialog>

<style>
  .folder {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono, ui-monospace, monospace);
  }
</style>
