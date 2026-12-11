<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import {
    FileUp,
    Film,
    Download,
    FolderOutput,
    Moon,
    Redo2,
    Save,
    Settings,
    Sun,
    Undo2,
  } from '@lucide/svelte';
  import { studio, type Workspace } from './lib/studio.svelte';
  import { desktop } from './lib/desktop/api';
  import { journal } from './lib/journal.svelte';
  import { notebooks } from './lib/notebooks.svelte';
  import { userFonts } from './lib/userFonts.svelte';
  import { APP_NAME, APP_SLUG } from './lib/brand';
  import PageList from './components/PageList.svelte';
  import PageView from './components/PageView.svelte';
  import SidePanel from './components/SidePanel.svelte';
  import Welcome from './components/Welcome.svelte';
  import Messages from './components/Messages.svelte';
  import ReplayDialog from './components/ReplayDialog.svelte';
  import PresetsMenu from './components/PresetsMenu.svelte';
  import PrintView from './components/PrintView.svelte';
  import PrintPanel from './components/PrintPanel.svelte';
  import { chooseExportFormat } from './components/ExportPanel.svelte';
  import { WRITING_PENS } from './lib/edit/drawing';
  import { contextMenu, type MenuEntry } from './lib/contextMenu.svelte';
  import ContextMenu from './components/ContextMenu.svelte';
  import Logo from './components/Logo.svelte';
  import StarSpinner from './components/StarSpinner.svelte';
  import SettingsDialog from './components/SettingsDialog.svelte';
  import ArchiveDialog from './components/ArchiveDialog.svelte';

  type Theme = 'mocha' | 'latte';
  const THEME_STORAGE_KEY = `${APP_SLUG}.theme`;
  const WORKSPACES: { id: Workspace; label: string }[] = [
    { id: 'edit', label: 'Edit' },
    { id: 'print', label: 'Print' },
  ];

  let theme = $state<Theme>('mocha');
  let dragging = $state(false);
  let isSettingsOpen = $state(false);
  let isArchiveOpen = $state(false);

  onMount(() => {
    void notebooks.load();
    void userFonts.load();
    desktop().onBeforeClose(() => journal.flush());
    desktop().onOpenRequest((files) => void notebooks.openRequested(files));
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      if (stored === 'mocha' || stored === 'latte') theme = stored;
      else theme = matchMedia('(prefers-color-scheme: light)').matches ? 'latte' : 'mocha';
    } catch {
      theme = 'mocha';
    }
  });

  $effect(() => {
    document.documentElement.dataset.theme = theme;
  });

  // Every edit is kept in the notebook's journal a moment after it is made.
  $effect(() => {
    void studio.revisions;
    untrack(() => journal.editsChanged());
  });

  // Picking up the pen (P, the toolbar) shows the pen's settings in the side panel.
  $effect(() => {
    if (studio.tool === 'pen') untrack(() => (studio.sidePanelSection = 'write'));
  });

  function toggleTheme() {
    theme = theme === 'mocha' ? 'latte' : 'mocha';
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Only the remembered choice is lost.
    }
  }

  async function openFiles(files: FileList | null | undefined) {
    if (!files?.length) return;
    const others = await notebooks.openDropped([...files]);
    const fonts = others.filter((file) => /\.(ttf|otf)$/i.test(file.name));
    if (fonts.length) {
      const added = await userFonts.addFiles(fonts);
      if (added.length) {
        studio.report(
          'info',
          `Added font${added.length === 1 ? '' : 's'}: ${added.map((font) => font.name).join(', ')}.`,
        );
      }
    }
  }

  function onDrop(event: DragEvent) {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    dragging = false;
    openFiles(event.dataTransfer?.files);
  }

  function onKeydown(event: KeyboardEvent) {
    contextMenu.noteKeyboardMenu(event);
    // The open menu takes the keys; shortcuts wait until it closes.
    if (contextMenu.open) return;
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select, dialog')) return;
    const withCommand = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    const isRedo = withCommand && ((key === 'z' && event.shiftKey) || key === 'y');
    const penNumber = Number(event.key);
    const isPenKey =
      !withCommand &&
      Number.isInteger(penNumber) &&
      penNumber >= 1 &&
      penNumber <= WRITING_PENS.length;
    if (isRedo) {
      event.preventDefault();
      studio.redo();
    } else if (withCommand && key === 'z') {
      event.preventDefault();
      studio.undo();
    } else if (withCommand && key === 's') {
      event.preventDefault();
      saveNotebook();
    } else if (withCommand) {
      return;
    } else if (isPenKey) {
      studio.tool = 'pen';
      studio.choosePen(WRITING_PENS[penNumber - 1].kind);
    } else if (event.key === '[' || event.key === ']') {
      studio.stepPenWidth(event.key === ']' ? 1 : -1);
    } else if (event.key === 'PageDown' || event.key === 'ArrowRight') {
      studio.currentPage = Math.min(studio.currentPage + 1, studio.pages.length - 1);
    } else if (event.key === 'PageUp' || event.key === 'ArrowLeft') {
      studio.currentPage = Math.max(studio.currentPage - 1, 0);
    } else if (event.key === 'v') studio.tool = 'pan';
    else if (event.key === 'p') studio.tool = 'pen';
    else if (event.key === 'e') studio.tool = 'erase';
    else if (event.key === 'l') studio.tool = 'select';
  }

  /** Export lives in the editor's side panel. */
  function openExport() {
    studio.workspace = 'edit';
    studio.sidePanelSection = 'export';
  }

  /** Ctrl+S: the export panel, ready to save the notebook as .note. */
  function saveNotebook() {
    if (!hasNotes) return;
    chooseExportFormat('note');
    openExport();
  }

  const hasNotes = $derived(studio.notes.length > 0);

  const openingLabel = $derived.by(() => {
    const names = studio.openingFileNames;
    if (names.length === 0) return null;
    return names.length === 1 ? `Opening ${names[0]}` : `Opening ${names.length} notebooks`;
  });

  /** The menu everywhere without a menu of its own. */
  function appMenu(): MenuEntry[] {
    const themeName = theme === 'mocha' ? 'light' : 'dark';
    return [
      { label: 'Open notes…', icon: FileUp, action: () => void notebooks.choose() },
      'separator',
      {
        label: 'Undo',
        icon: Undo2,
        shortcut: 'Ctrl+Z',
        disabled: !studio.canUndo,
        action: () => studio.undo(),
      },
      {
        label: 'Redo',
        icon: Redo2,
        shortcut: 'Ctrl+Shift+Z',
        disabled: !studio.canRedo,
        action: () => studio.redo(),
      },
      'separator',
      {
        label: 'Save notebook…',
        icon: Save,
        shortcut: 'Ctrl+S',
        disabled: !hasNotes,
        action: saveNotebook,
      },
      { label: 'Export…', icon: Download, disabled: !hasNotes, action: openExport },
      'separator',
      {
        label: `Switch to the ${themeName} theme`,
        icon: theme === 'mocha' ? Sun : Moon,
        action: toggleTheme,
      },
    ];
  }

  function onContextMenu(event: MouseEvent) {
    if (event.defaultPrevented || contextMenu.wantsBrowserMenu(event)) return;
    // Open dialogs keep the browser's menu; the app's actions are behind them.
    if ((event.target as HTMLElement).closest('dialog')) return;
    event.preventDefault();
    contextMenu.showFor(event, event.target as HTMLElement, appMenu());
  }
</script>

<svelte:window
  bind:innerWidth={studio.windowWidth}
  onkeydown={onKeydown}
  oncontextmenu={onContextMenu}
  ondragover={(event) => {
    // Only files from outside; page reordering in the page list is a drag too.
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    dragging = true;
  }}
  ondragleave={(event) => {
    if (!event.relatedTarget) dragging = false;
  }}
  ondrop={onDrop}
/>

<div class="flex h-full flex-col">
  <header class="flex items-center gap-2 border-b border-[var(--line)] bg-base-200 px-3 py-2">
    <Logo {theme} class="h-7 w-7 shrink-0" />
    <h1 class="mr-2 text-base font-semibold">{APP_NAME}</h1>
    {#if hasNotes}
      <!-- Before anything is open, the welcome page has its own button. -->
      <button class="btn btn-sm btn-primary" onclick={() => notebooks.choose()}>
        <FileUp size={18} /> Open notes
      </button>
    {/if}
    {#if hasNotes}
      <div class="join ml-2" role="tablist" aria-label="Workspace">
        {#each WORKSPACES as workspace (workspace.id)}
          <button
            role="tab"
            class={[
              'btn btn-sm join-item',
              studio.workspace === workspace.id && 'btn-active btn-neutral',
            ]}
            aria-selected={studio.workspace === workspace.id}
            onclick={() => (studio.workspace = workspace.id)}
          >
            {workspace.label}
          </button>
        {/each}
      </div>
    {/if}
    <div class="flex-1"></div>
    {#if hasNotes}
      <PresetsMenu />
      <button
        class="btn btn-sm"
        onclick={() => (studio.isReplayOpen = true)}
        disabled={!studio.current}
      >
        <Film size={18} /> Replay
      </button>
      <button class="btn btn-sm btn-secondary" onclick={openExport}>
        <Download size={18} /> Export
      </button>
    {/if}
    <button
      class="btn btn-sm btn-ghost btn-square"
      onclick={() => (isArchiveOpen = true)}
      aria-label="Export notebooks as PDFs"
      title="Export every notebook in a StarNote folder as PDFs"
    >
      <FolderOutput size={18} />
    </button>
    <button
      class="btn btn-sm btn-ghost btn-square"
      onclick={() => (isSettingsOpen = true)}
      aria-label="Settings"
      title="Settings"
    >
      <Settings size={18} />
    </button>
    <button
      class="btn btn-sm btn-ghost btn-square"
      onclick={toggleTheme}
      aria-label={theme === 'mocha' ? 'Use light theme' : 'Use dark theme'}
      title={theme === 'mocha' ? 'Use light theme' : 'Use dark theme'}
    >
      {#if theme === 'mocha'}<Sun size={18} />{:else}<Moon size={18} />{/if}
    </button>
  </header>

  {#if hasNotes}
    <main class="flex min-h-0 flex-1">
      <PageList />
      {#if studio.workspace === 'edit'}
        <PageView />
        <SidePanel />
      {:else}
        <PrintView />
        <PrintPanel />
      {/if}
    </main>
  {:else}
    <Welcome
      onOpen={() => notebooks.choose()}
      onExportPdfs={() => (isArchiveOpen = true)}
      {dragging}
    />
  {/if}

  {#if isArchiveOpen}
    <ArchiveDialog onClose={() => (isArchiveOpen = false)} />
  {/if}

  {#if isSettingsOpen}
    <SettingsDialog onClose={() => (isSettingsOpen = false)} />
  {/if}

  {#if dragging && hasNotes}
    <div
      class="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-base-300/70 text-lg font-semibold"
    >
      Drop .note files to open them
    </div>
  {/if}

  {#if openingLabel}
    <!-- Takes the clicks too, so a notebook is not opened twice while it loads. -->
    <div
      class="fades-in-when-slow fixed inset-0 z-40 grid cursor-progress place-items-center bg-black/35 p-4"
    >
      <div
        class="flex max-w-md flex-col items-center gap-4 rounded-box bg-base-100 px-8 py-6 text-center shadow-lg"
      >
        <StarSpinner label={openingLabel} />
        <p class="[overflow-wrap:anywhere]" aria-hidden="true">{openingLabel}</p>
      </div>
    </div>
  {/if}

  <Messages />
  <ContextMenu />
  {#if studio.isReplayOpen}<ReplayDialog onClose={() => (studio.isReplayOpen = false)} />{/if}
</div>
