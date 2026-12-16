<script lang="ts">
  /**
   * The window's top strip: Home, a tab for each open notebook, a button to open another, and the
   * app-wide buttons. Notebooks stay open behind Home and behind each other's tabs.
   */
  import {
    CircleQuestionMark,
    FolderOutput,
    Info,
    Moon,
    Plus,
    Settings,
    Sun,
    X,
  } from '@lucide/svelte';
  import { appearance } from '../lib/appearance.svelte';
  import { APP_NAME } from '../lib/brand';
  import { menu, type MenuEntry } from '../lib/contextMenu.svelte';
  import { notebookSync } from '../lib/desktop/notebookSync.svelte';
  import { IS_WEB, siteUrl } from '../lib/platform';
  import { notebookName, notebooks } from '../lib/notebooks.svelte';
  import type { OpenNote } from '../lib/render/scene';
  import { studio } from '../lib/studio.svelte';
  import InterfaceSizeControl from './InterfaceSizeControl.svelte';
  import Logo from './Logo.svelte';

  let {
    onExportFolder,
    onHelp,
    onAbout,
    onSettings,
  }: {
    onExportFolder: () => void;
    onHelp: () => void;
    onAbout: () => void;
    onSettings: () => void;
  } = $props();

  const isHomeActive = $derived(studio.isHomeShown || studio.notes.length === 0);

  type TabState = 'synced' | 'syncing' | 'failed' | 'conflict' | 'unchecked' | 'local';

  /** What the dot on a notebook's tab says about it. */
  function tabState(open: OpenNote): TabState {
    if (IS_WEB) return 'local';
    if (studio.conflictsFor(open.key).length) return 'conflict';
    if (open.origin.kind === 'file') return 'local';
    const kind = notebookSync.record(open.origin.notebookId)?.state.kind;
    if (kind === 'checking' || kind === 'copying') return 'syncing';
    if (kind === 'synced' || kind === 'failed') return kind;
    return 'unchecked';
  }

  const STATE_LABELS: Record<TabState, string> = {
    synced: 'Synced with StarNote',
    syncing: 'Syncing with StarNote',
    failed: 'Sync with StarNote failed',
    conflict: 'Has edits that clash with StarNote',
    unchecked: 'From the StarNote folder',
    local: 'A .note file',
  };

  function closeOthers(noteKey: string) {
    for (const open of studio.notes) if (open.key !== noteKey) void notebooks.close(open.key);
  }

  function tabMenu(open: OpenNote): MenuEntry[] {
    return [
      { label: 'Close', icon: X, shortcut: 'Ctrl+W', action: () => void notebooks.close(open.key) },
      {
        label: 'Close other notebooks',
        disabled: studio.notes.length < 2,
        action: () => closeOthers(open.key),
      },
    ];
  }

  function onTabPointerDown(event: PointerEvent, open: OpenNote) {
    // The middle button closes a tab, as in a browser.
    if (event.button !== 1) return;
    event.preventDefault();
    void notebooks.close(open.key);
  }
</script>

<nav class="strip" aria-label="Open notebooks">
  {#if IS_WEB}
    <a
      class="web-home-link"
      href={siteUrl('/')}
      aria-label="Back to the SN Studio website"
      title="SN Studio website"
    >
      <Logo theme={appearance.theme} class="web-home-logo" />
      <span>SN Studio</span>
    </a>
  {/if}
  <div class="tabs-row" role="tablist" aria-label="Open notebooks">
    {#if !IS_WEB}
      <button
        class={['notebook-tab home-tab', isHomeActive && 'is-active']}
        role="tab"
        aria-selected={isHomeActive}
        aria-label="Home"
        title="Home (Alt+Home)"
        onclick={() => studio.showHome()}
      >
        <Logo theme={appearance.theme} class="h-7 w-7" />
      </button>
    {/if}
    {#each studio.notes as open (open.key)}
      {@const isActive = !isHomeActive && studio.activeNoteKey === open.key}
      {@const state = tabState(open)}
      {@const name = notebookName(open)}
      <div
        class={['notebook-tab', isActive && 'is-active']}
        {@attach menu(() => tabMenu(open))}
        onpointerdown={(event) => onTabPointerDown(event, open)}
        role="presentation"
      >
        <button
          class="tab-main"
          role="tab"
          aria-selected={isActive}
          title={`${name}\n${STATE_LABELS[state]}`}
          onclick={() => studio.showNote(open.key)}
        >
          <span class={['state-dot', `is-${state}`]} aria-hidden="true"></span>
          <span class="tab-title">{name}</span>
          <span class="sr-only">, {STATE_LABELS[state]}</span>
        </button>
        <button
          class="tab-close"
          aria-label={`Close ${name}`}
          title="Close (Ctrl+W)"
          onclick={() => void notebooks.close(open.key)}
        >
          <X size={15} />
        </button>
      </div>
    {/each}
    <button
      class="tool start-button"
      role="tab"
      aria-selected={isHomeActive}
      aria-label="Start page"
      title="Start page (Alt+Home)"
      onclick={() => studio.showHome()}
    >
      <Plus size={18} />
    </button>
  </div>
  <div class="flex-1"></div>
  <div class="strip-end">
    {#if !IS_WEB}
      <button
        class="tool"
        onclick={onExportFolder}
        aria-label="Export a StarNote folder as PDFs"
        title="Export a StarNote folder as PDFs"
      >
        <FolderOutput size={18} />
      </button>
    {/if}
    <button class="tool" onclick={onHelp} aria-label="Help" title="Help (?)">
      <CircleQuestionMark size={18} />
    </button>
    <button
      class="tool"
      onclick={onAbout}
      aria-label={`About ${APP_NAME}`}
      title={`About ${APP_NAME}`}
    >
      <Info size={18} />
    </button>
    <button class="tool" onclick={onSettings} aria-label="Settings" title="Settings">
      <Settings size={18} />
    </button>
    <InterfaceSizeControl />
    <button
      class="tool"
      onclick={() => appearance.toggle()}
      aria-label={appearance.theme === 'mocha' ? 'Use light theme' : 'Use dark theme'}
      title={appearance.theme === 'mocha' ? 'Use light theme' : 'Use dark theme'}
    >
      {#if appearance.theme === 'mocha'}<Sun size={18} />{:else}<Moon size={18} />{/if}
    </button>
  </div>
</nav>

<style>
  .strip {
    display: flex;
    align-items: flex-end;
    min-width: 0;
    height: 2.625rem;
    padding: 0 0.5rem 0 0.375rem;
    background: var(--color-base-300);
  }

  .web-home-link {
    display: inline-flex;
    align-items: center;
    align-self: center;
    gap: 0.4rem;
    flex: none;
    height: 2rem;
    padding: 0 0.55rem 0 0.25rem;
    border-radius: var(--radius-field);
    color: var(--color-base-content);
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
    transition: background-color 120ms ease;
  }

  .web-home-link:hover {
    background: var(--hover);
  }

  .web-home-link:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 1px;
  }

  .web-home-link :global(.web-home-logo) {
    width: 1.75rem;
    height: 1.75rem;
  }

  @media (max-width: 720px) {
    .web-home-link span {
      display: none;
    }
  }

  .tabs-row {
    display: flex;
    align-items: flex-end;
    min-width: 0;
    flex: 0 1 auto;
    overflow: hidden;
    /* Room for the active tab's curved feet, which reach past its sides. */
    padding: 0 0.625rem;
    margin: 0 -0.625rem;
    isolation: isolate;
  }

  .notebook-tab {
    position: relative;
    display: flex;
    align-items: center;
    height: 2.25rem;
    flex: 0 1 14.5rem;
    min-width: 6rem;
    border-radius: 0.625rem 0.625rem 0 0;
    color: var(--muted);
    transition: color 120ms ease;
  }

  .notebook-tab:hover:not(.is-active) {
    color: var(--color-base-content);
  }

  .notebook-tab:hover:not(.is-active)::before {
    content: '';
    position: absolute;
    inset: 0.25rem 0.125rem;
    z-index: -1;
    border-radius: var(--radius-field);
    background: var(--hover);
  }

  /* Hairlines between resting tabs, hidden beside the active or hovered one. */
  .notebook-tab + .notebook-tab:not(.is-active)::after {
    content: '';
    position: absolute;
    left: 0;
    top: 0.75rem;
    bottom: 0.75rem;
    width: 1px;
    background: var(--line);
  }

  .notebook-tab.is-active + .notebook-tab::after,
  .notebook-tab:hover::after,
  .notebook-tab:hover + .notebook-tab::after {
    display: none;
  }

  .notebook-tab.is-active {
    z-index: 1;
    background: var(--color-base-100);
    color: var(--color-base-content);
  }

  /* Concave feet, so the active tab flows into the toolbar under it. */
  .notebook-tab.is-active::before,
  .notebook-tab.is-active::after {
    content: '';
    position: absolute;
    bottom: 0;
    width: 0.625rem;
    height: 0.625rem;
    background: radial-gradient(
      circle at var(--foot) 0,
      transparent 0.625rem,
      var(--color-base-100) 0.65rem
    );
  }

  .notebook-tab.is-active::before {
    left: -0.625rem;
    --foot: 0;
  }

  .notebook-tab.is-active::after {
    right: -0.625rem;
    top: auto;
    display: block;
    --foot: 100%;
  }

  .home-tab {
    flex: none;
    width: 3rem;
    min-width: 3rem;
    justify-content: center;
    border: 0;
    background: transparent;
  }

  .tab-main {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0 0.25rem 0 0.75rem;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  .tab-title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-weight: 500;
  }

  .tab-close {
    display: grid;
    place-items: center;
    flex: none;
    width: 1.5rem;
    height: 1.5rem;
    margin-right: 0.375rem;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: inherit;
    opacity: 0;
    transition:
      opacity 120ms ease,
      background-color 120ms ease;
  }

  .notebook-tab:hover .tab-close,
  .notebook-tab.is-active .tab-close,
  .tab-close:focus-visible {
    opacity: 1;
  }

  .tab-close:hover {
    background: var(--pressed);
  }

  .home-tab:focus-visible,
  .tab-main:focus-visible,
  .tab-close:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  .state-dot {
    position: relative;
    flex: none;
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 999px;
    background: var(--muted);
  }

  .state-dot.is-synced {
    background: var(--color-success);
  }

  .state-dot.is-syncing {
    background: var(--color-info);
  }

  .state-dot.is-syncing::after {
    content: '';
    position: absolute;
    inset: -0.25rem;
    border: 1.5px solid var(--color-info);
    border-radius: 999px;
    animation: ping 1.6s ease-out infinite;
  }

  .state-dot.is-failed {
    background: var(--color-error);
  }

  .state-dot.is-conflict {
    background: var(--color-warning);
  }

  .state-dot.is-local {
    background: transparent;
    box-shadow: inset 0 0 0 1.5px var(--muted);
  }

  @keyframes ping {
    from {
      transform: scale(0.6);
      opacity: 0.9;
    }
    to {
      transform: scale(1.5);
      opacity: 0;
    }
  }

  .start-button {
    flex: none;
    margin: 0 0 0.25rem 0.25rem;
  }

  .strip-end {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    height: 100%;
  }

  @media (max-width: 720px) {
    .strip {
      gap: 0.125rem;
      padding: 0 0.375rem;
    }

    .strip-end {
      gap: 0;
    }

    .strip-end :global(.size-control) {
      display: none;
    }

    .web-home-link {
      padding: 0 0.375rem 0 0.125rem;
    }

    .tabs-row {
      padding: 0 0.5rem;
      margin: 0 -0.5rem;
    }

    .notebook-tab {
      flex-basis: 10rem;
      min-width: 4.5rem;
    }

    .start-button {
      margin: 0 0 0.25rem 0.125rem;
    }

    .tab-main {
      gap: 0.375rem;
      padding: 0 0.125rem 0 0.5rem;
    }

    .tab-close {
      margin-right: 0.125rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .state-dot.is-syncing::after {
      animation: none;
    }

    .web-home-link,
    .notebook-tab,
    .tab-close {
      transition: none;
    }
  }
</style>
