import { Channel } from '@tauri-apps/api/core';
import type { FileEntry } from './bindings/FileEntry';
import type { Place } from './bindings/Place';
import type { SourceRef } from './bindings/SourceRef';
import { call } from './ipc';

export interface Listing {
  /** Resolves when the listing is complete, rejects with an AppError. */
  done: Promise<void>;
  /** Stop the listing; `done` then rejects with code `cancelled`. */
  cancel: () => void;
}

let nextRequest = 0;

/** Stream a directory listing; `onBatch` receives entries as they arrive (unsorted). */
export function listDir(
  source: SourceRef,
  path: string,
  onBatch: (entries: FileEntry[]) => void,
): Listing {
  const requestId = `list-${++nextRequest}`;
  const channel = new Channel<FileEntry[]>();
  channel.onmessage = onBatch;
  const done = call<void>('list_dir', { requestId, source, path, onBatch: channel });
  return {
    done,
    cancel: () => void call('cancel_listing', { requestId }).catch(() => {}),
  };
}

export const places = () => call<Place[]>('places');

export const stat = (source: SourceRef, path: string) =>
  call<FileEntry | null>('stat', { source, path });

export const createDir = (source: SourceRef, parent: string, name: string) =>
  call<string>('create_dir', { source, parent, name });

/** Local: moves to the system trash. S3: permanent. */
export const deleteEntry = (source: SourceRef, path: string) =>
  call<void>('delete_entry', { source, path });

export const openLocal = (path: string) => call<void>('open_local', { path });

export const revealLocal = (path: string) => call<void>('reveal_local', { path });
