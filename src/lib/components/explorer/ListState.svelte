<script lang="ts">
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import Folder from '@lucide/svelte/icons/folder';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import Lock from '@lucide/svelte/icons/lock';
  import Search from '@lucide/svelte/icons/search';
  import Upload from '@lucide/svelte/icons/upload';
  import WifiOff from '@lucide/svelte/icons/wifi-off';
  import { drop } from '#lib/boot.svelte.ts';
  import { actions, command, run } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { connections } from '#lib/stores/connections.svelte.ts';
  import { explorer } from '#lib/stores/explorer.svelte.ts';
  import { folderName } from '#lib/stores/names.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import Icon from '../ui/Icon.svelte';

  /** Empty, loading, error and drop states share the content area, over the list. */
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

  const location = $derived(explorer.location);
  const connection = $derived(
    location?.source.type === 's3' ? connections.byId(location.source.connectionId) : undefined,
  );
  const upload = command('file.upload');

  /** What an error means here, in words; S3 errors name the connection or server. */
  const errorBody = $derived.by(() => {
    const error = explorer.error;
    if (!error) return '';
    if (connection && error.code === 'permission_denied') {
      return i18n.t('errors.permissionS3', { connection: connection.name });
    }
    if (connection && error.code === 'network') {
      return i18n.t('errors.networkS3', { endpoint: connection.endpoint ?? connection.name });
    }
    return i18n.t(`errors.${error.code}`);
  });
</script>

{#if drop.paths && location}
  <div class="drop" role="status">
    <Icon icon={Upload} size="lg" />
    <span>
      {i18n.t(location.source.type === 's3' ? 'dropzone.upload' : 'dropzone.copy', {
        target: folderName(location),
      })}
    </span>
  </div>
{/if}

{#if explorer.error}
  {@const error = explorer.error}
  {@const details = `${error.code}: ${error.message}`}
  <div class="state" role="alert">
    {#if error.code === 'permission_denied'}
      <Icon icon={Lock} size="xl" class="state-ic is-danger" />
    {:else if error.code === 'network'}
      <Icon icon={WifiOff} size="xl" class="state-ic is-warn" />
    {:else}
      <Icon icon={CircleAlert} size="xl" class="state-ic is-danger" />
    {/if}
    <h2>{i18n.t(`errorTitles.${error.code}`)}</h2>
    <p>{errorBody}</p>
    <span class="code" title={details}>{details}</span>
    <div class="state-actions">
      <button class="btn" onclick={() => run(command('nav.refresh'))}>
        {i18n.t('list.retry')}
      </button>
      {#if connection && error.code === 'network'}
        <button
          class="btn btn-ghost"
          onclick={() => ui.open({ kind: 'connection', id: connection.id })}
        >
          {i18n.t('list.editConnection')}
        </button>
      {:else}
        <button class="btn btn-ghost" onclick={() => actions.copyErrorDetails(details)}>
          {i18n.t('errors.copyDetails')}
        </button>
      {/if}
    </div>
  </div>
{:else if count === 0 && explorer.loading && slow}
  <div class="state" role="status">
    <Icon icon={LoaderCircle} size="xl" class="state-ic spin" />
    <p>{i18n.t('list.loading')}</p>
  </div>
{:else if count === 0 && !explorer.loading && location}
  <div class="state" role="status">
    {#if explorer.filter}
      <Icon icon={Search} size="xl" class="state-ic" />
      <h2>{i18n.t('list.noResultsTitle')}</h2>
      <p>{i18n.t('list.noResults', { query: explorer.filter })}</p>
      <div class="state-actions">
        <button class="btn" onclick={() => (explorer.filter = '')}>
          {i18n.t('list.clearSearch')}
        </button>
      </div>
    {:else}
      <Icon icon={Folder} size="xl" class="state-ic" />
      <h2>{i18n.t('list.emptyTitle')}</h2>
      <p>{i18n.t(connection ? 'list.emptyS3' : 'list.emptyLocal')}</p>
      {#if connection && upload.enabled({})}
        <div class="state-actions">
          <button class="btn" onclick={() => run(upload)}>{i18n.t(upload.label({}))}</button>
        </div>
      {/if}
    {/if}
  </div>
{/if}
