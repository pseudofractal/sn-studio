<script lang="ts">
  import { Bug, X } from '@lucide/svelte';
  import { desktop } from '../lib/desktop/api';
  import { IS_WEB } from '../lib/platform';
  import { studio } from '../lib/studio.svelte';
</script>

{#if studio.messages.length}
  <div class="toast toast-end z-40" role="status">
    {#each studio.messages as message, index (index)}
      <div class={['toast-alert alert', message.kind === 'error' ? 'alert-error' : 'alert-info']}>
        <span class="toast-text">{message.text}</span>
        <div class="toast-actions">
          {#if message.kind === 'error' && !IS_WEB}
            <button
              class="btn btn-sm"
              onclick={() => {
                studio.dismiss(index);
                void desktop().reportProblem();
              }}
            >
              <Bug size={16} /> Report a problem
            </button>
          {/if}
          <button
            class="btn btn-ghost btn-sm btn-square"
            aria-label="Dismiss"
            onclick={() => studio.dismiss(index)}
          >
            <X size={16} />
          </button>
        </div>
      </div>
    {/each}
  </div>
{/if}

<style>
  .toast-alert {
    display: flex;
    flex-wrap: nowrap;
    align-items: flex-start;
    gap: 0.75rem;
    width: max-content;
    max-width: min(28rem, calc(100vw - 2rem));
  }

  .toast-text {
    flex: 1;
    min-width: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .toast-actions {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    gap: 0.25rem;
  }
</style>
