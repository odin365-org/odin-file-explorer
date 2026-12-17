<script lang="ts">
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import { onDestroy } from 'svelte';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import {
    preview,
    type FileEntry,
    type PdfDocument,
    type PdfPageSize,
    type PreviewInfo,
  } from '#lib/stores/preview.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import Icon from '../ui/Icon.svelte';

  interface Props {
    entry: FileEntry;
    /** Only the first page, for the panel. */
    compact?: boolean;
    oninfo?: (info: PreviewInfo) => void;
  }

  let { entry, compact = false, oninfo }: Props = $props();

  let doc = $state.raw<PdfDocument | null>(null);
  /** Page sizes; until a page is drawn it borrows the first page's size. */
  let sizes = $state<PdfPageSize[]>([]);
  /** Pages near the visible area. Only those keep a canvas, so memory stays small. */
  let near = $state<boolean[]>([]);
  let error = $state<string | null>(null);

  $effect(() => {
    let cancelled = false;
    let opened: PdfDocument | null = null;
    preview
      .pdf(entry)
      .then(async (d) => {
        opened = d;
        const first = await d.pageSize(1);
        if (cancelled) return;
        const count = compact ? 1 : d.pages;
        sizes = Array.from({ length: count }, () => first);
        near = Array.from({ length: count }, (_, i) => i === 0);
        doc = d;
        oninfo?.({ pages: d.pages });
      })
      .catch((err: unknown) => {
        if (!cancelled) error = ui.errorMessage(err);
      });
    return () => {
      cancelled = true;
      opened?.destroy();
      doc = null;
    };
  });

  const observer =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(
          (entries) => {
            for (const e of entries)
              near[Number((e.target as HTMLElement).dataset.page)] = e.isIntersecting;
          },
          { rootMargin: '100% 0px' },
        )
      : null;
  onDestroy(() => observer?.disconnect());

  function track(node: HTMLElement) {
    observer?.observe(node);
    return () => observer?.unobserve(node);
  }

  function draw(index: number) {
    return (canvas: HTMLCanvasElement) => {
      const current = doc;
      const width = canvas.parentElement?.clientWidth ?? 0;
      if (!current || width === 0) return;
      current.render(index + 1, canvas, width).then(
        () => {
          if (canvas.width && canvas.height) {
            sizes[index] = { width: canvas.width, height: canvas.height };
          }
        },
        (err: unknown) => (error = ui.errorMessage(err)),
      );
    };
  }
</script>

{#if error}
  <div class="state" role="alert">
    <Icon icon={CircleAlert} size="xl" class="state-ic is-danger" />
    {#if !compact}<h2>{i18n.t('preview.failed')}</h2>{/if}
    <p>{error}</p>
  </div>
{:else if !doc}
  <div class="state" role="status" aria-label={i18n.t('preview.loading')}>
    <Icon icon={LoaderCircle} size="xl" class="state-ic spin" />
  </div>
{:else}
  <div class="pv-pages">
    {#each sizes as size, i (i)}
      <div
        class="pv-page"
        role="img"
        aria-label={i18n.t('preview.page', { page: i + 1, count: doc.pages })}
        data-page={i}
        style:--ratio={size.width / size.height}
        {@attach track}
      >
        {#if near[i]}
          <canvas {@attach draw(i)}></canvas>
        {/if}
      </div>
    {/each}
  </div>
{/if}
