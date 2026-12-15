<script lang="ts">
  import type { Snippet } from 'svelte';
  import { FolderOpen } from '@lucide/svelte';
  import SettingsSection from './SettingsSection.svelte';

  /**
   * A folder in the settings: what it is for, its path, and buttons to change it, go back to its
   * default and show it. A button appears only when its callback is given.
   */
  const {
    title,
    id,
    path,
    onChange,
    onReset,
    onShow,
    children,
    notice,
  }: {
    title: string;
    /** The anchor the settings search scrolls to. */
    id?: string;
    /** Null when no folder is chosen. */
    path: string | null;
    onChange?: () => void;
    /** Given only while the folder is not its default. */
    onReset?: () => void;
    onShow?: () => void;
    /** What the folder is for. */
    children: Snippet;
    /** A warning about the folder chosen, shown below the buttons. */
    notice?: Snippet;
  } = $props();
</script>

<SettingsSection {title} {id}>
  <p class="muted">{@render children()}</p>
  <p class="folder" title={path ?? undefined}>{path ?? 'None chosen'}</p>
  <div class="flex flex-wrap gap-2">
    {#if onChange}
      <button class="btn btn-sm" onclick={onChange}>{path ? 'Change…' : 'Choose…'}</button>
    {/if}
    {#if onReset}
      <button class="btn btn-sm btn-ghost" onclick={onReset}>Use the default</button>
    {/if}
    {#if onShow && path}
      <button class="btn btn-sm btn-ghost" onclick={onShow}>
        <FolderOpen size={16} /> Show
      </button>
    {/if}
  </div>
  {@render notice?.()}
</SettingsSection>

<style>
  .folder {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono, ui-monospace, monospace);
  }
</style>
