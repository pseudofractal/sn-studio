<script lang="ts" module>
  /** The non-folder tabs of the Settings dialog, each shown in its own pane. */
  export type PreferenceTab = 'appearance' | 'writing' | 'start-page' | 'panels';
</script>

<script lang="ts">
  import type { AppSettings } from '../lib/desktop/api';
  import { settings } from '../lib/desktop/settings.svelte';
  import { appearance, type ThemeChoice } from '../lib/appearance.svelte';
  import { notebooks } from '../lib/notebooks.svelte';
  import { studio } from '../lib/studio.svelte';
  import { IS_WEB } from '../lib/platform';
  import { defaultLayoutPreferences } from '../lib/layout';
  import InterfaceSizeControl from './InterfaceSizeControl.svelte';
  import SettingsSection from './SettingsSection.svelte';

  /**
   * The settings that are not folders, split by the Settings tab that shows them: appearance
   * (theme and interface size), writing, the start page's recent list, and panel widths.
   */
  const { current, tab }: { current: AppSettings; tab: PreferenceTab } = $props();

  const THEME_CHOICES: { choice: ThemeChoice; label: string }[] = [
    { choice: 'system', label: 'Match the system' },
    { choice: 'mocha', label: 'Dark' },
    { choice: 'latte', label: 'Light' },
  ];

  const isLayoutDefault = $derived.by(() => {
    const layout = studio.layoutPreferences;
    const defaults = defaultLayoutPreferences();
    return (
      layout.pageList === defaults.pageList &&
      layout.sidePanel === defaults.sidePanel &&
      layout.sidePanelExpanded === defaults.sidePanelExpanded
    );
  });

  function resetLayout() {
    studio.resetPanel('pageList');
    studio.resetPanel('sidePanel');
  }

  let storedBytes = $state<number | null>(null);

  async function refreshStorage(): Promise<void> {
    if (!IS_WEB || !navigator.storage?.estimate) return;
    try {
      storedBytes = (await navigator.storage.estimate()).usage ?? null;
    } catch {
      storedBytes = null;
    }
  }

  async function clearSavedNotebooks(): Promise<void> {
    await notebooks.forgetAll();
    await refreshStorage();
  }

  function formatBytes(value: number): string {
    if (value < 1024) return `${value} B`;
    if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
    return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  }

  $effect(() => {
    if (IS_WEB && tab === 'start-page') void refreshStorage();
  });

  async function setRemembersRecent(remembers: boolean) {
    await settings.setRemembersRecent(remembers);
    await notebooks.load();
  }
</script>

{#if tab === 'appearance'}
  <SettingsSection title="Theme" id="theme">
    <div class="join" role="radiogroup" aria-label="Theme">
      {#each THEME_CHOICES as option (option.choice)}
        <input
          type="radio"
          class="btn btn-sm join-item"
          name="app-theme"
          aria-label={option.label}
          value={option.choice}
          checked={appearance.choice === option.choice}
          onchange={() => appearance.choose(option.choice)}
        />
      {/each}
    </div>
    <p class="muted">
      Match the system’s light or dark setting, or keep the dark or light theme whatever the system
      does.
    </p>
  </SettingsSection>

  <SettingsSection title="Interface size" id="interface-size">
    <InterfaceSizeControl />
    <p class="muted">
      Changes text, buttons, panels and dialogs everywhere, from 80% to 200%. Page zoom in the
      reading toolbar is separate. Shortcuts: Ctrl+Shift+= to grow, Ctrl+Shift+- to shrink,
      Ctrl+Shift+0 to reset.
    </p>
  </SettingsSection>
{:else if tab === 'writing'}
  <SettingsSection title="Finger writing" id="finger-writing">
    <label class="flex cursor-pointer items-start gap-2">
      <input
        type="checkbox"
        class="checkbox checkbox-primary checkbox-sm mt-0.5"
        checked={studio.fingerWrites}
        onchange={(event) => studio.setFingerWrites(event.currentTarget.checked)}
      />
      <span>
        Write with fingers too
        <span class="muted block">Otherwise a finger moves the page and a stylus writes.</span>
      </span>
    </label>
    <p class="muted">
      Turn this on to draw with a finger on a touchscreen. The Hand tool still scrolls the page, and
      a stylus or mouse writes whenever the pen is in hand.
    </p>
  </SettingsSection>
{:else if tab === 'start-page'}
  <SettingsSection title="Recent notebooks" id="recent-notebooks">
    <label class="flex cursor-pointer items-center gap-2">
      <input
        type="checkbox"
        class="checkbox checkbox-primary checkbox-sm"
        checked={current.remembersRecent}
        onchange={(event) => setRemembersRecent(event.currentTarget.checked)}
      />
      <span>List notebooks opened here on the start page</span>
    </label>
    <p class="muted">
      Keeps a shelf of the notebooks you have opened, with a picture of the page you left each on,
      so Continue can reopen it there. Turning this off stops keeping the list; <strong
        >Forget all</strong
      > clears it and its covers.
    </p>
    {#if IS_WEB}
      <p class="muted">
        In the browser viewer, notebooks, covers and settings stay in this browser’s storage only.
        Nothing is uploaded.
        {#if storedBytes !== null}
          This site is using about {formatBytes(storedBytes)} of browser storage.
        {/if}
      </p>
    {/if}
    <div>
      <button
        class="btn btn-sm btn-ghost"
        disabled={!notebooks.recent.length}
        onclick={() => void clearSavedNotebooks()}
      >
        Forget all {notebooks.recent.length || ''}
      </button>
    </div>
  </SettingsSection>
{:else if tab === 'panels'}
  <SettingsSection title="Panel widths" id="panel-widths">
    <p class="muted">
      The side bar and the studio panels keep the widths you drag them to. Drag the divider beside
      either panel to change its width, or double-click the divider to go back to its default.
    </p>
    <div>
      <button class="btn btn-sm btn-ghost" disabled={isLayoutDefault} onclick={resetLayout}>
        Reset panel widths
      </button>
    </div>
  </SettingsSection>
{/if}
