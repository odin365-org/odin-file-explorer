import { describe, expect, it } from 'vitest';
import { formatBytes, formatDate, formatDuration, resolveLocale, translate } from './index.svelte';
import { bs } from './locales/bs';
import { en } from './locales/en';

function keys(tree: object, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null && !('__plural' in v)
      ? keys(v, `${prefix}${k}.`)
      : [`${prefix}${k}`],
  );
}

describe('i18n', () => {
  it('has the same keys in every language', () => {
    expect(keys(bs).sort()).toEqual(keys(en).sort());
  });

  it('maps the Bosnian language family to Bosnian', () => {
    for (const l of ['bs-BA', 'hr-HR', 'sr-Latn-RS', 'sr_Cyrl', 'cnr-ME'])
      expect(resolveLocale(l)).toBe('bs');
    for (const l of ['en-US', 'de-DE', '', null]) expect(resolveLocale(l)).toBe('en');
  });

  it('uses Bosnian plural forms', () => {
    expect(translate('bs', 'status.items', { count: 1 })).toBe('1 stavka');
    expect(translate('bs', 'status.items', { count: 3 })).toBe('3 stavke');
    expect(translate('bs', 'status.items', { count: 5 })).toBe('5 stavki');
    expect(translate('bs', 'status.items', { count: 21 })).toBe('21 stavka');
    expect(translate('en', 'status.items', { count: 1 })).toBe('1 item');
    expect(translate('en', 'status.items', { count: 2 })).toBe('2 items');
  });

  it('interpolates parameters', () => {
    expect(translate('en', 'conflict.body', { name: 'a.txt', folder: 'Docs' })).toBe(
      '“a.txt” already exists in “Docs”.',
    );
  });

  it('formats sizes with locale decimals', () => {
    expect(formatBytes('en', 512)).toBe('512 B');
    expect(formatBytes('en', 2_400_000)).toBe('2.4 MB');
    expect(formatBytes('bs', 2_400_000)).toBe('2,4 MB');
    expect(formatBytes('bs', 319_400_000)).toBe('319 MB');
  });
});

describe('dates', () => {
  const now = new Date(2026, 11, 17, 16, 0).getTime();
  const at = (day: number, h: number, m: number) => new Date(2026, 11, day, h, m).getTime();

  it('says today and yesterday', () => {
    expect(formatDate('bs', at(17, 7, 55), now)).toBe('Danas, 07:55');
    expect(formatDate('bs', at(16, 15, 48), now)).toBe('Jučer, 15:48');
    expect(formatDate('en', at(16, 15, 48), now)).toBe('Yesterday, 15:48');
  });

  it('writes older dates in full', () => {
    expect(formatBytes('bs', 1_842_311)).toBe('1,8 MB');
    expect(formatDate('bs', at(3, 9, 5), now)).toBe('03.12.2026. 09:05');
    expect(formatDate('en', at(3, 9, 5), now)).toBe('3 Dec 2026, 09:05');
  });
});

describe('durations', () => {
  it('rounds remaining time the way people say it', () => {
    expect(formatDuration('bs', 0.2)).toBe('1 s');
    expect(formatDuration('bs', 11.4)).toBe('11 s');
    expect(formatDuration('en', 250)).toBe('4 min');
    expect(formatDuration('bs', 5400)).toBe('1,5 h');
    expect(formatDuration('en', Infinity)).toBe('—');
  });
});
