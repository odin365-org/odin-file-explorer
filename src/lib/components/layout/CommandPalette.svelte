<script lang="ts">
  import Cloud from '@lucide/svelte/icons/cloud';
  import CommandIcon from '@lucide/svelte/icons/command';
  import Folder from '@lucide/svelte/icons/folder';
  import type { LucideIcon } from '@lucide/svelte';
  import { Command, Dialog } from 'bits-ui';
  import {
    actions,
    commands,
    formatKeys,
    keysFor,
    run,
    type CommandGroup,
  } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { connections } from '#lib/stores/connections.svelte.ts';
  import { explorer, type Location } from '#lib/stores/explorer.svelte.ts';
  import { folderName, placeLabel, providerLabel } from '#lib/stores/names.svelte.ts';
  import { places } from '#lib/stores/places.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import { isMac } from '#lib/utils/platform.ts';
  import { fold } from '#lib/utils/text.ts';
  import Icon from '../ui/Icon.svelte';
  import { placeIcons } from '../ui/place-icons.ts';

  interface Item {
    value: string;
    label: string;
    hint: string;
    icon: LucideIcon;
    keys: string;
    run: () => void;
  }

  const groupOrder: CommandGroup[] = ['nav', 'file', 'edit', 'view', 'conn', 'app'];
  /** Subfolders are offered once something is typed; a huge folder stays cheap. */
  const MAX_FOLDERS = 200;

  let search = $state('');

  // Only what can be done right now, in registry order (docs/DESIGN.md).
  const commandGroups = $derived.by(() => {
    if (!ui.paletteOpen) return [];
    const available = commands.filter((c) => c.surfaces.includes('palette') && c.enabled({}));
    const connection = actions.connectionFor();
    return groupOrder
      .map((group) => ({
        title: i18n.t(`groups.${group}`),
        items: available
          .filter((c) => c.group === group)
          .map((cmd): Item => {
            const keys = keysFor(cmd.keys, isMac);
            return {
              value: cmd.id,
              label: i18n.t(cmd.label({})),
              hint: group === 'conn' && connection ? connection.name : '',
              icon: cmd.icon,
              keys: keys ? formatKeys(keys, isMac) : '',
              run: () => void run(cmd),
            };
          }),
      }))
      .filter((g) => g.items.length > 0);
  });

  const goItems = $derived.by((): Item[] => {
    if (!ui.paletteOpen) return [];
    const go = (location: Location) => () => explorer.navigate(location);
    const items: Item[] = [
      ...places.list.map((place) => ({
        value: `place:${place.path}`,
        label: placeLabel(place),
        hint: '',
        icon: placeIcons[place.kind],
        keys: '',
        run: go({ source: { type: 'local' }, path: place.path }),
      })),
      ...connections.list.map((c) => ({
        value: `conn:${c.id}`,
        label: c.name,
        hint: providerLabel(c.provider),
        icon: Cloud,
        keys: '',
        run: go({ source: { type: 's3', connectionId: c.id }, path: '' }),
      })),
    ];
    const location = explorer.location;
    if (search.trim() && location) {
      const here = folderName(location);
      const folders = explorer.visible.filter((e) => e.kind === 'dir').slice(0, MAX_FOLDERS);
      for (const entry of folders) {
        items.push({
          value: `dir:${entry.path}`,
          label: entry.name,
          hint: here,
          icon: Folder,
          keys: '',
          run: go({ source: location.source, path: entry.path }),
        });
      }
    }
    return items;
  });

  const groups = $derived(
    goItems.length > 0
      ? [...commandGroups, { title: i18n.t('groups.go'), items: goItems }]
      : commandGroups,
  );

  /** Every word typed must start a word of the label or hint; diacritics and case are ignored. */
  function filter(_value: string, query: string, keywords: string[] = []): number {
    const words = fold(keywords.join(' ')).split(/[\s._-]+/);
    const terms = fold(query).split(/\s+/).filter(Boolean);
    return terms.every((t) => words.some((w) => w.startsWith(t))) ? 1 : 0;
  }

  function select(item: Item) {
    ui.paletteOpen = false;
    item.run();
  }

  $effect(() => {
    if (!ui.paletteOpen) search = '';
  });
</script>

<Dialog.Root bind:open={ui.paletteOpen}>
  <Dialog.Portal>
    <Dialog.Overlay class="scrim light" />
    <Dialog.Content class="palette" aria-label={i18n.t('palette.label')}>
      <Command.Root class="pal-root" {filter} loop>
        <div class="pal-input">
          <Icon icon={CommandIcon} />
          <Command.Input bind:value={search} placeholder={i18n.t('palette.placeholder')} />
          <span class="kbd">esc</span>
        </div>
        <Command.List class="pal-list">
          <Command.Viewport>
            <Command.Empty class="pal-empty">{i18n.t('palette.empty')}</Command.Empty>
            {#each groups as group (group.title)}
              <Command.Group>
                <Command.GroupHeading class="grp">{group.title}</Command.GroupHeading>
                <Command.GroupItems>
                  {#each group.items as item (item.value)}
                    <Command.Item
                      class="pal-item"
                      value={item.value}
                      keywords={[item.label, item.hint]}
                      onSelect={() => select(item)}
                    >
                      <Icon icon={item.icon} />
                      <span class="pal-label">{item.label}</span>
                      <span class="pal-hint">{item.hint}</span>
                      {#if item.keys}<span class="kbd">{item.keys}</span>{/if}
                    </Command.Item>
                  {/each}
                </Command.GroupItems>
              </Command.Group>
            {/each}
          </Command.Viewport>
        </Command.List>
        <div class="pal-foot" aria-hidden="true">
          <span>
            <span class="kbd">↑</span><span class="kbd">↓</span>{i18n.t('palette.select')}
          </span>
          <span><span class="kbd">↵</span>{i18n.t('palette.run')}</span>
          <span><span class="kbd">esc</span>{i18n.t('palette.close')}</span>
        </div>
      </Command.Root>
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>
