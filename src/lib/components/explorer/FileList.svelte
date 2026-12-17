<script lang="ts">
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import File from '@lucide/svelte/icons/file';
  import Folder from '@lucide/svelte/icons/folder';
  import { ContextMenu } from 'bits-ui';
  import { untrack } from 'svelte';
  import { command, menus, run } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { explorer } from '#lib/stores/explorer.svelte.ts';
  import { settings, type SortKey } from '#lib/stores/settings.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import { isMac } from '#lib/utils/platform.ts';
  import Icon from '../ui/Icon.svelte';
  import MenuItems from '../ui/MenuItems.svelte';
  import ListState from './ListState.svelte';

  /** Rows rendered above and below the viewport. */
  const OVERSCAN = 8;
  const TYPEAHEAD_MS = 700;

  let viewport = $state<HTMLDivElement>();
  let scrollTop = $state(0);
  let height = $state(0);
  let scrollbar = $state(0);
  let rowHeight = $state(28);
  let menuKind = $state<'items' | 'bg'>('bg');
  let secondaryPointer = false;
  let typed = '';
  let typedAt = 0;

  const rows = $derived(explorer.visible);
  const first = $derived(Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN));
  const last = $derived(
    Math.min(rows.length, Math.ceil((scrollTop + height) / rowHeight) + OVERSCAN),
  );
  const slice = $derived(rows.slice(first, last));
  const focusedIndex = $derived(
    explorer.focused ? rows.findIndex((e) => e.path === explorer.focused) : -1,
  );
  const pageSize = $derived(Math.max(1, Math.floor(height / rowHeight) - 1));

  // Row height comes from the density token.
  $effect(() => {
    void settings.density;
    if (!viewport) return;
    const value = parseFloat(getComputedStyle(viewport).getPropertyValue('--row-h'));
    if (value > 0) rowHeight = value;
  });

  $effect(() => {
    const el = viewport;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      height = el.clientHeight;
      scrollbar = el.offsetWidth - el.clientWidth;
    });
    observer.observe(el);
    return () => observer.disconnect();
  });

  // A new folder starts at the top, with the keyboard in the list.
  $effect(() => {
    void explorer.location;
    untrack(() => {
      if (!viewport) return;
      viewport.scrollTop = 0;
      scrollTop = 0;
      const active = document.activeElement;
      if (!(active instanceof HTMLInputElement)) viewport.focus({ preventScroll: true });
    });
  });

  let lastFocusRequest = ui.focusListRequest;
  $effect(() => {
    if (ui.focusListRequest !== lastFocusRequest) {
      lastFocusRequest = ui.focusListRequest;
      viewport?.focus({ preventScroll: true });
    }
  });

  // Keep the keyboard cursor visible.
  $effect(() => {
    const index = focusedIndex;
    const el = viewport;
    if (index < 0 || !el) return;
    untrack(() => {
      const top = index * rowHeight;
      const bottom = top + rowHeight;
      if (top < el.scrollTop) el.scrollTop = top;
      else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight;
    });
  });

  function rowPath(target: EventTarget | null): string | null {
    const row = target instanceof Element ? target.closest<HTMLElement>('[data-path]') : null;
    return row?.dataset.path ?? null;
  }

  function onpointerdown(event: PointerEvent) {
    const path = rowPath(event.target);
    const secondary = event.button === 2 || (isMac && event.button === 0 && event.ctrlKey);
    if (secondary) {
      secondaryPointer = true;
      explorer.prepareContextMenu(path);
      menuKind = path ? 'items' : 'bg';
      return;
    }
    if (event.button !== 0) return;
    if (!path) {
      explorer.clearSelection();
      return;
    }
    const toggle = isMac ? event.metaKey : event.ctrlKey;
    if (event.shiftKey) explorer.extendTo(path);
    else if (toggle) explorer.toggle(path);
    else explorer.selectOnly(path);
  }

  function oncontextmenu() {
    // Opened from the keyboard (context menu key, Shift+F10): act on the selection.
    if (!secondaryPointer) menuKind = explorer.selection.size > 0 ? 'items' : 'bg';
    secondaryPointer = false;
  }

  function ondblclick(event: MouseEvent) {
    const path = rowPath(event.target);
    if (!path) return;
    explorer.selectOnly(path);
    void run(command('file.open'));
  }

  function typeahead(key: string) {
    const now = performance.now();
    if (now - typedAt > TYPEAHEAD_MS) typed = '';
    typed += key;
    typedAt = now;
    explorer.focusByPrefix(typed);
  }

  /** Movement inside the list. Commands (Enter, Delete, ...) are left to the window's key handler. */
  function onkeydown(event: KeyboardEvent) {
    const mod = isMac ? event.metaKey : event.ctrlKey;
    const extend = event.shiftKey;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        if (event.altKey || mod) return;
        explorer.moveFocus(event.key === 'ArrowDown' ? 1 : -1, extend);
        break;
      case 'Home':
        explorer.moveFocus('first', extend);
        break;
      case 'End':
        explorer.moveFocus('last', extend);
        break;
      case 'PageDown':
        explorer.moveFocus(pageSize, extend);
        break;
      case 'PageUp':
        explorer.moveFocus(-pageSize, extend);
        break;
      case 'Escape':
        if (explorer.filter) explorer.filter = '';
        else explorer.clearSelection();
        break;
      case ' ':
        if (mod && explorer.focused) explorer.toggle(explorer.focused);
        else if (typed && performance.now() - typedAt < TYPEAHEAD_MS) typeahead(' ');
        else return;
        break;
      default:
        if (event.key.length !== 1 || mod || event.altKey || event.ctrlKey || event.metaKey) return;
        typeahead(event.key);
    }
    event.preventDefault();
  }

  const columns: { key: SortKey; label: 'list.name' | 'list.size' | 'list.modified' }[] = [
    { key: 'name', label: 'list.name' },
    { key: 'size', label: 'list.size' },
    { key: 'modified', label: 'list.modified' },
  ];
</script>

<div class="list">
  <div class="header cols" style:padding-right="{scrollbar}px">
    {#each columns as column (column.key)}
      {@const active = settings.sortKey === column.key}
      <button class="col {column.key}" onclick={() => settings.sortBy(column.key)}>
        <span>{i18n.t(column.label)}</span>
        {#if active}
          <Icon icon={settings.sortDir === 'asc' ? ArrowUp : ArrowDown} size="sm" />
          <span class="visually-hidden">
            {i18n.t(settings.sortDir === 'asc' ? 'list.sortedAsc' : 'list.sortedDesc')}
          </span>
        {/if}
      </button>
    {/each}
  </div>

  <ContextMenu.Root onOpenChange={(open) => (ui.menuOpen = open)}>
    <ContextMenu.Trigger>
      {#snippet child({ props })}
        <div
          {...props}
          bind:this={viewport}
          class="viewport"
          role="listbox"
          tabindex="0"
          aria-multiselectable="true"
          aria-label={i18n.t('location.label')}
          aria-activedescendant={focusedIndex >= first && focusedIndex < last
            ? `row-${focusedIndex}`
            : undefined}
          data-shortcut-scope
          onscroll={() => (scrollTop = viewport?.scrollTop ?? 0)}
          onpointerdowncapture={onpointerdown}
          oncontextmenucapture={oncontextmenu}
          {ondblclick}
          {onkeydown}
        >
          <div class="canvas" style:height="{rows.length * rowHeight}px">
            {#each slice as entry, i (entry.path)}
              {@const index = first + i}
              <div
                class="row cols"
                class:focused={index === focusedIndex}
                class:hidden-entry={entry.hidden}
                role="option"
                id="row-{index}"
                data-path={entry.path}
                aria-selected={explorer.selection.has(entry.path)}
                style:transform="translateY({index * rowHeight}px)"
              >
                <span class="name">
                  <Icon icon={entry.kind === 'dir' ? Folder : File} />
                  <span class="label">{entry.name}</span>
                </span>
                <span class="size">
                  {entry.kind === 'file' && entry.size !== null ? i18n.bytes(entry.size) : ''}
                </span>
                <span class="modified">
                  {entry.modifiedMs !== null ? i18n.date(entry.modifiedMs) : ''}
                </span>
              </div>
            {/each}
          </div>
        </div>
      {/snippet}
    </ContextMenu.Trigger>
    <ContextMenu.Portal>
      <ContextMenu.Content class="menu">
        {#if menuKind === 'items'}
          <MenuItems kind="context" items={menus.items} />
        {:else}
          <MenuItems kind="context" items={menus.bg} />
        {/if}
      </ContextMenu.Content>
    </ContextMenu.Portal>
  </ContextMenu.Root>

  <ListState count={rows.length} />
</div>

<style>
  .list {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 96px 176px;
    align-items: center;
    column-gap: var(--space-3);
    padding-left: var(--space-3);
  }
  .header {
    height: var(--row-h);
    flex-shrink: 0;
    border-bottom: 1px solid var(--border);
    font-size: var(--text-sm);
    color: var(--fg-muted);
  }
  .col {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    height: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font-weight: var(--weight-medium);
    text-align: left;
  }
  .col:hover {
    color: var(--fg);
  }
  .col.size {
    justify-content: flex-end;
  }
  .col.modified {
    padding-right: var(--space-3);
  }
  .viewport {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    padding-bottom: var(--space-2);
  }
  .viewport:focus-visible {
    outline: none;
  }
  .canvas {
    position: relative;
    contain: strict;
    min-height: 100%;
  }
  .row {
    position: absolute;
    top: 0;
    left: var(--space-1);
    right: var(--space-1);
    height: var(--row-h);
    padding-left: var(--space-2);
    border-radius: var(--radius-md);
    will-change: transform;
  }
  .row:hover {
    background: var(--bg-hover);
  }
  .row[aria-selected='true'] {
    background: var(--bg-selected);
  }
  .viewport:focus-visible .row.focused {
    box-shadow: inset 0 0 0 1px var(--accent);
  }
  .name {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
  }
  .name :global(.icon) {
    color: var(--fg-muted);
  }
  .label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .hidden-entry .label {
    color: var(--fg-subtle);
  }
  .size,
  .modified {
    font-size: var(--text-sm);
    color: var(--fg-muted);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .size {
    text-align: right;
  }
  .modified {
    padding-right: var(--space-2);
  }
</style>
