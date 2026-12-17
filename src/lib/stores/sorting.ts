import type { FileEntry } from '#lib/api/index.ts';
import { fileKind, type FileKind } from '#lib/utils/kinds.ts';
import type { SortDir, SortKey } from './settings.svelte';

export type Comparator = (a: FileEntry, b: FileEntry) => number;

/**
 * Folders always first; then by the chosen key; name breaks ties.
 * `kindLabel` gives the translated kind, so "Kind" sorts the way the column reads.
 */
export function comparator(
  key: SortKey,
  dir: SortDir,
  collator: Intl.Collator,
  kindLabel: (kind: FileKind) => string = (kind) => kind,
): Comparator {
  const sign = dir === 'asc' ? 1 : -1;
  const byName = (a: FileEntry, b: FileEntry) => collator.compare(a.name, b.name);
  const label = (e: FileEntry) => kindLabel(fileKind(e.name, e.kind === 'dir'));
  return (a, b) => {
    if (a.kind !== b.kind) return a.kind === 'dir' ? -1 : 1;
    let c = 0;
    if (key === 'size') c = (a.size ?? 0) - (b.size ?? 0);
    else if (key === 'modified') c = (a.modifiedMs ?? 0) - (b.modifiedMs ?? 0);
    else if (key === 'kind') c = collator.compare(label(a), label(b));
    return sign * (c || byName(a, b));
  };
}

/**
 * Merge an already sorted list with a new batch in O(n + m log m).
 * Listings arrive in batches; re-sorting everything per batch would be O(n log n) each time.
 */
export function mergeSorted(sorted: FileEntry[], batch: FileEntry[], cmp: Comparator): FileEntry[] {
  const incoming = [...batch].sort(cmp);
  const out = new Array<FileEntry>(sorted.length + incoming.length);
  let i = 0;
  let j = 0;
  let k = 0;
  while (i < sorted.length && j < incoming.length) {
    out[k++] = cmp(sorted[i]!, incoming[j]!) <= 0 ? sorted[i++]! : incoming[j++]!;
  }
  while (i < sorted.length) out[k++] = sorted[i++]!;
  while (j < incoming.length) out[k++] = incoming[j++]!;
  return out;
}
