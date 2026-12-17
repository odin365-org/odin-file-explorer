<script lang="ts">
  import { ui } from '#lib/stores/ui.svelte.ts';
  import ConflictDialog from '../transfers/ConflictDialog.svelte';
  import ConfirmDeleteDialog from './ConfirmDeleteDialog.svelte';
  import ConfirmRemoveConnectionDialog from './ConfirmRemoveConnectionDialog.svelte';
  import ConnectionDialog from './ConnectionDialog.svelte';
  import NewFolderDialog from './NewFolderDialog.svelte';
  import SettingsDialog from './SettingsDialog.svelte';
  import UpdateDialog from './UpdateDialog.svelte';

  const dialog = $derived(ui.dialog);
</script>

<!-- One layer at a time: a transfer conflict waits until the open dialog closes. -->
{#if dialog?.kind === 'newFolder'}
  <NewFolderDialog />
{:else if dialog?.kind === 'confirmDelete'}
  <ConfirmDeleteDialog location={dialog.location} entries={dialog.entries} />
{:else if dialog?.kind === 'connection'}
  {#key dialog.id}<ConnectionDialog id={dialog.id} />{/key}
{:else if dialog?.kind === 'confirmRemoveConnection'}
  <ConfirmRemoveConnectionDialog id={dialog.id} name={dialog.name} />
{:else if dialog?.kind === 'settings'}
  <SettingsDialog tab={dialog.tab} />
{:else if dialog?.kind === 'update'}
  <UpdateDialog />
{:else if !ui.paletteOpen}
  <ConflictDialog />
{/if}
