<script lang="ts">
  /**
   * A small panel over one slot of the pen bar, to change that ink or width. It closes on Escape,
   * on a click outside it and the bar, and with its Done button; Remove takes the slot away.
   */
  import type { Snippet } from 'svelte';
  import { Trash2 } from '@lucide/svelte';

  let {
    label,
    left,
    canRemove,
    onRemove,
    onClose,
    children,
  }: {
    label: string;
    /** Where the slot's middle is, in pixels from the bar's left edge. */
    left: number;
    canRemove: boolean;
    onRemove: () => void;
    onClose: () => void;
    children: Snippet;
  } = $props();

  let panel: HTMLDivElement;

  $effect(() => {
    // The bar's own slots stay clickable: a click there picks or opens another slot.
    const bar = panel.parentElement;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.contains(target) && !bar?.contains(target)) onClose();
    };
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Escape closes this panel only; the pens stay out.
      event.stopPropagation();
      event.preventDefault();
      onClose();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeydown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeydown, true);
    };
  });
</script>

<div
  bind:this={panel}
  class="slot-editor"
  style:left={`${left}px`}
  role="dialog"
  aria-label={label}
>
  <h3>{label}</h3>
  {@render children()}
  <div class="actions">
    {#if canRemove}
      <button class="btn btn-ghost btn-sm" onclick={onRemove}>
        <Trash2 size={18} /> Remove
      </button>
    {/if}
    <button class="btn btn-sm ml-auto" onclick={onClose}>Done</button>
  </div>
</div>

<style>
  .slot-editor {
    position: absolute;
    z-index: 20;
    bottom: calc(100% + 0.75rem);
    display: grid;
    gap: 0.75rem;
    padding: 1rem;
    border-radius: 1rem;
    background: var(--color-base-100);
    box-shadow: var(--float-shadow);
    translate: -50% 0;
    animation: editor-in 160ms ease-out;
  }

  /* A notch pointing down at the slot. */
  .slot-editor::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: -0.375rem;
    width: 0.75rem;
    height: 0.75rem;
    background: var(--color-base-100);
    rotate: 45deg;
    translate: -50% 0;
  }

  h3 {
    margin: 0;
    font-weight: 600;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  @keyframes editor-in {
    from {
      opacity: 0;
      transform: translateY(0.375rem);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .slot-editor {
      animation: none;
    }
  }
</style>
