<script lang="ts">
  import { actions } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import Button from '../ui/Button.svelte';
  import Dialog from '../ui/Dialog.svelte';

  let { id, name }: { id: string; name: string } = $props();
  let busy = $state(false);

  async function confirm() {
    busy = true;
    try {
      await actions.removeConnection(id);
      ui.close();
    } catch (err) {
      ui.error(err);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog
  alert
  title={i18n.t('confirm.removeConnectionTitle', { name })}
  description={i18n.t('confirm.removeConnectionBody')}
  onClose={() => ui.close()}
>
  <div class="dialog-footer">
    <Button onclick={() => ui.close()}>{i18n.t('confirm.cancel')}</Button>
    <Button variant="danger" disabled={busy} onclick={confirm}>
      {i18n.t('confirm.removeConnectionButton')}
    </Button>
  </div>
</Dialog>
