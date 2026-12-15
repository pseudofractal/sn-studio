<script lang="ts">
  import { FileUp, TriangleAlert, X } from '@lucide/svelte';
  import { studio } from '../lib/studio.svelte';
  import { KNOWN_APP_VERSION, type FormatMarker } from '../lib/format/formatVersion';
  import { noteFonts, recordings, summarise, type RecordingInfo } from '../lib/edit/inventory';
  import type { OpenNote } from '../lib/render/scene';
  import { safeFileName } from '../lib/export';
  import { APP_NAME } from '../lib/brand';
  import { userFonts } from '../lib/userFonts.svelte';

  const openFonts = $derived(noteFonts(studio.shownNotes.map((open) => open.note)));
  let fontInput: HTMLInputElement;
  let pendingFontTarget = $state<string | undefined>(undefined);

  function pickFontFiles(targetName?: string) {
    pendingFontTarget = targetName;
    fontInput.multiple = targetName === undefined;
    fontInput.click();
  }

  const summaries = $derived(
    studio.shownNotes.map((open) => ({
      open,
      summary: summarise(open.note),
      recordings: recordings(open.note),
    })),
  );

  const MS_PER_SECOND = 1000;
  const SECONDS_PER_MINUTE = 60;

  /** Audio players play from object URLs of the files in the note; they are released here. */
  const audioUrls = new Map<string, string>();
  $effect(() => () => {
    for (const url of audioUrls.values()) URL.revokeObjectURL(url);
    audioUrls.clear();
  });

  function audioUrl(open: OpenNote, recording: RecordingInfo): string | null {
    if (!recording.path) return null;
    const key = `${open.key}/${recording.path}`;
    const existing = audioUrls.get(key);
    if (existing) return existing;
    const bytes = open.note.files.get(recording.path);
    if (!bytes) return null;
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: audioType(recording) }));
    audioUrls.set(key, url);
    return url;
  }

  function audioType(recording: RecordingInfo): string {
    const extension = recording.path?.split('.').pop()?.toLowerCase();
    if (extension === 'm4a' || extension === 'aac') return 'audio/mp4';
    if (extension === 'wav') return 'audio/wav';
    if (extension === 'ogg' || extension === 'opus') return 'audio/ogg';
    return 'audio/mpeg';
  }

  function downloadName(recording: RecordingInfo): string {
    const extension = recording.path?.split('.').pop() ?? 'mp3';
    return `${safeFileName(recording.title)}.${extension}`;
  }

  function duration(ms: number): string {
    const seconds = Math.floor(ms / MS_PER_SECOND); // as audio players show it
    const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
    return `${minutes}:${String(seconds % SECONDS_PER_MINUTE).padStart(2, '0')}`;
  }

  /** Object kinds are many numbers; only new ones are worth listing. */
  function markerValues(marker: FormatMarker): string {
    if (marker.values.length === 0) return 'not in this note';
    if (marker.id === 'objectKind') {
      const known = marker.values.length - marker.unknownValues.length;
      return marker.unknownValues.length
        ? `${known} known, new: ${marker.unknownValues.join(', ')}`
        : `${known} known`;
    }
    return marker.values.join(', ');
  }

  function date(ms: number): string {
    return new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  }
</script>

<section class="space-y-4">
  <div>
    <h3 class="panel-heading normal-case">Fonts</h3>
    <p class="muted">
      Text boxes use the default font unless you add their .ttf or .otf file here.
    </p>
    <input
      bind:this={fontInput}
      type="file"
      accept=".ttf,.otf"
      class="hidden"
      onchange={(event) => {
        const files = event.currentTarget.files;
        if (files?.length) void userFonts.addFiles(files, pendingFontTarget);
        pendingFontTarget = undefined;
        event.currentTarget.value = '';
      }}
    />

    {#if openFonts.length}
      <ul class="mt-2 space-y-1.5">
        {#each openFonts as font (font.key)}
          {@const loaded = userFonts.has(font.key)}
          <li class="flex items-center justify-between gap-2">
            <span class="min-w-0 truncate">{font.name}</span>
            {#if loaded}
              <span class="text-success shrink-0">Loaded</span>
            {:else}
              <button class="btn btn-xs shrink-0" onclick={() => pickFontFiles(font.name)}>
                Load .ttf…
              </button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}

    {#if userFonts.entries.length}
      <h4 class="mt-3 mb-1 font-semibold">Saved in this browser</h4>
      <ul class="space-y-1">
        {#each userFonts.entries as entry (entry.key)}
          <li class="flex items-center justify-between gap-2">
            <span class="min-w-0 truncate" title={entry.fileName}>
              {entry.name}
              {#if entry.fileName !== `${entry.name}.ttf`}
                <span class="muted">({entry.fileName})</span>
              {/if}
            </span>
            <button
              class="btn btn-ghost btn-xs btn-square shrink-0"
              title={`Remove ${entry.name}`}
              aria-label={`Remove ${entry.name}`}
              onclick={() => void userFonts.remove(entry.key)}
            >
              <X size={14} />
            </button>
          </li>
        {/each}
      </ul>
    {/if}

    <div class="mt-2 flex flex-wrap gap-2">
      <button class="btn btn-sm" onclick={() => pickFontFiles()}>
        <FileUp size={16} /> Add font files…
      </button>
      {#if userFonts.entries.length}
        <button class="btn btn-ghost btn-sm" onclick={() => void userFonts.clear()}>
          Remove all
        </button>
      {/if}
    </div>
  </div>

  {#each summaries as { open, summary, recordings: voice } (open.key)}
    {@const format = open.note.format}
    <div>
      <h3 class="panel-heading normal-case">{open.fileName}</h3>
      <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt class="muted">Pages</dt>
        <dd class="tabular-nums">{summary.pages}</dd>
        <dt class="muted">Strokes</dt>
        <dd class="tabular-nums">{summary.strokes} ({summary.points.toLocaleString()} points)</dd>
        {#each summary.byKind as kind (kind.name)}
          <dt class="muted pl-3">{kind.name}</dt>
          <dd class="tabular-nums">{kind.count}</dd>
        {/each}
        <dt class="muted">Shapes</dt>
        <dd class="tabular-nums">{summary.shapes}</dd>
        <dt class="muted">Pictures</dt>
        <dd class="tabular-nums">{summary.images}</dd>
        {#each summary.items as item (item.kind)}
          <dt class="muted">{item.name}</dt>
          <dd class="tabular-nums">{item.count}</dd>
        {/each}
        {#if voice.length}
          <dt class="muted">Recordings</dt>
          <dd class="tabular-nums">{voice.length}</dd>
        {/if}
        <dt class="muted">Erased</dt>
        <dd class="tabular-nums">{summary.erased}</dd>
        <dt class="muted">Removed here</dt>
        <dd class="tabular-nums">{studio.removedFor(open.key).size}</dd>
        {#if summary.written}
          <dt class="muted">First stroke</dt>
          <dd>{date(summary.written.first)}</dd>
          <dt class="muted">Last change</dt>
          <dd>{date(summary.written.last)}</dd>
        {/if}
      </dl>

      {#if voice.length}
        <h4 class="mt-4 mb-2 font-semibold">Recordings</h4>
        <ul class="space-y-3">
          {#each voice as recording (recording.uuid)}
            {@const url = audioUrl(open, recording)}
            <li class="space-y-1">
              <div class="flex items-baseline gap-2">
                <span class="flex-1 font-medium">{recording.title}</span>
                {#if recording.durationMs !== null}
                  <span class="muted tabular-nums">{duration(recording.durationMs)}</span>
                {/if}
              </div>
              {#if url}
                <audio class="w-full" controls preload="metadata" src={url}></audio>
                <a class="link" href={url} download={downloadName(recording)}> Save audio file </a>
              {:else}
                <p class="muted">The audio file is not in this note.</p>
              {/if}
              {#if recording.transcript}
                <p class="muted">
                  <span class="font-medium">Transcript:</span>
                  {recording.transcript}
                </p>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}

      <h4 class="mt-4 mb-2 font-semibold">File format</h4>
      {#if format.changed.length === 0}
        <p class="muted">
          Matches {KNOWN_APP_VERSION}, the version {APP_NAME} was checked against.
        </p>
      {:else}
        <p class="flex gap-2">
          <TriangleAlert size={16} class="shrink-0 text-warning" aria-hidden="true" />
          <span>
            Saved by a newer StarNote than {KNOWN_APP_VERSION}: {format.changed
              .map((marker) => marker.label.toLowerCase())
              .join(', ')}
            {format.changed.length === 1 ? 'is' : 'are'} new. It is shown as well as {APP_NAME} can{format.canSave
              ? '.'
              : ', and saving it back to .note is turned off so the notebook is not damaged.'}
          </span>
        </p>
      {/if}
      <details class="mt-1">
        <summary class="muted cursor-pointer">Format markers</summary>
        <dl class="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5">
          {#each format.markers as marker (marker.id)}
            <dt class="muted" title={marker.source}>{marker.label}</dt>
            <dd class={marker.unknownValues.length ? 'font-semibold text-warning' : ''}>
              {markerValues(marker)}
            </dd>
          {/each}
        </dl>
      </details>
    </div>
  {/each}
</section>
