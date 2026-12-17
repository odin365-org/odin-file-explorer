<script lang="ts">
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import CloudUpload from '@lucide/svelte/icons/cloud-upload';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import { drop } from '#lib/boot.svelte.ts';
  import { actions, command, run } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { connections } from '#lib/stores/connections.svelte.ts';
  import { explorer } from '#lib/stores/explorer.svelte.ts';
  import { baseName } from '#lib/utils/paths.ts';
  import Button from '../ui/Button.svelte';
  import Icon from '../ui/Icon.svelte';

  /** Empty, loading, error and drop-zone states share the content area. */
  let { count }: { count: number } = $props();

  // Only show "Loading…" when a folder takes a moment; fast folders never flash it.
  let slow = $state(false);
  $effect(() => {
    if (!explorer.loading) {
      slow = false;
      return;
    }
    const timer = setTimeout(() => (slow = true), 200);
    return () => clearTimeout(timer);
  });

  const target = $derived.by(() => {
    const location = explorer.location;
    if (!location) return '';
    if (location.source.type === 's3' && !location.path) {
      return connections.name(location.source.connectionId);
    }
    return baseName(location.path) || location.path;
  });
</script>

{#if drop.paths && explorer.location}
  <div class="state drop" role="status">
    <Icon icon={CloudUpload} size="xl" />
    <p>
      {i18n.t(explorer.location.source.type === 's3' ? 'dropzone.upload' : 'dropzone.copy', {
        target,
      })}
    </p>
  </div>
{:else if explorer.error}
  {@const error = explorer.error}
  <div class="state error" role="alert">
    <Icon icon={CircleAlert} size="xl" />
    <p class="title">{i18n.t('list.error')}</p>
    <p>{i18n.t(`errors.${error.code}`)}</p>
    <code>{error.code}: {error.message}</code>
    <div class="actions">
      <Button variant="primary" onclick={() => run(command('nav.refresh'))}>
        {i18n.t('list.retry')}
      </Button>
      <Button onclick={() => actions.copyText(`${error.code}: ${error.message}`)}>
        {i18n.t('errors.copyDetails')}
      </Button>
    </div>
  </div>
{:else if count === 0 && explorer.loading && slow}
  <div class="state quiet" role="status">
    <Icon icon={LoaderCircle} class="spin" />
    <p>{i18n.t('list.loading')}</p>
  </div>
{:else if count === 0 && !explorer.loading && explorer.location}
  <div class="state quiet" role="status">
    <p>
      {explorer.filter
        ? i18n.t('list.noMatches', { query: explorer.filter })
        : i18n.t('list.empty')}
    </p>
  </div>
{/if}

<style>
  .state {
    position: absolute;
    inset: var(--row-h) 0 0 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    padding: var(--space-6);
    text-align: center;
    color: var(--fg-muted);
  }
  .quiet {
    pointer-events: none;
  }
  p {
    margin: 0;
    max-width: 420px;
  }
  .title {
    color: var(--fg);
    font-weight: var(--weight-semibold);
  }
  .error :global(.icon) {
    color: var(--danger-fg);
  }
  code {
    max-width: 520px;
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    color: var(--fg-subtle);
    user-select: text;
    -webkit-user-select: text;
    overflow-wrap: anywhere;
  }
  .actions {
    display: flex;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }
  .error {
    background: var(--bg-window);
  }
  .drop {
    margin: var(--space-2);
    border: 2px dashed var(--accent);
    border-radius: var(--radius-lg);
    background: var(--accent-subtle);
    color: var(--accent-fg);
    pointer-events: none;
  }
</style>
