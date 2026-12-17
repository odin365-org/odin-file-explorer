import { bs } from './locales/bs';
import { en } from './locales/en';
import type { Leaves, MessageTree, Params, Plural, Widen } from './types';

export type Locale = 'en' | 'bs';
export type LanguagePreference = Locale | 'system';
export type MessageKey = Leaves<Widen<typeof en>>;

const catalogs: Record<Locale, MessageTree> = { en, bs };

/**
 * BCP-47 tags used for Intl formatting.
 *
 * Some webviews (Chromium-based WebView2, Playwright's Chromium) ship ICU without Bosnian
 * number, date and collation data and silently fall back to English formats. Croatian has
 * the same number format, plural rules and alphabet order, so it stands in where Bosnian
 * data is missing. Dates in Bosnian are composed from numeric parts (see formatDate).
 */
const intlTags: Record<Locale, string> = { en: 'en', bs: 'bs-Latn-BA' };

function hasNumberData(tag: string): boolean {
  return new Intl.NumberFormat(tag).format(1.5) === '1,5';
}

const dataTags = new Map<Locale, string>();
function dataTag(locale: Locale): string {
  let tag = dataTags.get(locale);
  if (!tag) {
    tag =
      locale === 'bs'
        ? (['bs-Latn-BA', 'bs', 'hr-HR'].find(hasNumberData) ?? 'hr-HR')
        : intlTags[locale];
    dataTags.set(locale, tag);
  }
  return tag;
}

function collatorTag(locale: Locale): string {
  if (locale !== 'bs') return intlTags[locale];
  return (
    ['bs-Latn-BA', 'bs', 'hr-HR'].find((t) => Intl.Collator.supportedLocalesOf(t).length > 0) ??
    'hr-HR'
  );
}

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
    f = new Intl.NumberFormat(dataTag(locale), { maximumFractionDigits: 1 });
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
function dateFormat(locale: Locale): Intl.DateTimeFormat {
  let f = dateFormats.get(locale);
  if (!f) {
    f =
      locale === 'bs'
        ? new Intl.DateTimeFormat('en-GB', {
            day: 'numeric',
            month: 'numeric',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
          })
        : new Intl.DateTimeFormat(intlTags[locale], { dateStyle: 'medium', timeStyle: 'short' });
    dateFormats.set(locale, f);
  }
  return f;
}

/** "16. 12. 2026. 14:05" in Bosnian, "Dec 16, 2026, 2:05 PM" in English. Local time. */
export function formatDate(locale: Locale, epochMs: number): string {
  const f = dateFormat(locale);
  if (locale !== 'bs') return f.format(epochMs);
  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  for (const part of f.formatToParts(epochMs)) parts[part.type] = part.value;
  return `${parts.day}. ${parts.month}. ${parts.year}. ${parts.hour}:${parts.minute}`;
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
    c = new Intl.Collator(collatorTag(locale), { numeric: true, sensitivity: 'base' });
    collators.set(locale, c);
  }
  return c;
}

export const i18n = new I18n();
