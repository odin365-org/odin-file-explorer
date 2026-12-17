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
</script>

<header class="toolbar">
  <div class="group">
    {#each navigation as cmd (cmd.id)}<CommandButton id={cmd.id} />{/each}
  </div>
  <Breadcrumbs />
  <div class="group">
    {#each fileActions as cmd (cmd.id)}<CommandButton id={cmd.id} />{/each}
  </div>
  <SearchField />
  <DropdownMenu.Root onOpenChange={(open) => (ui.menuOpen = open)}>
    <DropdownMenu.Trigger
      class="more"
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
</header>

<style>
  .toolbar {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    height: var(--toolbar-h);
    flex-shrink: 0;
    padding: 0 var(--space-2);
    border-bottom: 1px solid var(--border);
    background: var(--bg-window);
  }
  .group {
    display: flex;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;
  }
  .toolbar :global(.more) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--control-md);
    height: var(--control-md);
    border: 0;
    border-radius: var(--radius-md);
    background: transparent;
    color: var(--fg-muted);
  }
  .toolbar :global(.more:hover),
  .toolbar :global(.more[data-state='open']) {
    background: var(--bg-hover);
    color: var(--fg);
  }
</style>
