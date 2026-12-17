/** What a file is, from its extension. Drives the icon and the Kind column. */
export type FileKind =
  | 'folder'
  | 'pdf'
  | 'doc'
  | 'text'
  | 'sheet'
  | 'slides'
  | 'image'
  | 'video'
  | 'audio'
  | 'archive'
  | 'code'
  | 'installer'
  | 'other';

const byExtension: Record<string, FileKind> = {};
const groups: [FileKind, string][] = [
  ['pdf', 'pdf'],
  ['doc', 'doc docx odt rtf pages'],
  ['text', 'txt md markdown log'],
  ['sheet', 'xls xlsx ods csv tsv numbers'],
  ['slides', 'ppt pptx odp key'],
  ['image', 'png jpg jpeg gif webp svg heic heif bmp tif tiff avif ico'],
  ['video', 'mp4 mov mkv avi webm m4v'],
  ['audio', 'mp3 wav flac aac m4a ogg opus'],
  ['archive', 'zip gz tgz tar bz2 xz 7z rar zst'],
  [
    'code',
    'json yaml yml toml xml html css js mjs cjs ts tsx jsx svelte rs py go java kt swift c h cpp cs php rb sh sql',
  ],
  ['installer', 'dmg pkg exe msi deb rpm appimage apk'],
];
for (const [kind, list] of groups) for (const ext of list.split(' ')) byExtension[ext] = kind;

export function fileKind(name: string, isDir: boolean): FileKind {
  if (isDir) return 'folder';
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) return 'other';
  return byExtension[name.slice(dot + 1).toLowerCase()] ?? 'other';
}
