import type { Location, Place, S3Provider } from '#lib/api/index.ts';
import { i18n } from '#lib/i18n/index.svelte.ts';
import { crumbs } from '#lib/utils/paths.ts';
import { platform } from '#lib/utils/platform.ts';
import { connections } from './connections.svelte';
import { places } from './places.svelte';

export type CrumbIcon = 'home' | 'drive' | 'cloud' | null;

export interface NamedCrumb {
  label: string;
  path: string;
  icon: CrumbIcon;
}

type UserPlace = 'desktop' | 'documents' | 'downloads' | 'pictures';

/** A sidebar place in the UI language; drives keep the system's name. */
export function placeLabel(place: Place): string {
  return place.kind === 'drive' ? place.label : i18n.t(`places.${place.kind}`);
}

const providerNames: Record<S3Provider, string> = {
  aws: 'AWS',
  r2: 'R2',
  wasabi: 'Wasabi',
  minio: 'MinIO',
  other: 'S3',
};

/** Short provider name, shown next to a connection. */
export function providerLabel(provider: S3Provider): string {
  return providerNames[provider];
}

/**
 * The path as people read it: "Početna › Dokumenti" instead of "/ › Users › adnan › Documents".
 * Starts at the home folder, a drive or the S3 connection, and uses the sidebar's names.
 */
export function namedCrumbs(location: Location): NamedCrumb[] {
  if (location.source.type === 's3') {
    const name = connections.name(location.source.connectionId);
    return crumbs(location, name).map((c, i) => ({ ...c, icon: i === 0 ? 'cloud' : null }));
  }
  const raw = crumbs(location, '');
  const home = places.home;
  let start = home && home.kind === 'home' ? raw.findIndex((c) => c.path === home.path) : -1;
  let icon: CrumbIcon = 'home';
  let rootLabel = i18n.t('places.home');
  if (start < 0) {
    icon = 'drive';
    for (const [i, c] of raw.entries()) {
      const drive = places.list.find((p) => p.kind === 'drive' && p.path === c.path);
      if (drive) {
        start = i;
        rootLabel = drive.label;
      }
    }
  }
  if (start < 0) return raw.map((c) => ({ ...c, icon: null }));
  return raw.slice(start).map((c, i) => {
    if (i === 0) return { label: rootLabel, path: c.path, icon };
    const place = places.list.find((p) => p.path === c.path && p.kind !== 'drive');
    const label = place ? i18n.t(`places.${place.kind as UserPlace}`) : c.label;
    return { label, path: c.path, icon: null };
  });
}

/** The folder's name as shown in the path bar and the window title. */
export function folderName(location: Location): string {
  return namedCrumbs(location).at(-1)?.label ?? location.path;
}

/** Where this OS keeps secrets: "the Keychain", "Credential Manager", "the Secret Service". */
export function vaultName(): string {
  return i18n.t(`vault.${platform}`);
}
