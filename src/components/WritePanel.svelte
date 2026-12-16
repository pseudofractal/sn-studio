<script lang="ts">
  import { untrack } from 'svelte';
  import { Copy, FileUp, Palette, PenLine, Pencil, Save, Trash2, X } from '@lucide/svelte';
  import { menu, type MenuEntry } from '../lib/contextMenu.svelte';
  import { copyText } from './pageActions.svelte';
  import { studio } from '../lib/studio.svelte';
  import { ObjectKind } from '../lib/format/note';
  import {
    clampPenWidthMm,
    MAX_PEN_WIDTH_MM,
    MAX_SAVED_INK_COLOURS,
    MIN_PEN_WIDTH_MM,
    noteBrush,
    noteInkColours,
    parseInkColours,
    WRITING_PENS,
  } from '../lib/edit/drawing';
  import { argbToRgba, rgbHex, type Rgba } from '../lib/edit/color';
  import { pageColour, pagePainter, type Paint } from '../lib/render/scene';
  import { CSS_PIXELS_PER_PAGE_UNIT } from '../lib/render/view';
  import { chooseExportFormat } from './ExportPanel.svelte';
  import PenSample from './PenSample.svelte';
  import EditsStatus from './EditsStatus.svelte';

  const SWATCH_COUNT = 10;
  const RGB_MASK = 0xffffff;
  const OPAQUE = 0xff000000;
  const HEX_RADIX = 16;
  const WIDTH_STEP_MM = 0.05;
  /** The width slider is logarithmic: equal steps multiply the width by the same factor. */
  const SLIDER_STEPS = 200;
  /** Pen buttons show each pen at this scale, larger than life so thin pens are visible. */
  const BUTTON_SAMPLE_PIXELS_PER_UNIT = 0.9;
  const BUTTON_SAMPLE_HEIGHT = 26;
  const PREVIEW_HEIGHT = 64;
  const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };

  const current = $derived(studio.current);

  // A note opened (or another one shown) before any pen was chosen: write in its ink.
  $effect(() => {
    if (current) untrack(() => studio.adoptNoteInk());
  });
  const pen = $derived(studio.pen);
  const isHighlighter = $derived(pen.kind === ObjectKind.Highlighter);

  /** Ink is shown as it will look on this page, with its colour settings. */
  const paint = $derived<Paint>(
    current ? pagePainter(current.page, studio.settings) : (argb) => argbToRgba(argb as number),
  );
  const paper = $derived(current ? pageColour(current.page, studio.settings) : WHITE);
  const brushOf = (kind: number) => (current ? noteBrush(current.open, kind) : null);

  const previewBrush = $derived(brushOf(pen.kind));
  /**
   * The note's colours for this kind of pen, and the pen's own colour if neither they nor your
   * colours have it.
   */
  const noteSwatches = $derived.by(() => {
    const offered = current ? noteInkColours(current.open.note, isHighlighter, SWATCH_COUNT) : [];
    const isOffered = offered.includes(pen.rgb) || studio.inkColours.includes(pen.rgb);
    return isOffered ? offered : [pen.rgb, ...offered.slice(0, -1)];
  });

  let isEditingColours = $state(false);
  let colourMessage = $state('');
  let colourImport: HTMLInputElement;

  function plural(count: number, word: string): string {
    return `${count} ${word}${count === 1 ? '' : 's'}`;
  }

  /** Add colours found in `source` to yours and say what happened. */
  function addFound(found: number[], source: string) {
    if (found.length === 0) {
      colourMessage = `No colours found in ${source}. Colours are read from #rrggbb codes and GIMP palette rows.`;
      return;
    }
    const newCount = found.filter((rgb) => !studio.inkColours.includes(rgb)).length;
    const addedCount = studio.addInkColours(found);
    if (newCount === 0) {
      colourMessage = `The ${plural(found.length, 'colour')} in ${source} are already yours.`;
    } else if (addedCount < newCount) {
      colourMessage = `Added ${addedCount} of ${newCount} new colours from ${source}; you can keep ${MAX_SAVED_INK_COLOURS} at most.`;
    } else {
      colourMessage = `Added ${plural(addedCount, 'colour')} from ${source}.`;
    }
  }

  async function importColours(file: File | undefined) {
    if (!file) return;
    try {
      addFound(parseInkColours(await file.text()), file.name);
    } catch (error) {
      colourMessage = `Could not read ${file.name}: ${(error as Error).message}`;
    }
  }

  /** A theme's colours, without the one it gives pages: that is paper, not ink. */
  function addThemeColours(themeId: string) {
    const theme = studio.themes.find((candidate) => candidate.id === themeId);
    if (!theme) return;
    const inks = theme.colors.filter((colour) => colour.name !== theme.page);
    addFound(parseInkColours(inks.map((colour) => colour.hex).join('\n')), theme.name);
  }

  function swatchMenu(rgb: number): MenuEntry[] {
    const isYours = studio.inkColours.includes(rgb);
    return [
      {
        label: 'Write with this colour',
        icon: PenLine,
        action: () => {
          studio.choosePenColour(rgb);
          studio.tool = 'pen';
        },
      },
      {
        label: `Copy ${storedHex(rgb)}`,
        icon: Copy,
        action: () => void copyText(storedHex(rgb)),
      },
      'separator',
      isYours
        ? {
            label: 'Remove from your colours',
            icon: Trash2,
            danger: true,
            action: () => studio.removeInkColour(rgb),
          }
        : {
            label: 'Add to your colours',
            icon: Palette,
            action: () => studio.addInkColours([rgb]),
          },
    ];
  }

  /** A colour from the picker is added to yours and written with at once. */
  function pickColour(hex: string) {
    const rgb = parseInt(hex.slice(1), HEX_RADIX) & RGB_MASK;
    studio.addInkColours([rgb]);
    studio.choosePenColour(rgb);
    colourMessage = '';
  }

  function shownColour(rgb: number): string {
    const shown = paint((OPAQUE | rgb) >>> 0, 'ink');
    return rgbHex({ ...shown, a: 1 });
  }

  function storedHex(rgb: number): string {
    return rgbHex(argbToRgba((OPAQUE | rgb) >>> 0));
  }

  /** The colour settings can show ink in another colour than the one saved in the note. */
  const isRecoloured = $derived(shownColour(pen.rgb) !== storedHex(pen.rgb));

  const sliderValue = $derived(
    (Math.log(pen.widthMm / MIN_PEN_WIDTH_MM) / Math.log(MAX_PEN_WIDTH_MM / MIN_PEN_WIDTH_MM)) *
      SLIDER_STEPS,
  );

  function widthFromSlider(value: number): number {
    const width =
      MIN_PEN_WIDTH_MM * (MAX_PEN_WIDTH_MM / MIN_PEN_WIDTH_MM) ** (value / SLIDER_STEPS);
    return clampPenWidthMm(Math.round(width / WIDTH_STEP_MM) * WIDTH_STEP_MM || MIN_PEN_WIDTH_MM);
  }

  function saveNotebook() {
    chooseExportFormat('note');
    studio.workspace = 'edit';
    studio.sidePanelSection = 'export';
  }

  const drawnHere = $derived(current ? studio.drawnFor(current.ref.noteKey).size : 0);
</script>

{#snippet swatch(rgb: number, removes: boolean)}
  <button
    class={[
      'relative h-7 w-7 rounded-full border border-[var(--line)]',
      !removes && pen.rgb === rgb && 'ring-2 ring-primary ring-offset-2 ring-offset-base-200',
    ]}
    style:background-color={shownColour(rgb)}
    title={removes ? `Remove ${storedHex(rgb)}` : `Use ${storedHex(rgb)}`}
    aria-label={removes ? `Remove colour ${storedHex(rgb)}` : `Colour ${storedHex(rgb)}`}
    aria-pressed={removes ? undefined : pen.rgb === rgb}
    onclick={() => (removes ? studio.removeInkColour(rgb) : studio.choosePenColour(rgb))}
    {@attach menu(() => swatchMenu(rgb))}
  >
    {#if removes}
      <span
        class="absolute -right-1.5 -top-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-[var(--line)] bg-base-100"
      >
        <X size={10} />
      </span>
    {/if}
  </button>
{/snippet}

<section class="flex min-h-full flex-col gap-5">
  {#if studio.tool !== 'pen'}
    <button class="btn btn-primary btn-sm" onclick={() => (studio.tool = 'pen')}>
      <PenLine size={16} /> Pick up the pen (P)
    </button>
  {/if}
  {#if previewBrush}
    <figure>
      <div class="overflow-hidden rounded border border-[var(--line)]">
        <PenSample
          {pen}
          brush={previewBrush}
          {paint}
          {paper}
          pixelsPerUnit={CSS_PIXELS_PER_PAGE_UNIT}
          height={PREVIEW_HEIGHT}
        />
      </div>
      <figcaption class="muted mt-1">
        {WRITING_PENS.find((candidate) => candidate.kind === pen.kind)?.label},
        {pen.widthMm.toFixed(2)} mm, at 100% zoom
      </figcaption>
    </figure>
  {/if}

  <fieldset>
    <legend class="panel-heading">Pen</legend>
    <div class="pen-grid">
      {#each WRITING_PENS as option, index (option.kind)}
        {@const brush = brushOf(option.kind)}
        <button
          class={[
            'flex flex-col gap-1 rounded-md border p-1.5 text-left transition-colors',
            pen.kind === option.kind
              ? 'border-primary bg-base-100'
              : 'border-[var(--line)] hover:bg-base-100/60',
          ]}
          aria-pressed={pen.kind === option.kind}
          title={`${option.label} (${index + 1})`}
          onclick={() => studio.choosePen(option.kind)}
        >
          {#if brush}
            <span class="block overflow-hidden rounded-sm">
              <PenSample
                pen={studio.penFor(option.kind)}
                {brush}
                {paint}
                {paper}
                pixelsPerUnit={BUTTON_SAMPLE_PIXELS_PER_UNIT}
                height={BUTTON_SAMPLE_HEIGHT}
              />
            </span>
          {/if}
          <span class="flex items-center justify-between">
            {option.label}
            <kbd class="kbd muted">{index + 1}</kbd>
          </span>
        </button>
      {/each}
    </div>
  </fieldset>

  <section aria-labelledby="pen-colour-heading">
    <div class="mb-2 flex items-center gap-1">
      <h3 id="pen-colour-heading" class="panel-heading mb-0 flex-1">
        {isHighlighter ? 'Highlighter colour' : 'Ink colour'}
      </h3>
      {#if studio.inkColours.length}
        <button
          class={['btn btn-sm btn-square', isEditingColours ? 'btn-primary' : 'btn-ghost']}
          title={isEditingColours ? 'Done removing colours' : 'Choose colours to remove'}
          aria-label="Remove some of your colours"
          aria-pressed={isEditingColours}
          onclick={() => (isEditingColours = !isEditingColours)}
        >
          <Pencil size={14} />
        </button>
      {/if}
      <button
        class="btn btn-ghost btn-sm btn-square"
        title="Import colours from a file"
        aria-label="Import colours from a file"
        onclick={() => colourImport.click()}
      >
        <FileUp size={16} />
      </button>
      <input
        bind:this={colourImport}
        type="file"
        accept=".toml,.json,.txt,.css,.gpl,application/json,text/plain,text/css"
        class="hidden"
        onchange={(event) => {
          void importColours(event.currentTarget.files?.[0]);
          event.currentTarget.value = '';
        }}
      />
    </div>

    {#if noteSwatches.length}
      <p class="muted mb-2">In this notebook</p>
      <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Notebook colours">
        {#each noteSwatches as rgb (rgb)}
          {@render swatch(rgb, false)}
        {/each}
      </div>
    {/if}

    <p class="muted mb-2 mt-4">Yours</p>
    <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Your colours">
      {#each studio.inkColours as rgb (rgb)}
        {@render swatch(rgb, isEditingColours)}
      {/each}
      {#if !isEditingColours}
        <label
          class="relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-dashed border-[var(--line)]"
          title="Add a colour"
        >
          +
          <input
            type="color"
            class="absolute inset-0 cursor-pointer opacity-0"
            aria-label="Add a colour"
            value={storedHex(pen.rgb)}
            onchange={(event) => pickColour(event.currentTarget.value)}
          />
        </label>
      {/if}
    </div>
    {#if isEditingColours}
      <div class="mt-3 flex gap-2">
        <button
          class="btn btn-sm"
          onclick={() => {
            studio.clearInkColours();
            isEditingColours = false;
          }}
        >
          Remove all
        </button>
        <button class="btn btn-primary btn-sm" onclick={() => (isEditingColours = false)}>
          Done
        </button>
      </div>
    {:else}
      <select
        class="select select-sm mt-3 w-full"
        aria-label="Add a colour theme's colours"
        value=""
        onchange={(event) => {
          addThemeColours(event.currentTarget.value);
          event.currentTarget.value = '';
        }}
      >
        <option value="" disabled>Add a colour theme's colours…</option>
        {#each studio.themes as theme (theme.id)}
          <option value={theme.id}>{theme.name}</option>
        {/each}
      </select>
    {/if}
    {#if colourMessage}<p class="muted mt-2" role="status">{colourMessage}</p>{/if}
    {#if isRecoloured}
      <p class="muted mt-2">
        Shown as {shownColour(pen.rgb)} by the colour settings; saved as {storedHex(pen.rgb)}.
      </p>
    {/if}
  </section>

  <fieldset>
    <legend class="panel-heading">Width</legend>
    <div class="flex items-center gap-3">
      <input
        type="range"
        class="range range-primary range-sm flex-1"
        min="0"
        max={SLIDER_STEPS}
        step="1"
        value={sliderValue}
        aria-label="Pen width"
        oninput={(event) =>
          studio.choosePenWidth(widthFromSlider(event.currentTarget.valueAsNumber))}
      />
      <label class="flex items-center gap-1.5">
        <input
          type="number"
          class="input input-sm w-24 tabular-nums"
          min={MIN_PEN_WIDTH_MM}
          max={MAX_PEN_WIDTH_MM}
          step={WIDTH_STEP_MM}
          value={pen.widthMm}
          aria-label="Pen width in millimetres"
          oninput={(event) => {
            if (!/\.\d{3,}/.test(event.currentTarget.value)) return;
            studio.choosePenWidth(event.currentTarget.valueAsNumber);
            event.currentTarget.value = String(studio.pen.widthMm);
          }}
          onchange={(event) => {
            studio.choosePenWidth(event.currentTarget.valueAsNumber);
            event.currentTarget.value = String(studio.pen.widthMm);
          }}
        />
        mm
      </label>
    </div>
    <p class="muted mt-2.5">
      <kbd class="kbd">[</kbd> and <kbd class="kbd">]</kbd> change it while you write.
    </p>
  </fieldset>

  <label class="flex cursor-pointer items-start gap-2">
    <input
      type="checkbox"
      class="toggle toggle-primary toggle-sm mt-0.5"
      checked={studio.fingerWrites}
      onchange={(event) => studio.setFingerWrites(event.currentTarget.checked)}
    />
    <span>
      Write with fingers too
      <span class="muted block">Otherwise a finger moves the page and a stylus writes.</span>
    </span>
  </label>

  <section class="mt-auto space-y-3 border-t border-[var(--line)] pt-4">
    <p class="muted">
      {#if drawnHere}
        {plural(drawnHere, 'new stroke')} in this notebook, kept in the save folder as you write.
      {:else}
        New strokes are kept in the save folder as you write.
      {/if}
    </p>
    {#if current}
      <EditsStatus noteKeys={[current.ref.noteKey]} />
    {/if}
    <button class="btn btn-sm w-full" onclick={saveNotebook}>
      <Save size={16} /> Save notebook…
    </button>
  </section>
</section>

<style>
  .pen-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.375rem;
  }

  @container (max-width: 24rem) {
    .pen-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @container (max-width: 17.5rem) {
    .pen-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
