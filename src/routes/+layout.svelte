<script lang="ts">
  import '#lib/styles/base.css';
  import { boot } from '#lib/boot.svelte.ts';
  import type { Snippet } from 'svelte';

  let { children }: { children: Snippet } = $props();

  boot();
</script>

{@render children()}
