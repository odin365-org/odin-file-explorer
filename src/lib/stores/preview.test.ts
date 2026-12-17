import { describe, expect, it } from 'vitest';
import type { FileEntry } from '#lib/api/index.ts';
import { decodeText, previewKind } from './preview.svelte';

function file(name: string, kind: FileEntry['kind'] = 'file'): FileEntry {
  return { name, path: `/x/${name}`, kind, size: 10, modifiedMs: 0, hidden: false };
}

describe('previewKind', () => {
  it('picks how a file is shown from its name', () => {
    expect(previewKind(file('Kancelarija.JPG'))).toBe('image');
    expect(previewKind(file('snimak.mov'))).toBe('video');
    expect(previewKind(file('pjesma.flac'))).toBe('audio');
    expect(previewKind(file('Ponuda.pdf'))).toBe('pdf');
    expect(previewKind(file('main.rs'))).toBe('text');
    expect(previewKind(file('izvod.csv'))).toBe('text');
    expect(previewKind(file('README'))).toBe('text');
    expect(previewKind(file('.env'))).toBe('text');
  });

  it('shows no preview for folders and binary formats', () => {
    expect(previewKind(file('Ugovori', 'dir'))).toBe('none');
    expect(previewKind(file('plan.xlsx'))).toBe('none');
    expect(previewKind(file('backup.tar.gz'))).toBe('none');
  });
});

describe('decodeText', () => {
  it('reads UTF-8 and older Windows-1250 files', () => {
    expect(decodeText(new TextEncoder().encode('Čelik d.o.o.'))).toBe('Čelik d.o.o.');
    // "Šećer" in Windows-1250.
    expect(decodeText(new Uint8Array([0x8a, 0x65, 0xe6, 0x65, 0x72]))).toBe('Šećer');
  });

  it('keeps text cut in the middle of a character', () => {
    const bytes = new TextEncoder().encode('ključ');
    expect(decodeText(bytes.subarray(0, bytes.length - 1))).toBe('klju');
  });
});
