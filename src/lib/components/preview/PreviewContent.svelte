<script lang="ts">
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import {
    IMAGE_LIMIT,
    preview,
    previewKind,
    type FileEntry,
    type PreviewInfo,
  } from '#lib/stores/preview.svelte.ts';
  import { fileKind } from '#lib/utils/kinds.ts';
  import { kindIcons } from '../explorer/kind-icons';
  import Icon from '../ui/Icon.svelte';
  import PdfView from './PdfView.svelte';
  import TextView from './TextView.svelte';

  interface Props {
    entry: FileEntry;
    /** The small preview in the panel: no headings, PDFs show their first page. */
    compact?: boolean;
    oninfo?: (info: PreviewInfo) => void;
  }

  let { entry, compact = false, oninfo }: Props = $props();

  const kind = $derived(previewKind(entry));
  const url = $derived(preview.url(entry));
  const icon = $derived(kindIcons[fileKind(entry.name, entry.kind === 'dir')]);
  const tooLarge = $derived(kind === 'image' && (entry.size ?? 0) > IMAGE_LIMIT);
  let loading = $state(true);
  let failure = $state<'failed' | 'cantPlay' | null>(null);

  function imageLoaded(event: Event) {
    const img = event.currentTarget as HTMLImageElement;
    loading = false;
    if (img.naturalWidth) oninfo?.({ dimensions: `${img.naturalWidth} × ${img.naturalHeight}` });
  }

  function mediaLoaded(event: Event) {
    const media = event.currentTarget as HTMLVideoElement | HTMLAudioElement;
    const info: PreviewInfo = { duration: media.duration };
    if (media instanceof HTMLVideoElement && media.videoWidth) {
      info.dimensions = `${media.videoWidth} × ${media.videoHeight}`;
    }
    oninfo?.(info);
  }
</script>

{#snippet message(title: string, hint: string, glyph = icon, tone = '')}
  <div class="state">
    <Icon icon={glyph} size="xl" class="state-ic {tone}" />
    {#if compact}
      {#if title}<p>{title}</p>{/if}
    {:else}
      {#if title}<h2>{title}</h2>{/if}
      {#if hint}<p>{hint}</p>{/if}
    {/if}
  </div>
{/snippet}

<div class="pv" class:is-fit={kind === 'image' || kind === 'video' || kind === 'audio'}>
  {#if !url || entry.kind === 'dir'}
    {@render message('', '')}
  {:else if failure === 'failed'}
    {@render message(i18n.t('preview.failed'), '', CircleAlert, 'is-danger')}
  {:else if failure === 'cantPlay'}
    {@render message(i18n.t('preview.cantPlay'), i18n.t('preview.openHint'))}
  {:else if tooLarge}
    {@render message(
      i18n.t('preview.tooLarge'),
      i18n.t('preview.tooLargeHint', { size: i18n.bytes(IMAGE_LIMIT) }),
    )}
  {:else if kind === 'image'}
    {#if loading}
      <Icon icon={LoaderCircle} size="xl" class="state-ic spin" />
    {/if}
    <img
      class="pv-img"
      src={url}
      alt={entry.name}
      draggable="false"
      data-loading={loading ? '' : undefined}
      onload={imageLoaded}
      onerror={() => (failure = 'failed')}
    />
  {:else if kind === 'video'}
    <video
      class="pv-video"
      src={url}
      controls
      preload="metadata"
      onloadedmetadata={mediaLoaded}
      onerror={() => (failure = 'cantPlay')}
    >
      <!-- User files come without captions; an empty track keeps players' caption menus sane. -->
      <track kind="captions" />
    </video>
  {:else if kind === 'audio'}
    <div class="pv-audio">
      <Icon icon={AudioLines} size="xl" />
      <audio
        src={url}
        controls
        preload="metadata"
        onloadedmetadata={mediaLoaded}
        onerror={() => (failure = 'cantPlay')}
      ></audio>
    </div>
  {:else if kind === 'pdf'}
    <PdfView {entry} {compact} {oninfo} />
  {:else if kind === 'text'}
    <TextView {entry} {compact} />
  {:else}
    {@render message(compact ? '' : i18n.t('preview.none'), i18n.t('preview.openHint'))}
  {/if}
</div>
