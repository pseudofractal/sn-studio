<script lang="ts">
  /** Reading settings: side bar and the page layout choices from the reading options menu. */
  import { reader } from '../lib/reader.svelte';
  import { studio } from '../lib/studio.svelte';
  import SettingsSection from './SettingsSection.svelte';
</script>

<SettingsSection title="Side bar" id="reading-side-bar">
  <label class="flex cursor-pointer items-start gap-2">
    <input
      type="checkbox"
      class="toggle toggle-primary toggle-sm mt-0.5"
      checked={reader.isRailOpen}
      onchange={() => reader.toggleRail()}
    />
    <span>
      Show the side bar
      <span class="muted block"
        >Pages, contents and search beside the notebook. Ctrl+B toggles it.</span
      >
    </span>
  </label>
</SettingsSection>

<SettingsSection title="Page layout" id="reading-layout">
  <p class="muted">
    These are the same choices as the book menu in the reading toolbar, and are remembered for next
    time.
  </p>
  <label id="reading-scroll" class="flex cursor-pointer items-start gap-2">
    <input
      type="checkbox"
      class="toggle toggle-primary toggle-sm mt-0.5"
      checked={studio.continuousScroll}
      onchange={(event) => {
        const isContinuous = event.currentTarget.checked;
        // With no notebook open there is no page view attached to pass this through.
        studio.setContinuousScroll(isContinuous);
        reader.setContinuousScroll(isContinuous);
      }}
    />
    <span>
      Scroll through pages
      <span class="muted block">
        One scrolling column, or one page at a time when this is off.
      </span>
    </span>
  </label>
  <label id="reading-two-pages" class="flex cursor-pointer items-start gap-2">
    <input
      type="checkbox"
      class="toggle toggle-primary toggle-sm mt-0.5"
      checked={reader.twoPages}
      onchange={(event) => {
        reader.setTwoPages(event.currentTarget.checked);
        if (event.currentTarget.checked) studio.setContinuousScroll(true);
      }}
    />
    <span>
      Two pages side by side
      <span class="muted block">Pairs pages like an open book, with the fold between them.</span>
    </span>
  </label>
  <label id="reading-dark-pages" class="flex cursor-pointer items-start gap-2">
    <input
      type="checkbox"
      class="toggle toggle-primary toggle-sm mt-0.5"
      checked={reader.darkPages}
      onchange={(event) => reader.setDarkPages(event.currentTarget.checked)}
    />
    <span>
      Dark pages
      <span class="muted block">Inverts page colours on screen for reading at night.</span>
    </span>
  </label>
</SettingsSection>
