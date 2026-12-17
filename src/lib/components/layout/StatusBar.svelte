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
  const active = $derived(transfers.active.length);
</script>

<footer class="statusbar">
  <div class="info" role="status">
    {#if explorer.loading}<Icon icon={LoaderCircle} size="sm" class="spin" />{/if}
    <span>{i18n.t('status.items', { count: explorer.visible.length })}</span>
    {#if explorer.selected.length > 0}
      <span class="dot" aria-hidden="true">·</span>
      <span>
        {i18n.t('status.selected', { count: explorer.selected.length })}{selectedSize > 0
          ? `, ${i18n.bytes(selectedSize)}`
          : ''}
      </span>
    {/if}
    {#if explorer.hiddenCount > 0}
      <span class="dot" aria-hidden="true">·</span>
      <span>{i18n.t('status.hiddenCount', { count: explorer.hiddenCount })}</span>
    {/if}
  </div>

  <Popover.Root bind:open={ui.transfersOpen}>
    <Popover.Trigger class="transfers-button" data-active={active > 0 ? '' : undefined}>
      {#if active > 0}
        <span class="progress" aria-hidden="true">
          <span style:width="{Math.round(transfers.progress * 100)}%"></span>
        </span>
        <span>{i18n.t('transfers.active', { count: active })}</span>
      {:else}
        <Icon icon={ArrowDownUp} size="sm" />
        <span>{i18n.t('transfers.title')}</span>
      {/if}
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content class="popover" side="top" align="end" sideOffset={6}>
        <TransfersPanel />
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
</footer>

<style>
  .statusbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    height: var(--statusbar-h);
    flex-shrink: 0;
    padding: 0 var(--space-3);
    border-top: 1px solid var(--border);
    font-size: var(--text-xs);
    line-height: var(--lh-xs);
    color: var(--fg-muted);
  }
  .info {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    font-variant-numeric: tabular-nums;
  }
  .dot {
    color: var(--fg-disabled);
  }
  .statusbar :global(.transfers-button) {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    height: calc(var(--statusbar-h) - 6px);
    padding: 0 var(--space-2);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: inherit;
    font-size: inherit;
  }
  .statusbar :global(.transfers-button:hover),
  .statusbar :global(.transfers-button[data-state='open']) {
    background: var(--bg-hover);
    color: var(--fg);
  }
  .progress {
    position: relative;
    width: 64px;
    height: 4px;
    overflow: hidden;
    border-radius: var(--radius-full);
    background: var(--track);
  }
  .progress span {
    position: absolute;
    inset: 0 auto 0 0;
    border-radius: inherit;
    background: var(--accent);
    transition: width var(--dur-base) var(--ease);
  }
</style>
