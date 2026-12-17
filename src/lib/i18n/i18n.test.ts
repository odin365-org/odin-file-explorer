import { describe, expect, it } from 'vitest';
import { formatBytes, formatDate, resolveLocale, translate } from './index.svelte';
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
    expect(translate('en', 'conflict.title', { name: 'a.txt' })).toBe('“a.txt” already exists');
  });

  it('formats sizes with locale decimals', () => {
    expect(formatBytes('en', 512)).toBe('512 B');
    expect(formatBytes('en', 2_400_000)).toBe('2.4 MB');
    expect(formatBytes('bs', 2_400_000)).toBe('2,4 MB');
  });
});

describe('Bosnian formats', () => {
  it('uses decimal comma and numeric dates', () => {
    expect(formatBytes('bs', 1_842_311)).toBe('1,8 MB');
    expect(formatDate('bs', new Date(2026, 11, 16, 9, 5).getTime())).toBe('16. 12. 2026. 09:05');
  });
});
