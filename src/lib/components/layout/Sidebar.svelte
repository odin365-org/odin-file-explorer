<script lang="ts">
  import Cloud from '@lucide/svelte/icons/cloud';
  import Download from '@lucide/svelte/icons/download';
  import FileText from '@lucide/svelte/icons/file-text';
  import HardDrive from '@lucide/svelte/icons/hard-drive';
  import House from '@lucide/svelte/icons/house';
  import Image from '@lucide/svelte/icons/image';
  import Monitor from '@lucide/svelte/icons/monitor';
  import Plus from '@lucide/svelte/icons/plus';
  import type { LucideIcon } from '@lucide/svelte';
  import { ContextMenu } from 'bits-ui';
  import { command, menus, run } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { connections } from '#lib/stores/connections.svelte.ts';
  import { explorer } from '#lib/stores/explorer.svelte.ts';
  import { places } from '#lib/stores/places.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import type { PlaceKind } from '#lib/stores/places.svelte.ts';
  import Icon from '../ui/Icon.svelte';
  import MenuItems from '../ui/MenuItems.svelte';

  const icons: Record<PlaceKind, LucideIcon> = {
    home: House,
    desktop: Monitor,
    documents: FileText,
    downloads: Download,
    pictures: Image,
    drive: HardDrive,
  };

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

<nav class="sidebar" aria-label={i18n.t('sidebar.places')}>
  <section>
    <h2>{i18n.t('sidebar.places')}</h2>
    {#each userPlaces as place (place.path)}
      <button
        class="item"
        aria-current={activePlace === place.path ? 'page' : undefined}
        onclick={() => openPlace(place.path)}
      >
        <Icon icon={icons[place.kind]} />
        <span>{i18n.t(`places.${place.kind as Exclude<PlaceKind, 'drive'>}`)}</span>
      </button>
    {/each}
  </section>

  {#if drives.length > 0}
    <section>
      <h2>{i18n.t('sidebar.drives')}</h2>
      {#each drives as place (place.path)}
        <button
          class="item"
          aria-current={activePlace === place.path ? 'page' : undefined}
          onclick={() => openPlace(place.path)}
        >
          <Icon icon={HardDrive} />
          <span>{place.label}</span>
        </button>
      {/each}
    </section>
  {/if}

  <section>
    <h2>{i18n.t('sidebar.connections')}</h2>
    {#each connections.list as connection (connection.id)}
      <ContextMenu.Root onOpenChange={(open) => (ui.menuOpen = open)}>
        <ContextMenu.Trigger>
          {#snippet child({ props })}
            <button
              {...props}
              class="item"
              aria-current={activeConnection === connection.id ? 'page' : undefined}
              onclick={() => openConnection(connection.id)}
            >
              <Icon icon={Cloud} />
              <span>{connection.name}</span>
            </button>
          {/snippet}
        </ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Content class="menu">
            <MenuItems kind="context" items={menus.conn} ctx={{ connectionId: connection.id }} />
          </ContextMenu.Content>
        </ContextMenu.Portal>
      </ContextMenu.Root>
    {/each}
    <button class="item add" onclick={() => run(command('conn.add'))}>
      <Icon icon={Plus} />
      <span>{i18n.t('commands.conn.add')}</span>
    </button>
  </section>
</nav>

<style>
  .sidebar {
    width: var(--sidebar-w);
    flex-shrink: 0;
    overflow-y: auto;
    padding: var(--space-2) var(--space-2) var(--space-4);
    background: var(--bg-sidebar);
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  h2 {
    margin: 0;
    padding: var(--space-1) var(--space-2);
    font-size: var(--text-xs);
    line-height: var(--lh-xs);
    font-weight: var(--weight-semibold);
    color: var(--fg-subtle);
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .item {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    height: var(--control-md);
    padding: 0 var(--space-2);
    border: 0;
    border-radius: var(--radius-md);
    background: transparent;
    text-align: left;
    color: var(--fg);
  }
  .item :global(.icon) {
    color: var(--fg-muted);
  }
  .item span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .item:hover {
    background: var(--bg-hover);
  }
  .item[aria-current='page'] {
    background: var(--bg-active);
    font-weight: var(--weight-medium);
  }
  .item.add {
    color: var(--fg-muted);
  }
</style>
