<script lang="ts">
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import { updates } from '#lib/stores/updates.svelte.ts';
  import Button from '../ui/Button.svelte';
  import Dialog from '../ui/Dialog.svelte';

  const update = updates.available;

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
    title={i18n.t('settings.available', { version: update.version })}
    onClose={() => ui.close()}
  >
    {#if update.notes}
      <pre class="notes">{update.notes}</pre>
    {/if}
    <div class="dialog-footer">
      {#if updates.status === 'installing'}
        <span class="progress" role="status">
          {i18n.t('settings.installing', { percent: Math.round(updates.progress * 100) })}
        </span>
      {:else}
        <Button onclick={() => ui.close()}>{i18n.t('settings.close')}</Button>
        <Button variant="primary" onclick={install}>{i18n.t('settings.install')}</Button>
      {/if}
    </div>
  </Dialog>
{/if}

<style>
  .notes {
    margin: 0;
    max-height: 240px;
    overflow: auto;
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--bg-muted);
    font-family: var(--font-ui);
    font-size: var(--text-sm);
    white-space: pre-wrap;
    user-select: text;
    -webkit-user-select: text;
  }
  .progress {
    color: var(--fg-muted);
    font-size: var(--text-sm);
  }
</style>
