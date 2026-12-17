<script lang="ts">
  import ChevronUp from '@lucide/svelte/icons/chevron-up';
  import { ContextMenu } from 'bits-ui';
  import { untrack } from 'svelte';
  import { command, menus, run } from '#lib/commands/index.ts';
  import { i18n } from '#lib/i18n/index.svelte.ts';
  import { explorer } from '#lib/stores/explorer.svelte.ts';
  import { preview } from '#lib/stores/preview.svelte.ts';
  import { settings, type SortKey } from '#lib/stores/settings.svelte.ts';
  import { ui } from '#lib/stores/ui.svelte.ts';
  import { fileKind } from '#lib/utils/kinds.ts';
  import { isMac } from '#lib/utils/platform.ts';
  import Icon from '../ui/Icon.svelte';
  import { kindIcons } from './kind-icons';
  import MenuItems from '../ui/MenuItems.svelte';
  import ListState from './ListState.svelte';

  /** Rows rendered above and below the viewport. */
  const OVERSCAN = 8;
  /** .list-body's top padding (--space-1), above the first row. */
  const PAD_TOP = 4;
  const TYPEAHEAD_MS = 700;

  let viewport = $state<HTMLDivElement>();
  let scrollTop = $state(0);
  let height = $state(0);
  let scrollbar = $state(0);
  let rowHeight = $state(28);
  let menuKind = $state<'items' | 'bg'>('bg');
  let secondaryPointer = false;
  /** The cursor ring only shows while moving with the keyboard, like native lists. */
  let keyboardNav = $state(false);
  let typed = '';
  let typedAt = 0;

  const rows = $derived(explorer.visible);
  /** An error or empty-folder message covers the list, header included. */
  const covered = $derived(
    explorer.error !== null || (rows.length === 0 && !explorer.loading && !!explorer.location),
  );
  const first = $derived(Math.max(0, Math.floor((scrollTop - PAD_TOP) / rowHeight) - OVERSCAN));
  const last = $derived(
    Math.min(rows.length, Math.ceil((scrollTop - PAD_TOP + height) / rowHeight) + OVERSCAN),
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
      const top = PAD_TOP + index * rowHeight;
      const bottom = top + rowHeight;
      if (top < el.scrollTop + PAD_TOP) el.scrollTop = top - PAD_TOP;
      else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight;
    });
  });

  function rowPath(target: EventTarget | null): string | null {
    const row = target instanceof Element ? target.closest<HTMLElement>('[data-path]') : null;
    return row?.dataset.path ?? null;
  }

  function onpointerdown(event: PointerEvent) {
    keyboardNav = false;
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
    keyboardNav = true;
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
        // Quick Look closes itself on Escape; the selection stays.
        if (preview.quickLook) return;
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

  const columns: {
    key: SortKey;
    label: 'list.name' | 'list.size' | 'list.modified' | 'list.kind';
    num?: boolean;
  }[] = [
    { key: 'name', label: 'list.name' },
    { key: 'size', label: 'list.size', num: true },
    { key: 'modified', label: 'list.modified' },
    { key: 'kind', label: 'list.kind' },
  ];
</script>

<div class="content">
  <div
    class="list-head cols"
    role="row"
    style:padding-right="calc(var(--space-2) + {scrollbar}px)"
    style:visibility={covered ? 'hidden' : undefined}
  >
    {#each columns as column (column.key)}
      {@const active = settings.sortKey === column.key}
      <div
        role="columnheader"
        aria-sort={active ? (settings.sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
      >
        <button class="col-btn" class:num={column.num} onclick={() => settings.sortBy(column.key)}>
          {i18n.t(column.label)}
          <Icon
            icon={ChevronUp}
            size="sm"
            class="sort-ic {active ? 'on' : ''} {active && settings.sortDir === 'desc'
              ? 'desc'
              : ''}"
          />
          {#if active}
            <span class="visually-hidden">
              {i18n.t(settings.sortDir === 'asc' ? 'list.sortedAsc' : 'list.sortedDesc')}
            </span>
          {/if}
        </button>
      </div>
    {/each}
  </div>

  <ContextMenu.Root onOpenChange={(open) => (ui.menuOpen = open)}>
    <ContextMenu.Trigger>
      {#snippet child({ props })}
        <div
          {...props}
          bind:this={viewport}
          class="list-body"
          role="listbox"
          tabindex="0"
          aria-multiselectable="true"
          aria-label={i18n.t('list.label')}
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
              {@const kind = fileKind(entry.name, entry.kind === 'dir')}
              <div
                class="row cols"
                class:is-selected={explorer.selection.has(entry.path)}
                class:is-cursor={keyboardNav && index === focusedIndex}
                class:is-hidden={entry.hidden}
                role="option"
                id="row-{index}"
                data-path={entry.path}
                aria-selected={explorer.selection.has(entry.path)}
                style:transform="translateY({index * rowHeight}px)"
              >
                <div class="cell cell-name">
                  <Icon
                    icon={kindIcons[kind]}
                    class={kind === 'folder' ? 'ic-dir ic-fill' : 'ic-file'}
                  />
                  <span class="name">{entry.name}</span>
                </div>
                <div class="cell num">
                  {entry.kind === 'file' && entry.size !== null ? i18n.bytes(entry.size) : '—'}
                </div>
                <div class="cell">
                  {entry.modifiedMs !== null ? i18n.date(entry.modifiedMs) : '—'}
                </div>
                <div class="cell">{i18n.t(`kinds.${kind}`)}</div>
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
  .list-body:focus-visible {
    outline: none;
  }
  .canvas {
    position: relative;
  }
  .row {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
  }
</style>
