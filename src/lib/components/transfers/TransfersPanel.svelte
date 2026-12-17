<script lang="ts">
  import Download from '@lucide/svelte/icons/download';
  import FolderOpen from '@lucide/svelte/icons/folder-open';
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import Copy from '@lucide/svelte/icons/copy';
  import Upload from '@lucide/svelte/icons/upload';
  import X from '@lucide/svelte/icons/x';
  import { i18n, type MessageKey } from '#lib/i18n/index.svelte.ts';
  import { explorer } from '#lib/stores/explorer.svelte.ts';
  import { transfers, type TransferInfo } from '#lib/stores/transfers.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import { parentOf } from '#lib/utils/paths.ts';
  import Button from '../ui/Button.svelte';
  import Icon from '../ui/Icon.svelte';

  const kindIcon = { upload: Upload, download: Download, copy: Copy } as const;

  function stateText(t: TransferInfo): string {
    const s = t.state;
    if (s.status === 'running' && t.total !== null) {
      return i18n.t('transfers.running', {
        done: i18n.bytes(t.transferred),
        total: i18n.bytes(t.total),
      });
    }
    if (s.status === 'failed') return i18n.t(`errors.${s.error.code}`);
    const keys: Record<Exclude<TransferInfo['state']['status'], 'failed'>, MessageKey> = {
      queued: 'transfers.queued',
      running: 'transfers.queued',
      done: 'transfers.done',
      skipped: 'transfers.skipped',
      cancelled: 'transfers.cancelled',
      conflict: 'transfers.conflict',
    };
    return i18n.t(keys[s.status]);
  }

  function showInFolder(t: TransferInfo) {
    const dir = parentOf(t.target);
    if (!dir) return;
    ui.transfersOpen = false;
    explorer.navigate(dir);
  }
</script>

<section class="panel" aria-label={i18n.t('transfers.title')}>
  <header>
    <h2>{i18n.t('transfers.title')}</h2>
    <Button
      variant="ghost"
      disabled={!transfers.hasFinished}
      onclick={() => transfers.clearFinished()}
    >
      {i18n.t('transfers.clearFinished')}
    </Button>
  </header>

  {#if transfers.list.length === 0}
    <p class="empty">{i18n.t('transfers.empty')}</p>
  {:else}
    <ul>
      {#each transfers.list as t (t.id)}
        {@const status = t.state.status}
        <li data-status={status}>
          <Icon icon={kindIcon[t.kind]} />
          <div class="body">
            <span class="name" title={t.name}>{t.name}</span>
            {#if status === 'running' && t.total}
              <span class="progress" aria-hidden="true">
                <span style:width="{Math.round((t.transferred / t.total) * 100)}%"></span>
              </span>
            {/if}
            <span class="state">{stateText(t)}</span>
          </div>
          {#if status === 'queued' || status === 'running'}
            <button
              class="act"
              aria-label={i18n.t('transfers.cancel')}
              title={i18n.t('transfers.cancel')}
              onclick={() => transfers.cancel(t.id).catch((e) => ui.error(e))}
            >
              <Icon icon={X} size="sm" />
            </button>
          {:else if status === 'failed' || status === 'cancelled'}
            <button
              class="act"
              aria-label={i18n.t('transfers.retry')}
              title={i18n.t('transfers.retry')}
              onclick={() => transfers.retry(t, (e) => ui.error(e))}
            >
              <Icon icon={RotateCw} size="sm" />
            </button>
          {:else if status === 'done'}
            <button
              class="act"
              aria-label={i18n.t('transfers.showFolder')}
              title={i18n.t('transfers.showFolder')}
              onclick={() => showInFolder(t)}
            >
              <Icon icon={FolderOpen} size="sm" />
            </button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .panel {
    width: 360px;
    max-height: 420px;
    display: flex;
    flex-direction: column;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
    border-bottom: 1px solid var(--border);
  }
  h2 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: var(--weight-semibold);
  }
  .empty {
    margin: 0;
    padding: var(--space-6);
    text-align: center;
    color: var(--fg-muted);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: var(--space-1);
    overflow-y: auto;
  }
  li {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
  }
  li > :global(.icon) {
    color: var(--fg-muted);
  }
  .body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .state {
    font-size: var(--text-xs);
    line-height: var(--lh-xs);
    color: var(--fg-muted);
    font-variant-numeric: tabular-nums;
  }
  li[data-status='failed'] .state {
    color: var(--danger-fg);
  }
  li[data-status='done'] .state {
    color: var(--success-fg);
  }
  .progress {
    position: relative;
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
  .act {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--control-sm);
    height: var(--control-sm);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--fg-muted);
  }
  .act:hover {
    background: var(--bg-hover);
    color: var(--fg);
  }
</style>
