<script lang="ts">
  import type { Snippet } from 'svelte';

  /** One titled setting in the settings dialog; `id` is the anchor the search scrolls to. */
  const { title, id, children }: { title: string; id?: string; children: Snippet } = $props();

  const headingId = $props.id();
</script>

<section {id} class="flex flex-col gap-2" aria-labelledby={headingId}>
  <h3 id={headingId} class="font-semibold">{title}</h3>
  {@render children()}
</section>
