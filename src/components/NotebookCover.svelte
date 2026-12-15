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
    border: 1px solid var(--line);
    border-radius: 0.25rem;
    background: var(--color-base-200);
    transition:
      translate 150ms ease-out,
      border-color 150ms ease-out;
  }

  .notebook-cover img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top;
  }
</style>
