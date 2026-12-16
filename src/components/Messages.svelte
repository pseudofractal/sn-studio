<script lang="ts">
  import { X } from '@lucide/svelte';
  import { studio } from '../lib/studio.svelte';
</script>

{#if studio.messages.length}
  <div class="toast toast-end z-40" role="status">
    {#each studio.messages as message, index (index)}
      <div
        class={[
          'alert max-w-md items-start ',
          message.kind === 'error' ? 'alert-error' : 'alert-info',
        ]}
      >
        <span class="whitespace-pre-wrap break-words">{message.text}</span>
        <button
          class="btn btn-ghost btn-sm btn-square"
          aria-label="Dismiss"
          onclick={() => studio.dismiss(index)}
        >
          <X size={16} />
        </button>
      </div>
    {/each}
  </div>
{/if}
