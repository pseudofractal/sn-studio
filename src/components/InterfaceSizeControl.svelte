<script lang="ts">
  /**
   * Three buttons to shrink, reset or grow the interface. Used in the tab strip and in Settings.
   * The percentage is shown as "UI 100%" so it is never mistaken for the reading zoom.
   */
  import { Minus, Plus } from '@lucide/svelte';
  import { uiScale } from '../lib/uiScale.svelte';

  const { showPrefix = true }: { showPrefix?: boolean } = $props();

  const label = $derived(showPrefix ? `UI ${uiScale.percent}%` : `${uiScale.percent}%`);
</script>

<div class="size-control" role="group" aria-label="Interface size">
  <button
    class="size-button"
    aria-label="Smaller interface"
    title="Smaller interface (Ctrl+Shift+-)"
    disabled={!uiScale.canShrink}
    onclick={() => uiScale.shrink()}
  >
    <Minus size={16} />
  </button>
  <button
    class="size-value"
    aria-label={`Interface size ${uiScale.percent}%. Reset to 100%`}
    title="Reset interface size to 100% (Ctrl+Shift+0)"
    onclick={() => uiScale.reset()}
  >
    {label}
  </button>
  <button
    class="size-button"
    aria-label="Larger interface"
    title="Larger interface (Ctrl+Shift+=)"
    disabled={!uiScale.canGrow}
    onclick={() => uiScale.grow()}
  >
    <Plus size={16} />
  </button>
</div>

<style>
  .size-control {
    display: inline-flex;
    align-items: center;
    gap: 0.0625rem;
    height: 2rem;
  }

  .size-button,
  .size-value {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 2rem;
    border: 0;
    border-radius: var(--radius-field);
    background: transparent;
    color: inherit;
    font: inherit;
  }

  .size-button {
    width: 1.75rem;
    padding: 0;
  }

  .size-button:hover:not(:disabled),
  .size-value:hover {
    background: var(--hover);
  }

  .size-button:disabled {
    opacity: 0.35;
  }

  .size-value {
    min-width: 4.75rem;
    padding: 0 0.375rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .size-value:hover {
    color: var(--color-base-content);
  }

  .size-button:focus-visible,
  .size-value:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 1px;
  }
</style>
