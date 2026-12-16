<script lang="ts">
  /**
   * The built-in help: a searchable dialog with a topic list on the left and one topic on the
   * right. `?` and Ctrl+/ open Keyboard shortcuts; toolbar, About, the status popover and related
   * links open a named topic. Everything shown comes from `lib/help`, so it works offline.
   */
  import { tick } from 'svelte';
  import {
    BookOpen,
    ChevronRight,
    CircleQuestionMark,
    CloudDownload,
    Compass,
    FileText,
    GitCompare,
    House,
    Info,
    Keyboard,
    Layers,
    LifeBuoy,
    Lightbulb,
    Palette,
    PenLine,
    Printer,
    RefreshCw,
    Search,
    Settings,
    ShieldCheck,
    TriangleAlert,
    Wrench,
    X,
  } from '@lucide/svelte';
  import { APP_NAME } from '../lib/brand';
  import { help } from '../lib/help.svelte';
  import { helpGroups, helpTopics } from '../lib/help/content';
  import { helpPlatformFromUserAgent } from '../lib/help/platform';
  import { searchHelp } from '../lib/help/search';
  import type {
    HelpBlock,
    HelpIconName,
    HelpPlatform,
    HelpTab,
    HelpTopic,
    HelpTopicId,
  } from '../lib/help/types';
  import HelpFigure from './HelpFigure.svelte';
  import HelpText from './HelpText.svelte';

  const {
    onClose,
    onOpenSetup,
    onOpenSettings,
  }: {
    onClose: () => void;
    onOpenSetup?: () => void;
    onOpenSettings?: () => void;
  } = $props();

  const ICONS: Record<HelpIconName, typeof CircleQuestionMark> = {
    help: CircleQuestionMark,
    keyboard: Keyboard,
    home: House,
    compass: Compass,
    book: BookOpen,
    sync: RefreshCw,
    setup: CloudDownload,
    'sync-help': LifeBuoy,
    layers: Layers,
    conflict: GitCompare,
    pen: PenLine,
    export: Printer,
    formats: FileText,
    colours: Palette,
    files: ShieldCheck,
    troubleshooting: Wrench,
  };

  const detectedPlatform = helpPlatformFromUserAgent(
    typeof navigator === 'undefined' ? '' : navigator.userAgent,
  );

  let dialog: HTMLDialogElement;
  let searchInput: HTMLInputElement;
  let articlePane: HTMLElement;
  let query = $state('');
  let highlighted = $state(0);
  /** Platform tabs across all sync pages follow this one choice, starting on this computer's. */
  let platform = $state<HelpPlatform>(detectedPlatform);

  const trimmedQuery = $derived(query.trim());
  const results = $derived(searchHelp(helpTopics, query));
  const topic = $derived(
    helpTopics.find((candidate) => candidate.id === help.topicId) ?? helpTopics[0],
  );
  const TopicIcon = $derived(ICONS[topic.icon]);
  const groupTitle = $derived(helpGroups.find((group) => group.id === topic.group)?.title ?? '');
  const groupedTopics = $derived(
    helpGroups.map((group) => ({
      ...group,
      topics: helpTopics.filter((candidate) => candidate.group === group.id),
    })),
  );
  const overviewTopics = $derived(helpTopics.filter((candidate) => candidate.id !== 'overview'));
  const relatedTopics = $derived(
    (topic.related ?? [])
      .map((id) => helpTopics.find((candidate) => candidate.id === id))
      .filter((candidate): candidate is HelpTopic => candidate !== undefined),
  );

  $effect(() => {
    dialog.showModal();
    searchInput?.focus();
  });

  // A new topic starts at its top; the search box keeps its place in the sidebar.
  $effect(() => {
    void help.topicId;
    void tick().then(() => articlePane?.scrollTo({ top: 0 }));
  });

  // While searching, show the best match instead of a topic that does not match the words; the
  // highlighted result follows whichever topic is on the right.
  $effect(() => {
    void query;
    if (!trimmedQuery || results.length === 0) {
      highlighted = 0;
      return;
    }
    const activeIndex = results.findIndex((result) => result.topic.id === help.topicId);
    if (activeIndex >= 0) highlighted = activeIndex;
    else {
      highlighted = 0;
      help.topicId = results[0].topic.id;
    }
  });

  function selectTopic(id: HelpTopicId): void {
    help.topicId = id;
    query = '';
    highlighted = 0;
  }

  function highlightResult(index: number): void {
    const result = results[index];
    if (!result) return;
    highlighted = index;
    help.topicId = result.topic.id;
    void tick().then(() =>
      document.getElementById(`help-result-${result.topic.id}`)?.scrollIntoView({
        block: 'nearest',
      }),
    );
  }

  function onSearchKeydown(event: KeyboardEvent): void {
    const count = results.length;
    if (event.key === 'ArrowDown' && count) {
      event.preventDefault();
      highlightResult((highlighted + 1) % count);
    } else if (event.key === 'ArrowUp' && count) {
      event.preventDefault();
      highlightResult((highlighted - 1 + count) % count);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const chosen = results[highlighted] ?? results[0];
      if (chosen) selectTopic(chosen.topic.id);
    } else if (event.key === 'Escape' && query) {
      // First Escape clears the search; a second closes the dialog as usual.
      event.preventDefault();
      event.stopPropagation();
      query = '';
      highlighted = 0;
    }
  }

  function onPlatformTabKey(
    event: KeyboardEvent,
    tabs: readonly HelpTab[],
    idPrefix: string,
    current: HelpPlatform,
  ): void {
    const index = tabs.findIndex((tab) => tab.platform === current);
    let next: HelpTab | undefined;
    if (event.key === 'ArrowRight') next = tabs[(index + 1) % tabs.length];
    else if (event.key === 'ArrowLeft') next = tabs[(index - 1 + tabs.length) % tabs.length];
    else if (event.key === 'Home') next = tabs[0];
    else if (event.key === 'End') next = tabs[tabs.length - 1];
    if (!next) return;
    event.preventDefault();
    platform = next.platform;
    void tick().then(() => document.getElementById(`${idPrefix}-${next.platform}`)?.focus());
  }
</script>

{#snippet blockList(items: readonly HelpBlock[], path: string)}
  {#each items as block, index (index)}
    {#if block.kind === 'heading'}
      <h2 class="section-title"><HelpText text={block.text} /></h2>
    {:else if block.kind === 'p'}
      <p class="para"><HelpText text={block.text} /></p>
    {:else if block.kind === 'code'}
      <div class="code-block">
        {#if block.label}<p class="code-label">{block.label}</p>{/if}
        <pre><code>{block.text}</code></pre>
      </div>
    {:else if block.kind === 'tabs'}
      {@const tabPrefix = `help-tab-${path}-${index}`}
      <div class="platform-tabs">
        <div class="platform-tablist" role="tablist" aria-label={block.label}>
          {#each block.tabs as tab (tab.platform)}
            <button
              id={`${tabPrefix}-${tab.platform}`}
              class="platform-tab"
              role="tab"
              aria-selected={platform === tab.platform}
              aria-controls={`help-panel-${path}-${index}-${tab.platform}`}
              tabindex={platform === tab.platform ? 0 : -1}
              onclick={() => (platform = tab.platform)}
              onkeydown={(event) => onPlatformTabKey(event, block.tabs, tabPrefix, tab.platform)}
            >
              {tab.label}{#if tab.platform === detectedPlatform}<span class="platform-here">
                  (this computer)</span
                >{/if}
            </button>
          {/each}
        </div>
        {#each block.tabs as tab (tab.platform)}
          <div
            class="platform-panel"
            role="tabpanel"
            hidden={platform !== tab.platform}
            id={`help-panel-${path}-${index}-${tab.platform}`}
            aria-labelledby={`${tabPrefix}-${tab.platform}`}
          >
            {@render blockList(tab.blocks, `${path}-${index}-${tab.platform}`)}
          </div>
        {/each}
      </div>
    {:else if block.kind === 'list'}
      {#if block.ordered}
        <ol class="bullet-list">
          {#each block.items as item, itemIndex (itemIndex)}
            <li><HelpText text={item} /></li>
          {/each}
        </ol>
      {:else}
        <ul class="bullet-list">
          {#each block.items as item, itemIndex (itemIndex)}
            <li><HelpText text={item} /></li>
          {/each}
        </ul>
      {/if}
    {:else if block.kind === 'steps'}
      <ol class="steps">
        {#each block.items as step, stepIndex (stepIndex)}
          <li>
            <span class="step-number" aria-hidden="true">{stepIndex + 1}</span>
            <div>
              <h3><HelpText text={step.title} /></h3>
              <p><HelpText text={step.text} /></p>
            </div>
          </li>
        {/each}
      </ol>
    {:else if block.kind === 'definitions'}
      <dl class="defs">
        {#each block.items as item, itemIndex (itemIndex)}
          <div class="def">
            <dt><HelpText text={item.term} /></dt>
            <dd><HelpText text={item.text} /></dd>
          </div>
        {/each}
      </dl>
    {:else if block.kind === 'shortcuts'}
      {#each block.groups as shortcutGroup (shortcutGroup.title)}
        <section class="shortcut-group" aria-label={shortcutGroup.title}>
          <h2 class="section-title">{shortcutGroup.title}</h2>
          <table class="shortcut-table">
            <tbody>
              {#each shortcutGroup.shortcuts as shortcut (shortcut.keys.join('+') + shortcut.label)}
                <tr>
                  <th scope="row">
                    <span class="keys">
                      {#each shortcut.keys as key (key)}<kbd class="kbd">{key}</kbd>{/each}
                    </span>
                  </th>
                  <td>{shortcut.label}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </section>
      {/each}
    {:else if block.kind === 'callout'}
      {@const CalloutIcon =
        block.tone === 'warning' ? TriangleAlert : block.tone === 'tip' ? Lightbulb : Info}
      <aside class={['callout', `is-${block.tone}`]} role="note">
        <CalloutIcon size={20} class="callout-icon" aria-hidden="true" />
        <div>
          <p class="callout-title"><HelpText text={block.title} /></p>
          {#if block.text}
            <p><HelpText text={block.text} /></p>
          {/if}
          {#if block.items?.length}
            <ul class="bullet-list">
              {#each block.items as item, itemIndex (itemIndex)}
                <li><HelpText text={item} /></li>
              {/each}
            </ul>
          {/if}
        </div>
      </aside>
    {:else if block.kind === 'figure'}
      <HelpFigure figure={block.figure} caption={block.caption} />
    {:else if block.kind === 'cards'}
      <div class="topic-cards">
        {#each overviewTopics as entry (entry.id)}
          {@const Icon = ICONS[entry.icon]}
          <button class="topic-card" onclick={() => selectTopic(entry.id)}>
            <span class="card-icon"><Icon size={20} aria-hidden="true" /></span>
            <span class="card-title">{entry.title}</span>
            <span class="card-summary">{entry.summary}</span>
            <span class="card-arrow"><ChevronRight size={18} aria-hidden="true" /></span>
          </button>
        {/each}
      </div>
    {/if}
  {/each}
{/snippet}

<dialog bind:this={dialog} class="modal help-dialog" aria-labelledby="help-title" onclose={onClose}>
  <div class="help-box">
    <button
      class="btn btn-ghost btn-sm btn-square help-close"
      aria-label="Close help"
      title="Close help (Esc)"
      onclick={() => dialog.close()}
    >
      <X size={18} />
    </button>

    <div class="help-layout">
      <aside class="help-nav">
        <div class="nav-head">
          <h2>Help</h2>
          <span class="muted">{APP_NAME}</span>
        </div>
        <div class="search-box">
          <Search size={18} class="search-icon" aria-hidden="true" />
          <input
            bind:this={searchInput}
            class="input input-sm w-full"
            type="search"
            placeholder="Search help"
            aria-label="Search help"
            autocomplete="off"
            spellcheck="false"
            bind:value={query}
            onkeydown={onSearchKeydown}
          />
        </div>

        <nav class="topic-nav" aria-label="Help topics">
          {#if trimmedQuery}
            <p class="nav-count" role="status">
              {#if results.length === 0}
                No matches
              {:else}
                {results.length} {results.length === 1 ? 'topic' : 'topics'}
              {/if}
            </p>
            {#if results.length === 0}
              <p class="no-results">
                Nothing matches “{trimmedQuery}”. Try a word like sync, conflict, pen or export.
              </p>
            {:else}
              <ul class="results">
                {#each results as result (result.topic.id)}
                  {@const Icon = ICONS[result.topic.icon]}
                  <li>
                    <button
                      id={`help-result-${result.topic.id}`}
                      class={['result', result.topic.id === help.topicId && 'is-active']}
                      aria-current={result.topic.id === help.topicId ? 'page' : undefined}
                      onclick={() => selectTopic(result.topic.id)}
                    >
                      <span class="result-title"
                        ><Icon size={18} aria-hidden="true" />{result.topic.title}</span
                      >
                      <span class="result-snippet">{result.snippet}</span>
                    </button>
                  </li>
                {/each}
              </ul>
            {/if}
          {:else}
            {#each groupedTopics as group (group.id)}
              <p class="nav-label">{group.title}</p>
              <ul class="topic-list">
                {#each group.topics as entry (entry.id)}
                  {@const Icon = ICONS[entry.icon]}
                  <li>
                    <button
                      class={['nav-item', entry.id === help.topicId && 'is-active']}
                      aria-current={entry.id === help.topicId ? 'page' : undefined}
                      onclick={() => selectTopic(entry.id)}
                    >
                      <Icon size={18} aria-hidden="true" />
                      <span>{entry.title}</span>
                    </button>
                  </li>
                {/each}
              </ul>
            {/each}
          {/if}
        </nav>
      </aside>

      <main class="help-main" bind:this={articlePane} tabindex="-1">
        <header class="article-head">
          <div class="article-top">
            <span class="topic-icon"><TopicIcon size={20} /></span>
            <span class="article-group">{groupTitle}</span>
          </div>
          <h1 id="help-title">{topic.title}</h1>
          <p class="summary">{topic.summary}</p>
        </header>

        <div class="article-body">
          {@render blockList(topic.blocks, topic.id)}

          {#if ['sync', 'sync-setup', 'sync-troubleshooting'].includes(topic.id) && onOpenSetup}
            <div class="topic-actions">
              <button class="btn btn-sm btn-primary" onclick={onOpenSetup}>
                <RefreshCw size={16} /> Open the sync setup guide
              </button>
            </div>
          {:else if topic.id === 'files' && onOpenSettings}
            <div class="topic-actions">
              <button class="btn btn-sm" onclick={onOpenSettings}>
                <Settings size={16} /> Open Settings
              </button>
            </div>
          {/if}

          {#if relatedTopics.length}
            <footer class="related">
              <h2 class="section-title">Related topics</h2>
              <div class="related-links">
                {#each relatedTopics as entry (entry.id)}
                  {@const Icon = ICONS[entry.icon]}
                  <button class="related-link" onclick={() => selectTopic(entry.id)}>
                    <Icon size={18} aria-hidden="true" />{entry.title}
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                {/each}
              </div>
            </footer>
          {/if}
        </div>
      </main>
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button>close</button>
  </form>
</dialog>

<style>
  .help-box {
    position: relative;
    pointer-events: auto;
    width: min(74rem, calc(100vw - 2rem));
    height: min(48rem, calc(100vh - 2rem));
    overflow: hidden;
    border-radius: var(--radius-box);
    background: var(--color-base-100);
    color: var(--color-base-content);
    box-shadow: 0 1.5rem 3.5rem -1rem rgb(0 0 0 / 0.55);
  }

  .help-close {
    position: absolute;
    z-index: 3;
    top: 0.625rem;
    right: 0.625rem;
  }

  .help-layout {
    display: grid;
    grid-template-columns: 17.5rem minmax(0, 1fr);
    height: 100%;
    min-height: 0;
  }

  .help-nav {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 1.125rem 0.75rem 0.75rem;
    border-right: 1px solid var(--line);
    background: var(--color-base-200);
  }

  .nav-head {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    padding: 0 2rem 0.875rem 0.5rem;
  }

  .nav-head h2 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 700;
  }

  .nav-head span {
    font-weight: 500;
  }

  .search-box {
    position: relative;
    margin-bottom: 0.875rem;
  }

  .search-box :global(.search-icon) {
    position: absolute;
    left: 0.625rem;
    top: 50%;
    z-index: 1;
    translate: 0 -50%;
    color: var(--muted);
    pointer-events: none;
  }

  .search-box input {
    padding-left: 2.25rem;
    border-color: var(--line);
    background: var(--color-base-100);
    outline: none;
  }

  .search-box input:focus {
    border-color: var(--color-primary);
    box-shadow: 0 0 0 2px color-mix(in oklab, var(--color-primary) 25%, transparent);
  }

  .topic-nav {
    min-height: 0;
    flex: 1;
    overflow-y: auto;
    padding-right: 0.125rem;
  }

  .nav-label,
  .nav-count {
    margin: 0.875rem 0.5rem 0.25rem;
    color: var(--muted);
    font-weight: 600;
  }

  .nav-label:first-child {
    margin-top: 0.25rem;
  }

  .nav-count {
    margin-top: 0.25rem;
    margin-bottom: 0.375rem;
  }

  .topic-list,
  .results {
    display: grid;
    gap: 0.125rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .nav-item,
  .result {
    display: flex;
    width: 100%;
    border: 0;
    border-radius: var(--radius-field);
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    transition:
      background-color 120ms ease,
      color 120ms ease;
  }

  .nav-item {
    align-items: center;
    gap: 0.625rem;
    padding: 0.5rem 0.625rem;
    line-height: 1.3;
  }

  .nav-item :global(svg) {
    flex: none;
    color: var(--muted);
  }

  .nav-item:hover,
  .result:hover {
    background: var(--hover);
  }

  .nav-item.is-active {
    background: color-mix(in oklab, var(--color-primary) 15%, transparent);
    color: var(--color-primary);
    font-weight: 600;
  }

  .nav-item.is-active :global(svg) {
    color: var(--color-primary);
  }

  .nav-item:focus-visible,
  .result:focus-visible,
  .topic-card:focus-visible,
  .related-link:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  .result {
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.5rem 0.625rem;
    line-height: 1.35;
  }

  .result.is-active {
    background: color-mix(in oklab, var(--color-primary) 15%, transparent);
  }

  .result-title {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-weight: 600;
  }

  .result-title :global(svg) {
    flex: none;
    color: var(--color-primary);
  }

  .result-snippet {
    color: var(--muted);
    /* Two lines of context beside the result, enough to tell topics apart. */
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  .no-results {
    margin: 0;
    padding: 0.5rem;
    color: var(--muted);
    line-height: 1.5;
  }

  .help-main {
    min-width: 0;
    overflow-y: auto;
    padding: 1.75rem 2.25rem 2.5rem;
  }

  .help-main:focus {
    outline: none;
  }

  .article-head {
    padding-right: 2rem;
  }

  .article-top {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
  }

  .topic-icon {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border-radius: var(--radius-field);
    background: color-mix(in oklab, var(--color-primary) 15%, transparent);
    color: var(--color-primary);
  }

  .article-group {
    color: var(--muted);
    font-weight: 600;
  }

  h1 {
    margin: 0;
    font-size: 1.75rem;
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: -0.01em;
  }

  .summary {
    margin: 0.5rem 0 0;
    color: var(--muted);
    font-size: 1.0625rem;
    line-height: 1.5;
  }

  .article-body {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    margin-top: 1.5rem;
    line-height: 1.6;
  }

  .article-body :global(p) {
    margin: 0;
  }

  .section-title {
    margin: 0.875rem 0 0;
    font-size: 1.125rem;
    font-weight: 650;
    line-height: 1.3;
  }

  .section-title:first-child {
    margin-top: 0;
  }

  .para {
    max-width: 46rem;
  }

  .code-block {
    display: grid;
    gap: 0.375rem;
    max-width: 46rem;
  }

  .code-label {
    color: var(--muted);
    font-weight: 600;
  }

  .code-block pre {
    margin: 0;
    padding: 0.75rem 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-300);
    line-height: 1.5;
  }

  .code-block code {
    font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
    font-size: 1rem;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .platform-tabs {
    display: grid;
    gap: 0.875rem;
    max-width: 46rem;
  }

  .platform-tablist {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    width: fit-content;
    max-width: 100%;
    padding: 0.25rem;
    border-radius: var(--radius-field);
    background: var(--color-base-200);
  }

  .platform-tab {
    padding: 0.4rem 0.8rem;
    border: 0;
    border-radius: calc(var(--radius-field) - 0.125rem);
    background: transparent;
    color: var(--muted);
    font: inherit;
    font-weight: 500;
    line-height: 1.35;
    transition:
      background-color 120ms ease,
      color 120ms ease;
  }

  .platform-tab:hover {
    background: var(--hover);
    color: var(--color-base-content);
  }

  .platform-tab[aria-selected='true'] {
    background: var(--color-primary);
    color: var(--color-primary-content);
    font-weight: 600;
  }

  .platform-tab:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  .platform-here {
    margin-left: 0.3rem;
    font-weight: 400;
    white-space: nowrap;
    opacity: 0.85;
  }

  .platform-panel {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    line-height: 1.6;
  }

  .platform-panel[hidden] {
    display: none;
  }

  .platform-panel .section-title {
    margin-top: 0.5rem;
  }

  .platform-panel .section-title:first-child {
    margin-top: 0;
  }

  .bullet-list {
    display: grid;
    gap: 0.375rem;
    margin: 0;
    padding-left: 1.375rem;
    max-width: 46rem;
    list-style: disc;
  }

  .bullet-list li::marker {
    color: var(--muted);
  }

  .steps {
    display: grid;
    gap: 0.875rem;
    margin: 0;
    padding: 0;
    max-width: 46rem;
    list-style: none;
  }

  .steps li {
    display: grid;
    grid-template-columns: 1.75rem minmax(0, 1fr);
    gap: 0.75rem;
    align-items: start;
  }

  .step-number {
    display: grid;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 999px;
    background: color-mix(in oklab, var(--color-primary) 16%, transparent);
    color: var(--color-primary);
    font-weight: 700;
    line-height: 1;
  }

  .steps h3,
  .steps p {
    margin: 0;
  }

  .steps h3 {
    font-weight: 600;
    line-height: 1.45;
  }

  .steps p {
    color: var(--muted);
  }

  .defs {
    display: grid;
    gap: 1rem;
    margin: 0;
    max-width: 46rem;
  }

  .def {
    display: grid;
    gap: 0.1875rem;
  }

  .def dt {
    font-weight: 600;
  }

  .def dd {
    margin: 0;
    color: var(--muted);
  }

  .shortcut-table {
    width: 100%;
    max-width: 46rem;
    margin-top: 0.5rem;
    border-collapse: collapse;
  }

  .shortcut-table tr + tr {
    border-top: 1px solid var(--line);
  }

  .shortcut-table th,
  .shortcut-table td {
    padding: 0.5rem 0.25rem;
    text-align: left;
    vertical-align: middle;
    font-weight: 400;
  }

  .shortcut-table th {
    width: 14rem;
    padding-right: 1rem;
  }

  .shortcut-table td {
    color: var(--muted);
  }

  .keys {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }

  .callout {
    display: grid;
    grid-template-columns: 1.5rem minmax(0, 1fr);
    gap: 0.625rem;
    padding: 0.75rem 0.875rem;
    border: 1px solid var(--line);
    border-left-width: 3px;
    border-radius: var(--radius-field);
    background: var(--color-base-200);
    max-width: 46rem;
  }

  .callout.is-tip {
    border-left-color: var(--color-success);
  }

  .callout.is-note {
    border-left-color: var(--color-info);
  }

  .callout.is-warning {
    border-left-color: var(--color-warning);
  }

  .callout :global(.callout-icon) {
    margin-top: 0.15rem;
  }

  .callout.is-tip :global(.callout-icon) {
    color: var(--color-success);
  }

  .callout.is-note :global(.callout-icon) {
    color: var(--color-info);
  }

  .callout.is-warning :global(.callout-icon) {
    color: var(--color-warning);
  }

  .callout-title {
    font-weight: 600;
  }

  .callout .bullet-list {
    margin-top: 0.375rem;
  }

  .topic-cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
    gap: 0.75rem;
  }

  .topic-card {
    position: relative;
    display: grid;
    grid-template-columns: 2.25rem minmax(0, 1fr) 1.25rem;
    grid-template-rows: auto 1fr;
    column-gap: 0.75rem;
    row-gap: 0.25rem;
    align-items: start;
    padding: 0.875rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-200);
    color: inherit;
    font: inherit;
    text-align: left;
    transition:
      background-color 120ms ease,
      border-color 120ms ease;
  }

  .topic-card:hover {
    border-color: color-mix(in oklab, var(--color-primary) 45%, var(--line));
    background: color-mix(in oklab, var(--color-primary) 7%, var(--color-base-200));
  }

  .card-icon {
    display: grid;
    grid-row: 1 / span 2;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    border-radius: var(--radius-field);
    background: color-mix(in oklab, var(--color-primary) 15%, transparent);
    color: var(--color-primary);
  }

  .card-title {
    font-weight: 600;
    line-height: 1.35;
  }

  .card-summary {
    grid-column: 2 / span 2;
    color: var(--muted);
    line-height: 1.45;
  }

  .card-arrow {
    display: flex;
    grid-column: 3;
    grid-row: 1;
    margin-top: 0.15rem;
    color: var(--muted);
  }

  .topic-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    padding-top: 0.25rem;
  }

  .related {
    display: grid;
    gap: 0.5rem;
    margin-top: 0.75rem;
    padding-top: 1rem;
    border-top: 1px solid var(--line);
  }

  .related .section-title {
    margin-top: 0;
    color: var(--muted);
    font-weight: 600;
  }

  .related-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .related-link {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.375rem 0.625rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: transparent;
    color: inherit;
    font: inherit;
  }

  .related-link:hover {
    background: var(--hover);
  }

  .related-link :global(svg) {
    color: var(--muted);
  }

  @media (prefers-reduced-motion: reduce) {
    .topic-card {
      transition: none;
    }
  }

  @media (max-width: 860px), (max-height: 560px) {
    .help-box {
      width: calc(100vw - 1.5rem);
      height: calc(100vh - 1.5rem);
    }

    .help-layout {
      grid-template-columns: 1fr;
      grid-template-rows: auto minmax(0, 1fr);
    }

    .help-nav {
      max-height: 16rem;
      padding-top: 0.75rem;
      border-right: 0;
      border-bottom: 1px solid var(--line);
    }

    .help-main {
      padding: 1.25rem 1.25rem 2rem;
    }

    .topic-cards {
      grid-template-columns: 1fr;
    }
  }
</style>
