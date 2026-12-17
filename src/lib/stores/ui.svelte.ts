import { toAppError, type FileEntry, type Location } from '#lib/api/index.ts';
import { i18n, type MessageKey } from '#lib/i18n/index.svelte.ts';
import type { Params } from '#lib/i18n/types.ts';
import { transfers } from './transfers.svelte';

export type Dialog =
  | { kind: 'newFolder' }
  | { kind: 'confirmDelete'; location: Location; entries: FileEntry[] }
  | { kind: 'connection'; id: string | null }
  | { kind: 'confirmRemoveConnection'; id: string; name: string }
  | { kind: 'settings' }
  | { kind: 'update' };

export interface Toast {
  id: number;
  message: string;
  /** Technical detail (error code and message), shown small and copyable. */
  detail?: string;
  tone: 'info' | 'error';
}

const TOAST_MS = 4000;
const ERROR_TOAST_MS = 8000;
const MAX_TOASTS = 3;

/**
 * Transient UI state: the one open layer (dialog, palette, transfers popover),
 * location editing and notifications.
 */
class Ui {
  dialog = $state.raw<Dialog | null>(null);
  paletteOpen = $state(false);
  transfersOpen = $state(false);
  /** A menu (context or ⋯) is open; window shortcuts pause meanwhile. */
  menuOpen = $state(false);
  /** The breadcrumbs are replaced by an editable path field. */
  editingLocation = $state(false);
  toasts = $state.raw<Toast[]>([]);
  /** Incremented to ask the search field to take focus. */
  focusSearchRequest = $state(0);
  /** Incremented to ask the file list to take focus. */
  focusListRequest = $state(0);
  #nextToast = 0;

  /** Any layer that owns the keyboard is open. */
  get layerOpen(): boolean {
    return (
      this.dialog !== null || this.paletteOpen || this.menuOpen || transfers.conflicts.length > 0
    );
  }

  open(dialog: Dialog): void {
    this.paletteOpen = false;
    this.transfersOpen = false;
    this.dialog = dialog;
  }

  close(): void {
    this.dialog = null;
    this.focusList();
  }

  focusList(): void {
    this.focusListRequest++;
  }

  notify(key: MessageKey, params?: Params): void {
    this.#push({ id: ++this.#nextToast, message: i18n.t(key, params), tone: 'info' }, TOAST_MS);
  }

  /** The translated, human message for an error (for inline display in forms). */
  errorMessage(err: unknown): string {
    return i18n.t(`errors.${toAppError(err).code}`);
  }

  /** Show an error as a translated message; the code and raw message are secondary. */
  error(err: unknown): void {
    const e = toAppError(err);
    if (e.code === 'cancelled') return;
    this.#push(
      {
        id: ++this.#nextToast,
        message: i18n.t(`errors.${e.code}`),
        detail: `${e.code}: ${e.message}`,
        tone: 'error',
      },
      ERROR_TOAST_MS,
    );
  }

  dismiss(id: number): void {
    this.toasts = this.toasts.filter((t) => t.id !== id);
  }

  #push(toast: Toast, ms: number): void {
    this.toasts = [...this.toasts.slice(-(MAX_TOASTS - 1)), toast];
    setTimeout(() => this.dismiss(toast.id), ms);
  }
}

export const ui = new Ui();
