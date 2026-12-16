<script lang="ts">
  import { FolderOpen, X } from '@lucide/svelte';
  import { DISCLAIMER } from '../lib/brand';
  import { pdfArchive } from '../lib/pdfArchive.svelte';

  const { onClose }: { onClose: () => void } = $props();

  let dialog: HTMLDialogElement;

  $effect(() => {
    dialog.showModal();
  });

  const source = $derived(pdfArchive.source);
  const target = $derived(pdfArchive.target);
  const backupCount = $derived(source?.backups.length ?? 0);
  const written = $derived(pdfArchive.results.filter((result) => result.path !== null));
  const failed = $derived(pdfArchive.results.filter((result) => result.path === null));
  const withProblems = $derived(written.filter((result) => result.problems.length > 0));
  const writtenPages = $derived(written.reduce((sum, result) => sum + result.pageCount, 0));
  const isFinished = $derived(!pdfArchive.isRunning && pdfArchive.results.length > 0);

  function notebooks(count: number): string {
    return `${count} notebook${count === 1 ? '' : 's'}`;
  }
</script>

<dialog bind:this={dialog} class="modal" onclose={onClose}>
  <div class="modal-box dialog-box max-w-2xl">
    <div class="dialog-head">
      <h2>Export notebooks as PDFs</h2>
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

    <p class="muted">
      Each notebook in your StarNote folder's backups becomes a PDF, in a folder named after its
      library folder in StarNote. Both kinds of backup are read: a notebook's own (<code
        >&lt;title&gt;_&lt;date&gt;.note</code
      >) and a backup of the whole library, which holds every notebook. The newest backup of each
      notebook is used; changes made after it are not in the PDF.
    </p>

    <section class="flex flex-col gap-2" aria-labelledby="archive-source">
      <h3 id="archive-source" class="font-semibold">StarNote folder</h3>
      <p class="folder" title={source?.folder}>{source?.folder ?? 'None chosen'}</p>
      {#if source}
        <p class={backupCount ? 'muted' : 'text-warning'}>
          {backupCount
            ? `Backups of ${notebooks(backupCount)}.`
            : 'No StarNote backups in this folder. Choose the folder that holds the dated .note files.'}
        </p>
      {/if}
      <div>
        <button
          class="btn btn-sm"
          disabled={pdfArchive.isRunning}
          onclick={() => pdfArchive.chooseSource()}
        >
          {source ? 'Change…' : 'Choose…'}
        </button>
      </div>
    </section>

    <section class="flex flex-col gap-2" aria-labelledby="archive-target">
      <h3 id="archive-target" class="font-semibold">Where the PDFs go</h3>
      <p class="folder" title={target?.folder}>{target?.folder ?? 'None chosen'}</p>
      <p class="muted">A PDF already there with the same name is replaced.</p>
      {#if target?.isInsideSource}
        <p role="note" class="alert alert-warning alert-soft">
          This folder is inside your StarNote folder, so a Drive sync tool may upload the PDFs or
          delete them.
        </p>
      {/if}
      <div class="flex flex-wrap gap-2">
        <button
          class="btn btn-sm"
          disabled={!source || pdfArchive.isRunning}
          onclick={() => pdfArchive.chooseTarget()}
        >
          {target ? 'Change…' : 'Choose…'}
        </button>
        {#if target}
          <button class="btn btn-sm btn-ghost" onclick={() => pdfArchive.showTarget()}>
            <FolderOpen size={16} /> Show
          </button>
        {/if}
      </div>
    </section>

    <label class="flex cursor-pointer items-center gap-2">
      <input
        type="checkbox"
        class="checkbox checkbox-primary checkbox-sm"
        bind:checked={pdfArchive.usesStudioLook}
        disabled={pdfArchive.isRunning}
      />
      <span>Use the colours and filters set in this app, instead of the notebooks' own</span>
    </label>

    {#if pdfArchive.error}
      <p role="alert" class="alert alert-error alert-soft">{pdfArchive.error}</p>
    {/if}

    {#if pdfArchive.isRunning && pdfArchive.progress}
      {@const progress = pdfArchive.progress}
      <div class="flex flex-col gap-2" aria-live="polite">
        <p>
          Notebook {progress.index + 1} of {backupCount}: {progress.title}
          <span class="muted">({progress.stage})</span>
        </p>
        <progress
          class="progress progress-primary w-full"
          value={progress.index + progress.fraction}
          max={backupCount}
        ></progress>
      </div>
    {/if}

    {#if isFinished}
      <div class="flex flex-col gap-2" aria-live="polite">
        <p>
          Wrote {written.length} PDF{written.length === 1 ? '' : 's'} with {writtenPages} pages{failed.length
            ? `; ${notebooks(failed.length)} could not be exported`
            : ''}.
        </p>
        {#if failed.length}
          <ul class="list-disc pl-5">
            {#each failed as result, resultIndex (resultIndex)}
              <li>{result.title}: {result.problems.join('; ')}</li>
            {/each}
          </ul>
        {/if}
        {#if withProblems.length}
          <details>
            <summary class="cursor-pointer">
              {notebooks(withProblems.length)} with something left out
            </summary>
            <ul class="list-disc pl-5">
              {#each withProblems as result (result.path)}
                {#each result.problems as problem, problemIndex (problemIndex)}
                  <li>{problem}</li>
                {/each}
              {/each}
            </ul>
          </details>
        {/if}
      </div>
    {/if}

    <div class="dialog-foot">
      <p class="muted">{DISCLAIMER}</p>
      <div class="dialog-actions">
        {#if pdfArchive.isRunning}
          <button
            class="btn btn-sm"
            disabled={pdfArchive.isStopping}
            onclick={() => pdfArchive.stop()}
          >
            {pdfArchive.isStopping ? 'Stopping after this notebook…' : 'Stop'}
          </button>
        {:else}
          <button
            class="btn btn-primary btn-sm"
            disabled={!pdfArchive.canStart}
            onclick={() => pdfArchive.run()}
          >
            Export {backupCount ? notebooks(backupCount) : 'notebooks'}
          </button>
        {/if}
      </div>
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button>close</button>
  </form>
</dialog>

<style>
  .folder {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono, ui-monospace, monospace);
  }
</style>
