<script lang="ts">
  import { studio } from '../lib/studio.svelte';
  import {
    DEFAULT_TEMPLATE_SPACING,
    MAX_TEMPLATE_COUNT,
    MIN_TEMPLATE_LINES,
    PAGE_UNITS_PER_MM,
    type TemplateMode,
    type TemplateSizing,
  } from '../lib/edit/settings';

  const TEMPLATE_MODES: { mode: TemplateMode; label: string }[] = [
    { mode: 'original', label: 'As in the note' },
    { mode: 'none', label: 'Blank' },
    { mode: 'dots', label: 'Dots' },
    { mode: 'lines', label: 'Ruled lines' },
    { mode: 'grid', label: 'Grid of boxes' },
  ];
  const MIN_SPACING_MM = 2;
  const MAX_SPACING_MM = 30;
  const MAX_MARGIN_MM = 50;

  const template = $derived(studio.settings.template);
  const mode = $derived(template.mode);
  const isPattern = $derived(mode === 'dots' || mode === 'lines' || mode === 'grid');
  const usesCount = $derived(isPattern && mode !== 'dots' && template.sizing === 'count');

  /** The current page's own dot spacing, or the app default on a page that has none. */
  const noteSpacing = $derived.by(() => {
    const page = studio.current?.page;
    const layout = page?.template?.properties.layoutType;
    const isDotted = layout === 'LayoutDotted' || layout === 'LayoutFittedDotted';
    return isDotted
      ? (page?.template?.spacing ?? DEFAULT_TEMPLATE_SPACING)
      : DEFAULT_TEMPLATE_SPACING;
  });

  function spacingMm(value: number): string {
    return (value / PAGE_UNITS_PER_MM).toFixed(1);
  }

  function setSpacing(axis: 'horizontal' | 'vertical', valueMm: number) {
    if (!Number.isFinite(valueMm)) return;
    const clamped = Math.min(Math.max(valueMm, MIN_SPACING_MM), MAX_SPACING_MM);
    template.spacing[axis] = clamped * PAGE_UNITS_PER_MM;
  }

  function setBothSpacing(valueMm: number) {
    if (!Number.isFinite(valueMm)) return;
    const clamped = Math.min(Math.max(valueMm, MIN_SPACING_MM), MAX_SPACING_MM);
    const value = clamped * PAGE_UNITS_PER_MM;
    template.spacing.horizontal = value;
    template.spacing.vertical = value;
  }

  function setCount(key: 'lines' | 'columns' | 'rows', value: number) {
    if (!Number.isFinite(value)) return;
    const minimum = key === 'lines' ? MIN_TEMPLATE_LINES : 1;
    template.count[key] = Math.min(Math.max(Math.round(value), minimum), MAX_TEMPLATE_COUNT);
  }

  /** Start from the number of gaps this page's current spacing would make. */
  function fitCountsToPage() {
    const page = studio.current?.page;
    if (!page) return;
    const horizontal = template.useNoteSpacing ? noteSpacing : template.spacing.horizontal;
    const vertical = template.useNoteSpacing ? noteSpacing : template.spacing.vertical;
    template.count.columns = Math.min(
      Math.max(Math.round(page.width / Math.max(horizontal, 1)), 1),
      MAX_TEMPLATE_COUNT,
    );
    template.count.rows = Math.min(
      Math.max(Math.round(page.height / Math.max(vertical, 1)), 1),
      MAX_TEMPLATE_COUNT,
    );
    template.count.lines = Math.min(
      Math.max(Math.round(page.height / Math.max(vertical, 1)) + 1, MIN_TEMPLATE_LINES),
      MAX_TEMPLATE_COUNT,
    );
  }

  function chooseSizing(sizing: TemplateSizing) {
    template.sizing = sizing;
    if (sizing === 'count') fitCountsToPage();
  }

  function setMarginMm(value: number) {
    if (!Number.isFinite(value)) return;
    studio.settings.crop.margin = Math.min(Math.max(value, 0), MAX_MARGIN_MM) * PAGE_UNITS_PER_MM;
  }
</script>

<section class="space-y-5">
  <div>
    <h3 class="panel-heading">Template</h3>
    <select class="select select-sm w-full" bind:value={template.mode}>
      {#each TEMPLATE_MODES as option (option.mode)}
        <option value={option.mode}>{option.label}</option>
      {/each}
    </select>
    <p class="muted mt-1.5 leading-normal">
      {#if mode === 'original'}
        The page's own template and spacing. Full-page cover pictures are separate in Show and hide.
      {:else if mode === 'dots'}
        Dots use the horizontal and vertical spacing below. Full-page cover pictures are separate in
        Show and hide.
      {:else if isPattern}
        Changes the ruled lines or grid behind the page. Spacing uses the gaps you choose; Number
        fits the chosen count from edge to edge. Empty edge margins only appear when a spacing does
        not divide the page evenly. Full-page cover pictures are separate in Show and hide.
      {:else}
        No template background. Full-page cover pictures are separate in Show and hide.
      {/if}
    </p>

    {#if mode === 'original'}
      <label class="mt-2 flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          class="checkbox checkbox-primary checkbox-sm"
          checked={template.useNoteSpacing}
          onchange={(event) => (template.useNoteSpacing = event.currentTarget.checked)}
        />
        Use the note's spacing
      </label>
      {#if !template.useNoteSpacing}
        <label class="mt-2 flex items-center gap-2">
          Spacing
          <input
            type="number"
            class="input input-sm w-20"
            min={MIN_SPACING_MM}
            max={MAX_SPACING_MM}
            step="0.1"
            value={spacingMm(template.spacing.horizontal)}
            onchange={(event) => setBothSpacing(event.currentTarget.valueAsNumber)}
          />
          mm
        </label>
      {/if}
    {:else if isPattern}
      {#if mode !== 'dots'}
        <div class="join mt-2 w-full" role="radiogroup" aria-label="Size by">
          <input
            type="radio"
            class="btn btn-sm join-item flex-1"
            name="template-sizing"
            aria-label="Spacing"
            value="spacing"
            checked={template.sizing === 'spacing'}
            onchange={() => chooseSizing('spacing')}
          />
          <input
            type="radio"
            class="btn btn-sm join-item flex-1"
            name="template-sizing"
            aria-label="Number"
            value="count"
            checked={template.sizing === 'count'}
            onchange={() => chooseSizing('count')}
          />
        </div>
      {/if}

      {#if !usesCount}
        <label class="mt-2 flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            class="checkbox checkbox-primary checkbox-sm"
            checked={template.useNoteSpacing}
            onchange={(event) => (template.useNoteSpacing = event.currentTarget.checked)}
          />
          Use the note's spacing
        </label>

        {#if !template.useNoteSpacing}
          {#if mode === 'lines'}
            <label class="mt-2 flex items-center gap-2">
              Line spacing
              <input
                type="number"
                class="input input-sm w-20"
                min={MIN_SPACING_MM}
                max={MAX_SPACING_MM}
                step="0.1"
                value={spacingMm(template.spacing.vertical)}
                onchange={(event) => setSpacing('vertical', event.currentTarget.valueAsNumber)}
              />
              mm
            </label>
          {:else if mode === 'grid'}
            <label class="mt-2 flex items-center gap-2" title="Space between vertical lines">
              Vertical line spacing
              <input
                type="number"
                class="input input-sm w-20"
                min={MIN_SPACING_MM}
                max={MAX_SPACING_MM}
                step="0.1"
                value={spacingMm(template.spacing.horizontal)}
                onchange={(event) => setSpacing('horizontal', event.currentTarget.valueAsNumber)}
              />
              mm
            </label>
            <label class="mt-2 flex items-center gap-2" title="Space between horizontal lines">
              Horizontal line spacing
              <input
                type="number"
                class="input input-sm w-20"
                min={MIN_SPACING_MM}
                max={MAX_SPACING_MM}
                step="0.1"
                value={spacingMm(template.spacing.vertical)}
                onchange={(event) => setSpacing('vertical', event.currentTarget.valueAsNumber)}
              />
              mm
            </label>
          {:else}
            <label class="mt-2 flex items-center gap-2">
              Horizontal spacing
              <input
                type="number"
                class="input input-sm w-20"
                min={MIN_SPACING_MM}
                max={MAX_SPACING_MM}
                step="0.1"
                value={spacingMm(template.spacing.horizontal)}
                onchange={(event) => setSpacing('horizontal', event.currentTarget.valueAsNumber)}
              />
              mm
            </label>
            <label class="mt-2 flex items-center gap-2">
              Vertical spacing
              <input
                type="number"
                class="input input-sm w-20"
                min={MIN_SPACING_MM}
                max={MAX_SPACING_MM}
                step="0.1"
                value={spacingMm(template.spacing.vertical)}
                onchange={(event) => setSpacing('vertical', event.currentTarget.valueAsNumber)}
              />
              mm
            </label>
          {/if}
        {/if}
      {:else if mode === 'lines'}
        <label class="mt-2 flex items-center gap-2">
          Lines
          <input
            type="number"
            class="input input-sm w-20"
            min={MIN_TEMPLATE_LINES}
            max={MAX_TEMPLATE_COUNT}
            step="1"
            value={template.count.lines}
            onchange={(event) => setCount('lines', event.currentTarget.valueAsNumber)}
          />
        </label>
      {:else if mode === 'grid'}
        <label class="mt-2 flex items-center gap-2" title="Number of columns">
          Vertical boxes
          <input
            type="number"
            class="input input-sm w-20"
            min="1"
            max={MAX_TEMPLATE_COUNT}
            step="1"
            value={template.count.columns}
            onchange={(event) => setCount('columns', event.currentTarget.valueAsNumber)}
          />
        </label>
        <label class="mt-2 flex items-center gap-2" title="Number of rows">
          Horizontal boxes
          <input
            type="number"
            class="input input-sm w-20"
            min="1"
            max={MAX_TEMPLATE_COUNT}
            step="1"
            value={template.count.rows}
            onchange={(event) => setCount('rows', event.currentTarget.valueAsNumber)}
          />
        </label>
      {/if}
    {/if}
  </div>

  <div>
    <h3 class="panel-heading">Ink width</h3>
    <div class="flex items-center gap-2">
      <input
        type="range"
        class="range range-sm range-primary flex-1"
        min="0.25"
        max="3"
        step="0.05"
        bind:value={studio.settings.widthScale}
        aria-label="Ink width multiplier"
      />
      <span class="w-12 text-right tabular-nums">×{studio.settings.widthScale.toFixed(2)}</span>
    </div>
    {#if studio.settings.widthScale !== 1}
      <button class="btn btn-ghost btn-sm mt-1.5" onclick={() => (studio.settings.widthScale = 1)}>
        Reset to ×1
      </button>
    {/if}
  </div>

  <div>
    <h3 class="panel-heading">Crop</h3>
    <label class="flex cursor-pointer items-center gap-2">
      <input
        type="checkbox"
        class="toggle toggle-sm toggle-primary"
        bind:checked={studio.settings.crop.enabled}
      />
      Crop to the writing
    </label>
    {#if studio.settings.crop.enabled}
      <label class="mt-2 flex items-center gap-2">
        Margin
        <input
          type="number"
          class="input input-sm w-20"
          min="0"
          max={MAX_MARGIN_MM}
          step="1"
          value={studio.settings.crop.margin / PAGE_UNITS_PER_MM}
          onchange={(event) => setMarginMm(event.currentTarget.valueAsNumber)}
        />
        mm
      </label>
    {/if}
  </div>
</section>
