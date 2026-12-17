import { describe, expect, it } from 'vitest';
import { fileKind } from './kinds';

describe('fileKind', () => {
  it('reads the extension, case-insensitively', () => {
    expect(fileKind('Ponuda.PDF', false)).toBe('pdf');
    expect(fileKind('budzet-2027.xlsx', false)).toBe('sheet');
    expect(fileKind('backup-2026-11.tar.gz', false)).toBe('archive');
    expect(fileKind('manifest.json', false)).toBe('code');
  });

  it('treats folders, dotfiles and unknown extensions sensibly', () => {
    expect(fileKind('Ugovori.pdf', true)).toBe('folder');
    expect(fileKind('.zshrc', false)).toBe('other');
    expect(fileKind('README', false)).toBe('other');
    expect(fileKind('data.xyz', false)).toBe('other');
  });
});
