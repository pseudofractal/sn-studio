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
  import SiteShell from '../components/SiteShell.svelte';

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
  const TopicIcon = $derived(ICONS[topic.icon]);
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

<SiteShell path={`/help/${currentGroup.id}/${topic.id}`}>
  <div class="help-page">
    <header class="help-head">
      <p class="kicker">Help</p>
      <h1>{topic.title}</h1>
      <p class="muted">{topic.summary}</p>
    </header>

    <nav class="group-tabs" aria-label="Help groups">
      {#each helpGroups as entry (entry.id)}
        <a
          class={['group-tab', entry.id === currentGroup.id && 'is-active']}
          href={siteUrl(`/help/${entry.id}/${firstTopicOf(entry.id)}`)}
          aria-current={entry.id === currentGroup.id ? 'page' : undefined}
        >
          {entry.title}
          <span class="muted"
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
            <p class="muted">
              Nothing matches “{trimmedQuery}”. Try a word like reading, colour, export or sync.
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
        <div class="article-top">
          <span class="topic-icon"><TopicIcon size={20} /></span>
          <span class="muted">{currentGroup.title}</span>
          {#if isDesktopOnly}<span class="desktop-badge">Desktop app</span>{/if}
        </div>
        <h2 class="article-title">{topic.title}</h2>
        <p class="article-summary">{topic.summary}</p>

        {#if isDesktopOnly}
          <aside class="desktop-note" role="note">
            This page describes the desktop app. The web viewer does not sync or edit notebooks.
            <a href={siteUrl('/download')}>Download the desktop app</a> for these features.
          </aside>
        {/if}

        <div class="article-body">
          {@render blockList(topic.blocks, topic.id)}
        </div>

        {#if relatedTopics.length}
          <footer class="related">
            <h2 class="article-heading">Related topics</h2>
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
</SiteShell>

<style>
  .help-page {
    width: min(74rem, 100%);
    margin: 0 auto;
    padding: 2rem 1.25rem 4rem;
  }

  .help-head {
    margin-bottom: 1.25rem;
  }

  .kicker {
    margin: 0 0 0.35rem;
    color: var(--color-primary);
    font-weight: 650;
  }

  .help-head h1 {
    margin: 0 0 0.4rem;
    font-size: clamp(1.8rem, 3.2vw, 2.4rem);
    line-height: 1.15;
    letter-spacing: -0.025em;
  }

  .help-head p {
    margin: 0;
    max-width: 60ch;
    line-height: 1.55;
  }

  .group-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    margin-bottom: 1.25rem;
    padding-bottom: 1rem;
    border-bottom: 1px solid var(--line);
  }

  .group-tab {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0.85rem;
    border: 1px solid transparent;
    border-radius: var(--radius-field);
    color: var(--muted);
    text-decoration: none;
    font-weight: 550;
  }

  .group-tab:hover {
    background: var(--hover);
    color: var(--color-base-content);
  }

  .group-tab.is-active {
    border-color: color-mix(in oklab, var(--color-primary) 40%, var(--line));
    background: color-mix(in oklab, var(--color-primary) 12%, transparent);
    color: var(--color-primary);
  }

  .group-tab .muted {
    font-weight: 400;
  }

  .help-layout {
    display: grid;
    grid-template-columns: 17.5rem minmax(0, 1fr);
    gap: 2rem;
    align-items: start;
  }

  .help-side {
    position: sticky;
    top: 4.5rem;
    padding: 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-box);
    background: var(--color-base-200);
  }

  .search-box {
    position: relative;
    margin-bottom: 0.85rem;
  }

  .search-box :global(.search-icon) {
    position: absolute;
    z-index: 1;
    left: 0.625rem;
    top: 50%;
    translate: 0 -50%;
    color: var(--muted);
    pointer-events: none;
  }

  .search-box input {
    padding-left: 2.25rem;
    background: var(--color-base-100);
  }

  .nav-label,
  .nav-count {
    margin: 0.5rem 0.35rem 0.4rem;
    color: var(--muted);
    font-weight: 600;
  }

  .side-list,
  .result-list {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .side-link {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    padding: 0.5rem 0.6rem;
    border-radius: var(--radius-field);
    color: var(--muted);
    text-decoration: none;
    line-height: 1.4;
  }

  .side-link:hover {
    background: var(--hover);
    color: var(--color-base-content);
  }

  .side-link.is-active {
    background: color-mix(in oklab, var(--color-primary) 12%, transparent);
    color: var(--color-primary);
  }

  .side-title {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-weight: 550;
  }

  .result-snippet {
    color: var(--muted);
    font-weight: 400;
  }

  .help-article {
    min-width: 0;
    padding: 1.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-box);
    background: var(--color-base-200);
  }

  .article-top {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-bottom: 0.6rem;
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

  .desktop-badge {
    padding: 0.15rem 0.5rem;
    border-radius: 999px;
    background: color-mix(in oklab, var(--color-warning) 22%, transparent);
    color: var(--color-warning);
    font-weight: 600;
  }

  .article-title {
    margin: 0 0 0.4rem;
    font-size: clamp(1.6rem, 2.8vw, 2.1rem);
    line-height: 1.2;
  }

  .article-summary {
    margin: 0 0 1.25rem;
    color: var(--muted);
    line-height: 1.55;
  }

  .desktop-note {
    margin: 0 0 1.25rem;
    padding: 0.85rem 1rem;
    border: 1px solid color-mix(in oklab, var(--color-warning) 35%, var(--line));
    border-radius: var(--radius-field);
    background: color-mix(in oklab, var(--color-warning) 10%, var(--color-base-100));
    line-height: 1.5;
  }

  .desktop-note a {
    color: var(--color-primary);
  }

  .article-body {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    line-height: 1.65;
  }

  .article-body :global(.article-heading) {
    margin: 1rem 0 0;
    font-size: 1.25rem;
    font-weight: 650;
  }

  .article-body :global(p) {
    margin: 0;
  }

  .article-list {
    margin: 0;
    padding-left: 1.5rem;
  }

  .article-list li + li {
    margin-top: 0.25rem;
  }

  .code-block {
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-300);
  }

  .code-label {
    padding: 0.5rem 0.85rem 0;
    color: var(--muted);
    font-weight: 600;
  }

  .code-block pre {
    margin: 0;
    padding: 0.85rem;
    overflow-x: auto;
    font-size: 0.95rem;
    line-height: 1.55;
  }

  .platform-tabs {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .platform-tablist {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .platform-tab {
    padding: 0.4rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-100);
    color: var(--muted);
    font-weight: 550;
  }

  .platform-tab[aria-selected='true'] {
    border-color: color-mix(in oklab, var(--color-primary) 50%, var(--line));
    background: color-mix(in oklab, var(--color-primary) 12%, transparent);
    color: var(--color-primary);
  }

  .platform-here {
    color: var(--muted);
    font-weight: 400;
  }

  .platform-panel {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    line-height: 1.65;
  }

  .platform-panel[hidden] {
    display: none;
  }

  .steps {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .steps li {
    display: flex;
    gap: 0.75rem;
    align-items: flex-start;
  }

  .step-number {
    display: grid;
    place-items: center;
    width: 1.85rem;
    height: 1.85rem;
    flex: none;
    border-radius: 999px;
    background: color-mix(in oklab, var(--color-primary) 16%, transparent);
    color: var(--color-primary);
    font-weight: 650;
  }

  .steps h3 {
    margin: 0 0 0.2rem;
    font-size: 1.05rem;
    font-weight: 650;
  }

  .defs {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    margin: 0;
  }

  .def dt {
    font-weight: 650;
  }

  .def dd {
    margin: 0.15rem 0 0;
  }

  .shortcut-table {
    width: 100%;
    margin-bottom: 0.5rem;
    border-collapse: collapse;
  }

  .shortcut-table th,
  .shortcut-table td {
    padding: 0.35rem 0.5rem;
    border-bottom: 1px solid var(--line);
    text-align: left;
    vertical-align: top;
  }

  .shortcut-table th {
    width: 40%;
    font-weight: 400;
  }

  .keys {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }

  .callout {
    display: flex;
    gap: 0.75rem;
    padding: 0.85rem 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-100);
  }

  .callout-icon {
    flex: none;
    margin-top: 0.25rem;
    color: var(--color-secondary);
  }

  .callout.is-tip .callout-icon {
    color: var(--color-success);
  }

  .callout.is-warning .callout-icon {
    color: var(--color-warning);
  }

  .callout-title {
    margin: 0 0 0.25rem;
    font-weight: 650;
  }

  .topic-cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    gap: 0.75rem;
  }

  .topic-card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-100);
    color: inherit;
    text-decoration: none;
  }

  .topic-card:hover {
    border-color: var(--color-primary);
    translate: 0 -1px;
  }

  .card-icon {
    color: var(--color-primary);
  }

  .card-title {
    font-weight: 650;
  }

  .card-summary {
    color: var(--muted);
    line-height: 1.45;
  }

  .card-arrow {
    position: absolute;
    top: 0.8rem;
    right: 0.7rem;
    color: var(--muted);
  }

  .related {
    margin-top: 1.75rem;
    padding-top: 1rem;
    border-top: 1px solid var(--line);
  }

  .related-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.65rem;
  }

  .related-link {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.45rem 0.7rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-100);
    color: var(--color-base-content);
    text-decoration: none;
  }

  .related-link:hover {
    border-color: var(--color-primary);
  }

  @media (max-width: 860px) {
    .help-layout {
      grid-template-columns: 1fr;
    }

    .help-side {
      position: static;
    }
  }
</style>
