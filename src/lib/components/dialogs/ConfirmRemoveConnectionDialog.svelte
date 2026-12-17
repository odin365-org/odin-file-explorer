<script lang="ts">
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { actions } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { vaultName } from '#lib/stores/names.svelte.ts';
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
  sub={i18n.t('confirm.removeConnectionBody', { vault: vaultName() })}
  icon={Trash2}
  tone="danger"
  onClose={() => ui.close()}
>
  <div class="dlg-foot">
    <div class="grow"></div>
    <Button large onclick={() => ui.close()}>{i18n.t('confirm.cancel')}</Button>
    <Button large variant="danger" disabled={busy} onclick={confirm}>
      {i18n.t('confirm.removeConnectionButton')}
    </Button>
  </div>
</Dialog>
