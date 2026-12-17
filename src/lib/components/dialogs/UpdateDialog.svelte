<script lang="ts">
  import Download from '@lucide/svelte/icons/download';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import { updates } from '#lib/stores/updates.svelte.ts';
  import Button from '../ui/Button.svelte';
  import Dialog from '../ui/Dialog.svelte';

  const update = updates.available;
  /** Release notes as a list: one note per non-empty line, list markers removed. */
  const notes = (update?.notes ?? '')
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+\.)\s*/, '').trim())
    .filter((line) => line && !line.startsWith('#'));

  async function install() {
    try {
      await updates.install();
    } catch (err) {
      ui.error(err);
    }
  }
</script>

{#if update}
  <Dialog
    title={i18n.t('update.title', { version: update.version })}
    sub={i18n.t('update.sub', { current: updates.version })}
    icon={Download}
    onClose={() => ui.close()}
  >
    <div class="dlg-body">
      {#if notes.length > 0}
        <ul class="upd-notes">
          {#each notes as note, index (index)}<li>{note}</li>{/each}
        </ul>
      {/if}
      <span class="hint">{i18n.t('settings.updatesHint')}</span>
    </div>
    <div class="dlg-foot">
      <div class="grow">
        {#if updates.status === 'installing'}
          <span class="hint" role="status">
            {i18n.t('update.installing', { percent: Math.round(updates.progress * 100) })}
          </span>
        {/if}
      </div>
      <Button large onclick={() => ui.close()}>{i18n.t('update.later')}</Button>
      <Button large variant="primary" disabled={updates.status === 'installing'} onclick={install}>
        {i18n.t('update.install')}
      </Button>
    </div>
  </Dialog>
{/if}
