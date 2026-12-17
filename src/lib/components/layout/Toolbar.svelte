<script lang="ts">
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import { DropdownMenu } from 'bits-ui';
  import { commands, menus } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import CommandButton from '../ui/CommandButton.svelte';
  import Icon from '../ui/Icon.svelte';
  import MenuItems from '../ui/MenuItems.svelte';
  import Breadcrumbs from './Breadcrumbs.svelte';
  import SearchField from './SearchField.svelte';

  // Fixed layout from the registry: navigation · breadcrumbs · file actions · search · ⋯
  const toolbar = commands.filter((c) => c.surfaces.includes('toolbar'));
  const navigation = toolbar.filter((c) => c.group === 'nav');
  const fileActions = toolbar.filter((c) => c.group !== 'nav');

  let moreOpen = $state(false);
</script>

<div class="toolbar" role="toolbar" aria-label={i18n.t('toolbar.label')}>
  <div class="tb-group">
    {#each navigation as cmd (cmd.id)}<CommandButton id={cmd.id} />{/each}
  </div>
  <Breadcrumbs />
  <div class="tb-group">
    {#each fileActions as cmd (cmd.id)}<CommandButton id={cmd.id} />{/each}
  </div>
  <span class="tb-sep" aria-hidden="true"></span>
  <SearchField />
  <DropdownMenu.Root bind:open={moreOpen} onOpenChange={(open) => (ui.menuOpen = open)}>
    <DropdownMenu.Trigger
      class="btn-icon {moreOpen ? 'is-on' : ''}"
      aria-label={i18n.t('toolbar.more')}
      title={i18n.t('toolbar.more')}
    >
      <Icon icon={Ellipsis} />
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content class="menu" align="end" sideOffset={4}>
        <MenuItems kind="dropdown" items={menus.more} />
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
</div>
