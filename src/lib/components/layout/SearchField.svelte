<script lang="ts">
  import Search from '@lucide/svelte/icons/search';
  import X from '@lucide/svelte/icons/x';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { explorer } from '#lib/stores/explorer.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import Icon from '../ui/Icon.svelte';

  let input = $state<HTMLInputElement>();
  let lastRequest = ui.focusSearchRequest;

  $effect(() => {
    if (ui.focusSearchRequest !== lastRequest) {
      lastRequest = ui.focusSearchRequest;
      input?.focus();
      input?.select();
    }
  });

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      explorer.filter = '';
      ui.focusList();
    } else if (event.key === 'ArrowDown' || event.key === 'Enter') {
      event.preventDefault();
      if (!explorer.focused) explorer.moveFocus('first');
      ui.focusList();
    }
  }
</script>

<div class="search">
  <Icon icon={Search} size="sm" />
  <input
    bind:this={input}
    bind:value={explorer.filter}
    type="search"
    placeholder={i18n.t('toolbar.filter')}
    aria-label={i18n.t('toolbar.filter')}
    disabled={!explorer.location || explorer.error !== null}
    spellcheck="false"
    autocomplete="off"
    {onkeydown}
  />
  {#if explorer.filter}
    <button
      class="clear"
      aria-label={i18n.t('toolbar.clearFilter')}
      title={i18n.t('toolbar.clearFilter')}
      onclick={() => {
        explorer.filter = '';
        input?.focus();
      }}
    >
      <Icon icon={X} size="sm" />
    </button>
  {/if}
</div>

<style>
  .search {
    position: relative;
    display: flex;
    align-items: center;
    width: 200px;
    flex-shrink: 0;
    height: var(--control-md);
    color: var(--fg-subtle);
  }
  .search > :global(.icon) {
    position: absolute;
    left: var(--space-2);
    pointer-events: none;
  }
  input {
    width: 100%;
    height: 100%;
    padding: 0 var(--space-6) 0 var(--space-6);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg-input);
    color: var(--fg);
  }
  input::-webkit-search-cancel-button {
    display: none;
  }
  input:focus-visible {
    outline: none;
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--focus-halo);
  }
  .clear {
    position: absolute;
    right: 2px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--control-sm);
    height: var(--control-sm);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--fg-subtle);
  }
  .clear:hover {
    background: var(--bg-hover);
    color: var(--fg);
  }
</style>
