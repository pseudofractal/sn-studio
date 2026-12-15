<script lang="ts">
  /** Daily sync behaviour; the Linux setup guide and rclone handle the copying itself. */
  import { notebookSync } from '../lib/desktop/notebookSync.svelte';
  import SettingsSection from './SettingsSection.svelte';
</script>

<SettingsSection title="Opening a synced notebook" id="sync-on-open">
  <label class="flex cursor-pointer items-start gap-2">
    <input
      type="checkbox"
      class="toggle toggle-primary toggle-sm mt-0.5"
      checked={notebookSync.syncOnOpen}
      onchange={(event) => notebookSync.setSyncOnOpen(event.currentTarget.checked)}
    />
    <span>
      Check for new files when a synced notebook opens
      <span class="muted block">
        On Linux with the guide’s rclone copy, check Google Drive as soon as a notebook opens.
      </span>
    </span>
  </label>
  <p class="muted">
    Turn this off to check only when you click a notebook’s sync ring. The automatic copy timer
    still runs about every two minutes. On Windows and macOS, Google Drive for desktop does the
    copying, so this switch has no effect there.
  </p>
</SettingsSection>
