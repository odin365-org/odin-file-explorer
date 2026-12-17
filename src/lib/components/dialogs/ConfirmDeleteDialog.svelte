<script lang="ts">
  import type { FileEntry, Location } from '#lib/stores/explorer.svelte.ts';
  import { actions } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import Button from '../ui/Button.svelte';
  import Dialog from '../ui/Dialog.svelte';

  let { location, entries }: { location: Location; entries: FileEntry[] } = $props();
  let busy = $state(false);

  async function confirm() {
    busy = true;
    try {
      await actions.deleteConfirmed(location, entries);
    } finally {
      busy = false;
      ui.close();
    }
  }
</script>

<Dialog
  alert
  title={i18n.t('confirm.deleteTitle', { count: entries.length, name: entries[0]?.name ?? '' })}
  description={i18n.t('confirm.deleteS3')}
  onClose={() => ui.close()}
>
  <div class="dialog-footer">
    <Button onclick={() => ui.close()}>{i18n.t('confirm.cancel')}</Button>
    <Button variant="danger" disabled={busy} onclick={confirm}>
      {i18n.t('confirm.deleteButton')}
    </Button>
  </div>
</Dialog>
