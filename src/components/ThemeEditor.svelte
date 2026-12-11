<script lang="ts">
  import { FileDown, FileUp, Trash2, X } from '@lucide/svelte';
  import { studio } from '../lib/studio.svelte';
  import { safeFileName, saveToDisk } from '../lib/export';
  import { BUILT_IN_THEMES, parseTheme, ThemeError, type Theme } from '../lib/edit/themes';

  const {
    initialText,
    existing,
    onSaved,
    onClose,
  }: {
    initialText: string;
    /** The custom theme being edited, or null for a new one. */
    existing: Theme | null;
    onSaved: (theme: Theme) => void;
    onClose: () => void;
  } = $props();

  let dialog: HTMLDialogElement;
  let importInput: HTMLInputElement;
  // The editor starts from the text it was opened with and then owns it.
  // svelte-ignore state_referenced_locally
  let text = $state(initialText);

  const parsed = $derived.by((): { theme: Theme } | { error: string } => {
    try {
      const theme = parseTheme(text);
      const clashesWithBuiltIn = BUILT_IN_THEMES.some((builtIn) => builtIn.name === theme.name);
      if (clashesWithBuiltIn)
        return { error: `"${theme.name}" is a built-in theme; pick another name` };
      return { theme };
    } catch (error) {
      if (error instanceof ThemeError) return { error: error.message };
      throw error;
    }
  });
  const replaces = $derived(
    'theme' in parsed &&
      parsed.theme.id !== existing?.id &&
      studio.customThemes.some((theme) => theme.id === parsed.theme.id),
  );

  $effect(() => {
    dialog.showModal();
  });

  function save() {
    if (!('theme' in parsed)) return;
    if (existing && existing.id !== parsed.theme.id) studio.deleteTheme(existing.id);
    studio.saveTheme(parsed.theme);
    onSaved(parsed.theme);
    dialog.close();
  }

  function remove() {
    if (!existing) return;
    studio.deleteTheme(existing.id);
    onSaved(BUILT_IN_THEMES[0]);
    dialog.close();
  }

  function exportTheme() {
    const name = 'theme' in parsed ? parsed.theme.name : 'theme';
    void saveToDisk(new Blob([text]), `${safeFileName(name)}.toml`, {
      extension: 'toml',
      description: 'Colour theme',
    });
  }

  async function importFile(file: File | undefined) {
    if (file) text = await file.text();
  }
</script>

<dialog bind:this={dialog} class="modal" onclose={onClose}>
  <div class="modal-box flex max-h-[90vh] max-w-xl flex-col">
    <div class="mb-3 flex items-center justify-between">
      <h2 class="text-lg font-semibold">{existing ? 'Edit theme' : 'New theme'}</h2>
      <button
        class="btn btn-ghost btn-sm btn-square"
        aria-label="Close"
        onclick={() => dialog.close()}
      >
        <X size={18} />
      </button>
    </div>
    <p class="muted mb-2">
      TOML or JSON: a <code>name</code>, a <code>[colors]</code> table of
      <code>name = "#rrggbb"</code>, and optionally <code>page</code>: the colour for pages.
    </p>
    <textarea
      class="textarea min-h-64 w-full flex-1 font-mono leading-relaxed"
      spellcheck="false"
      aria-label="Theme file"
      bind:value={text}></textarea>
    <div class="mt-2 min-h-12">
      {#if 'theme' in parsed}
        <div class="flex flex-wrap gap-1">
          {#each parsed.theme.colors as color (color.name)}
            <span
              class={[
                'flex items-center gap-1 rounded-sm border px-1 ',
                color.name === parsed.theme.page ? 'border-primary' : 'border-[var(--line)]',
              ]}
              title={color.name === parsed.theme.page ? 'Page colour' : undefined}
            >
              <span class="h-3 w-3 rounded-sm" style:background={color.hex}></span>
              {color.name}
            </span>
          {/each}
        </div>
        {#if replaces}
          <p class="text-warning mt-1">Saving replaces your theme “{parsed.theme.name}”.</p>
        {/if}
      {:else}
        <p class="text-error">{parsed.error}</p>
      {/if}
    </div>
    <div class="modal-action mt-3 items-center">
      <button class="btn btn-ghost btn-sm" onclick={() => importInput.click()}>
        <FileUp size={16} /> Open file
      </button>
      <input
        bind:this={importInput}
        type="file"
        accept=".toml,.json,.txt,application/json"
        class="hidden"
        onchange={(event) => {
          void importFile(event.currentTarget.files?.[0]);
          event.currentTarget.value = '';
        }}
      />
      <button class="btn btn-ghost btn-sm" onclick={exportTheme}>
        <FileDown size={16} /> Save file
      </button>
      {#if existing}
        <button class="btn btn-ghost btn-sm text-error" onclick={remove}>
          <Trash2 size={16} /> Delete
        </button>
      {/if}
      <div class="flex-1"></div>
      <button class="btn btn-sm" onclick={() => dialog.close()}>Cancel</button>
      <button class="btn btn-primary btn-sm" onclick={save} disabled={!('theme' in parsed)}>
        Save theme
      </button>
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button>close</button>
  </form>
</dialog>
