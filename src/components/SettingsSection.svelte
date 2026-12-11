<script lang="ts">
  import type { Snippet } from 'svelte';

  /** One titled setting in the settings dialog. */
  const { title, children }: { title: string; children: Snippet } = $props();

  const headingId = $props.id();
</script>

<section class="flex flex-col gap-2" aria-labelledby={headingId}>
  <h3 id={headingId} class="font-semibold">{title}</h3>
  {@render children()}
</section>
