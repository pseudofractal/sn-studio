<script lang="ts">
  import type { AppSettings } from '../lib/desktop/api';
  import { settings } from '../lib/desktop/settings.svelte';
  import { appearance, type ThemeChoice } from '../lib/appearance.svelte';
  import { notebooks } from '../lib/notebooks.svelte';
  import { studio } from '../lib/studio.svelte';
  import { defaultLayoutPreferences } from '../lib/layout';
  import InterfaceSizeControl from './InterfaceSizeControl.svelte';
  import SettingsSection from './SettingsSection.svelte';

  /** How the app looks and behaves: theme, writing with a finger, the recent shelf and layout. */
  const { current }: { current: AppSettings } = $props();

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

  async function setRemembersRecent(remembers: boolean) {
    await settings.setRemembersRecent(remembers);
    await notebooks.load();
  }
</script>

<SettingsSection title="Theme">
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
</SettingsSection>

<SettingsSection title="Interface size">
  <InterfaceSizeControl />
  <p class="muted">
    Changes text, buttons, panels and dialogs everywhere, from 80% to 200%. Page zoom in the reading
    toolbar is separate. Shortcuts: Ctrl+Shift+= to grow, Ctrl+Shift+- to shrink, Ctrl+Shift+0 to
    reset.
  </p>
</SettingsSection>

<SettingsSection title="Writing">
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
</SettingsSection>

<SettingsSection title="Recent notebooks">
  <label class="flex cursor-pointer items-center gap-2">
    <input
      type="checkbox"
      class="checkbox checkbox-primary checkbox-sm"
      checked={current.remembersRecent}
      onchange={(event) => setRemembersRecent(event.currentTarget.checked)}
    />
    <span>List notebooks opened here on the start page</span>
  </label>
  <div>
    <button
      class="btn btn-sm btn-ghost"
      disabled={!notebooks.recent.length}
      onclick={() => notebooks.forgetAll()}
    >
      Forget all {notebooks.recent.length || ''}
    </button>
  </div>
</SettingsSection>

<SettingsSection title="Panels">
  <p class="muted">The side bar and the studio panels keep the widths you drag them to.</p>
  <div>
    <button class="btn btn-sm btn-ghost" disabled={isLayoutDefault} onclick={resetLayout}>
      Reset panel widths
    </button>
  </div>
</SettingsSection>
