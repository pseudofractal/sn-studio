<script lang="ts">
  import type { AppSettings } from '../lib/desktop/api';
  import { settings } from '../lib/desktop/settings.svelte';
  import { syncLibrary } from '../lib/desktop/syncLibrary.svelte';
  import { APP_NAME } from '../lib/brand';
  import FolderSetting from './FolderSetting.svelte';

  /** The folders the app reads from and writes to. */
  const { current }: { current: AppSettings } = $props();
</script>

<FolderSetting
  title="StarNote sync folder"
  id="sync-folder"
  path={current.syncFolder}
  onChange={() => syncLibrary.choose()}
  onShow={() => settings.showFolder(current.syncFolder!)}
>
  The StarNote folder from your Google Drive, kept on this computer by Drive for desktop, rclone or
  a similar tool. {APP_NAME} only reads it.
</FolderSetting>

<FolderSetting
  title="StarNote folder"
  id="star-note-folder"
  path={current.starNoteFolder}
  onShow={() => settings.showFolder(current.starNoteFolder!)}
>
  The folder holding <code>sync/</code>, found inside the sync folder. StarNote keeps its
  <code>.note</code> backups here, and exporting backups as PDFs starts from this folder.
</FolderSetting>

<FolderSetting
  title="Where your edits are kept"
  id="save-folder"
  path={current.saveFolder}
  onChange={() => settings.chooseFolder('save')}
  onReset={current.isSaveFolderDefault ? undefined : () => settings.resetFolder('save')}
  onShow={() => settings.showFolder(current.saveFolder)}
>
  Every stroke written or erased here is kept in this folder a moment later, as small dated entries
  in <code>journal/</code>, and comes back when the notebook is opened again. Saving a notebook as
  .note writes a whole copy here too, named like StarNote's backups:
  <code>&lt;title&gt;_2026-12-11_09_05_03.note</code>.
  {#snippet notice()}
    {#if current.isSaveFolderInsideStarNote}
      <div role="note" class="alert alert-warning alert-soft flex-col items-start gap-1">
        <p>This folder is inside your StarNote folder, so your sync tool sees it.</p>
        <ul class="list-disc pl-5">
          <li>Drive for desktop uploads it to your Google Drive, beside StarNote's own files.</li>
          <li>
            <code>rclone sync</code> from Drive deletes it on the next sync. Use
            <code>rclone copy</code> or <code>rclone bisync</code>, or choose a folder outside
            StarNote.
          </li>
        </ul>
      </div>
    {/if}
  {/snippet}
</FolderSetting>

<FolderSetting
  title="Exports and PDFs"
  id="export-folder"
  path={current.exportFolder}
  onChange={() => settings.chooseFolder('export')}
  onReset={current.isExportFolderDefault ? undefined : () => settings.resetFolder('export')}
  onShow={() => settings.showFolder(current.exportFolder)}
>
  Where the save dialog opens for exports, prints, replays, presets and themes, and where exporting
  backups as PDFs looks first.
</FolderSetting>
