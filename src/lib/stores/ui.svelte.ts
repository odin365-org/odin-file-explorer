import { toAppError, type FileEntry, type Location } from '#lib/api/index.ts';
import { i18n, type MessageKey } from '#lib/i18n/index.svelte.ts';
import type { Params } from '#lib/i18n/types.ts';
import { transfers } from './transfers.svelte';

export type Dialog = (
  | { kind: 'newFolder' }
  | { kind: 'confirmDelete'; location: Location; entries: FileEntry[] }
  | { kind: 'connection'; id: string | null }
  | { kind: 'confirmRemoveConnection'; id: string; name: string }
  | { kind: 'settings'; tab?: SettingsTab }
  | { kind: 'update' }
) & {
  /** Shown again when this dialog closes, e.g. Settings after editing a connection. */
  back?: Dialog;
};

export type SettingsTab = 'general' | 'appearance' | 'connections' | 'updates';

export interface ToastAction {
  label: MessageKey;
  run: () => void;
}

/** What a notification is about; the view picks the matching icon. */
export type ToastIcon = 'info' | 'ok' | 'copy' | 'trash' | 'upload' | 'download' | 'error';

export interface NotifyOptions {
  icon?: ToastIcon;
  action?: ToastAction;
}

export interface Toast {
  id: number;
  message: string;
  icon: ToastIcon;
  /** Technical detail (error code and message), copyable from the toast. */
  detail?: string;
  action?: { label: string; run: () => void };
}

const TOAST_MS = 4200;
const ERROR_TOAST_MS = 8000;
/** One notification at a time, like the mockup: a newer one replaces the older. */
const MAX_TOASTS = 1;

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
    this.dialog = this.dialog?.back ?? null;
    if (!this.dialog) this.focusList();
  }

  focusList(): void {
    this.focusListRequest++;
  }

  notify(key: MessageKey, params?: Params, { icon = 'info', action }: NotifyOptions = {}): void {
    this.#push(
      {
        id: ++this.#nextToast,
        message: i18n.t(key, params),
        icon,
        action: action && { label: i18n.t(action.label), run: action.run },
      },
      TOAST_MS,
    );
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
        icon: 'error',
        detail: `${e.code}: ${e.message}`,
      },
      ERROR_TOAST_MS,
    );
  }

  dismiss(id: number): void {
    this.toasts = this.toasts.filter((t) => t.id !== id);
  }

  #push(toast: Toast, ms: number): void {
    this.toasts = [...this.toasts, toast].slice(-MAX_TOASTS);
    setTimeout(() => this.dismiss(toast.id), ms);
  }
}

export const ui = new Ui();
