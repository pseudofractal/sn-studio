<script lang="ts">
  import { Bug, ChevronRight, CircleQuestionMark, X } from '@lucide/svelte';
  import { desktop } from '../lib/desktop/api';
  import { APP_NAME, DISCLAIMER } from '../lib/brand';
  import { ABOUT_GROUPS } from '../lib/about';
  import type { HelpTopicId } from '../lib/help/types';

  const {
    onClose,
    onOpenHelp,
  }: { onClose: () => void; onOpenHelp: (topicId: HelpTopicId) => void } = $props();

  let dialog: HTMLDialogElement;

  $effect(() => {
    dialog.showModal();
  });

  const abilityGroups = ABOUT_GROUPS;
</script>

<dialog bind:this={dialog} class="modal" onclose={onClose}>
  <div class="modal-box dialog-box max-w-2xl">
    <div class="dialog-head">
      <h2>About {APP_NAME}</h2>
      <span class="spacer"></span>
      <button
        class="btn btn-ghost btn-sm btn-square"
        aria-label="Close"
        title="Close (Esc)"
        onclick={() => dialog.close()}
      >
        <X size={18} />
      </button>
    </div>
    <p>
      An unofficial studio for your StarNote notebooks. Open a notebook from your StarNote sync
      folder, or a .note file exported from StarNote. Your notes stay on this computer: the app
      makes no network requests.
    </p>
    <p class="about-terms muted">
      StarNote is made by BOOX and governed by its own
      <a href="https://starnote.ai/webview?type=service" target="_blank" rel="noopener noreferrer"
        >User Service Agreement</a
      >. SN Studio is an independent project and includes none of StarNote's app or content.
    </p>
    <section class="grid gap-x-8 gap-y-5 sm:grid-cols-2" aria-label="What it does">
      {#each abilityGroups as group (group.title)}
        <div>
          <h3 class="mb-1 font-semibold">
            <button
              class="about-topic"
              title={`Open the ${group.title} help topic`}
              onclick={() => onOpenHelp(group.helpTopic)}
            >
              {group.title}<ChevronRight size={16} aria-hidden="true" />
            </button>
          </h3>
          <ul class="list-disc space-y-0.5 pl-5">
            {#each group.items as item (item)}
              <li>{item}</li>
            {/each}
          </ul>
        </div>
      {/each}
    </section>
    <div class="dialog-foot">
      <p class="muted">{DISCLAIMER}</p>
      <div class="flex flex-wrap items-center gap-2">
        <button class="btn btn-sm btn-ghost" onclick={() => void desktop().reportProblem()}>
          <Bug size={16} /> Report a problem…
        </button>
        <button class="btn btn-sm" onclick={() => onOpenHelp('overview')}>
          <CircleQuestionMark size={16} /> Open Help
        </button>
      </div>
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button>close</button>
  </form>
</dialog>

<style>
  .about-terms {
    margin: 0;
    line-height: 1.5;
  }

  .about-terms a {
    color: var(--color-primary);
    font-weight: 500;
  }

  .about-terms a:hover {
    text-decoration: underline;
  }

  .about-topic {
    display: inline-flex;
    align-items: center;
    gap: 0.125rem;
    padding: 0;
    border: 0;
    border-radius: 0.25rem;
    background: transparent;
    color: inherit;
    font: inherit;
    font-weight: 600;
    transition: color 120ms ease;
  }

  .about-topic:hover {
    color: var(--color-primary);
  }

  .about-topic:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }
</style>
