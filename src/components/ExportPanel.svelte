<script lang="ts" module>
  import type { PrintMode } from '../lib/edit/color';
  import type { ExportFormat } from '../lib/export';

  /** Page formats draw the chosen pages; `note` writes whole notebooks back as `.note` files. */
  type PanelFormat = ExportFormat | 'note';

  // Kept at module level so the choices survive switching panel sections.
  const choices = $state({
    format: 'pdf' as PanelFormat,
    colorMode: 'colour' as PrintMode,
    dpi: 300,
    svgLayers: true,
    deleteHidden: false,
  });

  /** Open the panel on a format, as the write panel's "Save notebook" does. */
  export function chooseExportFormat(format: PanelFormat): void {
    choices.format = format;
  }

  /** Make sure a page format is chosen, for "Export these pages". */
  export function choosePageFormat(): void {
    if (choices.format === 'note') choices.format = 'pdf';
  }
</script>

<script lang="ts">
  import { FolderDown, TriangleAlert } from '@lucide/svelte';
  import { studio } from '../lib/studio.svelte';
  import { IS_WEB } from '../lib/platform';
  import {
    exportFileKind,
    exportNoteFiles,
    exportPages,
    type ExportPage,
    type ExportResult,
  } from '../lib/export';
  import { saveToDisk } from '../lib/saveFile';
  import { planNoteEdits } from '../lib/edit/noteEdits';
  import { formatPageRange, PageRangeError, parsePageRange } from '../lib/pageRange';
  import { hasTemplatePicture } from '../lib/render/scene';
  import { APP_NAME, APP_SLUG } from '../lib/brand';
  import { KNOWN_APP_VERSION } from '../lib/format/formatVersion';
  import EditsStatus from './EditsStatus.svelte';
  import ExportEditsChoice from './ExportEditsChoice.svelte';

  const FORMATS: { format: PanelFormat; label: string; description: string }[] = [
    {
      format: 'pdf',
      label: 'PDF',
      description: 'Vector, one page per note page. For paper, use Print.',
    },
    {
      format: 'png',
      label: 'PNG',
      description: 'Images at any resolution; a zip for several pages.',
    },
    { format: 'svg', label: 'SVG', description: 'Editable vector drawing.' },
    { format: 'json', label: 'JSON', description: 'Decoded strokes, points and timing.' },
    {
      format: 'note',
      label: '.note',
      description: 'The whole notebook with your changes, to open in StarNote again.',
    },
  ];
  const COLOR_MODES: { mode: PrintMode; label: string; title: string }[] = [
    { mode: 'colour', label: 'Colour', title: 'As in the editor' },
    { mode: 'greyscale', label: 'Grey', title: 'Greys of the same lightness' },
    { mode: 'print', label: 'Print', title: 'Greys on white; light ink on dark pages turns dark' },
    { mode: 'black', label: 'Black', title: 'Black ink on white; highlighters light grey' },
  ];
  const DPI_CHOICES = [150, 300, 600];
  const MIN_DPI = 36;
  const MAX_DPI = 1200;

  let baseName = $state(studio.shownNotes[0]?.fileName.replace(/\.note$/i, '') ?? APP_SLUG);
  let rangeText = $state('');
  let rangeError = $state('');
  let busy = $state(false);
  let progress = $state(0);
  let stage = $state('');
  let problems = $state<string[]>([]);
  let finished = $state('');

  const selectedPositions = $derived(
    studio.pages.flatMap((ref, position) => (ref.included ? [position] : [])),
  );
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
  const availableFormats = $derived(
    IS_WEB ? FORMATS.filter((option) => option.format !== 'note') : FORMATS,
  );
  const description = $derived(
    availableFormats.find((option) => option.format === choices.format) ?? availableFormats[0],
  );
  const writesNotes = $derived(choices.format === 'note');
  /** Notebooks from a StarNote version whose format the writer has not been checked against. */
  const unsupportedNotes = $derived(studio.shownNotes.filter((open) => !open.note.format.canSave));
  /** Notebooks read from a sync folder, written as a new .note when saved. */
  const syncedNotes = $derived(studio.shownNotes.filter((open) => open.origin.kind === 'sync'));

  // What a .note export would write, previewed as the editor changes.
  const notePreview = $derived.by(() => {
    if (!writesNotes) return null;
    const settings = studio.settings;
    const total = (deleteHidden: boolean) =>
      studio.shownNotes
        .map((open) => {
          const source = studio.exportSource(open);
          return planNoteEdits(
            source.open.note,
            settings,
            source.removed,
            { deleteHidden },
            source.drawn,
            source.edited,
          ).summary;
        })
        .reduce(
          (sum, summary) => ({
            added: sum.added + summary.added,
            deleted: sum.deleted + summary.deleted,
            moved: sum.moved + summary.moved,
            recoloured: sum.recoloured + summary.recoloured,
            pagesRecoloured: sum.pagesRecoloured + summary.pagesRecoloured,
            objectsNotRecoloured: sum.objectsNotRecoloured + summary.objectsNotRecoloured,
          }),
          {
            added: 0,
            deleted: 0,
            moved: 0,
            recoloured: 0,
            pagesRecoloured: 0,
            objectsNotRecoloured: 0,
          },
        );
    const withoutHidden = total(false);
    const withHidden = total(true);
    return {
      chosen: choices.deleteHidden ? withHidden : withoutHidden,
      hiddenByFilters: withHidden.deleted - withoutHidden.deleted,
    };
  });

  /** Editor changes that are views of the notebook and are not written into it. */
  const notSaved = $derived.by(() => {
    const settings = studio.settings;
    // Deleted pages leave gaps; only pages out of their notebook order count as reordered.
    const reordered = studio.shownNotes.some((open) => {
      const order = studio.pages
        .filter((ref) => ref.noteKey === open.key)
        .map((ref) => ref.pageIndex);
      return order.some((pageIndex, position) => position > 0 && pageIndex < order[position - 1]);
    });
    return [
      settings.template.mode !== 'original' && 'the replaced template',
      !settings.show.template && 'the hidden template background',
      !settings.show.coverPictures &&
        studio.shownNotes.some((open) =>
          open.note.pages.some((page) => hasTemplatePicture(page)),
        ) &&
        'the hidden cover pictures',
      !settings.show.pageColor && 'the hidden page colour',
      !settings.show.pdf &&
        studio.shownNotes.some((open) => open.note.pages.some((page) => page.pdf !== null)) &&
        'the hidden PDF pages',
      settings.widthScale !== 1 && 'the stroke width',
      settings.crop.enabled && 'cropping',
      reordered && 'the page order',
    ].filter((item): item is string => typeof item === 'string');
  });

  /** Pages deleted from the page list; the notebook keeps them. */
  const deletedPages = $derived(
    studio.shownNotes.reduce((sum, open) => sum + studio.deletedPageCount(open.key), 0),
  );

  function plural(count: number, word: string): string {
    return `${count} ${word}${count === 1 ? '' : 's'}`;
  }

  // Show the selection as range text whenever it changes (from here or the page list).
  $effect(() => {
    rangeText = formatPageRange(selectedPositions);
    rangeError = '';
  });

  function selectPositions(positions: Iterable<number>) {
    const wanted = new Set(positions);
    studio.pages.forEach((ref, position) => (ref.included = wanted.has(position)));
  }

  function applyRange() {
    try {
      selectPositions(parsePageRange(rangeText, studio.pages.length));
    } catch (error) {
      if (!(error instanceof PageRangeError)) throw error;
      rangeError = error.message;
    }
  }

  /** Writing is synchronous; a short pause first lets the progress bar appear. */
  async function saveNotes(settings: typeof studio.settings): Promise<ExportResult> {
    stage = 'Writing notebooks';
    await new Promise((resolve) => setTimeout(resolve));
    return exportNoteFiles(
      studio.shownNotes.map((open) => studio.exportSource(open)),
      settings,
      { baseName, deleteHidden: choices.deleteHidden },
    );
  }

  function exportSelectedPages(settings: typeof studio.settings, format: ExportFormat) {
    return exportPages(
      studio.geometry,
      pages,
      { ...settings, color: { ...settings.color, printMode: choices.colorMode } },
      {
        format,
        dpi: Math.min(Math.max(choices.dpi, MIN_DPI), MAX_DPI),
        svgLayers: choices.svgLayers,
        baseName,
      },
      (fraction, text) => {
        progress = fraction;
        stage = text;
      },
    );
  }

  /** Files the export makes: pages, or whole notebooks for .note. */
  const fileCount = $derived(writesNotes ? studio.shownNotes.length : pages.length);
  const outputKind = $derived(exportFileKind(choices.format, fileCount));
  const canRun = $derived(
    !busy &&
      (writesNotes
        ? studio.shownNotes.length > 0 && unsupportedNotes.length === 0
        : pages.length > 0),
  );

  /** Export, then ask where to save the file and write it there. */
  async function run() {
    const format = choices.format;
    const kind = exportFileKind(format, fileCount);
    busy = true;
    problems = [];
    finished = '';
    progress = 0;
    const settings = $state.snapshot(studio.settings);
    // The edits the notebooks hold when they are written, kept before any new stroke arrives.
    const savedRevisions = studio.shownNotes.map((open): [string, number] => [
      open.key,
      studio.revisions[open.key] ?? 0,
    ]);
    try {
      const result =
        format === 'note' ? await saveNotes(settings) : await exportSelectedPages(settings, format);
      problems = result.problems;
      const size = `${(result.blob.size / 1e6).toFixed(1)} MB`;
      stage = 'Choosing where to save';
      const path = await saveToDisk(result.blob, result.fileName, kind);
      if (!path) return;
      finished = `Saved ${path} (${size}).`;
      if (format === 'note') {
        for (const [noteKey, revision] of savedRevisions) studio.markSaved(noteKey, revision);
      }
    } catch (error) {
      problems = [`Export failed: ${(error as Error).message}.`];
    } finally {
      busy = false;
    }
  }
</script>

<section class="flex min-h-full flex-col gap-5">
  <fieldset disabled={busy}>
    <legend class="panel-heading">Format</legend>
    <div class="join flex" role="radiogroup" aria-label="Format">
      {#each availableFormats as option (option.format)}
        <input
          type="radio"
          class="btn btn-sm join-item flex-1"
          name="export-format"
          aria-label={option.label}
          value={option.format}
          bind:group={choices.format}
        />
      {/each}
    </div>
    <p class="muted mt-1.5">{description.description}</p>
  </fieldset>

  {#if !IS_WEB}
    <ExportEditsChoice disabled={busy} />
  {/if}

  {#if writesNotes && notePreview}
    <fieldset disabled={busy}>
      <legend class="panel-heading">Saved into the notebook</legend>
      {#if unsupportedNotes.length}
        <p class="mb-3 flex gap-2">
          <TriangleAlert size={16} class="shrink-0 text-warning" aria-hidden="true" />
          <span>
            {unsupportedNotes.map((open) => open.fileName).join(', ')}
            {unsupportedNotes.length === 1 ? 'was' : 'were'} saved by a StarNote newer than
            {KNOWN_APP_VERSION}. Saving as .note is turned off until {APP_NAME} has been checked against
            that version; Info lists what changed. Other formats still work.
          </span>
        </p>
      {/if}
      {#if syncedNotes.length}
        <p class="muted mb-3">
          {syncedNotes.map((open) => open.fileName).join(', ')}
          {syncedNotes.length === 1 ? 'comes' : 'come'} from the StarNote sync folder. The saved .note
          is written from the folder as it is now, with the title and page order of the newest backup
          in your StarNote folder; the sync folder itself is not changed.
        </p>
      {/if}
      {#if notePreview.chosen.added + notePreview.chosen.deleted + notePreview.chosen.moved + notePreview.chosen.recoloured + notePreview.chosen.pagesRecoloured === 0}
        <p class="muted">
          {#if studio.exportEdits === 'drive'}
            Nothing changes: the notebook is saved as StarNote has it, without the edits made here.
          {:else}
            Nothing has changed yet. Write, erase strokes or change colours, then save the notebook.
          {/if}
        </p>
      {:else}
        <ul class="list-disc space-y-0.5 pl-5">
          {#if notePreview.chosen.added}
            <li>{plural(notePreview.chosen.added, 'new stroke')} added</li>
          {/if}
          {#if notePreview.chosen.deleted}
            <li>{plural(notePreview.chosen.deleted, 'object')} removed</li>
          {/if}
          {#if notePreview.chosen.moved}
            <li>{plural(notePreview.chosen.moved, 'object')} moved or resized</li>
          {/if}
          {#if notePreview.chosen.recoloured}
            <li>{plural(notePreview.chosen.recoloured, 'object')} in new colours</li>
          {/if}
          {#if notePreview.chosen.pagesRecoloured}
            <li>
              {plural(notePreview.chosen.pagesRecoloured, 'page')} with new page or dot colours
            </li>
          {/if}
        </ul>
      {/if}
      {#if notePreview.hiddenByFilters}
        <label class="mt-3 flex cursor-pointer items-start gap-2">
          <input
            type="checkbox"
            class="checkbox checkbox-primary checkbox-sm mt-0.5"
            bind:checked={choices.deleteHidden}
          />
          <span>
            Also remove the {plural(notePreview.hiddenByFilters, 'object')} hidden by filters
          </span>
        </label>
      {/if}
      {#if notePreview.chosen.objectsNotRecoloured}
        <p class="muted mt-3">
          {plural(notePreview.chosen.objectsNotRecoloured, 'object')} keep some old colours: tags, excerpts
          and coloured words in text boxes are stored where this app does not write.
        </p>
      {/if}
      {#if notSaved.length}
        <p class="muted mt-3">
          Not saved, because a notebook cannot hold it: {notSaved.join(', ')}.
        </p>
      {/if}
      {#if deletedPages}
        <p class="muted mt-3">
          The {plural(deletedPages, 'deleted page')} stay in the notebook; deleting only leaves pages
          out of the view, page exports and printing.
        </p>
      {/if}
      <p class="mt-3 flex gap-2">
        <TriangleAlert size={16} class="shrink-0 text-warning" aria-hidden="true" />
        <span>
          The file keeps the notebook's ID, so StarNote may treat it as the same notebook when you
          import it. Keep your original export as a backup.
        </span>
      </p>
    </fieldset>
  {/if}

  {#if writesNotes && studio.shownNotes.length}
    <fieldset>
      <legend class="panel-heading">Your edits</legend>
      <EditsStatus noteKeys={studio.shownNotes.map((open) => open.key)} />
    </fieldset>
  {/if}

  {#if !writesNotes}
    <fieldset disabled={busy}>
      <legend class="panel-heading">
        Pages <span class="font-normal normal-case">· {pages.length} of {studio.pages.length}</span>
      </legend>
      <div class="mb-2 flex gap-1">
        <button class="btn btn-xs" onclick={() => selectPositions(studio.pages.keys())}>All</button>
        <button class="btn btn-xs" onclick={() => selectPositions([])}>None</button>
        <button class="btn btn-xs" onclick={() => selectPositions([studio.currentPage])}>
          This page
        </button>
      </div>
      <input
        class={['input input-sm w-full', rangeError && 'input-error']}
        placeholder="e.g. 1-3, 6, 9-"
        aria-label="Page range"
        aria-invalid={rangeError !== ''}
        bind:value={rangeText}
        onkeydown={(event) => event.key === 'Enter' && applyRange()}
        onblur={applyRange}
      />
      {#if rangeError}<p class="mt-1 text-error">{rangeError}</p>{/if}
      <div class="mt-2 flex flex-wrap gap-1">
        {#each studio.pages as ref, position (`${ref.noteKey}/${ref.pageIndex}`)}
          <button
            class={[
              'btn btn-xs min-w-8 tabular-nums',
              ref.included ? 'btn-primary' : 'btn-ghost border-[var(--line)]',
              position === studio.currentPage && 'ring-1 ring-secondary',
            ]}
            title={studio.pageLabel(ref)}
            aria-label={`Export ${studio.pageLabel(ref)}`}
            aria-pressed={ref.included}
            onclick={() => (ref.included = !ref.included)}
          >
            {position + 1}
          </button>
        {/each}
      </div>
    </fieldset>
  {/if}

  {#if choices.format !== 'json' && !writesNotes}
    <fieldset disabled={busy}>
      <legend class="panel-heading">Colours</legend>
      <div class="join flex" role="radiogroup" aria-label="Colours">
        {#each COLOR_MODES as option (option.mode)}
          <input
            type="radio"
            class="btn btn-sm join-item flex-1"
            name="export-colours"
            aria-label={option.label}
            title={option.title}
            value={option.mode}
            bind:group={choices.colorMode}
          />
        {/each}
      </div>
    </fieldset>
  {/if}

  {#if choices.format === 'png'}
    <fieldset disabled={busy}>
      <legend class="panel-heading">Resolution</legend>
      <div class="flex items-center gap-2">
        <select
          class="select select-sm w-28"
          aria-label="Resolution preset"
          value={DPI_CHOICES.includes(choices.dpi) ? String(choices.dpi) : 'custom'}
          onchange={(event) => {
            const value = event.currentTarget.value;
            if (value !== 'custom') choices.dpi = Number(value);
          }}
        >
          {#each DPI_CHOICES as choice (choice)}
            <option value={String(choice)}>{choice} dpi</option>
          {/each}
          <option value="custom">Other</option>
        </select>
        <input
          type="number"
          class="input input-sm w-24"
          aria-label="Resolution in dpi"
          min={MIN_DPI}
          max={MAX_DPI}
          step="1"
          bind:value={choices.dpi}
        />
        dpi
      </div>
    </fieldset>
  {/if}

  {#if choices.format === 'svg'}
    <label
      class="flex cursor-pointer items-center gap-2"
      title="Groups strokes by pen, so different pens no longer interleave in writing order"
    >
      <input
        type="checkbox"
        class="toggle toggle-primary toggle-sm"
        bind:checked={choices.svgLayers}
        disabled={busy}
      />
      One layer per pen
    </label>
  {/if}

  <label class="block">
    <span class="panel-heading block">File name</span>
    <input class="input input-sm w-full" bind:value={baseName} disabled={busy} />
  </label>

  <div class="mt-auto space-y-2">
    {#if busy}
      <progress class="progress progress-primary w-full" value={progress} max="1"></progress>
      <p class="muted">{stage}</p>
    {/if}
    {#if finished}<p class="text-success">{finished}</p>{/if}
    {#if problems.length}
      <details class="" open={problems.length < 4}>
        <summary class="cursor-pointer text-warning">
          {problems.length} problem{problems.length === 1 ? '' : 's'}
        </summary>
        <ul class="mt-1 max-h-40 list-disc overflow-y-auto pl-5">
          {#each problems as problem, index (index)}
            <li>{problem}</li>
          {/each}
        </ul>
      </details>
    {/if}
    <div class="flex gap-1.5">
      <button class="btn btn-primary min-w-0 flex-1" onclick={run} disabled={!canRun}>
        <FolderDown size={18} />
        <span class="truncate">
          {#if writesNotes}
            Save {plural(studio.shownNotes.length, 'notebook')}…
          {:else}
            Save {plural(pages.length, 'page')}…
          {/if}
        </span>
      </button>
    </div>
    <p class="muted">
      Makes one {outputKind.description} (.{outputKind.extension}), then asks where to save it.
    </p>
  </div>
</section>
