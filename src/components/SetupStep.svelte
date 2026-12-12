<script lang="ts">
  import type { Snippet } from 'svelte';
  import { CircleCheck } from '@lucide/svelte';

  /** One numbered step of the setup guide; render inside the guide's `<ol>`. */
  const {
    title,
    isDone = false,
    children,
  }: {
    title: string;
    /** Shows that this computer has already done the step. */
    isDone?: boolean;
    children: Snippet;
  } = $props();
</script>

<li class="step-item" data-guide-step>
  <h3 class="flex flex-wrap items-center gap-2 font-semibold">
    {title}
    {#if isDone}
      <span class="badge badge-success badge-soft gap-1" data-guide-skip>
        <CircleCheck size={14} aria-hidden="true" /> Done on this computer
      </span>
    {/if}
  </h3>
  <div class="step-body">{@render children()}</div>
</li>

<style>
  .step-item {
    counter-increment: setup-step;
    position: relative;
    padding-left: 2.5rem;
  }

  .step-item::before {
    content: counter(setup-step);
    position: absolute;
    left: 0;
    top: -0.1rem;
    display: grid;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 999px;
    background: var(--color-primary);
    color: var(--color-primary-content);
    font-weight: 600;
  }

  .step-body {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }

  .step-body :global(ol) {
    list-style: decimal;
    padding-left: 1.25rem;
  }

  .step-body :global(ul) {
    list-style: disc;
    padding-left: 1.25rem;
  }

  .step-body :global(li + li) {
    margin-top: 0.25rem;
  }
</style>
