<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ExternalLink } from '@lucide/svelte';
  import type { GuideLink } from '../lib/desktop/api';
  import { syncSetup } from '../lib/desktop/syncSetup.svelte';

  /** A link from the setup guide, opened in the system's browser. */
  const { link, children }: { link: GuideLink; children: Snippet } = $props();
</script>

<button
  class="link link-primary inline-flex items-center gap-1"
  data-guide-url={syncSetup.status?.guideLinks[link]}
  onclick={() => syncSetup.openLink(link)}
>
  {@render children()}<ExternalLink size={14} aria-hidden="true" />
</button>
