<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { Dialog } from 'bits-ui';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { explorer } from '#lib/stores/explorer.svelte.ts';
  import { preview, type PreviewInfo } from '#lib/stores/preview.svelte.ts';
  import { fileKind } from '#lib/utils/kinds.ts';
  import { formatClock } from '#lib/utils/text.ts';
  import { kindIcons } from '../explorer/kind-icons';
  import CommandButton from '../ui/CommandButton.svelte';
  import Icon from '../ui/Icon.svelte';
  import PreviewContent from './PreviewContent.svelte';

  const entry = $derived(preview.entry);
  const open = $derived(preview.quickLook && entry !== null);
  const s3 = $derived(explorer.location?.source.type === 's3');
  let info = $state.raw<{ path: string; value: PreviewInfo } | null>(null);
  const details = $derived(info && info.path === entry?.path ? info.value : {});

  // Nothing to show (another folder, selection cleared): close, so it does not
  // pop up again with the next selection.
  $effect(() => {
    if (preview.quickLook && !entry) preview.closeQuickLook();
  });

  const meta = $derived.by(() => {
    if (!entry) return '';
    const parts = [i18n.t(`kinds.${fileKind(entry.name, entry.kind === 'dir')}`)];
    if (entry.size !== null) parts.push(i18n.bytes(entry.size));
    if (details.dimensions) parts.push(details.dimensions);
    if (details.pages) parts.push(i18n.t('preview.pageCount', { count: details.pages }));
    if (details.duration) parts.push(formatClock(details.duration));
    if (entry.modifiedMs !== null) parts.push(i18n.date(entry.modifiedMs));
    return parts.filter(Boolean).join(' · ');
  });
</script>

<Dialog.Root
  {open}
  onOpenChange={(next) => {
    if (!next) preview.closeQuickLook();
  }}
>
  <Dialog.Portal>
    <!-- Not modal: the list keeps the keyboard, so arrow keys move to the next file
         and Space (a window shortcut here too) closes it. -->
    <Dialog.Content
      class="dialog quicklook"
      trapFocus={false}
      preventScroll={false}
      preventBodyPointerEvents={false}
      onOpenAutoFocus={(e) => e.preventDefault()}
      onCloseAutoFocus={(e) => e.preventDefault()}
      onInteractOutside={(e) => e.preventDefault()}
      data-shortcut-scope
    >
      {#if entry}
        <div class="ql-head">
          <Icon icon={kindIcons[fileKind(entry.name, entry.kind === 'dir')]} />
          <div class="ql-title">
            <Dialog.Title class="ql-name">{entry.name}</Dialog.Title>
            <Dialog.Description class="ql-meta">{meta}</Dialog.Description>
          </div>
          <CommandButton id="file.open" />
          {#if s3}<CommandButton id="file.download" />{/if}
          <Dialog.Close
            class="btn-icon"
            aria-label={i18n.t('preview.close')}
            title={i18n.t('preview.close')}
          >
            <Icon icon={X} />
          </Dialog.Close>
        </div>
        <div class="ql-body">
          {#key entry.path}
            <PreviewContent {entry} oninfo={(value) => (info = { path: entry.path, value })} />
          {/key}
        </div>
      {/if}
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>
