import type { Location, SourceRef } from '#lib/api/index.ts';

export interface Crumb {
  label: string;
  path: string;
}

const WINDOWS_ROOT = /^[A-Za-z]:[\\/]?$/;
const WINDOWS_PATH = /^[A-Za-z]:[\\/]/;

export const isWindowsPath = (p: string) => WINDOWS_PATH.test(p) || WINDOWS_ROOT.test(p);

export function sameSource(a: SourceRef, b: SourceRef): boolean {
  if (a.type === 'local' || b.type === 'local') return a.type === b.type;
  return a.connectionId === b.connectionId;
}

export function sameLocation(a: Location | null, b: Location | null): boolean {
  return !!a && !!b && sameSource(a.source, b.source) && a.path === b.path;
}

export function locationKey(loc: Location): string {
  return `${loc.source.type === 'local' ? 'local' : `s3:${loc.source.connectionId}`}|${loc.path}`;
}

/** Breadcrumbs for a location. `rootLabel` names the S3 connection. */
export function crumbs(loc: Location, rootLabel: string): Crumb[] {
  if (loc.source.type === 's3') {
    const parts = loc.path.split('/').filter(Boolean);
    const out: Crumb[] = [{ label: rootLabel, path: '' }];
    let acc = '';
    for (const part of parts) {
      acc += `${part}/`;
      out.push({ label: part, path: acc });
    }
    return out;
  }
  if (isWindowsPath(loc.path)) {
    const [drive, ...rest] = loc.path.split(/[\\/]/).filter(Boolean);
    const out: Crumb[] = [{ label: drive ?? loc.path, path: `${drive}\\` }];
    let acc = `${drive}\\`;
    for (const part of rest) {
      acc = acc.endsWith('\\') ? `${acc}${part}` : `${acc}\\${part}`;
      out.push({ label: part, path: acc });
    }
    return out;
  }
  const parts = loc.path.split('/').filter(Boolean);
  const out: Crumb[] = [{ label: '/', path: '/' }];
  let acc = '';
  for (const part of parts) {
    acc += `/${part}`;
    out.push({ label: part, path: acc });
  }
  return out;
}

/** Parent directory, or null at the root. */
export function parentOf(loc: Location): Location | null {
  const c = crumbs(loc, '');
  if (c.length < 2) return null;
  return { source: loc.source, path: c[c.length - 2]!.path };
}

/** Last path component for display. */
export function baseName(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] ?? path;
}

const DOUBLE_EXTENSIONS = ['.tar.gz', '.tar.bz2', '.tar.xz', '.tar.zst', '.tar.lz4'];

/** Name for the n-th "keep both" copy, as the backend makes it: `report.pdf` -> `report (1).pdf`. */
export function numberedName(name: string, n: number): string {
  const lower = name.toLowerCase();
  const double = DOUBLE_EXTENSIONS.find((ext) => lower.endsWith(ext) && lower.length > ext.length);
  const dot = name.lastIndexOf('.');
  const split = double ? name.length - double.length : dot > 0 ? dot : -1;
  return split < 0 ? `${name} (${n})` : `${name.slice(0, split)} (${n})${name.slice(split)}`;
}
