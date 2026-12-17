import { describe, expect, it } from 'vitest';
import type { FileEntry } from '#lib/api/index.ts';
import { comparator, mergeSorted } from './sorting';

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const f = (name: string, size = 0, kind: 'file' | 'dir' = 'file'): FileEntry => ({
  name,
  path: `/${name}`,
  kind,
  size: kind === 'file' ? size : null,
  modifiedMs: null,
  hidden: false,
});

describe('sorting', () => {
  it('puts folders first and sorts names naturally', () => {
    const cmp = comparator('name', 'asc', collator);
    const items = [f('file10'), f('b', 0, 'dir'), f('file2'), f('A', 0, 'dir')].sort(cmp);
    expect(items.map((e) => e.name)).toEqual(['A', 'b', 'file2', 'file10']);
  });

  it('keeps folders first when sorting by size descending', () => {
    const cmp = comparator('size', 'desc', collator);
    const items = [f('small', 1), f('dir', 0, 'dir'), f('big', 100)].sort(cmp);
    expect(items.map((e) => e.name)).toEqual(['dir', 'big', 'small']);
  });

  it('merges batches into a sorted list', () => {
    const cmp = comparator('name', 'asc', collator);
    let list: FileEntry[] = [];
    list = mergeSorted(list, [f('c'), f('a')], cmp);
    list = mergeSorted(list, [f('d'), f('b'), f('x', 0, 'dir')], cmp);
    expect(list.map((e) => e.name)).toEqual(['x', 'a', 'b', 'c', 'd']);
  });
});
