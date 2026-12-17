<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Cloud from '@lucide/svelte/icons/cloud';
  import HardDrive from '@lucide/svelte/icons/hard-drive';
  import House from '@lucide/svelte/icons/house';
  import { actions } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { explorer } from '#lib/stores/explorer.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import { namedCrumbs } from '#lib/stores/names.svelte.ts';
  import Icon from '../ui/Icon.svelte';

  const location = $derived(explorer.location);
  const items = $derived(location ? namedCrumbs(location) : []);
  const icons = { home: House, drive: HardDrive, cloud: Cloud };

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
    class="input location"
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
      {@const last = index === items.length - 1}
      {#if index > 0}<Icon icon={ChevronRight} size="sm" class="crumb-sep" />{/if}
      <button
        class="crumb"
        class:is-last={last}
        aria-current={last ? 'location' : undefined}
        title={crumb.label}
        onclick={() => location && explorer.navigate({ source: location.source, path: crumb.path })}
      >
        {#if crumb.icon}<Icon icon={icons[crumb.icon]} size="sm" />{/if}
        <span>{crumb.label}</span>
      </button>
    {/each}
  </nav>
{/if}

<style>
  .location {
    flex: 1;
    min-width: 0;
    height: var(--control-md);
  }
</style>
