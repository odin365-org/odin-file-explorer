import { convertFileSrc } from '@tauri-apps/api/core';
import type { ErrorCode } from './bindings/ErrorCode';
import type { SourceRef } from './bindings/SourceRef';
import { AppError } from './ipc';

/**
 * URL that loads a file into `<img>`, `<video>`, `<audio>` or `fetch()` through the
 * backend's `preview:` scheme. It answers byte ranges, so media starts at once and a
 * large file is never read whole; S3 credentials stay in the backend.
 */
export function previewUrl(source: SourceRef, path: string): string {
  const target = source.type === 'local' ? `local/${path}` : `s3/${source.connectionId}/${path}`;
  return convertFileSrc(target, 'preview');
}

async function failure(res: Response): Promise<AppError> {
  const code = (res.headers.get('x-odin-error') ?? 'other') as ErrorCode;
  const message = (await res.text().catch(() => '')) || `HTTP ${res.status}`;
  return new AppError({ code, message });
}

/**
 * Bytes `[start, end)` of a preview URL. The backend answers a large range in
 * pieces, so this keeps asking until the range is complete or the file ends.
 */
export async function readRange(
  url: string,
  start: number,
  end: number,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const out = new Uint8Array(Math.max(0, end - start));
  let filled = 0;
  while (start + filled < end) {
    const from = start + filled;
    const res = await fetch(url, { headers: { Range: `bytes=${from}-${end - 1}` }, signal });
    if (res.status === 416) break;
    if (!res.ok) throw await failure(res);
    let chunk = new Uint8Array(await res.arrayBuffer());
    // A server without range support sends the whole file.
    if (res.status === 200) chunk = chunk.subarray(from, end);
    if (chunk.length === 0) break;
    out.set(chunk.subarray(0, end - from), filled);
    filled += Math.min(chunk.length, end - from);
  }
  return out.subarray(0, filled);
}
