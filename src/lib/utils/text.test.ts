import { describe, expect, it } from 'vitest';
import { fold } from './text';

describe('fold', () => {
  it('ignores case and Bosnian diacritics', () => {
    expect(fold('Čačak Đurđevdan ŠĆŽ')).toBe('cacak durdevdan scz');
    expect(fold('Izvještaj.PDF')).toBe('izvjestaj.pdf');
  });
});
