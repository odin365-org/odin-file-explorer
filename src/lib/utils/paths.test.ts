import { describe, expect, it } from 'vitest';
import type { Location } from '#lib/api/index.ts';
import { baseName, crumbs, numberedName, parentOf } from './paths';

const local = (path: string): Location => ({ source: { type: 'local' }, path });
const s3 = (path: string): Location => ({ source: { type: 's3', connectionId: 'c1' }, path });

describe('paths', () => {
  it('splits POSIX paths', () => {
    expect(crumbs(local('/Users/ana/Docs'), '').map((c) => c.path)).toEqual([
      '/',
      '/Users',
      '/Users/ana',
      '/Users/ana/Docs',
    ]);
    expect(parentOf(local('/Users'))?.path).toBe('/');
    expect(parentOf(local('/'))).toBeNull();
  });

  it('splits Windows paths', () => {
    expect(crumbs(local('C:\\Users\\ana'), '').map((c) => c.path)).toEqual([
      'C:\\',
      'C:\\Users',
      'C:\\Users\\ana',
    ]);
    expect(parentOf(local('C:\\Users'))?.path).toBe('C:\\');
    expect(parentOf(local('C:\\'))).toBeNull();
  });

  it('splits S3 prefixes', () => {
    const c = crumbs(s3('a/b/'), 'Archive');
    expect(c.map((x) => x.label)).toEqual(['Archive', 'a', 'b']);
    expect(c.map((x) => x.path)).toEqual(['', 'a/', 'a/b/']);
    expect(parentOf(s3('a/'))?.path).toBe('');
    expect(parentOf(s3(''))).toBeNull();
  });

  it('extracts base names', () => {
    expect(baseName('/a/b.txt')).toBe('b.txt');
    expect(baseName('folder/sub/')).toBe('sub');
    expect(baseName('C:\\x\\y')).toBe('y');
  });

  it('numbers "keep both" copies like the backend', () => {
    expect(numberedName('report.pdf', 1)).toBe('report (1).pdf');
    expect(numberedName('backup.tar.gz', 2)).toBe('backup (2).tar.gz');
    expect(numberedName('.zshrc', 1)).toBe('.zshrc (1)');
    expect(numberedName('README', 3)).toBe('README (3)');
  });
});
