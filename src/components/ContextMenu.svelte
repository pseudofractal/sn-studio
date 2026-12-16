<script lang="ts">
  import { tick } from 'svelte';
  import { contextMenu, type MenuItem } from '../lib/contextMenu.svelte';

  /** The menu keeps this far from the window's edges. */
  const EDGE_MARGIN_PX = 8;

  let element = $state<HTMLDivElement>();
  let position = $state({ left: 0, top: 0 });

  const open = $derived(contextMenu.open);

  // Place the menu at the pointer, moved inside the window if it would stick out.
  $effect(() => {
    if (!open) return;
    position = { left: open.x, top: open.y };
    void tick().then(() => {
      if (!element) return;
      const box = element.getBoundingClientRect();
      const maxLeft = window.innerWidth - box.width - EDGE_MARGIN_PX;
      const maxTop = window.innerHeight - box.height - EDGE_MARGIN_PX;
      position = {
        left: Math.max(EDGE_MARGIN_PX, Math.min(open.x, maxLeft)),
        top: Math.max(EDGE_MARGIN_PX, Math.min(open.y, maxTop)),
      };
      items()[0]?.focus();
    });
  });

  function items(): HTMLButtonElement[] {
    return element ? [...element.querySelectorAll<HTMLButtonElement>('[role=menuitem]')] : [];
  }

  function choose(item: MenuItem) {
    if (item.disabled) return;
    contextMenu.close();
    item.action();
  }

  function onKeydown(event: KeyboardEvent) {
    const all = items().filter((button) => !button.disabled);
    const index = all.indexOf(document.activeElement as HTMLButtonElement);
    const focusAt = (next: number) => all[(next + all.length) % all.length]?.focus();
    const keys: Record<string, () => void> = {
      ArrowDown: () => focusAt(index + 1),
      ArrowUp: () => focusAt(index < 0 ? -1 : index - 1),
      Home: () => focusAt(0),
      End: () => focusAt(-1),
      Escape: () => contextMenu.close(),
      Tab: () => contextMenu.close(),
    };
    const handle = keys[event.key];
    if (!handle) return;
    event.preventDefault();
    event.stopPropagation();
    handle();
  }

  function closeIfOutside(event: Event) {
    if (open && element && !element.contains(event.target as Node)) contextMenu.close();
  }
</script>

<svelte:window
  onpointerdown={closeIfOutside}
  onresize={() => open && contextMenu.close()}
  onblur={() => open && contextMenu.close()}
  onwheel={closeIfOutside}
/>

{#if open}
  <div
    bind:this={element}
    class="menu-panel fixed z-50 min-w-48 max-w-80 rounded-lg border border-[var(--join-outline)] bg-base-100 p-1 shadow-lg"
    style:left={`${position.left}px`}
    style:top={`${position.top}px`}
    role="menu"
    tabindex="-1"
    onkeydown={onKeydown}
    oncontextmenu={(event) => event.preventDefault()}
  >
    {#each open.entries as entry, index (index)}
      {#if entry === 'separator'}
        <div class="my-1 border-t border-[var(--line)]" role="separator"></div>
      {:else}
        <button
          class={[
            'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left outline-none transition-colors',
            'hover:bg-base-300 focus-visible:bg-base-300 focus:bg-base-300',
            'disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent',
            entry.danger && 'text-error',
          ]}
          role="menuitem"
          disabled={entry.disabled}
          onclick={() => choose(entry)}
        >
          <span class="flex w-4 shrink-0 justify-center">
            {#if entry.icon}<entry.icon size={15} />{/if}
          </span>
          <span class="min-w-0 flex-1 truncate">{entry.label}</span>
          {#if entry.shortcut}
            <kbd class="muted shrink-0 font-sans">{entry.shortcut}</kbd>
          {/if}
        </button>
      {/if}
    {/each}
  </div>
{/if}
