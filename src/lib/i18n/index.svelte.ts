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

const numberFormats = new Map<string, Intl.NumberFormat>();
function numberFormat(locale: Locale, fractionDigits = 1): Intl.NumberFormat {
  const key = `${locale}:${fractionDigits}`;
  let f = numberFormats.get(key);
  if (!f) {
    f = new Intl.NumberFormat(dataTag(locale), { maximumFractionDigits: fractionDigits });
    numberFormats.set(key, f);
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
  return `${numberFormat(locale, value < 10 ? 1 : 0).format(value)} ${UNITS[unit]}`;
}

/** Remaining time, rounded the way people say it: "11 s", "4 min", "1,5 h". */
export function formatDuration(locale: Locale, seconds: number): string {
  if (!Number.isFinite(seconds)) return '—';
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  return `${numberFormat(locale, 1).format(seconds / 3600)} h`;
}

const pad = (n: number): string => String(n).padStart(2, '0');
const startOfDay = (d: Date): number =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const monthNames = new Intl.DateTimeFormat('en', { month: 'short' });

/**
 * "Danas, 07:55", "Jučer, 15:48" or "12.12.2026. 11:20" in Bosnian;
 * "Today, 07:55" or "12 Dec 2026, 11:20" in English. Local time, 24-hour clock.
 */
export function formatDate(locale: Locale, epochMs: number, now: number = Date.now()): string {
  const d = new Date(epochMs);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const days = Math.round((startOfDay(new Date(now)) - startOfDay(d)) / 86_400_000);
  if (days === 0) return `${translate(locale, 'time.today')}, ${time}`;
  if (days === 1) return `${translate(locale, 'time.yesterday')}, ${time}`;
  if (locale === 'bs') {
    return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}. ${time}`;
  }
  return `${d.getDate()} ${monthNames.format(d)} ${d.getFullYear()}, ${time}`;
}

/** Reactive i18n state. Reading `i18n.t(...)` in a component re-renders on language change. */
class I18n {
  locale = $state<Locale>('en');
  /** The language the system asks for, whatever the user picked. */
  system = $state<Locale>('en');

  t = (key: MessageKey, params?: Params): string => translate(this.locale, key, params);
  bytes = (n: number): string => formatBytes(this.locale, n);
  date = (epochMs: number): string => formatDate(this.locale, epochMs);
  duration = (seconds: number): string => formatDuration(this.locale, seconds);

  /** Natural, locale-aware comparison for sorting names ("file2" before "file10"). */
  get collator(): Intl.Collator {
    return getCollator(this.locale);
  }

  apply(preference: LanguagePreference, systemLocale: string | null): void {
    this.system = resolveLocale(systemLocale);
    this.locale = preference === 'system' ? this.system : preference;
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
