import { preview as api, type FileEntry } from '#lib/api/index.ts';
import { fileKind } from '#lib/utils/kinds.ts';
import { explorer } from './explorer.svelte';
import { openPdf, type PdfDocument } from './pdf';
import { settings } from './settings.svelte';

export type { FileEntry, PdfDocument };
export type { PdfPageSize } from './pdf';

/** How a file is shown: inline in the web view, or only as an icon with its details. */
export type PreviewKind = 'image' | 'video' | 'audio' | 'pdf' | 'text' | 'none';

/** Largest image loaded for a preview (the backend sends nothing bigger whole). */
export const IMAGE_LIMIT = 64 * 1024 * 1024;

/** How much of a text file is shown: Quick Look, and the smaller panel. */
export const TEXT_LIMIT = { full: 1024 * 1024, panel: 64 * 1024 } as const;

/** Bytes checked for a NUL character to tell binary files from text. */
const BINARY_SNIFF = 8000;

export function previewKind(entry: FileEntry): PreviewKind {
  if (entry.kind === 'dir') return 'none';
  switch (fileKind(entry.name, false)) {
    case 'image':
      return 'image';
    case 'video':
      return 'video';
    case 'audio':
      return 'audio';
    case 'pdf':
      return 'pdf';
    case 'text':
    case 'code':
      return 'text';
    case 'sheet':
      return /\.(csv|tsv)$/i.test(entry.name) ? 'text' : 'none';
    case 'other':
      // README, LICENSE, Makefile, .env: no extension, usually text.
      return entry.name.lastIndexOf('.') <= 0 ? 'text' : 'none';
    default:
      return 'none';
  }
}

/** Details only the loaded preview knows, shown beside the name. */
export interface PreviewInfo {
  /** Image or video size in pixels, e.g. "4032 × 3024". */
  dimensions?: string;
  pages?: number;
  /** Media length in seconds. */
  duration?: number;
}

export interface TextPreview {
  text: string;
  /** Only the first `limit` bytes are shown. */
  truncated: boolean;
  /** The file is not text after all. */
  binary: boolean;
}

/** Decode text as UTF-8, or as Windows-1250 (older Bosnian files) when it is not valid UTF-8. */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: true });
  } catch {
    return new TextDecoder('windows-1250').decode(bytes);
  }
}

/**
 * What the preview shows: Quick Look over the list, and the panel beside it.
 * Both follow the cursor row, so arrow keys move through files with the preview open.
 */
class Preview {
  /** Quick Look is open. */
  quickLook = $state(false);

  /** The cursor row if it is selected, else the only selected entry. */
  entry = $derived.by((): FileEntry | null => {
    const selected = explorer.selected;
    return (
      selected.find((e) => e.path === explorer.focused) ??
      (selected.length === 1 ? selected[0]! : null)
    );
  });

  get panel(): boolean {
    return settings.previewPanel;
  }

  toggleQuickLook(): void {
    this.quickLook = !this.quickLook && this.entry !== null;
  }

  closeQuickLook(): void {
    this.quickLook = false;
  }

  togglePanel(): void {
    settings.previewPanel = !settings.previewPanel;
  }

  /** URL of an entry in the current folder, for `<img>`, `<video>` and `<audio>`. */
  url(entry: FileEntry): string | null {
    const location = explorer.location;
    return location ? api.previewUrl(location.source, entry.path) : null;
  }

  async text(entry: FileEntry, limit: number, signal?: AbortSignal): Promise<TextPreview> {
    const url = this.url(entry);
    const size = entry.size ?? 0;
    if (!url || size === 0) return { text: '', truncated: false, binary: false };
    const bytes = await api.readRange(url, 0, Math.min(size, limit), signal);
    if (bytes.subarray(0, BINARY_SNIFF).includes(0)) {
      return { text: '', truncated: false, binary: true };
    }
    return { text: decodeText(bytes), truncated: size > limit, binary: false };
  }

  async pdf(entry: FileEntry): Promise<PdfDocument> {
    const url = this.url(entry);
    if (!url) throw new Error('no folder is open');
    return openPdf(url, entry.size ?? 0);
  }
}

export const preview = new Preview();
