<script lang="ts">
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import type { FileEntry } from '#lib/stores/explorer.svelte.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { folderName } from '#lib/stores/names.svelte.ts';
  import { transfers, type ConflictPolicy } from '#lib/stores/transfers.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import { fileKind } from '#lib/utils/kinds.ts';
  import { numberedName } from '#lib/utils/paths.ts';
  import { kindIcons } from '../explorer/kind-icons.ts';
  import Button from '../ui/Button.svelte';
  import Checkbox from '../ui/Checkbox.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Icon from '../ui/Icon.svelte';

  /** The one dialog for every transfer conflict (docs/DESIGN.md, "Conflicts"). */
  const current = $derived(transfers.conflicts[0]);
  const remaining = $derived(transfers.conflicts.length - 1);
  const conflict = $derived(current?.state.status === 'conflict' ? current.state : null);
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

{#snippet card(label: string, entry: FileEntry | null, size: number | null, isNew: boolean)}
  {@const kind = fileKind(current?.name ?? '', entry?.kind === 'dir')}
  <div class="cmp" class:is-new={isNew}>
    <Icon icon={kindIcons[kind]} class={isNew ? 'ic-dir' : 'ic-file'} />
    <div>
      <span class="cmp-k">{label}</span>
      <span class="cmp-v">{size === null ? '—' : i18n.bytes(size)}</span>
      <span class="cmp-v">{entry?.modifiedMs != null ? i18n.date(entry.modifiedMs) : '—'}</span>
    </div>
  </div>
{/snippet}

{#if current && conflict}
  <Dialog
    alert
    size="wide"
    title={i18n.t('conflict.title')}
    sub={i18n.t('conflict.body', { name: current.name, folder: folderName(current.target) })}
    icon={TriangleAlert}
    tone="warn"
    onClose={() => choose('skip')}
  >
    <div class="dlg-body">
      <div class="compare">
        {@render card(
          i18n.t('conflict.existing'),
          conflict.existing,
          conflict.existing.size,
          false,
        )}
        {@render card(
          i18n.t('conflict.incoming'),
          conflict.incoming,
          conflict.incoming?.size ?? current.total,
          true,
        )}
      </div>
      <span class="hint">
        {i18n.t('conflict.keepBothHint', { name: numberedName(current.name, 1) })}
      </span>
      {#if remaining > 0}
        <Checkbox
          label={i18n.t('conflict.applyAll', { count: remaining })}
          bind:checked={applyAll}
        />
      {/if}
    </div>
    <div class="dlg-foot">
      <div class="grow">
        <Button large variant="ghost" disabled={busy} onclick={() => choose('skip')}>
          {i18n.t('conflict.skip')}
        </Button>
      </div>
      <Button large disabled={busy} onclick={() => choose('overwrite')}>
        {i18n.t('conflict.overwrite')}
      </Button>
      <Button large variant="primary" disabled={busy} onclick={() => choose('keepBoth')}>
        {i18n.t('conflict.keepBoth')}
      </Button>
    </div>
  </Dialog>
{/if}
