<script lang="ts">
  import Cloud from '@lucide/svelte/icons/cloud';
  import HardDrive from '@lucide/svelte/icons/hard-drive';
  import Plus from '@lucide/svelte/icons/plus';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import { ContextMenu } from 'bits-ui';
  import { command, menus, run } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { connections } from '#lib/stores/connections.svelte.ts';
  import { explorer } from '#lib/stores/explorer.svelte.ts';
  import { placeLabel, providerLabel } from '#lib/stores/names.svelte.ts';
  import { places } from '#lib/stores/places.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import Icon from '../ui/Icon.svelte';
  import MenuItems from '../ui/MenuItems.svelte';
  import { placeIcons } from '../ui/place-icons.ts';

  const userPlaces = $derived(places.list.filter((p) => p.kind !== 'drive'));
  const drives = $derived(places.list.filter((p) => p.kind === 'drive'));

  /** The place that contains the current folder most specifically. */
  const activePlace = $derived.by(() => {
    const location = explorer.location;
    if (location?.source.type !== 'local') return null;
    let best: string | null = null;
    for (const place of places.list) {
      if (location.path === place.path) return place.path;
      if (place.kind === 'drive' && location.path.startsWith(place.path)) {
        if (!best || place.path.length > best.length) best = place.path;
      }
    }
    return best;
  });

  const activeConnection = $derived(
    explorer.location?.source.type === 's3' ? explorer.location.source.connectionId : null,
  );

  function openPlace(path: string) {
    explorer.navigate({ source: { type: 'local' }, path });
  }

  function openConnection(connectionId: string) {
    explorer.navigate({ source: { type: 's3', connectionId }, path: '' });
  }
</script>

<nav class="sidebar" aria-label={i18n.t('sidebar.label')}>
  <div class="side-sec">
    <div class="side-h">{i18n.t('sidebar.places')}</div>
    {#each userPlaces as place (place.path)}
      <button
        class="side-item"
        class:is-active={activePlace === place.path}
        aria-current={activePlace === place.path ? 'page' : undefined}
        onclick={() => openPlace(place.path)}
      >
        <Icon icon={placeIcons[place.kind]} />
        <span class="side-label">
          {placeLabel(place)}
        </span>
      </button>
    {/each}
  </div>

  {#if drives.length > 0}
    <div class="side-sec">
      <div class="side-h">{i18n.t('sidebar.drives')}</div>
      {#each drives as place (place.path)}
        <button
          class="side-item"
          class:is-active={activePlace === place.path}
          aria-current={activePlace === place.path ? 'page' : undefined}
          onclick={() => openPlace(place.path)}
        >
          <Icon icon={HardDrive} />
          <span class="side-label">{place.label}</span>
        </button>
      {/each}
    </div>
  {/if}

  <div class="side-sec">
    <div class="side-h">{i18n.t('sidebar.connections')}</div>
    {#each connections.list as connection (connection.id)}
      {@const unreachable = connections.unreachable.has(connection.id)}
      <ContextMenu.Root onOpenChange={(open) => (ui.menuOpen = open)}>
        <ContextMenu.Trigger>
          {#snippet child({ props })}
            <button
              {...props}
              class="side-item"
              class:is-active={activeConnection === connection.id}
              aria-current={activeConnection === connection.id ? 'page' : undefined}
              title={unreachable ? i18n.t('sidebar.connectionFailed') : undefined}
              onclick={() => openConnection(connection.id)}
            >
              <Icon icon={Cloud} />
              <span class="side-label">{connection.name}</span>
              {#if unreachable}
                <Icon icon={TriangleAlert} class="ic-warn" />
                <span class="visually-hidden">{i18n.t('sidebar.connectionFailed')}</span>
              {:else}
                <span class="side-meta">{providerLabel(connection.provider)}</span>
              {/if}
            </button>
          {/snippet}
        </ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Content class="menu">
            <div class="menu-h">{connection.name}</div>
            <MenuItems kind="context" items={menus.conn} ctx={{ connectionId: connection.id }} />
          </ContextMenu.Content>
        </ContextMenu.Portal>
      </ContextMenu.Root>
    {/each}
    <button class="side-item is-add" onclick={() => run(command('conn.add'))}>
      <Icon icon={Plus} />
      <span class="side-label">{i18n.t('commands.conn.add')}</span>
    </button>
  </div>
</nav>
