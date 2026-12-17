import { describe, expect, it } from 'vitest';
import { fold, formatClock } from './text';

describe('fold', () => {
  it('ignores case and Bosnian diacritics', () => {
    expect(fold('Čačak Đurđevdan ŠĆŽ')).toBe('cacak durdevdan scz');
    expect(fold('Izvještaj.PDF')).toBe('izvjestaj.pdf');
  });
});

describe('formatClock', () => {
  it('formats media lengths', () => {
    expect(formatClock(7.4)).toBe('0:07');
    expect(formatClock(245)).toBe('4:05');
    expect(formatClock(3729)).toBe('1:02:09');
    expect(formatClock(Number.NaN)).toBe('');
    expect(formatClock(Number.POSITIVE_INFINITY)).toBe('');
  });
});
