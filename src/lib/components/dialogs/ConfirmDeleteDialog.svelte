<script lang="ts">
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import type { FileEntry, Location } from '#lib/stores/explorer.svelte.ts';
  import { actions } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import { fileKind } from '#lib/utils/kinds.ts';
  import { kindIcons } from '../explorer/kind-icons.ts';
  import Button from '../ui/Button.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Icon from '../ui/Icon.svelte';

  /** How many names the list shows before "and N more". */
  const SHOWN = 4;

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
  title={i18n.t('confirm.deleteTitle', { count: entries.length })}
  sub={i18n.t('confirm.deleteBody')}
  icon={Trash2}
  tone="danger"
  onClose={() => ui.close()}
>
  <div class="dlg-body">
    <ul class="dlg-list">
      {#each entries.slice(0, SHOWN) as entry (entry.path)}
        {@const kind = fileKind(entry.name, entry.kind === 'dir')}
        <li>
          <Icon icon={kindIcons[kind]} size="sm" class={kind === 'folder' ? 'ic-dir' : 'ic-file'} />
          <span>{entry.name}</span>
        </li>
      {/each}
      {#if entries.length > SHOWN}
        <li class="more">{i18n.t('confirm.andMore', { count: entries.length - SHOWN })}</li>
      {/if}
    </ul>
  </div>
  <div class="dlg-foot">
    <div class="grow"></div>
    <Button large onclick={() => ui.close()}>{i18n.t('confirm.cancel')}</Button>
    <Button large variant="danger" disabled={busy} onclick={confirm}>
      {i18n.t('confirm.deleteButton')}
    </Button>
  </div>
</Dialog>
