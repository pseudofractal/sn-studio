<script lang="ts">
  /**
   * Settings, laid out like the Help dialog: a list of tabs down the left and one tab's contents
   * on the right. Appearance holds theme and interface size, Folders the folders SN Studio reads
   * and writes, Writing finger writing, Start page the recent list, and Panels panel widths.
   */
  import { tick } from 'svelte';
  import { FolderOpen, House, Palette, PanelLeft, PenLine, X } from '@lucide/svelte';
  import { APP_NAME, DISCLAIMER } from '../lib/brand';
  import { settings } from '../lib/desktop/settings.svelte';
  import SettingsFolders from './SettingsFolders.svelte';
  import SettingsPreferences, { type PreferenceTab } from './SettingsPreferences.svelte';

  type SettingsTab = 'folders' | PreferenceTab;

  interface TabInfo {
    id: SettingsTab;
    label: string;
    summary: string;
    icon: typeof Palette;
  }

  const TABS: TabInfo[] = [
    {
      id: 'appearance',
      label: 'Appearance',
      summary: 'Theme and interface size for the whole app.',
      icon: Palette,
    },
    {
      id: 'folders',
      label: 'Folders',
      summary: 'Where SN Studio reads your StarNote folder, keeps your edits and opens exports.',
      icon: FolderOpen,
    },
    {
      id: 'writing',
      label: 'Writing',
      summary: 'How fingers and styluses write on the page.',
      icon: PenLine,
    },
    {
      id: 'start-page',
      label: 'Start page',
      summary: 'What the start page remembers and offers to reopen.',
      icon: House,
    },
    {
      id: 'panels',
      label: 'Panels',
      summary: 'Widths of the side bar and the studio panels.',
      icon: PanelLeft,
    },
  ];

  const { onClose }: { onClose: () => void } = $props();

  let dialog: HTMLDialogElement;
  let pane: HTMLElement;
  let activeTab = $state<SettingsTab>('appearance');
  const active = $derived(TABS.find((tab) => tab.id === activeTab) ?? TABS[0]);
  const ActiveIcon = $derived(active.icon);

  $effect(() => {
    dialog.showModal();
    void settings.load();
    // Start on the selected tab, so arrow keys work at once and the close button is not ringed.
    void tick().then(() =>
      dialog.querySelector<HTMLElement>('.settings-tab[aria-selected="true"]')?.focus(),
    );
  });

  // A new tab starts at its top.
  $effect(() => {
    void activeTab;
    void tick().then(() => pane?.scrollTo({ top: 0 }));
  });

  function selectTab(id: SettingsTab): void {
    activeTab = id;
  }

  function onTabKeydown(event: KeyboardEvent, index: number): void {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      nextIndex = (index + 1) % TABS.length;
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + TABS.length) % TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = TABS.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const next = TABS[nextIndex];
    selectTab(next.id);
    void tick().then(() => document.getElementById(`settings-tab-${next.id}`)?.focus());
  }
</script>

<dialog
  bind:this={dialog}
  class="modal settings-dialog"
  aria-labelledby="settings-heading"
  onclose={onClose}
>
  <div class="settings-box">
    <button
      class="btn btn-ghost btn-sm btn-square settings-close"
      aria-label="Close"
      title="Close settings (Esc)"
      onclick={() => dialog.close()}
    >
      <X size={18} />
    </button>

    <div class="settings-layout">
      <aside class="settings-nav">
        <div class="nav-head">
          <h2 id="settings-heading">Settings</h2>
          <span class="muted">{APP_NAME}</span>
        </div>
        <div
          class="settings-tabs"
          role="tablist"
          aria-label="Settings sections"
          aria-orientation="vertical"
        >
          {#each TABS as tab, index (tab.id)}
            {@const Icon = tab.icon}
            <button
              id={`settings-tab-${tab.id}`}
              class="settings-tab"
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls="settings-panel"
              tabindex={activeTab === tab.id ? 0 : -1}
              onclick={() => selectTab(tab.id)}
              onkeydown={(event) => onTabKeydown(event, index)}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          {/each}
        </div>
      </aside>

      <div
        class="settings-main"
        id="settings-panel"
        role="tabpanel"
        aria-labelledby={`settings-tab-${activeTab}`}
        tabindex="-1"
        bind:this={pane}
      >
        <header class="settings-head">
          <div class="settings-eyebrow">
            <span class="settings-icon"><ActiveIcon size={20} aria-hidden="true" /></span>
            <span>{APP_NAME}</span>
          </div>
          <h1 id="settings-title">{active.label}</h1>
          <p class="summary">{active.summary}</p>
        </header>

        <div class="settings-body">
          {#if activeTab === 'folders'}
            {#if settings.current}
              <SettingsFolders current={settings.current} />
            {:else}
              <p class="muted">Loading folders…</p>
            {/if}
          {:else if settings.current}
            <SettingsPreferences current={settings.current} tab={activeTab} />
          {:else}
            <p class="muted">Loading settings…</p>
          {/if}
        </div>

        <footer class="settings-foot">
          <p class="muted">{DISCLAIMER}</p>
        </footer>
      </div>
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button>close</button>
  </form>
</dialog>

<style>
  .settings-box {
    position: relative;
    pointer-events: auto;
    width: min(68rem, calc(100vw - 2rem));
    height: min(44rem, calc(100vh - 2rem));
    overflow: hidden;
    border-radius: var(--radius-box);
    background: var(--color-base-100);
    color: var(--color-base-content);
    box-shadow: 0 1.5rem 3.5rem -1rem rgb(0 0 0 / 0.55);
  }

  .settings-close {
    position: absolute;
    z-index: 3;
    top: 0.625rem;
    right: 0.625rem;
  }

  .settings-layout {
    display: grid;
    grid-template-columns: 15.5rem minmax(0, 1fr);
    height: 100%;
    min-height: 0;
  }

  .settings-nav {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 1.125rem 0.75rem 0.75rem;
    border-right: 1px solid var(--line);
    background: var(--color-base-200);
  }

  .nav-head {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    padding: 0 2rem 0.875rem 0.5rem;
  }

  .nav-head h2 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 700;
  }

  .nav-head span {
    font-weight: 500;
  }

  .settings-tabs {
    display: grid;
    align-content: start;
    gap: 0.125rem;
    min-height: 0;
    overflow-y: auto;
    padding-right: 0.125rem;
  }

  .settings-tab {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    width: 100%;
    padding: 0.55rem 0.625rem;
    border: 0;
    border-radius: var(--radius-field);
    background: transparent;
    color: inherit;
    font: inherit;
    line-height: 1.3;
    text-align: left;
  }

  .settings-tab :global(svg) {
    flex: none;
    color: var(--muted);
  }

  .settings-tab:hover {
    background: var(--hover);
  }

  .settings-tab[aria-selected='true'] {
    background: color-mix(in oklab, var(--color-primary) 15%, transparent);
    color: var(--color-primary);
    font-weight: 600;
  }

  .settings-tab[aria-selected='true'] :global(svg) {
    color: var(--color-primary);
  }

  .settings-tab:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  .settings-main {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
    min-width: 0;
    overflow-y: auto;
    padding: 1.75rem 2.25rem 1.75rem;
  }

  .settings-main:focus {
    outline: none;
  }

  .settings-head {
    padding-right: 2rem;
  }

  .settings-eyebrow {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
    color: var(--muted);
    font-weight: 600;
  }

  .settings-icon {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border-radius: var(--radius-field);
    background: color-mix(in oklab, var(--color-primary) 15%, transparent);
    color: var(--color-primary);
  }

  h1 {
    margin: 0;
    font-size: 1.75rem;
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: -0.01em;
  }

  .summary {
    margin: 0.5rem 0 0;
    color: var(--muted);
    font-size: 1.0625rem;
    line-height: 1.5;
  }

  .settings-body {
    display: flex;
    flex-direction: column;
    gap: 1.75rem;
    width: 100%;
    max-width: 44rem;
    line-height: 1.55;
  }

  .settings-body :global(h3) {
    margin: 0;
    font-size: 1.0625rem;
    font-weight: 650;
    color: var(--color-base-content);
  }

  .settings-body :global(p) {
    margin: 0;
  }

  .settings-foot {
    width: 100%;
    max-width: 44rem;
    margin-top: auto;
    padding-top: 0.875rem;
    border-top: 1px solid var(--line);
  }

  .settings-foot p {
    margin: 0;
    line-height: 1.45;
  }

  @media (max-width: 860px), (max-height: 560px) {
    .settings-box {
      width: calc(100vw - 1.5rem);
      height: calc(100vh - 1.5rem);
    }

    .settings-layout {
      grid-template-columns: 1fr;
      grid-template-rows: auto minmax(0, 1fr);
    }

    .settings-nav {
      max-height: 15rem;
      padding-top: 0.75rem;
      border-right: 0;
      border-bottom: 1px solid var(--line);
    }

    .nav-head {
      padding-bottom: 0.625rem;
    }

    .settings-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
    }

    .settings-tab {
      width: auto;
    }

    .settings-main {
      padding: 1.25rem 1.25rem 1.5rem;
    }
  }
</style>
