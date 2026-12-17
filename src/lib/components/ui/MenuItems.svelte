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
    <Separator class="menu-sep" />
  {:else}
    {@const label = i18n.t(entry.label(ctx))}
    {@const keys = keysFor(entry.keys, isMac)}
    <Item
      class="menu-item {entry.danger?.(ctx) ? 'is-danger' : ''}"
      textValue={label}
      data-command={entry.id}
      data-danger={entry.danger?.(ctx) ? '' : undefined}
      onSelect={() => run(entry, ctx)}
    >
      {#if !entry.checked}
        <Icon icon={entry.icon} />
      {:else if entry.checked(ctx)}
        <Icon icon={Check} />
      {:else}
        <span class="ic icon" aria-hidden="true"></span>
      {/if}
      <span class="mi-label">{label}</span>
      {#if keys}<span class="mi-key">{formatKeys(keys, isMac)}</span>{/if}
    </Item>
  {/if}
{/each}
