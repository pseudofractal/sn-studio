<script lang="ts">
  import {
    Contrast,
    Copy,
    FileUp,
    Palette,
    PenLine,
    Pencil,
    Plus,
    RotateCcw,
  } from '@lucide/svelte';
  import { studio } from '../lib/studio.svelte';
  import { invertLightness, rgbHex, type ColorRole } from '../lib/edit/color';
  import { palette, type PaletteEntry } from '../lib/edit/inventory';
  import {
    BUILT_IN_THEMES,
    isDarkTheme,
    matchTheme,
    THEME_TEMPLATE,
    themeToToml,
    type InvertMode,
    type Theme,
  } from '../lib/edit/themes';
  import ThemeEditor from './ThemeEditor.svelte';
  import { menu, type MenuEntry } from '../lib/contextMenu.svelte';
  import { copyText } from './pageActions.svelte';

  const ROLE_NAMES: Record<ColorRole, string> = {
    page: 'Page',
    grid: 'Template',
    ink: 'Ink',
    fill: 'Fills',
  };

  let themeId = $state(studio.themes[0].id);
  let invert = $state<InvertMode>('auto');
  const INVERT_MODES: { id: InvertMode; label: string; title: string }[] = [
    { id: 'auto', label: 'Auto', title: 'Swap to match dark pages' },
    { id: 'swap', label: 'Swap', title: 'Always swap light and dark' },
    { id: 'keep', label: 'Keep', title: 'Keep colours as they are' },
  ];
  /** The palette entry whose replacement is being picked. */
  let editing = $state<string | null>(null);
  /** Text and theme for the open theme editor. */
  let editor = $state<{ text: string; theme: Theme | null } | null>(null);
  let importInput: HTMLInputElement;

  const builtInSorted = [...BUILT_IN_THEMES].sort((first, second) =>
    first.name.localeCompare(second.name),
  );
  const BUILT_IN_GROUPS = [
    { label: 'Light', themes: builtInSorted.filter((option) => isDarkTheme(option) === false) },
    { label: 'Dark', themes: builtInSorted.filter((option) => isDarkTheme(option) === true) },
  ];

  const theme = $derived(
    studio.themes.find((candidate) => candidate.id === themeId) ?? studio.themes[0],
  );
  const entries = $derived(palette(studio.shownNotes.map((open) => open.note)));
  const roles = $derived(
    (['page', 'grid', 'ink', 'fill'] as ColorRole[])
      .map((role) => ({ role, entries: entries.filter((entry) => entry.role === role) }))
      .filter((group) => group.entries.length > 0),
  );
  const remapCount = $derived(Object.keys(studio.settings.color.remap).length);

  function currentHex(entry: PaletteEntry): string {
    return studio.settings.color.remap[entry.key] ?? rgbHex(entry.color);
  }

  function setColour(entry: PaletteEntry, hex: string) {
    const normalised = hex.toLowerCase();
    if (normalised === rgbHex(entry.color)) delete studio.settings.color.remap[entry.key];
    else studio.settings.color.remap[entry.key] = normalised;
  }

  function entryRgb(entry: PaletteEntry): number {
    return (entry.color.r << 16) | (entry.color.g << 8) | entry.color.b;
  }

  function entryMenu(entry: PaletteEntry): MenuEntry[] {
    const isChanged = entry.key in studio.settings.color.remap;
    const isInk = entry.role === 'ink';
    return [
      { label: 'Change colour…', icon: Pencil, action: () => (editing = entry.key) },
      {
        label: 'Restore original colour',
        icon: RotateCcw,
        disabled: !isChanged,
        action: () => delete studio.settings.color.remap[entry.key],
      },
      {
        label: 'Swap light and dark',
        icon: Contrast,
        action: () => setColour(entry, rgbHex(invertLightness(entry.color))),
      },
      {
        label: `Copy ${currentHex(entry)}`,
        icon: Copy,
        action: () => void copyText(currentHex(entry)),
      },
      ...(isInk
        ? ([
            'separator',
            {
              label: 'Write with this colour',
              icon: PenLine,
              action: () => {
                studio.choosePenColour(entryRgb(entry));
                studio.tool = 'pen';
              },
            },
            {
              label: 'Add to your pen colours',
              icon: Palette,
              disabled: studio.inkColours.includes(entryRgb(entry)),
              action: () => studio.addInkColours([entryRgb(entry)]),
            },
          ] satisfies MenuEntry[])
        : []),
    ];
  }

  function applyTheme() {
    studio.settings.color.remap = matchTheme(entries, theme, studio.themes, { invert });
  }

  function invertAll() {
    for (const entry of entries) setColour(entry, rgbHex(invertLightness(entry.color)));
  }

  function editTheme() {
    if (theme.builtIn) {
      const copy = { ...theme, name: `${theme.name} copy` };
      editor = { text: themeToToml(copy), theme: null };
    } else {
      editor = { text: themeToToml(theme), theme };
    }
  }

  async function importTheme(file: File | undefined) {
    if (!file) return;
    editor = { text: await file.text(), theme: null };
  }
</script>

<section class="space-y-5">
  <div class="space-y-2">
    <div class="flex gap-1">
      <select class="select select-sm min-w-0 flex-1" bind:value={themeId} aria-label="Theme">
        {#each BUILT_IN_GROUPS as group (group.label)}
          <optgroup label={group.label}>
            {#each group.themes as option (option.id)}
              <option value={option.id}>{option.name}</option>
            {/each}
          </optgroup>
        {/each}
        {#if studio.customThemes.length}
          <optgroup label="Yours">
            {#each studio.customThemes as option (option.id)}
              <option value={option.id}>{option.name}</option>
            {/each}
          </optgroup>
        {/if}
      </select>
      <button
        class="btn btn-ghost btn-sm btn-square"
        title={theme.builtIn ? 'Copy and edit' : 'Edit theme'}
        aria-label={theme.builtIn ? 'Copy and edit theme' : 'Edit theme'}
        onclick={editTheme}
      >
        <Pencil size={16} />
      </button>
      <button
        class="btn btn-ghost btn-sm btn-square"
        title="New theme"
        aria-label="New theme"
        onclick={() => (editor = { text: THEME_TEMPLATE, theme: null })}
      >
        <Plus size={16} />
      </button>
      <button
        class="btn btn-ghost btn-sm btn-square"
        title="Import a theme file (TOML or JSON)"
        aria-label="Import theme file"
        onclick={() => importInput.click()}
      >
        <FileUp size={16} />
      </button>
      <input
        bind:this={importInput}
        type="file"
        accept=".toml,.json,.txt,application/json"
        class="hidden"
        onchange={(event) => {
          void importTheme(event.currentTarget.files?.[0]);
          event.currentTarget.value = '';
        }}
      />
    </div>
    <div class="flex flex-wrap gap-1">
      {#each theme.colors as color (color.name)}
        <span
          class="h-4 w-4 rounded-sm border border-[var(--line)]"
          style:background={color.hex}
          title={`${color.name} ${color.hex}`}
        ></span>
      {/each}
    </div>
    <div class="flex items-center gap-2">
      <div class="join" role="radiogroup" aria-label="Light and dark">
        {#each INVERT_MODES as option (option.id)}
          <input
            type="radio"
            class="btn btn-sm join-item"
            name="theme-invert"
            aria-label={option.label}
            title={option.title}
            value={option.id}
            bind:group={invert}
          />
        {/each}
      </div>
      <div class="flex-1"></div>
      <button class="btn btn-primary btn-sm" onclick={applyTheme}>Apply</button>
    </div>
  </div>

  <div>
    <div class="mb-2 flex items-center gap-1">
      <h3 class="panel-heading mb-0 flex-1">Colours</h3>
      <button
        class="btn btn-ghost btn-sm btn-square"
        title="Swap light and dark in every colour"
        aria-label="Swap light and dark in every colour"
        onclick={invertAll}
      >
        <Contrast size={16} />
      </button>
      <button
        class="btn btn-ghost btn-sm btn-square"
        title="Restore all original colours"
        aria-label="Restore all original colours"
        disabled={remapCount === 0}
        onclick={() => (studio.settings.color.remap = {})}
      >
        <RotateCcw size={16} />
      </button>
    </div>
    {#each roles as group (group.role)}
      <p class="muted mb-1.5 mt-4">{ROLE_NAMES[group.role]}</p>
      <ul class="grid gap-x-6 gap-y-0.5 @xl:grid-cols-2">
        {#each group.entries as entry (entry.key)}
          {@const isChanged = entry.key in studio.settings.color.remap}
          {@const isEditing = editing === entry.key}
          <li {@attach menu(() => entryMenu(entry))}>
            <div class="flex items-center gap-2">
              <span
                class="h-5 w-5 shrink-0 rounded border border-[var(--line)]"
                style:background={rgbHex(entry.color)}
                title={`Original ${rgbHex(entry.color)}`}
              ></span>
              <span class="muted" aria-hidden="true">→</span>
              <button
                class={[
                  'h-5 w-8 shrink-0 cursor-pointer rounded border transition-colors hover:border-primary',
                  isEditing ? 'border-primary ring-1 ring-primary' : 'border-[var(--line)]',
                ]}
                style:background={currentHex(entry)}
                aria-label={`Change ${rgbHex(entry.color)}`}
                aria-expanded={isEditing}
                onclick={() => (editing = isEditing ? null : entry.key)}
              ></button>
              <code class="flex-1">{currentHex(entry)}</code>
              <span class="muted tabular-nums" title="Times used">{entry.count}</span>
              <button
                class={['btn btn-ghost btn-sm btn-square', !isChanged && 'invisible']}
                aria-label="Restore original colour"
                title="Restore original colour"
                onclick={() => delete studio.settings.color.remap[entry.key]}
              >
                <RotateCcw size={16} />
              </button>
            </div>
            {#if isEditing}
              <div class="my-2 space-y-2 rounded-lg border border-[var(--line)] bg-base-200 p-2.5">
                <div class="flex flex-wrap gap-1.5">
                  {#each theme.colors as color (color.name)}
                    <button
                      class={[
                        'h-6 w-6 cursor-pointer rounded border transition-colors hover:border-primary',
                        currentHex(entry) === color.hex
                          ? 'border-primary ring-1 ring-primary'
                          : 'border-[var(--line)]',
                      ]}
                      style:background={color.hex}
                      title={`${color.name} ${color.hex}`}
                      aria-label={color.name}
                      onclick={() => setColour(entry, color.hex)}
                    ></button>
                  {/each}
                </div>
                <label class="mt-2 flex items-center gap-2">
                  Any colour
                  <input
                    type="color"
                    class="h-7 w-12 cursor-pointer rounded border border-[var(--line)] bg-transparent p-0"
                    value={currentHex(entry)}
                    oninput={(event) => setColour(entry, event.currentTarget.value)}
                  />
                </label>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/each}
  </div>
</section>

{#if editor}
  <ThemeEditor
    initialText={editor.text}
    existing={editor.theme}
    onSaved={(saved) => (themeId = saved.id)}
    onClose={() => (editor = null)}
  />
{/if}
