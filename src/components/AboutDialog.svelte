<script lang="ts">
  import { ChevronRight, CircleQuestionMark, X } from '@lucide/svelte';
  import { APP_NAME, DISCLAIMER } from '../lib/brand';
  import type { HelpTopicId } from '../lib/help/types';

  const {
    onClose,
    onOpenHelp,
  }: { onClose: () => void; onOpenHelp: (topicId: HelpTopicId) => void } = $props();

  let dialog: HTMLDialogElement;

  $effect(() => {
    dialog.showModal();
  });

  const abilityGroups: { title: string; helpTopic: HelpTopicId; items: string[] }[] = [
    {
      title: 'Read',
      helpTopic: 'around',
      items: [
        'Notebooks side by side in tabs',
        'Two pages at once, like a book',
        "Search a PDF's text and its contents",
        'Dark pages and full screen',
      ],
    },
    {
      title: 'Recolour',
      helpTopic: 'colours',
      items: [
        'Change any ink or page colour',
        'Apply one of 30 colour themes',
        'Import your own theme files',
        'Pictures keep their own colours',
      ],
    },
    {
      title: 'Leave things out',
      helpTopic: 'colours',
      items: [
        'Hide highlighters or a single pen',
        'Hide the dots, lines or pictures',
        'Show erased ink in red',
        'Crop pages to the writing',
      ],
    },
    {
      title: 'Write and arrange',
      helpTopic: 'writing',
      items: [
        "Write with the app's six pens",
        'Erase, move, resize and recolour',
        'Reorder, delete and combine pages',
        'Save back to .note for StarNote',
      ],
    },
    {
      title: 'Print and export',
      helpTopic: 'export',
      items: [
        'Print on any paper size',
        'Greyscale or black ink',
        'PDF, PNG, layered SVG or JSON',
        'Replay a page as a video',
      ],
    },
  ];
</script>

<dialog bind:this={dialog} class="modal" onclose={onClose}>
  <div class="modal-box flex max-h-[90vh] max-w-2xl flex-col gap-5">
    <div class="flex items-center justify-between">
      <h2 class="text-lg font-semibold">About {APP_NAME}</h2>
      <button
        class="btn btn-ghost btn-sm btn-square"
        aria-label="Close"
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
    <section class="grid gap-x-8 gap-y-5 sm:grid-cols-2" aria-label="What it does">
      {#each abilityGroups as group (group.title)}
        <div>
          <h3 class="mb-1 font-semibold">
            <button
              class="about-topic"
              title={`Open Help: ${group.title}`}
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
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="muted">{DISCLAIMER}</p>
      <button class="btn btn-sm" onclick={() => onOpenHelp('overview')}>
        <CircleQuestionMark size={16} /> Open Help
      </button>
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button>close</button>
  </form>
</dialog>

<style>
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
  }

  .about-topic:hover {
    color: var(--color-primary);
  }

  .about-topic:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }
</style>
