<script lang="ts">
  import { ChevronDown, ChevronRight } from '@lucide/svelte';
  import { studio } from '../lib/studio.svelte';
  import { argbHex, argbToRgba, rgbHex } from '../lib/edit/color';
  import { itemCounts, penGroups, type PenGroup } from '../lib/edit/inventory';
  import type { ErasedMode } from '../lib/edit/settings';
  import { ITEM_KINDS, hasTemplatePicture } from '../lib/render/scene';

  interface ColourBranch {
    argb: number;
    groups: PenGroup[];
    count: number;
  }

  interface KindBranch {
    kind: number;
    name: string;
    colours: ColourBranch[];
    count: number;
  }

  const ERASED_MODES: { mode: ErasedMode; label: string }[] = [
    { mode: 'hide', label: 'Hide' },
    { mode: 'show', label: 'Show' },
    { mode: 'highlight', label: 'In red' },
  ];
  const LINE_STYLE_NAMES = ['', 'dashed', 'dotted'];

  let expanded = $state<Record<number, boolean>>({});
  const hasPdfPages = $derived(
    studio.shownNotes.some((open) => open.note.pages.some((page) => page.pdf !== null)),
  );
  const hasCoverPictures = $derived(
    studio.shownNotes.some((open) => open.note.pages.some((page) => hasTemplatePicture(page))),
  );

  const tree = $derived.by(() => {
    const kinds = new Map<number, KindBranch>();
    for (const group of penGroups(studio.shownNotes.map((open) => open.note))) {
      let kind = kinds.get(group.kind);
      if (!kind) {
        kind = { kind: group.kind, name: group.kindName, colours: [], count: 0 };
        kinds.set(group.kind, kind);
      }
      let colour = kind.colours.find((branch) => branch.argb === group.argb);
      if (!colour) {
        colour = { argb: group.argb, groups: [], count: 0 };
        kind.colours.push(colour);
      }
      colour.groups.push(group);
      colour.count += group.count;
      kind.count += group.count;
    }
    return [...kinds.values()];
  });

  const items = $derived(itemCounts(studio.shownNotes.map((open) => open.note)));
  const hiddenPenKinds = $derived(
    studio.settings.hiddenKinds.filter((kind) => !ITEM_KINDS.includes(kind)),
  );

  const erasedCount = $derived(
    studio.shownNotes.reduce(
      (sum, open) =>
        sum +
        open.note.pages.reduce((n, page) => n + page.objects.filter((o) => o.deleted).length, 0),
      0,
    ),
  );

  function isKindShown(kind: number): boolean {
    return !studio.settings.hiddenKinds.includes(kind);
  }

  function setKindShown(kind: number, shown: boolean) {
    const others = studio.settings.hiddenKinds.filter((hidden) => hidden !== kind);
    studio.settings.hiddenKinds = shown ? others : [...others, kind];
  }

  function isGroupShown(group: PenGroup): boolean {
    return !studio.settings.hiddenGroups.includes(group.key);
  }

  function setGroupsShown(groups: PenGroup[], shown: boolean) {
    const keys = new Set(groups.map((group) => group.key));
    const others = studio.settings.hiddenGroups.filter((key) => !keys.has(key));
    studio.settings.hiddenGroups = shown ? others : [...others, ...keys];
  }

  function shownCount(colour: ColourBranch): number {
    return colour.groups.filter(isGroupShown).length;
  }

  function indeterminate(isPartial: boolean) {
    return (node: HTMLInputElement) => {
      node.indeterminate = isPartial;
    };
  }

  function swatch(argb: number): string {
    return rgbHex(argbToRgba(argb));
  }

  function widthLabel(group: PenGroup): string {
    return [`${group.widthMm.toFixed(2)} mm`, LINE_STYLE_NAMES[group.lineStyle] ?? '']
      .join(' ')
      .trim();
  }
</script>

<section class="space-y-5">
  <div>
    <h3 class="panel-heading">Page</h3>
    <label class="flex cursor-pointer items-center gap-2 py-1">
      <input
        type="checkbox"
        class="toggle toggle-sm toggle-primary"
        bind:checked={studio.settings.show.pageColor}
      />
      Page colour
    </label>
    <label
      class="flex cursor-pointer items-center gap-2 py-1"
      title="Dots, ruled lines or grid behind the page"
    >
      <input
        type="checkbox"
        class="toggle toggle-sm toggle-primary"
        bind:checked={studio.settings.show.template}
      />
      Template
    </label>
    {#if hasCoverPictures}
      <label
        class="flex cursor-pointer items-center gap-2 py-1"
        title="Full-page cover pictures, separate from the template"
      >
        <input
          type="checkbox"
          class="toggle toggle-sm toggle-primary"
          bind:checked={studio.settings.show.coverPictures}
        />
        Cover pictures
      </label>
    {/if}
    {#if hasPdfPages}
      <label class="flex cursor-pointer items-center gap-2 py-1">
        <input
          type="checkbox"
          class="toggle toggle-sm toggle-primary"
          bind:checked={studio.settings.show.pdf}
        />
        PDF pages
      </label>
    {/if}
    <label class="flex cursor-pointer items-center gap-2 py-1">
      <input
        type="checkbox"
        class="toggle toggle-sm toggle-primary"
        bind:checked={studio.settings.show.images}
      />
      Pictures
    </label>
    {#each items as item (item.kind)}
      <label class="flex cursor-pointer items-center gap-2 py-1">
        <input
          type="checkbox"
          class="toggle toggle-sm toggle-primary"
          checked={isKindShown(item.kind)}
          onchange={(event) => setKindShown(item.kind, event.currentTarget.checked)}
        />
        <span class="flex-1">{item.name}</span>
        <span class="muted tabular-nums">{item.count}</span>
      </label>
    {/each}
  </div>

  <div>
    <h3 class="panel-heading" title="Erased strokes stay in the notebook file">
      Erased ink <span class="normal-case">({erasedCount})</span>
    </h3>
    <div class="join w-full">
      {#each ERASED_MODES as option (option.mode)}
        <input
          type="radio"
          class="btn btn-sm join-item flex-1"
          name="erased-mode"
          aria-label={option.label}
          value={option.mode}
          bind:group={studio.settings.erased}
        />
      {/each}
    </div>
  </div>

  <div>
    <h3 class="panel-heading">Pens</h3>
    <ul class="space-y-1">
      {#each tree as kind (kind.kind)}
        {@const kindShown = isKindShown(kind.kind)}
        <li>
          <div class="flex items-center gap-1">
            <button
              class="btn btn-ghost btn-sm btn-square"
              aria-label={expanded[kind.kind] ? `Collapse ${kind.name}` : `Expand ${kind.name}`}
              aria-expanded={!!expanded[kind.kind]}
              onclick={() => (expanded[kind.kind] = !expanded[kind.kind])}
            >
              {#if expanded[kind.kind]}<ChevronDown size={16} />{:else}<ChevronRight
                  size={16}
                />{/if}
            </button>
            <label class="flex flex-1 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                class="checkbox checkbox-primary checkbox-sm"
                checked={kindShown}
                onchange={(event) => setKindShown(kind.kind, event.currentTarget.checked)}
              />
              <span class="flex-1 font-medium">{kind.name}</span>
              <span class="muted tabular-nums">{kind.count}</span>
            </label>
          </div>
          {#if expanded[kind.kind]}
            <ul class={['ml-9 mt-1 space-y-1', !kindShown && 'opacity-50']}>
              {#each kind.colours as colour (colour.argb)}
                {@const shown = shownCount(colour)}
                <li>
                  <label class="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      class="checkbox checkbox-primary checkbox-sm"
                      checked={shown === colour.groups.length}
                      {@attach indeterminate(shown > 0 && shown < colour.groups.length)}
                      onchange={(event) =>
                        setGroupsShown(colour.groups, event.currentTarget.checked)}
                    />
                    <span
                      class="h-4 w-4 shrink-0 rounded border border-[var(--line)]"
                      style:background={swatch(colour.argb)}
                    ></span>
                    <code class="flex-1">{argbHex(colour.argb)}</code>
                    <span class="muted tabular-nums">{colour.count}</span>
                  </label>
                  {#if colour.groups.length > 1}
                    <ul class="ml-7 mt-1 space-y-1">
                      {#each colour.groups as group (group.key)}
                        <li>
                          <label class="flex cursor-pointer items-center gap-2">
                            <input
                              type="checkbox"
                              class="checkbox checkbox-primary checkbox-sm"
                              checked={isGroupShown(group)}
                              onchange={(event) =>
                                setGroupsShown([group], event.currentTarget.checked)}
                            />
                            <span class="flex-1">{widthLabel(group)}</span>
                            <span class="muted tabular-nums">{group.count}</span>
                          </label>
                        </li>
                      {/each}
                    </ul>
                  {:else}
                    <p class="muted ml-7">{widthLabel(colour.groups[0])}</p>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
        </li>
      {/each}
    </ul>
    {#if hiddenPenKinds.length || studio.settings.hiddenGroups.length}
      <button
        class="btn btn-ghost btn-sm mt-2"
        onclick={() => {
          studio.settings.hiddenKinds = studio.settings.hiddenKinds.filter((kind) =>
            ITEM_KINDS.includes(kind),
          );
          studio.settings.hiddenGroups = [];
        }}
      >
        Show every pen
      </button>
    {/if}
  </div>
</section>
