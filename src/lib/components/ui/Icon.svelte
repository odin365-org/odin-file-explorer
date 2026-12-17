<script lang="ts">
  import type { LucideIcon } from '@lucide/svelte';

  interface Props {
    icon: LucideIcon;
    size?: 'sm' | 'md' | 'lg' | 'xl';
    class?: string;
  }

  let { icon: Glyph, size = 'md', class: className = '' }: Props = $props();
</script>

<!-- One stroke width for every icon in the app (docs/DESIGN.md). -->
<Glyph class="ic icon icon-{size} {className}" strokeWidth={1.75} aria-hidden="true" />
