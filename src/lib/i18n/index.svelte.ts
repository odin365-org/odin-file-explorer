import { bs } from './locales/bs';
import { en } from './locales/en';
import type { Leaves, MessageTree, Params, Plural, Widen } from './types';

export type Locale = 'en' | 'bs';
export type LanguagePreference = Locale | 'system';
export type MessageKey = Leaves<Widen<typeof en>>;

const catalogs: Record<Locale, MessageTree> = { en, bs };

/** BCP-47 tags used for Intl formatting. */
const intlTags: Record<Locale, string> = { en: 'en', bs: 'bs-Latn-BA' };

/**
 * Languages close enough to Bosnian that speakers prefer it over English:
 * Bosnian, Croatian, Serbian (Latin and Cyrillic), Montenegrin, Serbo-Croatian.
 */
const BOSNIAN_FAMILY = new Set(['bs', 'hr', 'sr', 'cnr', 'sh']);

export function resolveLocale(systemLocale: string | null | undefined): Locale {
  const lang = (systemLocale ?? '').toLowerCase().split(/[-_]/)[0] ?? '';
  return BOSNIAN_FAMILY.has(lang) ? 'bs' : 'en';
}

function isPlural(v: unknown): v is Plural {
  return typeof v === 'object' && v !== null && '__plural' in v;
}

function lookup(tree: MessageTree, key: string): string | Plural | undefined {
  let node: unknown = tree;
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' || isPlural(node) ? node : undefined;
}

function interpolate(template: string, params: Params | undefined, locale: Locale): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    if (value === undefined) return match;
    return typeof value === 'number' ? numberFormat(locale).format(value) : value;
  });
}

const numberFormats = new Map<Locale, Intl.NumberFormat>();
function numberFormat(locale: Locale): Intl.NumberFormat {
  let f = numberFormats.get(locale);
  if (!f) {
    f = new Intl.NumberFormat(intlTags[locale], { maximumFractionDigits: 1 });
    numberFormats.set(locale, f);
  }
  return f;
}

const pluralRulesCache = new Map<Locale, Intl.PluralRules>();
function pluralRules(locale: Locale): Intl.PluralRules {
  let r = pluralRulesCache.get(locale);
  if (!r) {
    r = new Intl.PluralRules(intlTags[locale]);
    pluralRulesCache.set(locale, r);
  }
  return r;
}

/** Pure translation function, usable in tests and outside components. */
export function translate(locale: Locale, key: MessageKey, params?: Params): string {
  const message = lookup(catalogs[locale], key) ?? lookup(catalogs.en, key);
  if (message === undefined) return key;
  if (typeof message === 'string') return interpolate(message, params, locale);
  const count = Number(params?.count ?? 0);
  const category = pluralRules(locale).select(count);
  const form =
    (category === 'one' && message.one) || (category === 'few' && message.few) || message.other;
  return interpolate(form, params, locale);
}

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

/** Human-readable size with decimal units (1 KB = 1000 B), like Finder and most file managers. */
export function formatBytes(locale: Locale, bytes: number): string {
  if (bytes < 1000) return `${numberFormat(locale).format(bytes)} B`;
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000;
    unit++;
  }
  return `${numberFormat(locale).format(value)} ${UNITS[unit]}`;
}

const dateFormats = new Map<Locale, Intl.DateTimeFormat>();
export function formatDate(locale: Locale, epochMs: number): string {
  let f = dateFormats.get(locale);
  if (!f) {
    f = new Intl.DateTimeFormat(intlTags[locale], { dateStyle: 'medium', timeStyle: 'short' });
    dateFormats.set(locale, f);
  }
  return f.format(epochMs);
}

/** Reactive i18n state. Reading `i18n.t(...)` in a component re-renders on language change. */
class I18n {
  locale = $state<Locale>('en');

  t = (key: MessageKey, params?: Params): string => translate(this.locale, key, params);
  bytes = (n: number): string => formatBytes(this.locale, n);
  date = (epochMs: number): string => formatDate(this.locale, epochMs);

  /** Natural, locale-aware comparison for sorting names ("file2" before "file10"). */
  get collator(): Intl.Collator {
    return getCollator(this.locale);
  }

  apply(preference: LanguagePreference, systemLocale: string | null): void {
    this.locale = preference === 'system' ? resolveLocale(systemLocale) : preference;
    document.documentElement.lang = this.locale;
  }
}

const collators = new Map<Locale, Intl.Collator>();
function getCollator(locale: Locale): Intl.Collator {
  let c = collators.get(locale);
  if (!c) {
    c = new Intl.Collator(intlTags[locale], { numeric: true, sensitivity: 'base' });
    collators.set(locale, c);
  }
  return c;
}

export const i18n = new I18n();
