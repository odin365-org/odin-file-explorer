import { fs, toAppError, type AppError, type FileEntry, type Location } from '#lib/api/index.ts';
import { i18n } from '#lib/i18n/index.svelte.ts';
import { locationKey, parentOf, sameLocation } from '#lib/utils/paths.ts';
import { fold } from '#lib/utils/text.ts';
import { connections } from './connections.svelte';
import { settings } from './settings.svelte';
import { comparator, mergeSorted, type Comparator } from './sorting';

const CACHE_LIMIT = 24;
const HISTORY_LIMIT = 100;
const DELETE_CONCURRENCY = 4;

const nextFrame: (cb: () => void) => void =
  typeof requestAnimationFrame === 'function'
    ? (cb) => requestAnimationFrame(() => cb())
    : (cb) => setTimeout(cb, 16);

export type { FileEntry, Location };

export interface DeleteResult {
  done: number;
  errors: AppError[];
}

/**
 * The folder being shown: location, history, listing, filter and selection.
 *
 * Listings stream in batches and are merged into a sorted array once per frame, so a
 * folder with 100 000 items stays responsive. Visited folders are cached: going back
 * shows the cached list at once and swaps in the fresh one when it is complete.
 */
class Explorer {
  location = $state.raw<Location | null>(null);
  loading = $state(false);
  error = $state.raw<AppError | null>(null);
  filter = $state('');
  /** Paths of selected entries. Replaced, never mutated, so it can be `$state.raw`. */
  selection = $state.raw<ReadonlySet<string>>(new Set());
  /** The keyboard cursor; usually also selected. */
  focused = $state<string | null>(null);

  #items = $state.raw<FileEntry[]>([]);
  #itemsCmp: Comparator | null = null;
  #history = $state.raw<Location[]>([]);
  #index = $state(-1);
  #anchor: string | null = null;
  #generation = 0;
  #cancel: (() => void) | null = null;
  #cache = new Map<string, FileEntry[]>();
  #focusAfterLoad: string | null = null;
  #refreshTimer: ReturnType<typeof setTimeout> | undefined;
  #foldedNames = new WeakMap<FileEntry, string>();

  #cmp = $derived(
    comparator(settings.sortKey, settings.sortDir, i18n.collator, (k) => i18n.t(`kinds.${k}`)),
  );

  /** All entries, sorted by the current sort settings. */
  entries = $derived.by(() => {
    const cmp = this.#cmp;
    return this.#itemsCmp === cmp ? this.#items : [...this.#items].sort(cmp);
  });

  /** Entries shown in the list: hidden files and the filter applied. */
  visible = $derived.by(() => {
    const query = fold(this.filter.trim());
    const showHidden = settings.showHidden;
    if (!query && showHidden) return this.entries;
    return this.entries.filter(
      (e) => (showHidden || !e.hidden) && (!query || this.#folded(e).includes(query)),
    );
  });

  hiddenCount = $derived(
    settings.showHidden ? 0 : this.entries.reduce((n, e) => n + (e.hidden ? 1 : 0), 0),
  );

  selected = $derived(
    this.selection.size === 0 ? [] : this.visible.filter((e) => this.selection.has(e.path)),
  );

  canBack = $derived(this.#index > 0);
  canForward = $derived(this.#index >= 0 && this.#index < this.#history.length - 1);
  canUp = $derived(this.location !== null && parentOf(this.location) !== null);

  // ---- Navigation ----

  navigate(location: Location): void {
    if (sameLocation(location, this.location)) {
      this.refresh();
      return;
    }
    const history = this.#history.slice(0, this.#index + 1);
    history.push(location);
    this.#history = history.slice(-HISTORY_LIMIT);
    this.#index = this.#history.length - 1;
    this.#enter(location);
  }

  back(): void {
    if (!this.canBack) return;
    this.#index--;
    this.#enter(this.#history[this.#index]!);
  }

  forward(): void {
    if (!this.canForward) return;
    this.#index++;
    this.#enter(this.#history[this.#index]!);
  }

  up(): void {
    const from = this.location;
    const parent = from && parentOf(from);
    if (!from || !parent) return;
    this.navigate(parent);
    this.#focusAfterLoad = from.path;
    this.#applyPendingFocus();
  }

  refresh(): void {
    if (this.location) void this.#load(this.location, true);
  }

  /** Refresh soon if `dir` is the folder being shown (e.g. after a transfer into it). */
  refreshIfShowing(dir: Location): void {
    if (!sameLocation(dir, this.location)) {
      this.#cache.delete(locationKey(dir));
      return;
    }
    clearTimeout(this.#refreshTimer);
    this.#refreshTimer = setTimeout(() => this.refresh(), 300);
  }

  /** Forget everything cached for a source, e.g. when a connection is edited or removed. */
  forgetSource(connectionId: string): void {
    for (const key of [...this.#cache.keys()]) {
      if (key.startsWith(`s3:${connectionId}|`)) this.#cache.delete(key);
    }
  }

  #enter(location: Location): void {
    this.location = location;
    this.filter = '';
    this.selection = new Set();
    this.focused = null;
    this.#anchor = null;
    this.#focusAfterLoad = null;
    void this.#load(location, false);
  }

  async #load(location: Location, keepSelection: boolean): Promise<void> {
    this.#cancel?.();
    const generation = ++this.#generation;
    const key = locationKey(location);
    const cached = this.#cache.get(key);
    const progressive = !cached && !keepSelection;

    this.error = null;
    this.loading = true;
    if (!keepSelection) this.#setItems(cached ?? [], this.#cmp);

    let sorted: FileEntry[] = [];
    let sortedCmp = this.#cmp;
    let pending: FileEntry[] = [];
    let scheduled = false;
    const current = () => generation === this.#generation;

    const flush = () => {
      scheduled = false;
      if (!current() || pending.length === 0) return;
      const cmp = this.#cmp;
      if (cmp !== sortedCmp) {
        sorted = [...sorted].sort(cmp);
        sortedCmp = cmp;
      }
      sorted = mergeSorted(sorted, pending, cmp);
      pending = [];
      if (progressive) {
        this.#setItems(sorted, cmp);
        this.#applyPendingFocus();
      }
    };

    const listing = fs.listDir(location.source, location.path, (batch) => {
      if (!current()) return;
      for (const entry of batch) pending.push(entry);
      if (!scheduled) {
        scheduled = true;
        nextFrame(flush);
      }
    });
    this.#cancel = listing.cancel;

    try {
      await listing.done;
      if (!current()) return;
      flush();
      this.#setItems(sorted, sortedCmp);
      this.#remember(key, sorted);
      if (keepSelection) this.#pruneSelection();
      this.#applyPendingFocus();
      if (location.source.type === 's3')
        connections.setReachable(location.source.connectionId, true);
    } catch (err) {
      if (!current()) return;
      const error = toAppError(err);
      if (error.code === 'cancelled') return;
      this.#cache.delete(key);
      this.#setItems([], this.#cmp);
      this.error = error;
      if (location.source.type === 's3' && error.code === 'network') {
        connections.setReachable(location.source.connectionId, false);
      }
    } finally {
      if (current()) {
        this.loading = false;
        this.#cancel = null;
      }
    }
  }

  #setItems(items: FileEntry[], cmp: Comparator): void {
    this.#itemsCmp = cmp;
    this.#items = items;
  }

  #remember(key: string, items: FileEntry[]): void {
    this.#cache.delete(key);
    this.#cache.set(key, items);
    if (this.#cache.size > CACHE_LIMIT) {
      const oldest = this.#cache.keys().next().value;
      if (oldest !== undefined) this.#cache.delete(oldest);
    }
  }

  #pruneSelection(): void {
    const paths = new Set(this.#items.map((e) => e.path));
    const kept = [...this.selection].filter((p) => paths.has(p));
    if (kept.length !== this.selection.size) this.selection = new Set(kept);
    if (this.focused && !paths.has(this.focused)) this.focused = null;
  }

  #applyPendingFocus(): void {
    const path = this.#focusAfterLoad;
    if (!path || !this.#items.some((e) => e.path === path)) return;
    this.#focusAfterLoad = null;
    this.selectOnly(path);
  }

  #folded(entry: FileEntry): string {
    let name = this.#foldedNames.get(entry);
    if (name === undefined) {
      name = fold(entry.name);
      this.#foldedNames.set(entry, name);
    }
    return name;
  }

  // ---- Selection ----

  selectOnly(path: string): void {
    this.selection = new Set([path]);
    this.focused = path;
    this.#anchor = path;
  }

  toggle(path: string): void {
    const next = new Set(this.selection);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    this.selection = next;
    this.focused = path;
    this.#anchor = path;
  }

  /** Select everything between the anchor and `path` (Shift+click, Shift+arrow). */
  extendTo(path: string): void {
    const list = this.visible;
    const to = list.findIndex((e) => e.path === path);
    const from = this.#anchor ? list.findIndex((e) => e.path === this.#anchor) : -1;
    if (to < 0) return;
    if (from < 0) {
      this.selectOnly(path);
      return;
    }
    const [a, b] = from <= to ? [from, to] : [to, from];
    this.selection = new Set(list.slice(a, b + 1).map((e) => e.path));
    this.focused = path;
  }

  /** Move the cursor by `delta` rows (or to the first/last row); optionally extend the selection. */
  moveFocus(delta: number | 'first' | 'last', extend = false): void {
    const list = this.visible;
    if (list.length === 0) return;
    const current = this.focused ? list.findIndex((e) => e.path === this.focused) : -1;
    let index: number;
    if (delta === 'first') index = 0;
    else if (delta === 'last') index = list.length - 1;
    else if (current < 0) index = delta > 0 ? 0 : list.length - 1;
    else index = Math.min(list.length - 1, Math.max(0, current + delta));
    const path = list[index]!.path;
    if (extend) this.extendTo(path);
    else this.selectOnly(path);
  }

  /** Jump to the next entry whose name starts with `prefix` (type-to-select). */
  focusByPrefix(prefix: string): void {
    const list = this.visible;
    const needle = fold(prefix);
    const start = this.focused ? list.findIndex((e) => e.path === this.focused) : -1;
    // A single repeated letter cycles through matches; a longer prefix stays on the current one.
    const offset = prefix.length === 1 ? 1 : 0;
    for (let i = 0; i < list.length; i++) {
      const entry = list[(start + offset + i + list.length) % list.length]!;
      if (this.#folded(entry).startsWith(needle)) {
        this.selectOnly(entry.path);
        return;
      }
    }
  }

  selectAll(): void {
    this.selection = new Set(this.visible.map((e) => e.path));
  }

  clearSelection(): void {
    if (this.selection.size > 0) this.selection = new Set();
  }

  /** Right-click: keep the selection if the row is part of it, otherwise select only that row. */
  prepareContextMenu(path: string | null): void {
    if (path === null) this.clearSelection();
    else if (!this.selection.has(path)) this.selectOnly(path);
  }

  // ---- Changes ----

  async createFolder(name: string): Promise<void> {
    const location = this.location;
    if (!location) return;
    const path = await fs.createDir(location.source, location.path, name);
    if (!sameLocation(location, this.location)) return;
    const entry: FileEntry = {
      name,
      path,
      kind: 'dir',
      size: null,
      modifiedMs: Date.now(),
      hidden: name.startsWith('.'),
    };
    this.#update(location, (items) => mergeSorted(items, [entry], this.#cmp));
    this.filter = '';
    this.selectOnly(path);
  }

  /** Delete entries (local: to the system Trash). Successfully deleted rows disappear at once. */
  async delete(entries: FileEntry[]): Promise<DeleteResult> {
    const location = this.location;
    if (!location || entries.length === 0) return { done: 0, errors: [] };
    const removed = new Set<string>();
    const errors: AppError[] = [];
    const queue = [...entries];
    const worker = async () => {
      for (let entry = queue.shift(); entry; entry = queue.shift()) {
        try {
          await fs.deleteEntry(location.source, entry.path);
          removed.add(entry.path);
        } catch (err) {
          errors.push(toAppError(err));
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(DELETE_CONCURRENCY, entries.length) }, worker));
    if (removed.size > 0) {
      this.#update(location, (items) => items.filter((e) => !removed.has(e.path)));
      if (sameLocation(location, this.location)) {
        this.selection = new Set([...this.selection].filter((p) => !removed.has(p)));
        if (this.focused && removed.has(this.focused)) this.focused = null;
      }
    }
    return { done: removed.size, errors };
  }

  /** Apply a change to the shown list (if still showing `location`) and to the cache. */
  #update(location: Location, change: (items: FileEntry[]) => FileEntry[]): void {
    const key = locationKey(location);
    if (sameLocation(location, this.location)) {
      const next = change(this.entries);
      this.#setItems(next, this.#cmp);
      if (this.#cache.has(key)) this.#remember(key, next);
    } else {
      this.#cache.delete(key);
    }
  }
}

export const explorer = new Explorer();
