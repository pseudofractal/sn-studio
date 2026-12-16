<script lang="ts">
  /**
   * The edits made to the notebook on screen, as a history: newest or oldest first, filtered by
   * what they did and how they stand. Picking one scrolls the page view to it and outlines it; its
   * dropdown shows the details and, for a conflict, your edit beside the StarNote version as a
   * diff (red is yours, green is StarNote's). The notebook itself is never changed; edits are
   * layers on it (see `edit/layers.ts`).
   */
  import { SvelteSet } from 'svelte/reactivity';
  import { ArrowDownUp, ChevronDown, Eraser, Move, Palette, PenLine } from '@lucide/svelte';
  import {
    editHistory,
    type ConflictDiff,
    type EditKind,
    type EditStatus,
    type HistoryItem,
  } from '../lib/edit/editHistory';
  import { studio } from '../lib/studio.svelte';

  type KindFilter = 'all' | EditKind;
  type StatusFilter = 'all' | EditStatus;

  const KIND_ICONS: Record<EditKind, typeof PenLine> = {
    draw: PenLine,
    erase: Eraser,
    transform: Move,
    recolour: Palette,
  };
  const KIND_CHOICES: { value: KindFilter; label: string }[] = [
    { value: 'all', label: 'All edits' },
    { value: 'draw', label: 'Writing' },
    { value: 'erase', label: 'Erasing' },
    { value: 'transform', label: 'Moves and resizes' },
    { value: 'recolour', label: 'Recolours' },
  ];
  const STATUS_CHOICES: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: 'Any status' },
    { value: 'shown', label: 'Shown' },
    { value: 'undone', label: 'Undone' },
    { value: 'conflict', label: 'Conflicts' },
    { value: 'discarded', label: 'Discarded' },
  ];
  const STATUS_BADGES: Partial<Record<EditStatus, { label: string; tone: string }>> = {
    undone: { label: 'Undone', tone: 'badge-ghost' },
    conflict: { label: 'Conflict', tone: 'badge-warning' },
    discarded: { label: 'Discarded', tone: 'badge-ghost' },
  };
  const REAPPLY_LABELS: Record<Exclude<EditKind, 'draw'>, string> = {
    erase: 'Erase again',
    transform: 'Move again',
    recolour: 'Recolour again',
  };
  const MS_PER_DAY = 86_400_000;

  let isNewestFirst = $state(true);
  let kindFilter = $state<KindFilter>('all');
  let statusFilter = $state<StatusFilter>('all');
  let isThisPageOnly = $state(false);
  const expanded = new SvelteSet<string>();
  /** The entry last picked, which the page view outlines. */
  let pickedId = $state<string | null>(null);

  const open = $derived(studio.shownNotes[0] ?? null);

  function hexColour(rgb: number): string {
    return `#${rgb.toString(16).padStart(6, '0')}`;
  }

  function clockTime(ms: number): string {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function dateTime(ms: number): string {
    return new Date(ms).toLocaleString([], {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function dayName(ms: number, now = Date.now()): string {
    const startOfToday = new Date(now).setHours(0, 0, 0, 0);
    if (ms >= startOfToday) return 'Today';
    if (ms >= startOfToday - MS_PER_DAY) return 'Yesterday';
    const isThisYear = new Date(ms).getFullYear() === new Date(now).getFullYear();
    return new Date(ms).toLocaleDateString([], {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: isThisYear ? undefined : 'numeric',
    });
  }

  const history = $derived.by(() => {
    if (!open) return [];
    const base = studio.baseFor(open.key);
    const composition = studio.compositionFor(open.key);
    if (!base || !composition) return [];
    return editHistory(base, studio.layersFor(open.key), composition, dateTime);
  });

  const currentPageIndex = $derived(studio.current?.ref.pageIndex ?? null);
  const conflictCount = $derived(history.filter((item) => item.status === 'conflict').length);

  const shownItems = $derived.by(() => {
    const kept = history.filter(
      (item) =>
        (kindFilter === 'all' || item.kind === kindFilter) &&
        (statusFilter === 'all' || item.status === statusFilter) &&
        (!isThisPageOnly || item.pageIndex === currentPageIndex),
    );
    return isNewestFirst ? kept.reverse() : kept;
  });

  /** The shown entries under a heading for each day. */
  const days = $derived.by(() => {
    const groups: { day: string; items: HistoryItem[] }[] = [];
    for (const item of shownItems) {
      const day = dayName(item.endedAt);
      const last = groups.at(-1);
      if (last?.day === day) last.items.push(item);
      else groups.push({ day, items: [item] });
    }
    return groups;
  });

  const isFiltered = $derived(kindFilter !== 'all' || statusFilter !== 'all' || isThisPageOnly);

  $effect(() => () => studio.clearEditFocus());

  function pick(item: HistoryItem) {
    if (!open || item.pageIndex === null) return;
    pickedId = item.id;
    studio.focusEdit(open.key, item.pageIndex, item.marks);
  }

  function toggle(item: HistoryItem) {
    if (expanded.has(item.id)) expanded.delete(item.id);
    else expanded.add(item.id);
  }

  function clearFilters() {
    kindFilter = 'all';
    statusFilter = 'all';
    isThisPageOnly = false;
  }

  function isTimeSpan(item: HistoryItem): boolean {
    return clockTime(item.startedAt) !== clockTime(item.endedAt);
  }

  function whereAndWhen(item: HistoryItem): string {
    const page = item.pageIndex === null ? 'Page deleted' : `Page ${item.pageIndex + 1}`;
    const time = isTimeSpan(item)
      ? `${clockTime(item.startedAt)} to ${clockTime(item.endedAt)}`
      : clockTime(item.endedAt);
    return `${page}, ${time}`;
  }

  function fullWhen(item: HistoryItem): string {
    const start = dateTime(item.startedAt);
    return isTimeSpan(item) ? `${start} to ${clockTime(item.endedAt)}` : start;
  }

  function reapplyLabel(item: HistoryItem, diff: ConflictDiff): string | null {
    if (diff.reason !== 'changed' || item.kind === 'draw') return null;
    return REAPPLY_LABELS[item.kind];
  }

  function dropLabel(diff: ConflictDiff): string {
    if (diff.reason === 'changed') return 'Keep StarNote version';
    if (diff.reason === 'deleted') return 'Dismiss';
    return 'Discard stroke';
  }

  function reapply(item: HistoryItem, diff: ConflictDiff) {
    if (!open) return;
    const conflict = studio
      .conflictsFor(open.key)
      .find(({ layer, uuid }) => layer.id === item.id && uuid === diff.uuid);
    if (conflict?.current) studio.reapplyEdit(open.key, item.id, conflict.current);
  }

  function drop(item: HistoryItem, diff: ConflictDiff) {
    if (open) studio.dropEdit(open.key, item.id, diff.uuid);
  }
</script>

{#snippet swatch(rgb: number | undefined)}
  {#if rgb !== undefined}
    <span class="swatch" style:background={hexColour(rgb)} aria-hidden="true"></span>
  {/if}
{/snippet}

{#snippet conflictDiff(item: HistoryItem, diff: ConflictDiff)}
  {@const reapplyText = reapplyLabel(item, diff)}
  <div class="diff" role="group" aria-label={diff.heading}>
    <p class="diff-heading">{diff.heading}</p>
    {#each diff.lines as line (line.label)}
      <div class="diff-line is-ours">
        <span class="diff-sign" aria-label="Yours">−</span>
        <span class="diff-label">{line.label}</span>
        <span class="diff-value">{@render swatch(line.oursSwatch)}{line.ours}</span>
      </div>
      <div class="diff-line is-theirs">
        <span class="diff-sign" aria-label="StarNote">+</span>
        <span class="diff-label">{line.label}</span>
        <span class="diff-value">{@render swatch(line.theirsSwatch)}{line.theirs}</span>
      </div>
    {/each}
    <div class="flex flex-wrap gap-2 p-2">
      {#if reapplyText}
        <button class="btn btn-sm" onclick={() => reapply(item, diff)}>{reapplyText}</button>
      {/if}
      <button class="btn btn-sm" onclick={() => drop(item, diff)}>{dropLabel(diff)}</button>
    </div>
  </div>
{/snippet}

<div class="space-y-5">
  <p class="muted">
    The notebook stays as StarNote left it. Edits made here are layered on top and kept in the save
    folder. Pick an edit to see it on the page.
  </p>

  {#if !open}
    <p class="muted">Open a notebook to see its edits.</p>
  {:else if history.length === 0}
    <p class="muted">No edits yet. Write, erase, move or recolour something and it appears here.</p>
  {:else}
    {#if conflictCount}
      <div class="conflict-note">
        <p>
          {conflictCount === 1 ? 'An edit conflicts' : `${conflictCount} edits conflict`} with changes
          made in StarNote. The page shows the StarNote version until you choose.
        </p>
        {#if statusFilter !== 'conflict'}
          <button class="btn btn-sm" onclick={() => (statusFilter = 'conflict')}>
            Show conflicts
          </button>
        {/if}
      </div>
    {/if}

    <div class="toolbar">
      <select class="select select-sm" bind:value={kindFilter} aria-label="Kind of edit">
        {#each KIND_CHOICES as choice (choice.value)}
          <option value={choice.value}>{choice.label}</option>
        {/each}
      </select>
      <select class="select select-sm" bind:value={statusFilter} aria-label="Status">
        {#each STATUS_CHOICES as choice (choice.value)}
          <option value={choice.value}>{choice.label}</option>
        {/each}
      </select>
      <button
        class="btn btn-sm btn-ghost"
        onclick={() => (isNewestFirst = !isNewestFirst)}
        title="Reverse order"
      >
        <ArrowDownUp size={16} aria-hidden="true" />
        {isNewestFirst ? 'Newest first' : 'Oldest first'}
      </button>
      <label class="flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          class="checkbox checkbox-primary checkbox-sm"
          bind:checked={isThisPageOnly}
        />
        This page only
      </label>
    </div>

    <p class="muted" aria-live="polite">
      {#if isFiltered}
        {shownItems.length} of {history.length}
        {history.length === 1 ? 'entry' : 'entries'}.
        <button class="link" onclick={clearFilters}>Show all</button>
      {:else}
        {history.length} {history.length === 1 ? 'entry' : 'entries'}.
      {/if}
    </p>

    {#each days as { day, items } (day)}
      <section>
        <h3 class="day">{day}</h3>
        <ul class="entries">
          {#each items as item (item.id)}
            {@const Icon = KIND_ICONS[item.kind]}
            {@const badge = STATUS_BADGES[item.status]}
            {@const isExpanded = expanded.has(item.id)}
            <li
              class={[
                'entry',
                item.status === 'conflict' && 'is-conflict',
                (item.status === 'undone' || item.status === 'discarded') && 'is-faded',
                pickedId === item.id && studio.editFocus && 'is-picked',
              ]}
            >
              <div class="entry-row">
                <button
                  class="entry-main"
                  onclick={() => pick(item)}
                  disabled={item.pageIndex === null}
                  title={item.pageIndex === null ? 'Its page was deleted' : 'Show on the page'}
                >
                  <Icon size={18} class="entry-icon" aria-hidden="true" />
                  <span class="min-w-0">
                    <span class="block font-medium">{item.title}</span>
                    <span class="muted block">{whereAndWhen(item)}</span>
                  </span>
                  {#if badge}
                    <span class={['badge badge-sm', badge.tone]}>{badge.label}</span>
                  {/if}
                </button>
                <button
                  class="btn btn-ghost btn-sm btn-square"
                  aria-expanded={isExpanded}
                  aria-label={isExpanded ? 'Hide details' : 'Show details'}
                  onclick={() => toggle(item)}
                >
                  <ChevronDown size={18} class={['chevron', isExpanded && 'is-open']} />
                </button>
              </div>
              {#if isExpanded}
                <div class="entry-details">
                  <dl class="details">
                    <dt>When</dt>
                    <dd>{fullWhen(item)}</dd>
                    {#each item.details as row (row.label)}
                      <dt>{row.label}</dt>
                      <dd>{@render swatch(row.swatch)}{row.value}</dd>
                    {/each}
                  </dl>
                  {#if item.conflicts.length}
                    <p class="diff-legend">
                      <span class="legend-ours">− Yours</span>
                      <span class="legend-theirs">+ StarNote, shown on the page</span>
                    </p>
                    {#each item.conflicts as diff (diff.uuid ?? diff.reason)}
                      {@render conflictDiff(item, diff)}
                    {/each}
                  {/if}
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {:else}
      <p class="muted">No edits match.</p>
    {/each}
  {/if}
</div>

<style>
  .conflict-note {
    display: grid;
    gap: 0.5rem;
    justify-items: start;
    padding: 0.75rem;
    border: 1px solid color-mix(in oklab, var(--color-warning) 50%, transparent);
    border-radius: var(--radius-box);
    background: color-mix(in oklab, var(--color-warning) 10%, transparent);
  }
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
  .toolbar .select {
    width: auto;
    min-width: 0;
    flex: 1 1 9rem;
  }
  .day {
    position: sticky;
    top: 0;
    z-index: 1;
    margin: 0 0 0.25rem;
    padding: 0.25rem 0;
    background: var(--color-base-100);
    font-weight: 600;
    color: var(--muted);
  }
  .entries {
    display: grid;
    gap: 0.25rem;
  }
  .entry {
    border: 1px solid transparent;
    border-radius: var(--radius-field);
    transition:
      background-color 120ms ease,
      border-color 120ms ease;
  }
  .entry:hover,
  .entry.is-picked {
    border-color: var(--color-base-300);
    background: color-mix(in oklab, var(--color-base-200) 60%, transparent);
  }
  .entry.is-picked {
    border-color: var(--color-primary);
  }
  .entry.is-conflict {
    border-color: color-mix(in oklab, var(--color-warning) 50%, transparent);
  }
  .entry.is-faded .entry-main {
    opacity: 0.65;
  }
  .entry-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.25rem;
    padding-right: 0.25rem;
  }
  .entry-main {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.625rem;
    padding: 0.5rem;
    text-align: left;
  }
  .entry-main:disabled {
    cursor: default;
  }
  .entry-main :global(.entry-icon) {
    color: var(--muted);
  }
  .entry-main:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
    border-radius: var(--radius-field);
  }
  .entry :global(.chevron) {
    transition: rotate 120ms ease-out;
  }
  .entry :global(.chevron.is-open) {
    rotate: 180deg;
  }
  .entry-details {
    display: grid;
    gap: 0.75rem;
    padding: 0 0.5rem 0.75rem 2.25rem;
  }

  @media (prefers-reduced-motion: reduce) {
    .entry,
    .entry :global(.chevron) {
      transition: none;
    }
  }
  .details {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 0.25rem 0.75rem;
  }
  .details dt {
    color: var(--muted);
  }
  .details dd {
    display: flex;
    align-items: center;
    overflow-wrap: anywhere;
  }
  .swatch {
    display: inline-block;
    flex: none;
    width: 1rem;
    height: 1rem;
    margin-right: 0.375rem;
    border: 1px solid color-mix(in oklab, var(--color-base-content) 25%, transparent);
    border-radius: 999px;
    vertical-align: -0.15em;
  }
  .diff-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
  }
  .legend-ours {
    color: var(--color-error);
  }
  .legend-theirs {
    color: var(--color-success);
  }
  .diff {
    overflow: hidden;
    border: 1px solid var(--color-base-300);
    border-radius: var(--radius-field);
  }
  .diff-heading {
    padding: 0.375rem 0.5rem;
    background: var(--color-base-200);
    font-weight: 600;
  }
  .diff-line {
    display: grid;
    grid-template-columns: 1.25rem auto minmax(0, 1fr);
    gap: 0.5rem;
    padding: 0.25rem 0.5rem;
    font-variant-numeric: tabular-nums;
  }
  .diff-line.is-ours {
    background: color-mix(in oklab, var(--color-error) 14%, transparent);
  }
  .diff-line.is-theirs {
    background: color-mix(in oklab, var(--color-success) 14%, transparent);
  }
  .diff-sign {
    font-weight: 700;
    text-align: center;
  }
  .is-ours .diff-sign {
    color: var(--color-error);
  }
  .is-theirs .diff-sign {
    color: var(--color-success);
  }
  .diff-label {
    color: var(--muted);
  }
  .diff-value {
    overflow-wrap: anywhere;
  }
</style>
