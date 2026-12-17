<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import { ContextMenu, DropdownMenu } from 'bits-ui';
  import {
    formatKeys,
    keysFor,
    run,
    visibleMenu,
    type Ctx,
    type MenuItem,
  } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { isMac } from '#lib/utils/platform.ts';
  import Icon from './Icon.svelte';

  interface Props {
    items: readonly MenuItem[];
    ctx?: Ctx;
    kind: 'context' | 'dropdown';
  }

  let { items, ctx = {}, kind }: Props = $props();

  const Item = $derived(kind === 'context' ? ContextMenu.Item : DropdownMenu.Item);
  const Separator = $derived(kind === 'context' ? ContextMenu.Separator : DropdownMenu.Separator);
  const entries = $derived(visibleMenu(items, ctx));
</script>

{#each entries as entry, index (entry === '-' ? `-${index}` : entry.id)}
  {#if entry === '-'}
    <Separator class="menu-separator" />
  {:else}
    {@const label = i18n.t(entry.label(ctx))}
    {@const keys = keysFor(entry.keys, isMac)}
    <Item
      class="menu-item"
      textValue={label}
      data-command={entry.id}
      data-danger={entry.danger?.(ctx) ? '' : undefined}
      onSelect={() => run(entry, ctx)}
    >
      <span class="menu-icon">
        {#if entry.checked}
          {#if entry.checked(ctx)}<Icon icon={Check} />{/if}
        {:else}
          <Icon icon={entry.icon} />
        {/if}
      </span>
      <span class="menu-label">{label}</span>
      {#if keys}<kbd class="menu-keys">{formatKeys(keys, isMac)}</kbd>{/if}
    </Item>
  {/if}
{/each}
