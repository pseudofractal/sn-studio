/**
 * What the toolbar's Export menu and Studio button do, shared with their keyboard shortcuts and
 * the app menu.
 */
import { studio, type SidePanelSection } from '../lib/studio.svelte';

/** The studio panel shown when the studio opens: the one last closed, at first Colours. */
let lastStudioSection: SidePanelSection = 'colour';

/** Open the studio panels where they were left, or close them. */
export function toggleStudio(): void {
  const open = studio.sidePanelSection;
  if (open === null) {
    studio.sidePanelSection = lastStudioSection;
    return;
  }
  if (open !== 'export') lastStudioSection = open;
  studio.sidePanelSection = null;
}

/** The export panel in the studio, ready to export pages as PDF or images. */
export async function exportCurrent(): Promise<void> {
  if (!studio.current) return;
  const { choosePageFormat } = await import('./ExportPanel.svelte');
  choosePageFormat();
  studio.workspace = 'edit';
  studio.sidePanelSection = 'export';
}

/** The export panel, ready to save the notebook with its edits as a `.note` file. */
export async function saveNoteCopy(): Promise<void> {
  if (!studio.current) return;
  const { chooseExportFormat } = await import('./ExportPanel.svelte');
  chooseExportFormat('note');
  studio.workspace = 'edit';
  studio.sidePanelSection = 'export';
}

/** The print view, with its sheet layout and the printer. */
export function printCurrent(): void {
  if (!studio.current) return;
  studio.workspace = 'print';
}
