<script lang="ts">
  import { X } from '@lucide/svelte';
  import { APP_NAME, DISCLAIMER } from '../lib/brand';

  const { onClose }: { onClose: () => void } = $props();

  let dialog: HTMLDialogElement;

  $effect(() => {
    dialog.showModal();
  });

  const abilityGroups = [
    {
      title: 'Read',
      items: [
        'Notebooks side by side in tabs',
        'Two pages at once, like a book',
        "Search a PDF's text and its contents",
        'Dark pages and full screen',
      ],
    },
    {
      title: 'Recolour',
      items: [
        'Change any ink or page colour',
        'Apply one of 30 colour themes',
        'Import your own theme files',
        'Pictures keep their own colours',
      ],
    },
    {
      title: 'Leave things out',
      items: [
        'Hide highlighters or a single pen',
        'Hide the dots, lines or pictures',
        'Show erased ink in red',
        'Crop pages to the writing',
      ],
    },
    {
      title: 'Write and arrange',
      items: [
        "Write with the app's six pens",
        'Erase, move, resize and recolour',
        'Reorder, delete and combine pages',
        'Save back to .note for StarNote',
      ],
    },
    {
      title: 'Print and export',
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
          <h3 class="mb-1 font-semibold">{group.title}</h3>
          <ul class="list-disc space-y-0.5 pl-5">
            {#each group.items as item (item)}
              <li>{item}</li>
            {/each}
          </ul>
        </div>
      {/each}
    </section>
    <p class="muted">{DISCLAIMER}</p>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button>close</button>
  </form>
</dialog>
