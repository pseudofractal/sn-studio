<script lang="ts">
  /**
   * Whether exports and printing take the edits made here or the notebook as StarNote left it.
   * One choice for Export, Print and the print preview, remembered for next time.
   */
  import { studio, type ExportEdits } from '../lib/studio.svelte';

  let { disabled = false }: { disabled?: boolean } = $props();

  const OPTIONS: { id: ExportEdits; label: string; title: string }[] = [
    {
      id: 'edited',
      label: 'With my edits',
      title: 'The notebook with the strokes, erasing, moves and colours made here layered on top',
    },
    {
      id: 'drive',
      label: 'StarNote copy',
      title: 'The notebook exactly as StarNote has it, without the edits made here',
    },
  ];
</script>

<fieldset {disabled}>
  <legend class="panel-heading">Notebook</legend>
  <div class="join flex" role="radiogroup" aria-label="Notebook">
    {#each OPTIONS as option (option.id)}
      <input
        type="radio"
        class="btn btn-sm join-item flex-1"
        name="export-edits"
        aria-label={option.label}
        title={option.title}
        value={option.id}
        checked={studio.exportEdits === option.id}
        onchange={() => studio.setExportEdits(option.id)}
      />
    {/each}
  </div>
</fieldset>
