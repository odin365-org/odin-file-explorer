import type { LanguagePreference } from '#lib/i18n/index.svelte.ts';

export type SortKey = 'name' | 'size' | 'modified' | 'kind';
export type SortDir = 'asc' | 'desc';
export type ThemePreference = 'system' | 'light' | 'dark';
export type Density = 'standard' | 'compact';

interface Persisted {
  language: LanguagePreference;
  theme: ThemePreference;
  density: Density;
  /** Look for a new version when the app starts. */
  autoUpdate: boolean;
  showHidden: boolean;
  /** The preview panel beside the file list. */
  previewPanel: boolean;
  sortKey: SortKey;
  sortDir: SortDir;
}

const STORAGE_KEY = 'odin.settings.v1';

const defaults: Persisted = {
  language: 'system',
  theme: 'system',
  density: 'standard',
  autoUpdate: true,
  showHidden: false,
  previewPanel: false,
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
  density = $state<Density>(this.#initial.density);
  autoUpdate = $state(this.#initial.autoUpdate);
  showHidden = $state(this.#initial.showHidden);
  previewPanel = $state(this.#initial.previewPanel);
  sortKey = $state<SortKey>(this.#initial.sortKey);
  sortDir = $state<SortDir>(this.#initial.sortDir);

  /** Call once from the root component to save changes automatically. */
  persist(): void {
    $effect(() => {
      const data: Persisted = {
        language: this.language,
        theme: this.theme,
        density: this.density,
        autoUpdate: this.autoUpdate,
        showHidden: this.showHidden,
        previewPanel: this.previewPanel,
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
      this.sortDir = key === 'name' || key === 'kind' ? 'asc' : 'desc';
    }
  }
}

export const settings = new Settings();
