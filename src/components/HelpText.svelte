<script lang="ts">
  /** Help text with its inline markup: [[keys]] as keycaps, `code` as code and **bold** as strong. */
  import { parseInline } from '../lib/help/inline';

  const { text }: { text: string } = $props();
</script>

{#each parseInline(text) as token, index (index)}{#if token.kind === 'key'}<kbd class="kbd"
      >{token.text}</kbd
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
</style>
