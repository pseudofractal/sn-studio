<script lang="ts">
  import { Check, Copy } from '@lucide/svelte';
  import { CopyFeedback } from '../lib/copyFeedback.svelte';

  /** A command or file to paste into a terminal or editor, with a button that copies it. */
  const {
    text,
    label = 'Copy',
    language = 'sh',
    guideText,
  }: {
    text: string;
    label?: string;
    /** The code fence's language when the whole guide is copied as Markdown. */
    language?: string;
    /** What the whole guide's copy shows instead of `text`, for example without a secret. */
    guideText?: string;
  } = $props();

  const feedback = new CopyFeedback();
</script>

<div class="command" data-guide-code={guideText ?? text} data-guide-language={language}>
  <pre><code>{text}</code></pre>
  <button class="btn btn-ghost btn-sm shrink-0" onclick={() => feedback.copy(text)}>
    {#if feedback.isCopied}
      <Check size={16} aria-hidden="true" /> Copied
    {:else}
      <Copy size={16} aria-hidden="true" /> {label}
    {/if}
  </button>
</div>

<style>
  .command {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    border-radius: var(--radius-field, 0.5rem);
    background: var(--color-base-200);
    padding: 0.5rem 0.5rem 0.5rem 0.75rem;
  }

  pre {
    flex: 1;
    min-width: 0;
    margin: 0;
    padding-top: 0.25rem;
    /* Long commands wrap rather than scroll, so the whole command is in view before copying. */
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-family: var(--font-mono, ui-monospace, monospace);
  }
</style>
