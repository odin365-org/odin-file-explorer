import { ask, open } from '@tauri-apps/plugin-dialog';
import { relaunch } from '@tauri-apps/plugin-process';
import { check, type Update } from '@tauri-apps/plugin-updater';
import { getVersion } from '@tauri-apps/api/app';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type { UnlistenFn } from '@tauri-apps/api/event';
import { call } from './ipc';

export const systemLocale = () => call<string | null>('system_locale');

/** Native file picker. Returns absolute paths, or an empty list when cancelled. */
export async function pickFiles(title: string): Promise<string[]> {
  const result = await open({ multiple: true, directory: false, title });
  if (result === null) return [];
  return Array.isArray(result) ? result : [result];
}

/** Native folder picker. Returns the path or null when cancelled. */
export async function pickFolder(title: string, defaultPath?: string): Promise<string | null> {
  const result = await open({ multiple: false, directory: true, title, defaultPath });
  return typeof result === 'string' ? result : null;
}

export const confirmNative = (message: string, title: string) =>
  ask(message, { title, kind: 'warning' });

export type FileDrag =
  | { type: 'enter'; paths: string[] }
  | { type: 'over' }
  | { type: 'drop'; paths: string[] }
  | { type: 'leave' };

/** Files dragged onto the window from the operating system. */
export function onFileDrag(handler: (event: FileDrag) => void): Promise<UnlistenFn> {
  return getCurrentWebview().onDragDropEvent(({ payload }) => {
    if (payload.type === 'enter') handler({ type: 'enter', paths: payload.paths });
    else if (payload.type === 'over') handler({ type: 'over' });
    else if (payload.type === 'drop') handler({ type: 'drop', paths: payload.paths });
    else handler({ type: 'leave' });
  });
}

/** The window starts hidden so it never flashes unstyled; show it after the first render. */
export const showWindow = () => getCurrentWindow().show();

export const setWindowTitle = (title: string) => getCurrentWindow().setTitle(title);

export const appVersion = () => getVersion();

export async function writeClipboard(text: string): Promise<void> {
  await navigator.clipboard.writeText(text);
}

export interface AvailableUpdate {
  version: string;
  notes: string | null;
  install: (onProgress?: (fraction: number) => void) => Promise<void>;
}

/** Ask GitHub Releases for a newer signed version. Returns null when up to date. */
export async function checkForUpdate(): Promise<AvailableUpdate | null> {
  const update: Update | null = await check();
  if (!update) return null;
  return {
    version: update.version,
    notes: update.body ?? null,
    install: async (onProgress) => {
      let total = 0;
      let received = 0;
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') total = event.data.contentLength ?? 0;
        if (event.event === 'Progress') {
          received += event.data.chunkLength;
          if (total > 0) onProgress?.(received / total);
        }
      });
      await relaunch();
    },
  };
}
