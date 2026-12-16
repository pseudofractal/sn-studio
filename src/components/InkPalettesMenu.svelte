<script lang="ts">
  /**
   * The pen bar's palette menu: fill the bar's inks from your colours, the notebook's own inks, a
   * colour theme, or a palette file, or start over. It changes the inks of the pen in hand (ink
   * pens and the highlighter each have their own).
   */
  import { FileUp, Palette, RotateCcw } from '@lucide/svelte';
  import { noteInkColours, parseInkColours } from '../lib/edit/drawing';
  import { inksFromPalette, MAX_BAR_SLOTS } from '../lib/edit/penBar';
  import { ObjectKind } from '../lib/format/note';
  import { studio } from '../lib/studio.svelte';
  import Popover from './Popover.svelte';

  let { style = '' }: { style?: string } = $props();

  interface PaletteChoice {
    id: string;
    name: string;
    colours: number[];
  }

  let fileInput: HTMLInputElement;
  let message = $state('');

  const open = $derived(studio.shownNotes[0]);
  const isHighlighter = $derived(studio.pen.kind === ObjectKind.Highlighter);

  const choices = $derived.by((): PaletteChoice[] => {
    const yours = inksFromPalette(studio.inkColours);
    const fromNote = open ? noteInkColours(open.note, isHighlighter, MAX_BAR_SLOTS, false) : [];
    const themes = studio.themes.map((theme) => ({
      id: theme.id,
      name: theme.name,
      // A theme's page colour is paper, not ink.
      colours: inksFromPalette(
        parseInkColours(
          theme.colors
            .filter((colour) => colour.name !== theme.page)
            .map((colour) => colour.hex)
            .join('\n'),
        ),
      ),
    }));
    return [
      ...(yours.length ? [{ id: 'yours', name: 'Your colours', colours: yours }] : []),
      ...(fromNote.length ? [{ id: 'note', name: "This notebook's inks", colours: fromNote }] : []),
      ...themes.filter((theme) => theme.colours.length),
    ];
  });

  function hexOf(rgb: number): string {
    return `#${rgb.toString(16).padStart(6, '0')}`;
  }

  async function importFile(file: File | undefined, close: () => void) {
    if (!file) return;
    try {
      const colours = inksFromPalette(parseInkColours(await file.text()));
      if (colours.length === 0) {
        message = `No colours found in ${file.name}. Colours are read from #rrggbb codes and GIMP palette rows.`;
        return;
      }
      studio.setPenBarInks(colours);
      message = '';
      close();
    } catch (error) {
      message = `Could not read ${file.name}: ${(error as Error).message}`;
    } finally {
      fileInput.value = '';
    }
  }
</script>

<div class="palettes-anchor" {style}>
  <Popover
    label="Ink palettes"
    triggerClass="palette-trigger"
    side="above"
    align="start"
    panelClass="palettes-panel"
  >
    {#snippet trigger()}<Palette size={20} />{/snippet}
    {#snippet children(close)}
      <p class="palettes-note muted">
        Fills the bar with up to {MAX_BAR_SLOTS}
        {isHighlighter ? 'highlighter' : 'ink'} colours.
      </p>
      <ul class="menu palettes-list">
        {#each choices as choice (choice.id)}
          <li>
            <button
              onclick={() => {
                studio.setPenBarInks(choice.colours);
                close();
              }}
            >
              <span class="choice-name">{choice.name}</span>
              <span class="strip" aria-hidden="true">
                {#each choice.colours as rgb, index (index)}
                  <span style:background={hexOf(rgb)}></span>
                {/each}
              </span>
            </button>
          </li>
        {/each}
      </ul>
      <div class="menu-separator"></div>
      <ul class="menu">
        <li>
          <button onclick={() => fileInput.click()}>
            <FileUp size={18} /> Import a palette file…
          </button>
        </li>
        <li>
          <button
            onclick={() => {
              studio.resetBarInks();
              close();
            }}
          >
            <RotateCcw size={18} /> Start over
          </button>
        </li>
      </ul>
      {#if message}<p class="palettes-note text-error" role="status">{message}</p>{/if}
      <input
        bind:this={fileInput}
        class="hidden"
        type="file"
        accept=".toml,.json,.css,.gpl,.txt,text/plain"
        onchange={(event) => void importFile(event.currentTarget.files?.[0], close)}
      />
    {/snippet}
  </Popover>
</div>

<style>
  .palettes-anchor :global(.palette-trigger) {
    display: grid;
    place-items: center;
    width: 2.625rem;
    height: 2.625rem;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: inherit;
    transition: background-color 120ms ease;
  }

  .palettes-anchor :global(.palette-trigger:hover),
  .palettes-anchor :global(.palette-trigger[aria-expanded='true']) {
    background: var(--hover);
  }

  .palettes-anchor :global(.palette-trigger:focus-visible) {
    outline: 2px solid var(--color-primary);
    outline-offset: 1px;
  }

  .palettes-anchor :global(.palettes-panel) {
    width: 22rem;
  }

  .palettes-list {
    max-height: 18rem;
    flex-wrap: nowrap;
    overflow-y: auto;
  }

  .palettes-list button {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.75rem;
  }

  .choice-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .strip {
    display: flex;
  }

  .strip span {
    width: 0.75rem;
    height: 1.25rem;
  }

  .strip span:first-child {
    border-radius: 0.25rem 0 0 0.25rem;
  }

  .strip span:last-child {
    border-radius: 0 0.25rem 0.25rem 0;
  }

  .palettes-note {
    margin: 0;
    padding: 0.375rem 0.75rem;
    line-height: 1.4;
  }

  .menu-separator {
    height: 1px;
    margin: 0.375rem 0.5rem;
    background: var(--line);
  }
</style>
