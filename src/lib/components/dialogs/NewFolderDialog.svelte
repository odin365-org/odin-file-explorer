<script lang="ts">
  import FolderPlus from '@lucide/svelte/icons/folder-plus';
  import { actions } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { explorer } from '#lib/stores/explorer.svelte.ts';
  import { folderName } from '#lib/stores/names.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import Button from '../ui/Button.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import TextField from '../ui/TextField.svelte';

  let name = $state(actions.freeName(i18n.t('newFolder.defaultName')));
  let error = $state<string | null>(null);
  let busy = $state(false);
  let input = $state<HTMLInputElement>();

  $effect(() => {
    input?.select();
  });

  const folder = $derived(explorer.location ? folderName(explorer.location) : '');
  const invalid = $derived(/[/\\]/.test(name) || name.trim() === '' || /^\.\.?$/.test(name.trim()));

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    if (invalid || busy) return;
    busy = true;
    error = null;
    try {
      await actions.createFolder(name.trim());
      ui.close();
    } catch (err) {
      error = ui.errorMessage(err);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog
  title={i18n.t('newFolder.title')}
  sub={i18n.t('newFolder.sub', { folder })}
  icon={FolderPlus}
  onClose={() => ui.close()}
>
  <form {onsubmit}>
    <div class="dlg-body">
      <TextField label={i18n.t('newFolder.label')} bind:value={name} bind:element={input} {error} />
    </div>
    <div class="dlg-foot">
      <div class="grow"></div>
      <Button large onclick={() => ui.close()}>{i18n.t('confirm.cancel')}</Button>
      <Button large type="submit" variant="primary" disabled={invalid || busy}>
        {i18n.t('newFolder.create')}
      </Button>
    </div>
  </form>
</Dialog>
