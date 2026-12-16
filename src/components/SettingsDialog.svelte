<script lang="ts">
  /**
   * Settings, laid out like the Help dialog: a list of tabs down the left and one tab's contents
   * on the right. A fuzzy search finds settings by name or description and opens the right tab,
   * scrolling to the control.
   */
  import { tick } from 'svelte';
  import {
    BookOpen,
    FolderOpen,
    House,
    Palette,
    PanelLeft,
    PenLine,
    RefreshCw,
    Search,
    X,
  } from '@lucide/svelte';
  import { APP_NAME, DISCLAIMER } from '../lib/brand';
  import { settings } from '../lib/desktop/settings.svelte';
  import { IS_WEB } from '../lib/platform';
  import {
    searchSettings,
    SETTINGS_TABS,
    settingsTabLabel,
    type SettingsEntry,
    type SettingsTabId,
  } from '../lib/settingsSearch';
  import SettingsFolders from './SettingsFolders.svelte';
  import SettingsPreferences, { type PreferenceTab } from './SettingsPreferences.svelte';
  import SettingsReading from './SettingsReading.svelte';
  import SettingsSync from './SettingsSync.svelte';

  const TAB_ICONS: Record<SettingsTabId, typeof Palette> = {
    appearance: Palette,
    reading: BookOpen,
    folders: FolderOpen,
    sync: RefreshCw,
    writing: PenLine,
    'start-page': House,
    panels: PanelLeft,
  };

  const { onClose }: { onClose: () => void } = $props();

  let dialog: HTMLDialogElement;
  let pane: HTMLElement;
  let searchInput: HTMLInputElement;
  let activeTab = $state<SettingsTabId>('appearance');
  let query = $state('');
  let highlighted = $state(0);
  /**
   * Search results scroll to a setting after its tab has rendered. `pendingAnchor` is not
   * reactive; `anchorRequest` makes the scroll effect run once per picked result.
   */
  let pendingAnchor: string | null = null;
  let anchorRequest = $state(0);

  const tabs = $derived(
    IS_WEB
      ? SETTINGS_TABS.filter((tab) => !['folders', 'sync', 'writing'].includes(tab.id))
      : SETTINGS_TABS,
  );
  const active = $derived(tabs.find((tab) => tab.id === activeTab) ?? tabs[0]);
  const ActiveIcon = $derived(TAB_ICONS[active.id]);
  const trimmedQuery = $derived(query.trim());
  const results = $derived(
    searchSettings(query).filter((entry) => tabs.some((tab) => tab.id === entry.tab)),
  );

  $effect(() => {
    dialog.showModal();
    void settings.load();
    void tick().then(() => searchInput?.focus());
  });

  // A picked search result scrolls to its setting; a manually picked tab starts at the top.
  $effect(() => {
    void activeTab;
    void anchorRequest;
    void tick().then(() => {
      if (pendingAnchor) {
        const anchor = pendingAnchor;
        pendingAnchor = null;
        const element = document.getElementById(anchor);
        if (element) {
          element.scrollIntoView({ block: 'start' });
          pane.scrollTop = Math.max(0, pane.scrollTop - 12);
          element.setAttribute('tabindex', '-1');
          element.focus({ preventScroll: true });
          element.classList.add('is-found');
          setTimeout(() => element.classList.remove('is-found'), 1_800);
          return;
        }
      }
      pane?.scrollTo({ top: 0 });
    });
  });

  $effect(() => {
    void query;
    highlighted = 0;
  });

  function selectTab(id: SettingsTabId): void {
    activeTab = id;
    query = '';
    highlighted = 0;
  }

  function openEntry(entry: SettingsEntry): void {
    query = '';
    highlighted = 0;
    pendingAnchor = entry.id;
    activeTab = entry.tab;
    anchorRequest++;
  }

  function isPreferenceTab(tab: SettingsTabId): tab is PreferenceTab {
    return tab === 'appearance' || tab === 'writing' || tab === 'start-page' || tab === 'panels';
  }

  function onTabKeydown(event: KeyboardEvent, index: number): void {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      nextIndex = (index + 1) % tabs.length;
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const next = tabs[nextIndex];
    selectTab(next.id);
    void tick().then(() => document.getElementById(`settings-tab-${next.id}`)?.focus());
  }

  function onSearchKeydown(event: KeyboardEvent): void {
    const count = results.length;
    if (event.key === 'ArrowDown' && count) {
      event.preventDefault();
      highlighted = (highlighted + 1) % count;
    } else if (event.key === 'ArrowUp' && count) {
      event.preventDefault();
      highlighted = (highlighted - 1 + count) % count;
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const entry = results[highlighted] ?? results[0];
      if (entry) openEntry(entry);
    } else if (event.key === 'Escape' && query) {
      // First Escape clears the search; a second closes Settings as usual.
      event.preventDefault();
      event.stopPropagation();
      query = '';
      highlighted = 0;
    }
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
        <div class="search-box">
          <Search size={18} class="search-icon" aria-hidden="true" />
          <input
            bind:this={searchInput}
            class="input input-sm w-full"
            type="search"
            placeholder="Search settings"
            aria-label="Search settings"
            autocomplete="off"
            spellcheck="false"
            bind:value={query}
            onkeydown={onSearchKeydown}
          />
        </div>
        {#if trimmedQuery}
          <p class="nav-count" role="status">
            {results.length}
            {results.length === 1 ? 'setting' : 'settings'}
          </p>
          {#if results.length === 0}
            <p class="no-results">
              Nothing matches “{trimmedQuery}”. Try folder, theme, pen, sync or size.
            </p>
          {:else}
            <ul class="results" aria-label="Settings results">
              {#each results as entry, index (entry.id)}
                <li>
                  <button
                    class={['result', index === highlighted && 'is-highlighted']}
                    onclick={() => openEntry(entry)}
                    onpointerenter={() => (highlighted = index)}
                  >
                    <span class="result-title">{entry.title}</span>
                    <span class="result-tab">{settingsTabLabel(entry.tab)}</span>
                    <span class="result-description">{entry.description}</span>
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        {:else}
          <div
            class="settings-tabs"
            role="tablist"
            aria-label="Settings sections"
            aria-orientation="vertical"
          >
            {#each tabs as tab, index (tab.id)}
              {@const Icon = TAB_ICONS[tab.id]}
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
        {/if}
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
          {:else if activeTab === 'reading'}
            <SettingsReading />
          {:else if activeTab === 'sync'}
            <SettingsSync />
          {:else if settings.current && isPreferenceTab(activeTab)}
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

  .search-box {
    position: relative;
    margin-bottom: 0.875rem;
  }

  .search-box :global(.search-icon) {
    position: absolute;
    left: 0.625rem;
    top: 50%;
    z-index: 1;
    translate: 0 -50%;
    color: var(--muted);
    pointer-events: none;
  }

  .search-box input {
    padding-left: 2.25rem;
    border-color: var(--line);
    background: var(--color-base-100);
    outline: none;
  }

  .search-box input:focus {
    border-color: var(--color-primary);
    box-shadow: 0 0 0 2px color-mix(in oklab, var(--color-primary) 25%, transparent);
  }

  .nav-count {
    margin: 0 0.5rem 0.375rem;
    color: var(--muted);
    font-weight: 600;
  }

  .no-results {
    margin: 0;
    padding: 0.5rem;
    color: var(--muted);
    line-height: 1.5;
  }

  .results {
    display: grid;
    align-content: start;
    gap: 0.125rem;
    flex: 1;
    min-height: 0;
    margin: 0;
    padding: 0 0.125rem 0 0;
    list-style: none;
    overflow-y: auto;
  }

  .result {
    display: grid;
    gap: 0.125rem;
    width: 100%;
    padding: 0.5rem 0.625rem;
    border: 0;
    border-radius: var(--radius-field);
    background: transparent;
    color: inherit;
    font: inherit;
    line-height: 1.35;
    text-align: left;
    transition: background-color 120ms ease;
  }

  .result:hover,
  .result.is-highlighted {
    background: var(--hover);
  }

  .result.is-highlighted {
    outline: 2px solid color-mix(in oklab, var(--color-primary) 35%, transparent);
    outline-offset: -2px;
  }

  .result:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  .result-title {
    font-weight: 600;
  }

  .result-tab {
    color: var(--color-primary);
    font-weight: 500;
  }

  .result-description {
    color: var(--muted);
  }

  .settings-tabs {
    display: grid;
    align-content: start;
    gap: 0.125rem;
    flex: 1;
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
    transition:
      background-color 120ms ease,
      color 120ms ease;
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

  .settings-body :global(.is-found) {
    animation: settings-found 1.8s ease-out;
    border-radius: var(--radius-field);
  }

  @keyframes settings-found {
    0%,
    30% {
      background: color-mix(in oklab, var(--color-primary) 14%, transparent);
      box-shadow: 0 0 0 2px color-mix(in oklab, var(--color-primary) 35%, transparent);
    }

    100% {
      background: transparent;
      box-shadow: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .settings-body :global(.is-found) {
      animation: none;
    }

    .settings-tab,
    .result {
      transition: none;
    }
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
