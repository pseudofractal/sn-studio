<script lang="ts">
  /**
   * Help text with its inline markup: [[keys]] as keycaps, [text](url) as external links, `code`
   * as code and **bold** as strong.
   */
  import { parseInline } from '../lib/help/inline';

  const { text }: { text: string } = $props();
</script>

{#each parseInline(text) as token, index (index)}{#if token.kind === 'key'}<kbd class="kbd"
      >{token.text}</kbd
    >{:else if token.kind === 'link'}<a href={token.url} target="_blank" rel="noopener noreferrer"
      >{token.text}</a
    >{:else if token.kind === 'code'}<code>{token.text}</code
    >{:else if token.kind === 'strong'}<strong>{token.text}</strong>{:else}{token.text}{/if}{/each}

<style>
  code {
    padding: 0.0625rem 0.25rem;
    border-radius: 0.25rem;
    background: var(--pressed);
    font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
  }

  strong {
    font-weight: 600;
    color: var(--color-base-content);
  }

  a {
    color: var(--color-primary);
    font-weight: 500;
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.16em;
    transition: text-decoration-thickness 120ms ease;
  }

  a:hover {
    text-decoration-thickness: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    a {
      transition: none;
    }
  }
</style>
