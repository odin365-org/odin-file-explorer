<script lang="ts">
  import type { ConflictPolicy } from '#lib/stores/transfers.svelte.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { transfers } from '#lib/stores/transfers.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import Button from '../ui/Button.svelte';
  import Checkbox from '../ui/Checkbox.svelte';
  import Dialog from '../ui/Dialog.svelte';

  /** The one dialog for every transfer conflict (docs/DESIGN.md, "Conflicts"). */
  const current = $derived(transfers.conflicts[0]);
  const remaining = $derived(transfers.conflicts.length - 1);
  let applyAll = $state(false);
  let busy = $state(false);

  async function choose(policy: ConflictPolicy) {
    const transfer = current;
    if (!transfer || busy) return;
    busy = true;
    try {
      if (applyAll) await transfers.resolveAll(policy);
      else await transfers.resolve(transfer.id, policy);
    } catch (err) {
      ui.error(err);
    } finally {
      busy = false;
      applyAll = false;
    }
  }
</script>

{#if current}
  <Dialog
    alert
    title={i18n.t('conflict.title', { name: current.name })}
    description={i18n.t('conflict.body')}
    onClose={() => choose('skip')}
  >
    {#if remaining > 0}
      <Checkbox label={i18n.t('conflict.applyAll', { count: remaining })} bind:checked={applyAll} />
    {/if}
    <div class="dialog-footer">
      <Button disabled={busy} onclick={() => choose('skip')}>{i18n.t('conflict.skip')}</Button>
      <Button disabled={busy} onclick={() => choose('keepBoth')}>
        {i18n.t('conflict.keepBoth')}
      </Button>
      <Button variant="primary" disabled={busy} onclick={() => choose('overwrite')}>
        {i18n.t('conflict.overwrite')}
      </Button>
    </div>
  </Dialog>
{/if}
