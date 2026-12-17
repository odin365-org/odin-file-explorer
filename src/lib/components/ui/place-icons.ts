import Download from '@lucide/svelte/icons/download';
import FileText from '@lucide/svelte/icons/file-text';
import HardDrive from '@lucide/svelte/icons/hard-drive';
import House from '@lucide/svelte/icons/house';
import Image from '@lucide/svelte/icons/image';
import Monitor from '@lucide/svelte/icons/monitor';
import type { LucideIcon } from '@lucide/svelte';
import type { PlaceKind } from '#lib/stores/places.svelte.ts';

/** One icon per kind of place, the same in the sidebar and the palette. */
export const placeIcons: Record<PlaceKind, LucideIcon> = {
  home: House,
  desktop: Monitor,
  documents: FileText,
  downloads: Download,
  pictures: Image,
  drive: HardDrive,
};
