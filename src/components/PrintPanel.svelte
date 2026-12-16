<script lang="ts">
  import { Download, Link, Printer, RotateCcw, Unlink } from '@lucide/svelte';
  import { studio } from '../lib/studio.svelte';
  import { IS_WEB } from '../lib/platform';
  import type { PrintMode } from '../lib/edit/color';
  import { exportPrintPdf, saveToDisk, type ExportPage } from '../lib/export';
  import { desktop } from '../lib/desktop/api';
  import type { Margins, Orientation, PaperSize, Scaling } from '../lib/print/layout';
  import { APP_SLUG } from '../lib/brand';
  import PanelExpandButton from './PanelExpandButton.svelte';
  import ResizablePanel from './ResizablePanel.svelte';
  import ExportEditsChoice from './ExportEditsChoice.svelte';

  const PAPERS: { id: PaperSize; label: string }[] = [
    { id: 'a4', label: 'A4' },
    { id: 'a5', label: 'A5' },
    { id: 'a3', label: 'A3' },
    { id: 'letter', label: 'US Letter' },
    { id: 'legal', label: 'US Legal' },
    { id: 'note', label: 'Same as the page' },
  ];
  const ORIENTATIONS: { id: Orientation; label: string }[] = [
    { id: 'auto', label: 'Auto' },
    { id: 'portrait', label: 'Portrait' },
    { id: 'landscape', label: 'Landscape' },
  ];
  const SCALINGS: { id: Scaling; label: string; title: string }[] = [
    { id: 'shrink', label: 'Shrink', title: 'Shrink pages that do not fit; never enlarge' },
    { id: 'fit', label: 'Fit', title: 'Scale every page to fill the space inside the margins' },
    { id: 'actual', label: '100%', title: 'Actual size; may cut off at the paper edge' },
  ];
  const COLOR_MODES: { id: PrintMode; label: string; title: string }[] = [
    { id: 'colour', label: 'Colour', title: 'As in the editor' },
    { id: 'greyscale', label: 'Grey', title: 'Greys of the same lightness' },
    { id: 'print', label: 'Print', title: 'Greys on white; light ink on dark pages prints dark' },
    { id: 'black', label: 'Black', title: 'Black ink on white; highlighters light grey' },
  ];
  const MARGIN_SIDES: { side: keyof Margins; label: string }[] = [
    { side: 'top', label: 'Top' },
    { side: 'bottom', label: 'Bottom' },
    { side: 'left', label: 'Left' },
    { side: 'right', label: 'Right' },
  ];
  const MAX_MARGIN = 60;

  const initialMargins = Object.values(studio.print.margins);
  let linkMargins = $state(initialMargins.every((margin) => margin === initialMargins[0]));
  let busy = $state(false);
  let progress = $state(0);
  let stage = $state('');
  let problems = $state<string[]>([]);

  const pages = $derived(
    studio.pages
      .filter((ref) => ref.included)
      .flatMap((ref): ExportPage[] => {
        const open = studio.note(ref.noteKey);
        if (!open) return [];
        const { open: source, removed } = studio.exportSource(open);
        return [{ open: source, pageIndex: ref.pageIndex, removed }];
      }),
  );
  const keepsPageColor = $derived(
    studio.print.colorMode === 'colour' || studio.print.colorMode === 'greyscale',
  );

  // Remember the settings for next time.
  $effect(() => {
    void $state.snapshot(studio.print);
    studio.storePrintSettings();
  });

  function setMargin(side: keyof Margins, value: number) {
    if (!Number.isFinite(value)) return;
    const clamped = Math.min(Math.max(value, 0), MAX_MARGIN);
    if (linkMargins) {
      studio.print.margins = { top: clamped, right: clamped, bottom: clamped, left: clamped };
    } else {
      studio.print.margins[side] = clamped;
    }
  }

  async function makePdf() {
    const baseName = studio.shownNotes[0]?.fileName.replace(/\.note$/i, '') ?? APP_SLUG;
    return exportPrintPdf(
      studio.geometry,
      pages,
      $state.snapshot(studio.settings),
      $state.snapshot(studio.print),
      baseName,
      (fraction, text) => {
        progress = fraction;
        stage = text;
      },
    );
  }

  async function run(action: 'save' | 'open') {
    busy = true;
    problems = [];
    progress = 0;
    try {
      const result = await makePdf();
      problems = result.problems;
      if (action === 'open') {
        const bytes = new Uint8Array(await result.blob.arrayBuffer());
        await desktop().openWithSystem(result.fileName, bytes);
      } else {
        await saveToDisk(result.blob, result.fileName, {
          extension: 'pdf',
          description: 'PDF document',
        });
      }
    } catch (error) {
      problems = [`Could not make the PDF: ${(error as Error).message}`];
    } finally {
      busy = false;
    }
  }
</script>

<ResizablePanel
  panel="sidePanel"
  side="right"
  label="Print settings"
  class="border-l border-[var(--line)] bg-base-200"
>
  <header class="flex h-10 shrink-0 items-center gap-1 px-3">
    <h2 class="flex-1 font-semibold">Print</h2>
    <PanelExpandButton />
    <button
      class="btn btn-ghost btn-xs btn-square"
      title="Reset print settings"
      aria-label="Reset print settings"
      onclick={() => studio.resetPrintSettings()}
    >
      <RotateCcw size={14} />
    </button>
  </header>
  <div class="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-4">
    {#if !IS_WEB}
      <ExportEditsChoice disabled={busy} />
    {/if}
    <div>
      <h3 class="panel-heading">Paper</h3>
      <select
        class="select select-sm w-full"
        bind:value={studio.print.paper}
        aria-label="Paper size"
      >
        {#each PAPERS as option (option.id)}
          <option value={option.id}>{option.label}</option>
        {/each}
      </select>
      {#if studio.print.paper !== 'note'}
        <div class="join mt-2 w-full" role="radiogroup" aria-label="Orientation">
          {#each ORIENTATIONS as option (option.id)}
            <input
              type="radio"
              class="btn btn-xs join-item flex-1"
              name="orientation"
              aria-label={option.label}
              value={option.id}
              bind:group={studio.print.orientation}
            />
          {/each}
        </div>
        <div class="join mt-2 w-full" role="radiogroup" aria-label="Scale">
          {#each SCALINGS as option (option.id)}
            <input
              type="radio"
              class="btn btn-xs join-item flex-1"
              name="scaling"
              aria-label={option.label}
              title={option.title}
              value={option.id}
              bind:group={studio.print.scaling}
            />
          {/each}
        </div>
      {/if}
    </div>

    <div>
      <div class="mb-2 flex items-center">
        <h3 class="panel-heading mb-0 flex-1">Margins (mm)</h3>
        <button
          class={['btn btn-xs btn-square', linkMargins ? 'btn-primary' : 'btn-ghost']}
          title={linkMargins ? 'Same on all sides' : 'Each side separately'}
          aria-label="Same margin on all sides"
          aria-pressed={linkMargins}
          onclick={() => (linkMargins = !linkMargins)}
        >
          {#if linkMargins}<Link size={14} />{:else}<Unlink size={14} />{/if}
        </button>
      </div>
      {#if linkMargins}
        <input
          type="number"
          class="input input-sm w-full"
          min="0"
          max={MAX_MARGIN}
          step="1"
          aria-label="Margin"
          value={studio.print.margins.top}
          onchange={(event) => setMargin('top', event.currentTarget.valueAsNumber)}
        />
      {:else}
        <div class="grid grid-cols-2 gap-2">
          {#each MARGIN_SIDES as { side, label } (side)}
            <label class="flex items-center gap-2">
              <span class="w-11">{label}</span>
              <input
                type="number"
                class="input input-sm min-w-0 flex-1"
                min="0"
                max={MAX_MARGIN}
                step="1"
                value={studio.print.margins[side]}
                onchange={(event) => setMargin(side, event.currentTarget.valueAsNumber)}
              />
            </label>
          {/each}
        </div>
      {/if}
    </div>

    <div>
      <h3 class="panel-heading">Colours</h3>
      <div class="join w-full" role="radiogroup" aria-label="Colours">
        {#each COLOR_MODES as option (option.id)}
          <input
            type="radio"
            class="btn btn-xs join-item flex-1"
            name="print-colours"
            aria-label={option.label}
            title={option.title}
            value={option.id}
            bind:group={studio.print.colorMode}
          />
        {/each}
      </div>
    </div>

    <div class="space-y-1">
      <h3 class="panel-heading">Include</h3>
      <label class="flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          class="toggle toggle-sm toggle-primary"
          bind:checked={studio.print.trim}
        />
        Trim to the writing
      </label>
      <label
        class={['flex cursor-pointer items-center gap-2', !keepsPageColor && 'opacity-50']}
        title={keepsPageColor ? undefined : 'This colour mode prints on white'}
      >
        <input
          type="checkbox"
          class="toggle toggle-sm toggle-primary"
          bind:checked={studio.print.pageColor}
          disabled={!keepsPageColor}
        />
        Page colour
      </label>
      <label class="flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          class="toggle toggle-sm toggle-primary"
          bind:checked={studio.print.template}
        />
        Template
      </label>
      <label class="flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          class="toggle toggle-sm toggle-primary"
          bind:checked={studio.print.pageNumbers}
        />
        Page numbers
      </label>
    </div>

    <div>
      <h3 class="panel-heading">Ink weight</h3>
      <div class="flex items-center gap-2">
        <input
          type="range"
          class="range range-xs range-primary flex-1"
          min="0.5"
          max="3"
          step="0.05"
          bind:value={studio.print.inkScale}
          aria-label="Ink weight"
        />
        <span class="w-10 text-right tabular-nums">×{studio.print.inkScale.toFixed(2)}</span>
      </div>
    </div>
  </div>

  <div class="space-y-2 border-t border-[var(--line)] p-3">
    {#if busy}
      <progress class="progress progress-primary w-full" value={progress} max="1"></progress>
      <p class="muted">{stage}</p>
    {/if}
    {#if problems.length}
      <details open={problems.length < 3}>
        <summary class="text-warning cursor-pointer">
          {problems.length} problem{problems.length === 1 ? '' : 's'}
        </summary>
        <ul class="mt-1 max-h-32 list-disc overflow-y-auto pl-4">
          {#each problems as problem, index (index)}
            <li>{problem}</li>
          {/each}
        </ul>
      </details>
    {/if}
    <div class="flex gap-2">
      <button
        class="btn btn-primary btn-sm flex-1"
        onclick={() => run('save')}
        disabled={busy || pages.length === 0}
      >
        <Download size={16} /> Save PDF
      </button>
      <button
        class="btn btn-sm flex-1"
        title="Open the PDF in your PDF viewer to print it"
        onclick={() => run('open')}
        disabled={busy || pages.length === 0}
      >
        <Printer size={16} /> Print
      </button>
    </div>
  </div>
</ResizablePanel>
