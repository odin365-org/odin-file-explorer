<script lang="ts">
  import ArrowDownUp from '@lucide/svelte/icons/arrow-down-up';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import { Popover } from 'bits-ui';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { explorer } from '#lib/stores/explorer.svelte.ts';
  import { transfers } from '#lib/stores/transfers.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import Icon from '../ui/Icon.svelte';
  import TransfersPanel from '../transfers/TransfersPanel.svelte';

  const selectedSize = $derived(
    explorer.selected.reduce((sum, e) => sum + (e.kind === 'file' ? (e.size ?? 0) : 0), 0),
  );
  // Transfers waiting for a conflict decision are still in progress.
  const active = $derived(transfers.active.length + transfers.conflicts.length);
  const percent = $derived(Math.round(transfers.progress * 100));
  const label = $derived.by(() => {
    if (active > 0) return `${i18n.t('transfers.active', { count: active })} · ${percent}%`;
    return transfers.list.length > 0 ? i18n.t('transfers.allDone') : i18n.t('transfers.title');
  });
</script>

<footer class="statusbar">
  <div class="sb-left" role="status">
    <span>{i18n.t('status.items', { count: explorer.visible.length })}</span>
    {#if explorer.selected.length > 0}
      <span aria-hidden="true">·</span>
      <span>{i18n.t('status.selected', { count: explorer.selected.length })}</span>
      {#if selectedSize > 0}
        <span aria-hidden="true">·</span>
        <span>{i18n.bytes(selectedSize)}</span>
      {/if}
    {/if}
    {#if explorer.hiddenCount > 0}
      <span aria-hidden="true">·</span>
      <span>{i18n.t('status.hiddenCount', { count: explorer.hiddenCount })}</span>
    {/if}
    {#if explorer.loading}
      <span aria-hidden="true">·</span>
      <Icon icon={LoaderCircle} size="sm" class="spin" />
      <span>{i18n.t('list.loading')}</span>
    {/if}
  </div>

  <Popover.Root bind:open={ui.transfersOpen}>
    <Popover.Trigger
      class="sb-tr {ui.transfersOpen ? 'is-on' : ''}"
      title={i18n.t('transfers.title')}
    >
      <Icon icon={ArrowDownUp} size="sm" />
      <span>{label}</span>
      {#if active > 0}
        <span class="mini" aria-hidden="true"><div style:width="{percent}%"></div></span>
      {/if}
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content class="popover" side="top" align="end" sideOffset={6} collisionPadding={8}>
        <TransfersPanel />
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
</footer>
