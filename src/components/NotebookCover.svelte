<script lang="ts">
  /** A notebook's picture: its first or last page, or StarNote's thumbnail; blank without one. */
  const { url, class: className = '' }: { url: string | null; class?: string } = $props();
</script>

<span class={['notebook-cover', className]}>
  {#if url}<img src={url} alt="" loading="lazy" />{/if}
</span>

<style>
  .notebook-cover {
    display: block;
    overflow: hidden;
    aspect-ratio: 210 / 297;
    border: 1px solid var(--line);
    border-radius: 0.25rem;
    background: var(--color-base-200);
    transition:
      translate 150ms ease-out,
      border-color 150ms ease-out;
  }

  /* Once there is a picture, its own page proportions shape the cover (A4 or otherwise). */
  .notebook-cover:has(img) {
    aspect-ratio: auto;
  }

  .notebook-cover img {
    display: block;
    width: 100%;
    height: auto;
    object-fit: contain;
  }
</style>
