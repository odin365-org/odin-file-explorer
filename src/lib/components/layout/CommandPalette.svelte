<script lang="ts">
  import { Command, Dialog } from 'bits-ui';
  import { commands, formatKeys, keysFor, run, type CommandGroup } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import { isMac } from '#lib/utils/platform.ts';
  import { fold } from '#lib/utils/text.ts';
  import Icon from '../ui/Icon.svelte';

  const groupOrder: CommandGroup[] = ['nav', 'file', 'edit', 'view', 'conn', 'app'];

  // Only what can be done right now, in registry order (docs/DESIGN.md).
  const groups = $derived.by(() => {
    if (!ui.paletteOpen) return [];
    const available = commands.filter((c) => c.surfaces.includes('palette') && c.enabled({}));
    return groupOrder
      .map((group) => ({ group, items: available.filter((c) => c.group === group) }))
      .filter((g) => g.items.length > 0);
  });

  /** Every word typed must start a word of the label; diacritics and case are ignored. */
  function filter(_value: string, search: string, keywords: string[] = []): number {
    const words = fold(keywords.join(' ')).split(/\s+/);
    const terms = fold(search).split(/\s+/).filter(Boolean);
    return terms.every((t) => words.some((w) => w.startsWith(t))) ? 1 : 0;
  }

  function select(id: string) {
    const cmd = commands.find((c) => c.id === id);
    ui.paletteOpen = false;
    if (cmd) void run(cmd);
  }
</script>

<Dialog.Root bind:open={ui.paletteOpen}>
  <Dialog.Portal>
    <Dialog.Overlay class="scrim" />
    <Dialog.Content class="palette" aria-label={i18n.t('commands.app.palette')}>
      <Command.Root {filter} loop>
        <Command.Input class="palette-input" placeholder={i18n.t('palette.placeholder')} />
        <Command.List class="palette-list">
          <Command.Viewport>
            <Command.Empty class="palette-empty">{i18n.t('palette.empty')}</Command.Empty>
            {#each groups as { group, items } (group)}
              <Command.Group>
                <Command.GroupHeading class="palette-heading">
                  {i18n.t(`groups.${group}`)}
                </Command.GroupHeading>
                <Command.GroupItems>
                  {#each items as cmd (cmd.id)}
                    {@const label = i18n.t(cmd.label({}))}
                    {@const keys = keysFor(cmd.keys, isMac)}
                    <Command.Item
                      class="menu-item"
                      value={cmd.id}
                      keywords={[label]}
                      onSelect={() => select(cmd.id)}
                    >
                      <span class="menu-icon"><Icon icon={cmd.icon} /></span>
                      <span class="menu-label">{label}</span>
                      {#if keys}<kbd class="menu-keys">{formatKeys(keys, isMac)}</kbd>{/if}
                    </Command.Item>
                  {/each}
                </Command.GroupItems>
              </Command.Group>
            {/each}
          </Command.Viewport>
        </Command.List>
      </Command.Root>
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>

<style>
  :global(.palette) {
    position: fixed;
    z-index: var(--z-dialog);
    left: 50%;
    top: 14vh;
    transform: translateX(-50%);
    width: min(560px, calc(100vw - var(--space-8)));
    border-radius: var(--radius-lg);
    background: var(--bg-elevated);
    box-shadow: var(--shadow-dialog);
    overflow: hidden;
    outline: none;
  }
  :global(.palette-input) {
    width: 100%;
    height: var(--space-10);
    padding: 0 var(--space-4);
    border: 0;
    border-bottom: 1px solid var(--border);
    background: transparent;
    font-size: var(--text-lg);
    outline: none;
  }
  :global(.palette-list) {
    max-height: 360px;
    overflow-y: auto;
    padding: var(--space-1);
  }
  :global(.palette-heading) {
    padding: var(--space-2) var(--space-2) var(--space-1);
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    color: var(--fg-subtle);
  }
  :global(.palette-empty) {
    padding: var(--space-6);
    text-align: center;
    color: var(--fg-muted);
  }
  :global(.palette .menu-item[data-selected]) {
    background: var(--accent);
    color: var(--on-accent);
  }
  :global(.palette .menu-item[data-selected] .menu-keys) {
    color: inherit;
  }
</style>
