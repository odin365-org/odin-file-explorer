import Archive from '@lucide/svelte/icons/archive';
import Braces from '@lucide/svelte/icons/braces';
import File from '@lucide/svelte/icons/file';
import FileText from '@lucide/svelte/icons/file-text';
import Folder from '@lucide/svelte/icons/folder';
import Image from '@lucide/svelte/icons/image';
import AudioLines from '@lucide/svelte/icons/audio-lines';
import Package from '@lucide/svelte/icons/package';
import Presentation from '@lucide/svelte/icons/presentation';
import Sheet from '@lucide/svelte/icons/sheet';
import Video from '@lucide/svelte/icons/video';
import type { LucideIcon } from '@lucide/svelte';
import type { FileKind } from '#lib/utils/kinds.ts';

/** One icon per kind of file, shared by the list, dialogs and transfers. */
export const kindIcons: Record<FileKind, LucideIcon> = {
  folder: Folder,
  pdf: FileText,
  doc: FileText,
  text: FileText,
  sheet: Sheet,
  slides: Presentation,
  image: Image,
  video: Video,
  audio: AudioLines,
  archive: Archive,
  code: Braces,
  installer: Package,
  other: File,
};
