/**
 * Multi-step user actions behind the commands. They orchestrate stores and the
 * system API; components never call these directly, only through the registry.
 */
import {
  fs,
  system,
  toAppError,
  type FileEntry,
  type Location,
  type S3ConnectionConfig,
} from '#lib/api/index.ts';
import { i18n } from '#lib/i18n/index.svelte.ts';
import { connections } from '#lib/stores/connections.svelte.ts';
import { explorer } from '#lib/stores/explorer.svelte.ts';
import { places } from '#lib/stores/places.svelte.ts';
import { transfers } from '#lib/stores/transfers.svelte.ts';
import { ui } from '#lib/stores/ui.svelte.ts';
import { updates } from '#lib/stores/updates.svelte.ts';
import { sameLocation } from '#lib/utils/paths.ts';

const onError = (e: unknown) => ui.error(e);

/** The connection a command acts on: the menu's connection, or the one being browsed. */
export function connectionFor(connectionId?: string): S3ConnectionConfig | undefined {
  const id =
    connectionId ??
    (explorer.location?.source.type === 's3' ? explorer.location.source.connectionId : undefined);
  return id ? connections.byId(id) : undefined;
}

export const isS3 = () => explorer.location?.source.type === 's3';

export async function openEntry(entry: FileEntry): Promise<void> {
  const location = explorer.location;
  if (!location) return;
  if (entry.kind === 'dir') {
    explorer.navigate({ source: location.source, path: entry.path });
  } else if (location.source.type === 'local') {
    await fs.openLocal(entry.path);
  } else {
    const started = await download([entry]);
    for (const info of started) transfers.openWhenDone(info.id);
  }
}

async function downloadsDir(): Promise<Location | null> {
  const dir = places.downloads?.path ?? (await system.pickFolder(i18n.t('commands.file.download')));
  return dir ? { source: { type: 'local' }, path: dir } : null;
}

/** Download S3 files into the Downloads folder. */
export async function download(entries: FileEntry[]) {
  const location = explorer.location;
  const files = entries.filter((e) => e.kind === 'file');
  if (!location || files.length === 0) return [];
  const target = await downloadsDir();
  if (!target) return [];
  const sources = files.map((e) => ({ source: location.source, path: e.path }));
  const started = await transfers.start(sources, target, onError);
  if (started.length > 0) {
    ui.notify(
      'transfers.downloadStarted',
      { count: started.length },
      { icon: 'download', action: showTransfers },
    );
  }
  return started;
}

/** Copy local files (picked or dropped) into the current folder: upload on S3, copy locally. */
export async function bringIn(localPaths: string[]): Promise<void> {
  const location = explorer.location;
  if (!location || localPaths.length === 0) return;
  const sources = localPaths.map((path) => ({ source: { type: 'local' as const }, path }));
  const started = await transfers.start(sources, location, onError);
  if (started.length > 0) {
    ui.notify(
      'transfers.started',
      { count: started.length },
      { icon: 'upload', action: showTransfers },
    );
  }
}

const showTransfers = {
  label: 'toast.show',
  run: () => (ui.transfersOpen = true),
} as const;

export async function upload(): Promise<void> {
  const paths = await system.pickFiles(i18n.t('commands.file.upload'));
  await bringIn(paths);
}

export async function deleteSelected(): Promise<void> {
  const location = explorer.location;
  const entries = explorer.selected;
  if (!location || entries.length === 0) return;
  if (location.source.type === 's3') {
    ui.open({ kind: 'confirmDelete', location, entries });
    return;
  }
  const { done, errors } = await explorer.delete(entries);
  if (done > 0) ui.notify('toast.trashed', { count: done }, { icon: 'trash' });
  errors.forEach(onError);
}

/** S3 deletion, after the user confirmed it. */
export async function deleteConfirmed(location: Location, entries: FileEntry[]): Promise<void> {
  if (!sameLocation(location, explorer.location)) return;
  const { done, errors } = await explorer.delete(entries);
  if (done > 0) ui.notify('toast.deleted', { count: done }, { icon: 'trash' });
  errors.forEach(onError);
}

/** A free name for a new folder: "New folder", "New folder (1)", ... */
export function freeName(base: string): string {
  const taken = new Set(explorer.entries.map((e) => e.name.toLocaleLowerCase()));
  if (!taken.has(base.toLocaleLowerCase())) return base;
  for (let n = 1; ; n++) {
    const name = `${base} (${n})`;
    if (!taken.has(name.toLocaleLowerCase())) return name;
  }
}

export async function createFolder(name: string): Promise<void> {
  await explorer.createFolder(name);
}

/** Local paths as they are; S3 objects as s3://bucket/key. */
export function displayPath(location: Location, path: string): string {
  if (location.source.type === 'local') return path;
  const connection = connections.byId(location.source.connectionId);
  if (!connection) return path;
  const root = (connection.root ?? '').replace(/^\/+|\/+$/g, '');
  return `s3://${connection.bucket}/${root ? `${root}/` : ''}${path}`;
}

/**
 * Copy an error's technical details, for a bug report or an admin. Called from error
 * states and toasts directly, so a refused clipboard becomes a toast here.
 */
export async function copyErrorDetails(details: string): Promise<void> {
  try {
    await system.writeClipboard(details);
  } catch (err) {
    ui.error(err);
    return;
  }
  ui.notify('toast.detailsCopied', undefined, { icon: 'copy' });
}

export async function copyPath(): Promise<void> {
  const location = explorer.location;
  if (!location) return;
  const text = explorer.selected.map((e) => displayPath(location, e.path)).join('\n');
  if (!text) return;
  await system.writeClipboard(text);
  const lines = text.split('\n');
  ui.notify('toast.copied', { path: lines.length > 1 ? `${lines[0]} …` : text }, { icon: 'copy' });
}

/** Navigate to a path typed in the location field, within the current source. */
export function goTo(text: string): void {
  const location = explorer.location;
  const value = text.trim();
  if (!location || !value) return;
  if (location.source.type === 'local') {
    const home = places.home?.path;
    const path = home && /^~(?=$|[\\/])/.test(value) ? home + value.slice(1) : value;
    explorer.navigate({ source: location.source, path });
    return;
  }
  const connection = connections.byId(location.source.connectionId);
  let key = value;
  // Accept a full s3://bucket/root/key address of the same connection.
  const prefix = connection ? displayPath(location, '') : '';
  if (prefix && key.startsWith(prefix)) key = key.slice(prefix.length);
  key = key.replace(/^\/+/, '');
  if (key && !key.endsWith('/')) key += '/';
  explorer.navigate({ source: location.source, path: key });
}

export async function testConnection(connection: S3ConnectionConfig): Promise<void> {
  const started = performance.now();
  try {
    await connections.test({ ...connection, secretAccessKey: null }, connection.id);
  } catch (err) {
    if (toAppError(err).code === 'network') connections.setReachable(connection.id, false);
    throw err;
  }
  connections.setReachable(connection.id, true);
  const ms = Math.round(performance.now() - started);
  ui.notify('toast.connectionOk', { name: connection.name, ms }, { icon: 'ok' });
}

export async function removeConnection(id: string): Promise<void> {
  const name = connections.name(id);
  await connections.remove(id);
  explorer.forgetSource(id);
  const location = explorer.location;
  if (location?.source.type === 's3' && location.source.connectionId === id) goHome();
  ui.notify('toast.connectionRemoved', { name }, { icon: 'trash' });
}

export function goHome(): void {
  const home = places.home;
  if (home) explorer.navigate({ source: { type: 'local' }, path: home.path });
}

export async function checkForUpdates(): Promise<void> {
  const update = await updates.check();
  if (update) ui.open({ kind: 'update' });
  else ui.notify('settings.upToDate', undefined, { icon: 'ok' });
}
