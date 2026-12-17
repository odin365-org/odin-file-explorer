<script lang="ts">
  import Files from '@lucide/svelte/icons/files';
  import PanelRight from '@lucide/svelte/icons/panel-right';
  import { actions } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { explorer } from '#lib/stores/explorer.svelte.ts';
  import { preview, previewKind, type PreviewInfo } from '#lib/stores/preview.svelte.ts';
  import { fileKind } from '#lib/utils/kinds.ts';
  import { formatClock } from '#lib/utils/text.ts';
  import Icon from '../ui/Icon.svelte';
  import PreviewContent from './PreviewContent.svelte';

  const entry = $derived(preview.entry);
  // Several selected: the panel sums them up; Quick Look still shows the cursor row.
  const many = $derived(explorer.selected.length > 1 ? explorer.selected : []);
  const total = $derived(many.reduce((sum, e) => sum + (e.size ?? 0), 0));
  const tall = $derived(entry !== null && ['pdf', 'text'].includes(previewKind(entry)));
  const where = $derived(
    explorer.location ? actions.displayPath(explorer.location, explorer.location.path) : '',
  );
  let info = $state.raw<{ path: string; value: PreviewInfo } | null>(null);
  const details = $derived(info && info.path === entry?.path ? info.value : {});
</script>

<aside class="pane" aria-label={i18n.t('preview.title')}>
  {#if many.length > 0}
    <div class="state">
      <Icon icon={Files} size="xl" class="state-ic" />
      <p>{i18n.t('preview.selected', { count: many.length })}</p>
      {#if total > 0}<p>{i18n.t('preview.totalSize', { size: i18n.bytes(total) })}</p>{/if}
    </div>
  {:else if entry}
    <div class="pane-view" class:is-tall={tall}>
      {#key entry.path}
        <PreviewContent {entry} compact oninfo={(value) => (info = { path: entry.path, value })} />
      {/key}
    </div>
    <h2 class="pane-name">{entry.name}</h2>
    <dl class="props">
      <dt>{i18n.t('preview.kind')}</dt>
      <dd>{i18n.t(`kinds.${fileKind(entry.name, entry.kind === 'dir')}`)}</dd>
      {#if entry.size !== null}
        <dt>{i18n.t('preview.size')}</dt>
        <dd>{i18n.bytes(entry.size)}</dd>
      {/if}
      {#if details.dimensions}
        <dt>{i18n.t('preview.dimensions')}</dt>
        <dd>{details.dimensions}</dd>
      {/if}
      {#if details.pages}
        <dt>{i18n.t('preview.pages')}</dt>
        <dd>{details.pages}</dd>
      {/if}
      {#if details.duration}
        <dt>{i18n.t('preview.duration')}</dt>
        <dd>{formatClock(details.duration)}</dd>
      {/if}
      {#if entry.modifiedMs !== null}
        <dt>{i18n.t('preview.modified')}</dt>
        <dd>{i18n.date(entry.modifiedMs)}</dd>
      {/if}
      <dt>{i18n.t('preview.where')}</dt>
      <dd>{where}</dd>
    </dl>
  {:else}
    <div class="state">
      <Icon icon={PanelRight} size="xl" class="state-ic" />
      <p>{i18n.t('preview.empty')}</p>
    </div>
  {/if}
</aside>
