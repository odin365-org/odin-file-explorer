<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { actions } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { connections } from '#lib/stores/connections.svelte.ts';
  import { explorer } from '#lib/stores/explorer.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import { crumbs } from '#lib/utils/paths.ts';
  import Icon from '../ui/Icon.svelte';

  const location = $derived(explorer.location);
  const items = $derived.by(() => {
    if (!location) return [];
    const root =
      location.source.type === 's3' ? connections.name(location.source.connectionId) : '';
    return crumbs(location, root);
  });

  let input = $state<HTMLInputElement>();
  let text = $state('');

  $effect(() => {
    if (ui.editingLocation && location && input) {
      text = actions.displayPath(location, location.path);
      input.focus();
      input.select();
    }
  });

  function stopEditing() {
    ui.editingLocation = false;
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();
      actions.goTo(text);
      stopEditing();
      ui.focusList();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      stopEditing();
      ui.focusList();
    }
  }
</script>

{#if ui.editingLocation}
  <input
    class="location"
    bind:this={input}
    bind:value={text}
    aria-label={i18n.t('location.label')}
    placeholder={i18n.t('location.placeholder')}
    spellcheck="false"
    autocomplete="off"
    {onkeydown}
    onblur={stopEditing}
  />
{:else}
  <!-- Double-click on the empty part of the bar edits the path, like in most file managers. -->
  <nav
    class="crumbs"
    aria-label={i18n.t('location.label')}
    ondblclick={(e) => {
      if (e.target === e.currentTarget) ui.editingLocation = true;
    }}
  >
    {#each items as crumb, index (crumb.path)}
      {#if index > 0}<Icon icon={ChevronRight} size="sm" class="sep" />{/if}
      <button
        class="crumb"
        aria-current={index === items.length - 1 ? 'location' : undefined}
        onclick={() => location && explorer.navigate({ source: location.source, path: crumb.path })}
      >
        {crumb.label}
      </button>
    {/each}
  </nav>
{/if}

<style>
  .crumbs,
  .location {
    flex: 1;
    min-width: 0;
    height: var(--control-md);
  }
  .crumbs {
    display: flex;
    align-items: center;
    gap: 2px;
    overflow: hidden;
    padding: 0 var(--space-1);
    border-radius: var(--radius-md);
  }
  .crumbs :global(.sep) {
    color: var(--fg-disabled);
  }
  .crumb {
    flex-shrink: 1;
    min-width: 0;
    max-width: 240px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    height: var(--control-sm);
    padding: 0 var(--space-1);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--fg-muted);
  }
  .crumb:hover {
    background: var(--bg-hover);
    color: var(--fg);
  }
  .crumb[aria-current='location'] {
    flex-shrink: 0;
    color: var(--fg);
    font-weight: var(--weight-semibold);
  }
  .location {
    padding: 0 var(--space-2);
    border: 1px solid var(--accent);
    border-radius: var(--radius-md);
    background: var(--bg-input);
    box-shadow: 0 0 0 3px var(--focus-halo);
    font-family: var(--font-mono);
    font-size: var(--text-sm);
  }
</style>
