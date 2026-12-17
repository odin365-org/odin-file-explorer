<script lang="ts">
  import Download from '@lucide/svelte/icons/download';
  import Copy from '@lucide/svelte/icons/copy';
  import Folder from '@lucide/svelte/icons/folder';
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import Upload from '@lucide/svelte/icons/upload';
  import X from '@lucide/svelte/icons/x';
  import { i18n, type MessageKey } from '#lib/i18n/index.svelte.ts';
  import { explorer, type Location } from '#lib/stores/explorer.svelte.ts';
  import { folderName } from '#lib/stores/names.svelte.ts';
  import { transfers, type TransferInfo } from '#lib/stores/transfers.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import { parentOf } from '#lib/utils/paths.ts';
  import Icon from '../ui/Icon.svelte';

  const kindIcon = { upload: Upload, download: Download, copy: Copy } as const;

  type Status = TransferInfo['state']['status'];
  const live: Status[] = ['queued', 'running', 'conflict'];

  const groups = $derived(
    [
      {
        title: 'transfers.groupActive' as MessageKey,
        items: transfers.list.filter((t) => live.includes(t.state.status)),
      },
      {
        title: 'transfers.groupDone' as MessageKey,
        items: transfers.list.filter((t) => !live.includes(t.state.status)),
      },
    ].filter((g) => g.items.length > 0),
  );

  /** Folder the transfer goes to: the target is the folder until the name is resolved. */
  function destination(t: TransferInfo): Location | null {
    const s = t.state.status;
    return s === 'queued' || s === 'conflict' ? t.target : parentOf(t.target);
  }

  function percent(t: TransferInfo): number {
    return t.total ? Math.floor((t.transferred / t.total) * 100) : 0;
  }

  function detail(t: TransferInfo): string {
    const s = t.state;
    const size = t.total ?? t.transferred;
    const dir = destination(t);
    const to = dir ? ` → ${folderName(dir)}` : '';
    switch (s.status) {
      case 'running': {
        const rate = transfers.rate(t.id);
        const parts = [
          t.total === null
            ? i18n.bytes(t.transferred)
            : i18n.t('transfers.of', {
                done: i18n.bytes(t.transferred),
                total: i18n.bytes(t.total),
              }),
        ];
        if (rate) {
          parts.push(i18n.t('transfers.speed', { size: i18n.bytes(rate) }));
          if (t.total !== null) {
            const left = Math.max(0, t.total - t.transferred) / rate;
            parts.push(i18n.t('transfers.left', { time: i18n.duration(left) }));
          }
        }
        return parts.join(' · ');
      }
      case 'queued':
        return `${i18n.t('transfers.queued')}${t.total === null ? '' : ` · ${i18n.bytes(t.total)}`}${to}`;
      case 'conflict':
        return i18n.t('transfers.conflict');
      case 'done':
        return `${i18n.t('transfers.done')} · ${i18n.bytes(size)}${to}`;
      case 'skipped':
        return i18n.t('transfers.skipped');
      case 'cancelled':
        return `${i18n.t('transfers.cancelled')} · ${i18n.bytes(size)}`;
      case 'failed':
        return i18n.t(`errors.${s.error.code}`);
    }
  }

  function showInFolder(t: TransferInfo) {
    const dir = parentOf(t.target);
    if (!dir) return;
    ui.transfersOpen = false;
    explorer.navigate(dir);
  }
</script>

<div class="pop-head">
  <h2 class="pop-title">{i18n.t('transfers.title')}</h2>
  <button
    class="btn btn-ghost"
    disabled={!transfers.hasFinished}
    onclick={() => transfers.clearFinished().catch((e) => ui.error(e))}
  >
    {i18n.t('transfers.clearFinished')}
  </button>
  <button
    class="btn-icon"
    aria-label={i18n.t('transfers.close')}
    title={i18n.t('transfers.close')}
    onclick={() => (ui.transfersOpen = false)}
  >
    <Icon icon={X} />
  </button>
</div>

<div class="pop-body">
  {#each groups as group (group.title)}
    <div class="grp">{i18n.t(group.title)}</div>
    {#each group.items as t (t.id)}
      {@const status = t.state.status}
      <div class="tr">
        <Icon icon={kindIcon[t.kind]} class="tr-ic" />
        <div class="tr-main">
          <div class="tr-l1">
            <span class="tr-name" title={t.name}>{t.name}</span>
            {#if status === 'running' && t.total}<span class="tr-pct">{percent(t)}%</span>{/if}
          </div>
          {#if status === 'running' || status === 'queued'}
            <div
              class="progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent(t)}
              aria-label={t.name}
            >
              <div style:width="{percent(t)}%"></div>
            </div>
          {/if}
          <div class="tr-l2" class:is-ok={status === 'done'} class:is-danger={status === 'failed'}>
            {detail(t)}
          </div>
        </div>
        {#if status === 'queued' || status === 'running'}
          <button
            class="btn-icon sm"
            aria-label={i18n.t('transfers.cancel')}
            title={i18n.t('transfers.cancel')}
            onclick={() => transfers.cancel(t.id).catch((e) => ui.error(e))}
          >
            <Icon icon={X} size="sm" />
          </button>
        {:else if status === 'failed' || status === 'cancelled'}
          <button
            class="btn-icon sm"
            aria-label={i18n.t('transfers.retry')}
            title={i18n.t('transfers.retry')}
            onclick={() => transfers.retry(t, (e) => ui.error(e))}
          >
            <Icon icon={RotateCw} size="sm" />
          </button>
        {:else if status === 'done'}
          <button
            class="btn-icon sm"
            aria-label={i18n.t('transfers.showFolder')}
            title={i18n.t('transfers.showFolder')}
            onclick={() => showInFolder(t)}
          >
            <Icon icon={Folder} size="sm" />
          </button>
        {/if}
      </div>
    {/each}
  {:else}
    <div class="pal-empty">{i18n.t('transfers.empty')}</div>
  {/each}
</div>

<style>
  .pop-title {
    font-size: inherit;
    line-height: inherit;
  }
</style>
