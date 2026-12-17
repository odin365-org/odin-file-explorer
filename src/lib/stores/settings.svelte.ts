import type { LanguagePreference } from '#lib/i18n/index.svelte.ts';

export type SortKey = 'name' | 'size' | 'modified';
export type SortDir = 'asc' | 'desc';
export type ThemePreference = 'system' | 'light' | 'dark';
export type Density = 'standard' | 'compact';
export const ACCENTS = [
  'system',
  'blue',
  'purple',
  'pink',
  'red',
  'orange',
  'yellow',
  'green',
  'graphite',
] as const;
export type Accent = (typeof ACCENTS)[number];

interface Persisted {
  language: LanguagePreference;
  theme: ThemePreference;
  accent: Accent;
  density: Density;
  showHidden: boolean;
  sortKey: SortKey;
  sortDir: SortDir;
}

const STORAGE_KEY = 'odin.settings.v1';

const defaults: Persisted = {
  language: 'system',
  theme: 'system',
  accent: 'system',
  density: 'standard',
  showHidden: false,
  sortKey: 'name',
  sortDir: 'asc',
};

function load(): Persisted {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    return raw ? { ...defaults, ...(JSON.parse(raw) as Partial<Persisted>) } : { ...defaults };
  } catch {
    return { ...defaults };
  }
}

/** User preferences, persisted in the webview's local storage. */
class Settings {
  #initial = load();
  language = $state<LanguagePreference>(this.#initial.language);
  theme = $state<ThemePreference>(this.#initial.theme);
  accent = $state<Accent>(this.#initial.accent);
  density = $state<Density>(this.#initial.density);
  showHidden = $state(this.#initial.showHidden);
  sortKey = $state<SortKey>(this.#initial.sortKey);
  sortDir = $state<SortDir>(this.#initial.sortDir);

  /** Call once from the root component to save changes automatically. */
  persist(): void {
    $effect(() => {
      const data: Persisted = {
        language: this.language,
        theme: this.theme,
        accent: this.accent,
        density: this.density,
        showHidden: this.showHidden,
        sortKey: this.sortKey,
        sortDir: this.sortDir,
      };
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(data));
    });
  }

  sortBy(key: SortKey): void {
    if (this.sortKey === key) {
      this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortKey = key;
      this.sortDir = key === 'name' ? 'asc' : 'desc';
    }
  }
}

export const settings = new Settings();
