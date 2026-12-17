import type { LucideIcon } from '@lucide/svelte';
import type { MessageKey } from '#lib/i18n/index.svelte.ts';
import type { Keys } from './shortcuts';

export type CommandId =
  | 'nav.back'
  | 'nav.forward'
  | 'nav.up'
  | 'nav.goto'
  | 'nav.search'
  | 'nav.refresh'
  | 'file.open'
  | 'file.newFolder'
  | 'file.upload'
  | 'file.download'
  | 'file.copyPath'
  | 'file.delete'
  | 'edit.selectAll'
  | 'view.quickLook'
  | 'view.preview'
  | 'view.hidden'
  | 'view.transfers'
  | 'conn.add'
  | 'conn.edit'
  | 'conn.test'
  | 'conn.remove'
  | 'app.palette'
  | 'app.settings'
  | 'app.updates';

export type CommandGroup = 'nav' | 'file' | 'edit' | 'view' | 'conn' | 'app';

export type Surface =
  'toolbar' | 'context:items' | 'context:bg' | 'context:conn' | 'palette' | 'more';

/** Where a command was invoked from. A connection menu passes its connection. */
export interface Ctx {
  connectionId?: string;
}

export interface Command {
  id: CommandId;
  group: CommandGroup;
  label: (ctx: Ctx) => MessageKey;
  icon: LucideIcon;
  keys?: Keys;
  /** More keys for the same command, not shown in menus (e.g. Backspace for "up"). */
  altKeys?: Keys;
  surfaces: Surface[];
  /** One rule for every surface: toolbar buttons disable, menus and palette hide. */
  enabled: (ctx: Ctx) => boolean;
  danger?: (ctx: Ctx) => boolean;
  checked?: (ctx: Ctx) => boolean;
  /** The shortcut also works while typing in a text field. */
  allowInInput?: boolean;
  run: (ctx: Ctx) => Promise<void> | void;
}

/** A menu is a list of command ids; '-' is a separator. */
export type MenuItem = CommandId | '-';
