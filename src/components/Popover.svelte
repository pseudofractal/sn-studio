<script lang="ts">
  /**
   * A button that opens a floating panel under it: a menu, or a small dialog such as the status
   * details. The panel closes on Escape, on a click outside it, and when `close` is called from
   * inside (for a menu item that acts).
   */
  import type { Snippet } from 'svelte';

  let {
    label,
    triggerClass = 'tool',
    align = 'end',
    side = 'below',
    role = 'menu',
    panelClass = '',
    trigger,
    children,
  }: {
    /** Names the button for assistive technology and in its tooltip. */
    label: string;
    triggerClass?: string;
    /** Which edge of the button the panel lines up with. */
    align?: 'start' | 'end';
    /** Whether the panel opens under the button or over it (for buttons near the bottom). */
    side?: 'below' | 'above';
    role?: 'menu' | 'dialog';
    panelClass?: string;
    trigger: Snippet;
    children: Snippet<[close: () => void]>;
  } = $props();

  let isOpen = $state(false);
  let root: HTMLDivElement;

  function close() {
    isOpen = false;
  }

  $effect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.contains(event.target as Node)) close();
    };
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeydown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeydown, true);
    };
  });
</script>

<div class="relative" bind:this={root}>
  <button
    class={triggerClass}
    aria-label={label}
    title={label}
    aria-haspopup={role}
    aria-expanded={isOpen}
    onclick={() => (isOpen = !isOpen)}
  >
    {@render trigger()}
  </button>
  {#if isOpen}
    <div class={['popover', `is-${align}`, `is-${side}`, panelClass]} {role} aria-label={label}>
      {@render children(close)}
    </div>
  {/if}
</div>

<style>
  .popover {
    position: absolute;
    z-index: 30;
    min-width: 15rem;
    padding: 0.375rem;
    border-radius: calc(var(--radius-field) + 0.25rem);
    background: var(--color-base-100);
    box-shadow: var(--float-shadow);
    animation: popover-in 140ms ease-out;
  }

  .popover.is-below {
    top: calc(100% + 0.375rem);
  }

  .popover.is-above {
    bottom: calc(100% + 0.625rem);
  }

  .popover.is-end {
    right: 0;
    transform-origin: top right;
  }

  .popover.is-start {
    left: 0;
    transform-origin: top left;
  }

  @keyframes popover-in {
    from {
      opacity: 0;
      transform: translateY(-0.25rem) scale(0.98);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .popover {
      animation: none;
    }
  }
</style>
