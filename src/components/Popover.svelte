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
  let panel = $state<HTMLDivElement>();

  function close() {
    isOpen = false;
  }

  /** Shift the panel sideways if it would extend past the window's left or right edge. */
  function keepOnScreen(): void {
    if (!panel) return;
    const MARGIN = 8;
    const viewportWidth = document.documentElement.clientWidth;
    const rootBox = root.getBoundingClientRect();
    const left = rootBox.left + panel.offsetLeft;
    const right = left + panel.offsetWidth;
    let shift = 0;
    if (right > viewportWidth - MARGIN) shift = viewportWidth - MARGIN - right;
    if (left + shift < MARGIN) shift += MARGIN - (left + shift);
    panel.style.translate = shift ? `${shift}px 0` : '';
  }

  $effect(() => {
    if (!isOpen) return;
    keepOnScreen();
    window.addEventListener('resize', keepOnScreen);
    return () => window.removeEventListener('resize', keepOnScreen);
  });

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
    <div
      bind:this={panel}
      class={['popover popover-surface', `is-${align}`, `is-${side}`, panelClass]}
      {role}
      aria-label={label}
    >
      {@render children(close)}
    </div>
  {/if}
</div>

<style>
  .popover {
    position: absolute;
    z-index: 30;
    min-width: 15rem;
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
