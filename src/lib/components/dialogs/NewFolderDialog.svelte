<script lang="ts">
  import { actions } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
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

<Dialog title={i18n.t('newFolder.title')} onClose={() => ui.close()}>
  <form class="dialog-form" {onsubmit}>
    <TextField label={i18n.t('newFolder.label')} bind:value={name} bind:element={input} {error} />
    <div class="dialog-footer">
      <Button onclick={() => ui.close()}>{i18n.t('confirm.cancel')}</Button>
      <Button type="submit" variant="primary" disabled={invalid || busy}>
        {i18n.t('newFolder.create')}
      </Button>
    </div>
  </form>
</Dialog>
