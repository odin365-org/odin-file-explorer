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

<label class="search">
  <Icon icon={Search} size="sm" />
  <input
    bind:this={input}
    bind:value={explorer.filter}
    type="text"
    role="searchbox"
    placeholder={i18n.t('toolbar.filter')}
    aria-label={i18n.t('toolbar.filter')}
    disabled={!explorer.location || explorer.error !== null}
    spellcheck="false"
    autocomplete="off"
    {onkeydown}
  />
  {#if explorer.filter}
    <button
      class="btn-icon sm"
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
</label>
