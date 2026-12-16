<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import {
    Bug,
    CircleQuestionMark,
    Download,
    FileUp,
    Home,
    Moon,
    Printer,
    Save,
    Sun,
  } from '@lucide/svelte';
  import { studio } from './lib/studio.svelte';
  import { reader } from './lib/reader.svelte';
  import { appearance } from './lib/appearance.svelte';
  import { desktop } from './lib/desktop/api';
  import { help } from './lib/help.svelte';
  import { helpPath } from './lib/help/routes';
  import type { HelpTopicId } from './lib/help/types';
  import { IS_WEB, openSitePage } from './lib/platform';
  import { journal } from './lib/journal.svelte';
  import { notebooks } from './lib/notebooks.svelte';
  import { uiScale } from './lib/uiScale.svelte';
  import { uiScaleShortcut } from './lib/uiScale';
  import { userFonts } from './lib/userFonts.svelte';
  import Welcome from './components/Welcome.svelte';
  import Messages from './components/Messages.svelte';
  import { WRITING_PENS } from './lib/edit/drawing';
  import { contextMenu, type MenuEntry } from './lib/contextMenu.svelte';
  import ContextMenu from './components/ContextMenu.svelte';
  import StarSpinner from './components/StarSpinner.svelte';
  import TabStrip from './components/TabStrip.svelte';
  import {
    exportCurrent,
    printCurrent,
    saveNoteCopy,
    toggleStudio,
  } from './components/readerActions';

  const loadWorkspace = () => import('./components/EditorWorkspace.svelte');

  /** False while the website shows another page and keeps this viewer hidden behind it. */
  const { active = true }: { active?: boolean } = $props();

  let dragging = $state(false);
  let isSettingsOpen = $state(false);
  let isArchiveOpen = $state(false);
  let isSyncSetupOpen = $state(false);
  let isAboutOpen = $state(false);

  onMount(() => {
    void notebooks.load();
    void userFonts.load();
    if (!IS_WEB) {
      desktop().onBeforeClose(() => journal.flush());
      desktop().onOpenRequest((files) => void notebooks.openRequested(files));
    }
  });

  function openHelp(topicId: HelpTopicId = 'overview'): void {
    if (IS_WEB) {
      openSitePage(helpPath(topicId));
      return;
    }
    help.open(topicId);
  }

  function openAbout(): void {
    if (IS_WEB) {
      openSitePage('/');
      return;
    }
    isAboutOpen = true;
  }

  $effect(() => {
    document.documentElement.dataset.theme = appearance.theme;
  });

  $effect(() => {
    if (!active && contextMenu.open) contextMenu.open = null;
  });

  // Every edit is kept in the notebook's journal a moment after it is made.
  $effect(() => {
    if (IS_WEB) return;
    void studio.revisions;
    untrack(() => journal.editsChanged());
  });

  // The page shown is kept as its notebook's place, so the start page can reopen it there.
  $effect(() => {
    const ref = studio.pages[studio.currentPage];
    if (ref) untrack(() => notebooks.notePlace(ref.noteKey, ref.pageIndex));
  });

  // Keep the crash reporter's optional notebook attachment pointed at the local file on screen.
  $effect(() => {
    if (IS_WEB) return;
    const open = studio.activeNoteKey ? studio.note(studio.activeNoteKey) : null;
    const path =
      !studio.isHomeShown && open && open.origin.kind === 'file' ? open.origin.path : null;
    desktop().setActiveNotebook(path);
  });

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
    if (!active || !event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    dragging = false;
    openFiles(event.dataTransfer?.files);
  }

  /**
   * Shortcuts with Ctrl (or Cmd) that work wherever the focus is, even in a text field: they name
   * an action rather than text editing. Returns whether the key was one of them.
   */
  function onCommandKey(event: KeyboardEvent, key: string): boolean {
    const isReading = isNotebookShown;
    if (key === 'tab' || key === 'pagedown' || key === 'pageup') {
      const backwards = key === 'pageup' || (key === 'tab' && event.shiftKey);
      studio.showNeighbour(backwards ? -1 : 1);
    } else if (key === 'o') void notebooks.choose();
    else if (key === 'w' && isReading && studio.activeNoteKey) {
      void notebooks.close(studio.activeNoteKey);
    } else if (key === '/') help.open('shortcuts');
    else if (key === 'f' && isReading) reader.openSearch();
    else if (key === 'g' && isReading) reader.focusPageField();
    else if (key === 'b' && isReading) reader.toggleRail();
    else if (key === '.' && isReading) toggleStudio();
    else if (key === 'e' && isReading) void exportCurrent();
    else if (key === 'p' && isReading) printCurrent();
    else if (key === 's' && isReading && !IS_WEB) void saveNoteCopy();
    else if ((key === '=' || key === '+') && isReading) reader.zoomIn();
    else if (key === '-' && isReading) reader.zoomOut();
    else if (key === '0' && isReading) reader.actualSize();
    else return false;
    return true;
  }

  function onKeydown(event: KeyboardEvent) {
    if (!active) return;
    contextMenu.noteKeyboardMenu(event);
    // The open menu takes the keys; shortcuts wait until it closes.
    if (contextMenu.open) return;
    // Interface size works in any dialog or field: Ctrl/Cmd+Shift+=, - and 0.
    const scaleAction = uiScaleShortcut(event);
    if (scaleAction) {
      event.preventDefault();
      uiScale.act(scaleAction);
      return;
    }
    const withCommand = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    const target = event.target as HTMLElement;
    const isInDialog = target.closest('dialog') !== null;
    if (event.altKey && event.key === 'Home') {
      event.preventDefault();
      if (studio.notes.length) studio.showHome();
      return;
    }
    if (withCommand && !isInDialog && onCommandKey(event, key)) {
      event.preventDefault();
      return;
    }
    if (target.closest('input, textarea, select, dialog')) return;
    if (event.key === '?' && !withCommand && !event.altKey) {
      event.preventDefault();
      openHelp('shortcuts');
      return;
    }
    if (!isNotebookShown) return;
    const isRedo = withCommand && ((key === 'z' && event.shiftKey) || key === 'y');
    const penNumber = Number(event.key);
    const isPenKey =
      !IS_WEB &&
      !withCommand &&
      Number.isInteger(penNumber) &&
      penNumber >= 1 &&
      penNumber <= WRITING_PENS.length;
    if (isRedo && !IS_WEB) {
      event.preventDefault();
      studio.redo();
    } else if (withCommand && key === 'z' && !IS_WEB) {
      event.preventDefault();
      studio.undo();
    } else if (withCommand || event.altKey) {
      return;
    } else if (isPenKey) {
      studio.tool = 'pen';
      studio.choosePen(WRITING_PENS[penNumber - 1].kind);
      reader.isPenOpen = true;
    } else if ((event.key === '[' || event.key === ']') && !IS_WEB) {
      studio.stepPenWidth(event.key === ']' ? 1 : -1);
    } else if (event.key === 'PageDown' || event.key === 'ArrowRight') {
      studio.currentPage = Math.min(studio.currentPage + 1, studio.pages.length - 1);
    } else if (event.key === 'PageUp' || event.key === 'ArrowLeft') {
      studio.currentPage = Math.max(studio.currentPage - 1, 0);
    } else if (event.key === 'Home') {
      studio.currentPage = 0;
    } else if (event.key === 'End') {
      studio.currentPage = studio.pages.length - 1;
    } else if (event.key === 'Escape' && reader.isPenOpen) {
      reader.isPenOpen = false;
      studio.tool = 'pan';
    } else if (key === 'v' && !IS_WEB) studio.tool = 'pan';
    else if (key === 'p' && !IS_WEB) {
      studio.tool = 'pen';
      reader.isPenOpen = true;
    } else if (key === 'e' && !IS_WEB) studio.tool = 'erase';
    else if (key === 'l' && !IS_WEB) studio.tool = 'select';
    else if (key === 't') reader.setTwoPages(!reader.twoPages);
    else if (key === 'd') reader.setDarkPages(!reader.darkPages);
    else if (key === 'f') void reader.toggleFullScreen();
    else if (event.key === 'W') reader.fitPage();
    else if (key === 'w') reader.fitWidth();
    else return;
    event.preventDefault();
  }

  const hasNotes = $derived(studio.notes.length > 0);
  /** A notebook is on screen, rather than the start page. */
  const isNotebookShown = $derived(hasNotes && !studio.isHomeShown);

  const openingLabel = $derived.by(() => {
    const names = studio.openingFileNames;
    if (names.length === 0) return null;
    return names.length === 1 ? `Opening ${names[0]}` : `Opening ${names.length} notebooks`;
  });

  /** The menu everywhere without a menu of its own. */
  function appMenu(): MenuEntry[] {
    const themeName = appearance.theme === 'mocha' ? 'light' : 'dark';
    return [
      {
        label: 'Open a .note file…',
        icon: FileUp,
        shortcut: 'Ctrl+O',
        action: () => void notebooks.choose(),
      },
      {
        label: 'Home',
        icon: Home,
        shortcut: 'Alt+Home',
        disabled: !isNotebookShown,
        action: () => studio.showHome(),
      },
      'separator',
      {
        label: 'Export PDF or images…',
        icon: Download,
        shortcut: 'Ctrl+E',
        disabled: !isNotebookShown,
        action: () => void exportCurrent(),
      },
      {
        label: 'Print…',
        icon: Printer,
        shortcut: 'Ctrl+P',
        disabled: !isNotebookShown,
        action: printCurrent,
      },
      ...(IS_WEB
        ? []
        : [
            {
              label: 'Save .note copy…',
              icon: Save,
              shortcut: 'Ctrl+S',
              disabled: !isNotebookShown,
              action: () => void saveNoteCopy(),
            },
            'separator' as const,
          ]),
      {
        label: 'Help',
        icon: CircleQuestionMark,
        shortcut: '?',
        action: () => openHelp(),
      },
      ...(IS_WEB
        ? []
        : [
            {
              label: 'Report a problem…',
              icon: Bug,
              action: () => void desktop().reportProblem(),
            },
          ]),
      {
        label: `Switch to the ${themeName} theme`,
        icon: appearance.theme === 'mocha' ? Sun : Moon,
        action: () => appearance.toggle(),
      },
    ];
  }

  function onContextMenu(event: MouseEvent) {
    if (!active || event.defaultPrevented || contextMenu.wantsBrowserMenu(event)) return;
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
    if (!active || !event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    dragging = true;
  }}
  ondragleave={(event) => {
    if (!active) return;
    if (!event.relatedTarget) dragging = false;
  }}
  ondrop={onDrop}
/>

<div class="flex h-full flex-col">
  {#if !reader.isFullScreen}
    <TabStrip
      onExportFolder={() => (isArchiveOpen = true)}
      onHelp={() => openHelp()}
      onAbout={openAbout}
      onSettings={() => (isSettingsOpen = true)}
    />
  {/if}

  {#if hasNotes}
    <!-- Kept while the start page shows, so each notebook's place and zoom wait behind it. -->
    <div class={['flex min-h-0 flex-1 flex-col', !isNotebookShown && 'hidden']}>
      {#await loadWorkspace() then { default: EditorWorkspace }}
        <EditorWorkspace />
      {/await}
    </div>
  {/if}
  {#if !isNotebookShown}
    <Welcome
      onOpen={() => notebooks.choose()}
      onSetUpSync={() => (isSyncSetupOpen = true)}
      {dragging}
    />
  {/if}

  {#if isSyncSetupOpen && !IS_WEB}
    {#await import('./components/SyncSetupDialog.svelte') then { default: SyncSetupDialog }}
      <SyncSetupDialog onClose={() => (isSyncSetupOpen = false)} />
    {/await}
  {/if}

  {#if isArchiveOpen && !IS_WEB}
    {#await import('./components/ArchiveDialog.svelte') then { default: ArchiveDialog }}
      <ArchiveDialog onClose={() => (isArchiveOpen = false)} />
    {/await}
  {/if}

  {#if isAboutOpen && !IS_WEB}
    {#await import('./components/AboutDialog.svelte') then { default: AboutDialog }}
      <AboutDialog
        onClose={() => (isAboutOpen = false)}
        onOpenHelp={(topicId) => {
          isAboutOpen = false;
          help.open(topicId);
        }}
      />
    {/await}
  {/if}

  {#if help.isOpen && !IS_WEB}
    {#await import('./components/HelpDialog.svelte') then { default: HelpDialog }}
      <HelpDialog
        onClose={() => help.close()}
        onOpenSetup={() => {
          help.close();
          isSyncSetupOpen = true;
        }}
        onOpenSettings={() => {
          help.close();
          isSettingsOpen = true;
        }}
      />
    {/await}
  {/if}

  {#if isSettingsOpen}
    {#await import('./components/SettingsDialog.svelte') then { default: SettingsDialog }}
      <SettingsDialog onClose={() => (isSettingsOpen = false)} />
    {/await}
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
  {#if studio.isReplayOpen}
    {#await import('./components/ReplayDialog.svelte') then { default: ReplayDialog }}
      <ReplayDialog onClose={() => (studio.isReplayOpen = false)} />
    {/await}
  {/if}
</div>
