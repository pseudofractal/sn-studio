<script lang="ts">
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
    ShieldCheck,
    TriangleAlert,
    Wrench,
  } from '@lucide/svelte';
  import { helpGroups, helpTopics } from '../../src/lib/help/content';
  import { helpPlatformFromUserAgent } from '../../src/lib/help/platform';
  import { searchHelp } from '../../src/lib/help/search';
  import type {
    HelpBlock,
    HelpGroupId,
    HelpIconName,
    HelpPlatform,
    HelpTab,
    HelpTopic,
    HelpTopicId,
  } from '../../src/lib/help/types';
  import { helpPath } from '../../src/lib/help/routes';
  import { siteUrl } from '../../src/lib/platform';
  import HelpFigure from '../../src/components/HelpFigure.svelte';
  import HelpText from '../../src/components/HelpText.svelte';

  const { group, topicId }: { group: HelpGroupId; topicId: HelpTopicId } = $props();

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
  let platform = $state<HelpPlatform>(detectedPlatform);
  let query = $state('');

  const currentGroup = $derived(helpGroups.find((entry) => entry.id === group) ?? helpGroups[0]);
  const groupTopics = $derived(helpTopics.filter((entry) => entry.group === currentGroup.id));
  const topic = $derived(helpTopics.find((entry) => entry.id === topicId) ?? groupTopics[0]);
  const overviewTopics = $derived(helpTopics.filter((entry) => entry.id !== 'overview'));
  const relatedTopics = $derived(
    (topic.related ?? [])
      .map((id) => helpTopics.find((candidate) => candidate.id === id))
      .filter((candidate): candidate is HelpTopic => candidate !== undefined),
  );
  const trimmedQuery = $derived(query.trim());
  const results = $derived(searchHelp(helpTopics, query));
  const isDesktopOnly = $derived(
    topic.id === 'writing' || topic.group === 'sync' || topic.group === 'work',
  );

  function firstTopicOf(groupId: HelpGroupId): HelpTopicId {
    return helpTopics.find((entry) => entry.group === groupId)?.id ?? 'overview';
  }

  function topicHref(entry: HelpTopic): string {
    return siteUrl(helpPath(entry.id));
  }

  function onTabsKeydown(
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
    requestAnimationFrame(() => document.getElementById(`${idPrefix}-${next.platform}`)?.focus());
  }
</script>

{#snippet blockList(items: readonly HelpBlock[], path: string)}
  {#each items as block, index (index)}
    {#if block.kind === 'heading'}
      <h2 class="article-heading"><HelpText text={block.text} /></h2>
    {:else if block.kind === 'p'}
      <p class="article-para"><HelpText text={block.text} /></p>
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
              onkeydown={(event) => onTabsKeydown(event, block.tabs, tabPrefix, tab.platform)}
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
        <ol class="article-list">
          {#each block.items as item, itemIndex (itemIndex)}
            <li><HelpText text={item} /></li>
          {/each}
        </ol>
      {:else}
        <ul class="article-list">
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
          <h2 class="article-heading">{shortcutGroup.title}</h2>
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
            <ul class="article-list">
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
          <a class="topic-card" href={topicHref(entry)}>
            <span class="card-icon"><Icon size={20} aria-hidden="true" /></span>
            <span class="card-title">{entry.title}</span>
            <span class="card-summary">{entry.summary}</span>
            <span class="card-arrow"><ChevronRight size={18} aria-hidden="true" /></span>
          </a>
        {/each}
      </div>
    {/if}
  {/each}
{/snippet}

<div class="help-page site-page">
  <header class="help-head">
    <div class="help-title-row">
      <h1>{topic.title}</h1>
      {#if isDesktopOnly}<span class="desktop-badge">Desktop app</span>{/if}
    </div>
    <p class="help-summary">{topic.summary}</p>
  </header>

  <nav class="group-tabs" aria-label="Help groups">
    {#each helpGroups as entry (entry.id)}
      <a
        class={['group-tab', entry.id === currentGroup.id && 'is-active']}
        href={siteUrl(`/help/${entry.id}/${firstTopicOf(entry.id)}`)}
        aria-current={entry.id === currentGroup.id ? 'page' : undefined}
      >
        {entry.title}
        <span class="group-count"
          >{helpTopics.filter((candidate) => candidate.group === entry.id).length}</span
        >
      </a>
    {/each}
  </nav>

  <div class="help-layout">
    <aside class="help-side" aria-label="Help topics">
      <div class="search-box">
        <Search size={18} class="search-icon" aria-hidden="true" />
        <input
          class="input input-sm w-full"
          type="search"
          placeholder="Search help"
          aria-label="Search help"
          autocomplete="off"
          spellcheck="false"
          bind:value={query}
        />
      </div>
      {#if trimmedQuery}
        <p class="nav-count" role="status">
          {#if results.length === 0}
            No matches
          {:else}
            {results.length} {results.length === 1 ? 'topic' : 'topics'}
          {/if}
        </p>
        {#if results.length === 0}
          <p class="nav-empty">
            Nothing matches “{trimmedQuery}”. Try reading, colour, export or sync.
          </p>
        {:else}
          <ul class="result-list">
            {#each results as result (result.topic.id)}
              {@const Icon = ICONS[result.topic.icon]}
              <li>
                <a
                  class={['side-link', result.topic.id === topic.id && 'is-active']}
                  href={topicHref(result.topic)}
                >
                  <span class="side-title"
                    ><Icon size={18} aria-hidden="true" />{result.topic.title}</span
                  >
                  <span class="result-snippet">{result.snippet}</span>
                </a>
              </li>
            {/each}
          </ul>
        {/if}
      {:else}
        <p class="nav-label">{currentGroup.title}</p>
        <ul class="side-list">
          {#each groupTopics as entry (entry.id)}
            {@const Icon = ICONS[entry.icon]}
            <li>
              <a
                class={['side-link', entry.id === topic.id && 'is-active']}
                href={topicHref(entry)}
                aria-current={entry.id === topic.id ? 'page' : undefined}
              >
                <span class="side-title"
                  ><Icon size={18} aria-hidden="true" /><span>{entry.title}</span></span
                >
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    </aside>

    <article class="help-article">
      {#if isDesktopOnly}
        <aside class="desktop-note" role="note">
          This page describes features in the desktop app. The browser viewer cannot sync or edit
          notebooks. <a href={siteUrl('/download')}>Download the desktop app</a> to use these features.
        </aside>
      {/if}

      <div class="article-body">
        {@render blockList(topic.blocks, topic.id)}
      </div>

      {#if relatedTopics.length}
        <footer class="related">
          <h2>Related topics</h2>
          <div class="related-links">
            {#each relatedTopics as entry (entry.id)}
              {@const Icon = ICONS[entry.icon]}
              <a class="related-link" href={topicHref(entry)}>
                <Icon size={18} aria-hidden="true" />{entry.title}
                <ChevronRight size={16} aria-hidden="true" />
              </a>
            {/each}
          </div>
        </footer>
      {/if}
    </article>
  </div>
</div>

<style>
  .help-page {
    padding-top: clamp(2.5rem, 5vw, 4.25rem);
    padding-bottom: 5rem;
  }

  .help-head {
    max-width: 62rem;
  }

  .help-title-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.8rem 1.1rem;
  }

  h1 {
    margin: 0;
    font-size: clamp(2.6rem, 5.5vw, 4.6rem);
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.055em;
  }

  .desktop-badge {
    padding: 0.25rem 0.65rem;
    border: 1px solid color-mix(in oklab, var(--site-warn) 45%, transparent);
    border-radius: 0.35rem;
    color: var(--site-warn);
    font-weight: 600;
    white-space: nowrap;
  }

  .help-summary {
    margin: 0.85rem 0 0;
    max-width: 62ch;
    color: var(--site-muted);
    font-size: clamp(1.05rem, 1.5vw, 1.2rem);
    line-height: 1.55;
  }

  .group-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.65rem;
    margin-top: 2.25rem;
    border-bottom: 1px solid var(--site-line);
  }

  .group-tab {
    display: inline-flex;
    align-items: baseline;
    gap: 0.4rem;
    margin-bottom: -1px;
    padding: 0.55rem 0 0.65rem;
    border-bottom: 2px solid transparent;
    color: var(--site-muted);
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
  }

  .group-tab:hover {
    color: var(--site-ink);
  }

  .group-tab.is-active {
    border-color: var(--site-accent);
    color: var(--site-ink);
  }

  .group-count {
    color: var(--site-muted);
    font-weight: 450;
    font-variant-numeric: tabular-nums;
  }

  .help-layout {
    display: grid;
    grid-template-columns: 16.5rem minmax(0, 1fr);
    gap: clamp(2rem, 5vw, 4.5rem);
    align-items: start;
    margin-top: 2.25rem;
  }

  .help-side {
    position: sticky;
    top: 5.5rem;
    min-width: 0;
  }

  .search-box {
    position: relative;
    margin-bottom: 1.1rem;
  }

  .search-box :global(.search-icon) {
    position: absolute;
    z-index: 1;
    top: 50%;
    left: 0.7rem;
    translate: 0 -50%;
    color: var(--site-muted);
    pointer-events: none;
  }

  .search-box input {
    width: 100%;
    height: 2.6rem;
    padding: 0 0.75rem 0 2.35rem;
    border: 1px solid var(--site-line-strong);
    border-radius: 0.45rem;
    background: var(--site-surface);
    color: var(--site-ink);
    font: inherit;
  }

  .search-box input::placeholder {
    color: var(--site-muted);
  }

  .search-box input:focus {
    border-color: var(--site-accent);
    outline: 2px solid var(--site-accent);
    outline-offset: 1px;
  }

  .nav-label,
  .nav-count {
    margin: 0.4rem 0.65rem 0.55rem;
    color: var(--site-muted);
    font-weight: 600;
  }

  .nav-empty {
    margin: 0 0.65rem;
    color: var(--site-muted);
    line-height: 1.55;
  }

  .side-list,
  .result-list {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .side-link {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.5rem 0.65rem;
    border-radius: 0.4rem;
    color: var(--site-muted);
    line-height: 1.4;
    text-decoration: none;
  }

  .side-link:hover {
    background: var(--site-hover);
    color: var(--site-ink);
  }

  .side-link.is-active {
    background: var(--site-accent-soft);
    box-shadow: inset 2px 0 0 var(--site-accent);
    color: var(--site-ink);
  }

  .side-title {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    font-weight: 550;
  }

  .side-link.is-active .side-title {
    color: var(--site-ink);
  }

  .result-snippet {
    color: var(--site-muted);
    font-weight: 400;
    line-height: 1.45;
  }

  .help-article {
    min-width: 0;
    max-width: 70ch;
  }

  .desktop-note {
    margin: 0 0 1.5rem;
    padding: 0.85rem 1rem;
    border-left: 2px solid var(--site-warn);
    border-radius: 0 0.4rem 0.4rem 0;
    background: color-mix(in oklab, var(--site-warn) 8%, transparent);
    line-height: 1.6;
  }

  .desktop-note a {
    color: var(--site-accent);
    font-weight: 500;
  }

  .article-body {
    display: flex;
    flex-direction: column;
    gap: 1.05rem;
    font-size: 1.0625rem;
    line-height: 1.72;
  }

  .article-body :global(.article-heading) {
    margin: 1.35rem 0 0.1rem;
    color: var(--site-ink);
    font-size: 1.5rem;
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: -0.025em;
  }

  .article-body :global(.article-heading:first-child) {
    margin-top: 0;
  }

  .article-body :global(p) {
    margin: 0;
    max-width: 68ch;
  }

  .article-body :global(a) {
    color: var(--site-accent);
    font-weight: 500;
  }

  .article-body :global(strong) {
    color: var(--site-ink);
    font-weight: 600;
  }

  .article-body :global(code) {
    padding: 0.08rem 0.3rem;
    border-radius: 0.25rem;
    background: var(--site-raised);
    color: var(--site-ink);
    font-family: var(--site-mono);
  }

  .article-list {
    margin: 0;
    padding-left: 1.4rem;
    max-width: 68ch;
  }

  .article-list li + li {
    margin-top: 0.3rem;
  }

  .article-list li::marker {
    color: var(--site-accent);
  }

  .code-block {
    overflow: hidden;
    border: 1px solid var(--site-line);
    border-radius: 0.5rem;
    background: var(--site-raised);
  }

  .code-label {
    padding: 0.6rem 0.9rem 0;
    color: var(--site-muted);
    font-weight: 600;
  }

  .code-block pre {
    margin: 0;
    padding: 0.85rem 0.9rem 0.95rem;
    overflow-x: auto;
    font-size: 1rem;
    line-height: 1.6;
  }

  .code-block code {
    font-family: var(--site-mono);
    white-space: pre;
  }

  .platform-tabs {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    margin: 0.25rem 0;
  }

  .platform-tablist {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .platform-tab {
    padding: 0.4rem 0.8rem;
    border: 1px solid var(--site-line-strong);
    border-radius: 0.4rem;
    background: transparent;
    color: var(--site-muted);
    font: inherit;
    font-weight: 550;
  }

  .platform-tab:hover {
    color: var(--site-ink);
  }

  .platform-tab[aria-selected='true'] {
    border-color: var(--site-accent);
    background: var(--site-accent-soft);
    color: var(--site-ink);
  }

  .platform-here {
    color: var(--site-muted);
    font-weight: 400;
  }

  .platform-panel {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    line-height: 1.68;
  }

  .platform-panel[hidden] {
    display: none;
  }

  .steps {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .steps li {
    display: flex;
    align-items: flex-start;
    gap: 0.85rem;
  }

  .step-number {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    flex: none;
    border: 1px solid var(--site-accent);
    border-radius: 0.4rem;
    color: var(--site-accent);
    font-size: 1rem;
    font-weight: 650;
  }

  .steps h3 {
    margin: 0.15rem 0 0.25rem;
    font-size: 1.08rem;
    font-weight: 650;
  }

  .defs {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    margin: 0;
  }

  .def dt {
    font-weight: 650;
  }

  .def dd {
    margin: 0.15rem 0 0;
    color: var(--site-muted);
  }

  .shortcut-table {
    width: 100%;
    max-width: 68ch;
    margin-bottom: 0.6rem;
    border-collapse: collapse;
  }

  .shortcut-table th,
  .shortcut-table td {
    padding: 0.45rem 0.5rem;
    border-bottom: 1px solid var(--site-line);
    text-align: left;
    vertical-align: top;
  }

  .shortcut-table th {
    width: 42%;
    font-weight: 400;
  }

  .keys {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }

  .keys :global(.kbd) {
    border: 1px solid var(--site-line-strong);
    background: var(--site-surface);
    color: var(--site-ink);
    font-family: var(--site-mono);
  }

  .callout {
    display: flex;
    gap: 0.75rem;
    padding: 0.85rem 1rem;
    border-left: 2px solid var(--site-accent);
    border-radius: 0 0.4rem 0.4rem 0;
    background: var(--site-surface);
  }

  .callout-icon {
    flex: none;
    margin-top: 0.25rem;
    color: var(--site-accent);
  }

  .callout.is-tip {
    border-left-color: var(--site-ok);
  }

  .callout.is-tip .callout-icon {
    color: var(--site-ok);
  }

  .callout.is-warning {
    border-left-color: var(--site-warn);
  }

  .callout.is-warning .callout-icon {
    color: var(--site-warn);
  }

  .callout-title {
    margin: 0 0 0.25rem;
    font-weight: 650;
  }

  .topic-cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
    gap: 0.75rem;
  }

  .topic-card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 1.1rem;
    border: 1px solid var(--site-line);
    border-radius: 0.55rem;
    background: var(--site-surface);
    color: var(--site-ink);
    text-decoration: none;
    transition: border-color 140ms ease-out;
  }

  .topic-card:hover {
    border-color: var(--site-accent);
    color: var(--site-ink);
  }

  .card-icon {
    color: var(--site-accent);
  }

  .card-title {
    font-weight: 650;
  }

  .card-summary {
    color: var(--site-muted);
    line-height: 1.45;
  }

  .card-arrow {
    position: absolute;
    top: 1rem;
    right: 0.8rem;
    color: var(--site-muted);
  }

  .related {
    margin-top: 3rem;
    padding-top: 1.5rem;
    border-top: 1px solid var(--site-line);
  }

  .related h2 {
    margin: 0 0 0.7rem;
    font-size: 1.15rem;
    font-weight: 650;
    letter-spacing: -0.015em;
  }

  .related-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem 1.5rem;
  }

  .related-link {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    color: var(--site-ink);
    font-weight: 550;
    text-decoration: none;
  }

  .related-link:hover {
    color: var(--site-accent);
  }

  @media (max-width: 860px) {
    .help-layout {
      grid-template-columns: 1fr;
      gap: 2rem;
    }

    .help-side {
      position: static;
    }

    .side-list {
      flex-direction: row;
      flex-wrap: wrap;
      gap: 0.25rem;
    }

    .side-link {
      padding: 0.45rem 0.65rem;
      border: 1px solid var(--site-line);
    }

    .side-link.is-active {
      border-color: var(--site-accent);
      box-shadow: none;
    }

    .nav-label {
      margin-left: 0;
    }
  }
</style>
