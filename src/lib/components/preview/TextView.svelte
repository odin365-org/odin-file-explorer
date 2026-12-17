<script lang="ts">
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import FileX from '@lucide/svelte/icons/file-x';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import {
    preview,
    TEXT_LIMIT,
    type FileEntry,
    type TextPreview,
  } from '#lib/stores/preview.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import Icon from '../ui/Icon.svelte';

  interface Props {
    entry: FileEntry;
    compact?: boolean;
  }

  let { entry, compact = false }: Props = $props();

  const limit = $derived(compact ? TEXT_LIMIT.panel : TEXT_LIMIT.full);
  let result = $state.raw<TextPreview | null>(null);
  let error = $state<string | null>(null);

  $effect(() => {
    const controller = new AbortController();
    result = null;
    error = null;
    preview.text(entry, limit, controller.signal).then(
      (text) => (result = text),
      (err: unknown) => {
        if (!controller.signal.aborted) error = ui.errorMessage(err);
      },
    );
    return () => controller.abort();
  });
</script>

{#if error}
  <div class="state" role="alert">
    <Icon icon={CircleAlert} size="xl" class="state-ic is-danger" />
    {#if !compact}<h2>{i18n.t('preview.failed')}</h2>{/if}
    <p>{error}</p>
  </div>
{:else if !result}
  <div class="state" role="status" aria-label={i18n.t('preview.loading')}>
    <Icon icon={LoaderCircle} size="xl" class="state-ic spin" />
  </div>
{:else if result.binary}
  <div class="state">
    <Icon icon={FileX} size="xl" class="state-ic" />
    {#if compact}
      <p>{i18n.t('preview.binary')}</p>
    {:else}
      <h2>{i18n.t('preview.binary')}</h2>
      <p>{i18n.t('preview.openHint')}</p>
    {/if}
  </div>
{:else}
  <pre class="pv-text">{result.text}</pre>
  {#if result.truncated && !compact}
    <p class="pv-note">{i18n.t('preview.truncated', { size: i18n.bytes(limit) })}</p>
  {/if}
{/if}
