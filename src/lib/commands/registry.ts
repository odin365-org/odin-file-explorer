import ArrowDownUp from '@lucide/svelte/icons/arrow-down-up';
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import ArrowUp from '@lucide/svelte/icons/arrow-up';
import CommandIcon from '@lucide/svelte/icons/command';
import Copy from '@lucide/svelte/icons/copy';
import CornerDownRight from '@lucide/svelte/icons/corner-down-right';
import Download from '@lucide/svelte/icons/download';
import ExternalLink from '@lucide/svelte/icons/external-link';
import Eye from '@lucide/svelte/icons/eye';
import FolderPlus from '@lucide/svelte/icons/folder-plus';
import PanelRight from '@lucide/svelte/icons/panel-right';
import Pencil from '@lucide/svelte/icons/pencil';
import Plug from '@lucide/svelte/icons/plug';
import Plus from '@lucide/svelte/icons/plus';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import ScanEye from '@lucide/svelte/icons/scan-eye';
import Search from '@lucide/svelte/icons/search';
import Settings from '@lucide/svelte/icons/settings';
import SquareCheck from '@lucide/svelte/icons/square-check';
import Trash2 from '@lucide/svelte/icons/trash-2';
import Upload from '@lucide/svelte/icons/upload';
import { explorer } from '#lib/stores/explorer.svelte.ts';
import { preview } from '#lib/stores/preview.svelte.ts';
import { settings } from '#lib/stores/settings.svelte.ts';
import { ui } from '#lib/stores/ui.svelte.ts';
import * as actions from './actions';
import type { Command, CommandId, Ctx, MenuItem } from './types';

const hasLocation = () => explorer.location !== null;
const selectedCount = () => explorer.selection.size;

/**
 * Every user action, in display order. Toolbar, menus, palette and the window's
 * key handler all render from this list (see docs/DESIGN.md, "Commands").
 */
export const commands: readonly Command[] = [
  {
    id: 'nav.back',
    group: 'nav',
    label: () => 'commands.nav.back',
    icon: ArrowLeft,
    keys: { mac: 'Mod+[', pc: 'Alt+ArrowLeft' },
    surfaces: ['toolbar', 'palette'],
    enabled: () => explorer.canBack,
    run: () => explorer.back(),
  },
  {
    id: 'nav.forward',
    group: 'nav',
    label: () => 'commands.nav.forward',
    icon: ArrowRight,
    keys: { mac: 'Mod+]', pc: 'Alt+ArrowRight' },
    surfaces: ['toolbar', 'palette'],
    enabled: () => explorer.canForward,
    run: () => explorer.forward(),
  },
  {
    id: 'nav.up',
    group: 'nav',
    label: () => 'commands.nav.up',
    icon: ArrowUp,
    keys: { mac: 'Mod+ArrowUp', pc: 'Alt+ArrowUp' },
    altKeys: { mac: 'Backspace', pc: 'Backspace' },
    surfaces: ['toolbar', 'palette'],
    enabled: () => explorer.canUp,
    run: () => explorer.up(),
  },
  {
    id: 'nav.goto',
    group: 'nav',
    label: () => 'commands.nav.goto',
    icon: CornerDownRight,
    keys: { mac: 'Mod+L', pc: 'Mod+L' },
    surfaces: ['palette'],
    allowInInput: true,
    enabled: hasLocation,
    run: () => {
      ui.editingLocation = true;
    },
  },
  {
    id: 'nav.search',
    group: 'nav',
    label: () => 'commands.nav.search',
    icon: Search,
    keys: { mac: 'Mod+F', pc: 'Mod+F' },
    surfaces: ['palette'],
    allowInInput: true,
    enabled: () => hasLocation() && explorer.error === null,
    run: () => {
      ui.focusSearchRequest++;
    },
  },
  {
    id: 'nav.refresh',
    group: 'nav',
    label: () => 'commands.nav.refresh',
    icon: RefreshCw,
    keys: { mac: 'Mod+R', pc: 'F5' },
    surfaces: ['context:bg', 'palette'],
    enabled: hasLocation,
    run: () => explorer.refresh(),
  },
  {
    id: 'file.open',
    group: 'file',
    label: () => 'commands.file.open',
    icon: ExternalLink,
    keys: { mac: 'Enter', pc: 'Enter' },
    surfaces: ['context:items', 'palette'],
    enabled: () => selectedCount() === 1 && explorer.selected.length === 1,
    run: () => actions.openEntry(explorer.selected[0]!),
  },
  {
    id: 'file.newFolder',
    group: 'file',
    label: () => 'commands.file.newFolder',
    icon: FolderPlus,
    keys: { mac: 'Mod+Shift+N', pc: 'Mod+Shift+N' },
    surfaces: ['toolbar', 'context:bg', 'palette'],
    enabled: () => hasLocation() && explorer.error === null,
    run: () => ui.open({ kind: 'newFolder' }),
  },
  {
    id: 'file.upload',
    group: 'file',
    label: () => 'commands.file.upload',
    icon: Upload,
    keys: { mac: 'Mod+U', pc: 'Mod+U' },
    surfaces: ['toolbar', 'context:bg', 'palette'],
    enabled: () => actions.isS3() && explorer.error === null,
    run: actions.upload,
  },
  {
    id: 'file.download',
    group: 'file',
    label: () => 'commands.file.download',
    icon: Download,
    keys: { mac: 'Mod+Shift+D', pc: 'Mod+Shift+D' },
    surfaces: ['toolbar', 'context:items', 'palette'],
    enabled: () => actions.isS3() && explorer.selected.some((e) => e.kind === 'file'),
    run: async () => {
      await actions.download(explorer.selected);
    },
  },
  {
    id: 'file.copyPath',
    group: 'file',
    label: () => 'commands.file.copyPath',
    icon: Copy,
    keys: { mac: 'Mod+Alt+C', pc: 'Mod+Shift+C' },
    surfaces: ['context:items', 'palette'],
    enabled: () => selectedCount() === 1,
    run: actions.copyPath,
  },
  {
    id: 'file.delete',
    group: 'file',
    label: () => (actions.isS3() ? 'commands.file.deletePermanently' : 'commands.file.trash'),
    icon: Trash2,
    keys: { mac: 'Mod+Backspace', pc: 'Delete' },
    surfaces: ['toolbar', 'context:items', 'palette'],
    enabled: () => explorer.selected.length > 0,
    danger: () => true,
    run: actions.deleteSelected,
  },
  {
    id: 'edit.selectAll',
    group: 'file',
    label: () => 'commands.edit.selectAll',
    icon: SquareCheck,
    keys: { mac: 'Mod+A', pc: 'Mod+A' },
    surfaces: ['context:bg', 'palette'],
    enabled: () => explorer.visible.length > 0,
    run: () => explorer.selectAll(),
  },
  {
    id: 'view.quickLook',
    group: 'view',
    label: () => 'commands.view.quickLook',
    icon: ScanEye,
    keys: { mac: 'Space', pc: 'Space' },
    surfaces: ['context:items', 'palette'],
    enabled: () => preview.quickLook || preview.entry !== null,
    run: () => preview.toggleQuickLook(),
  },
  {
    id: 'view.preview',
    group: 'view',
    label: () => 'commands.view.preview',
    icon: PanelRight,
    keys: { mac: 'Mod+Shift+P', pc: 'Alt+P' },
    surfaces: ['toolbar', 'palette', 'more'],
    enabled: () => true,
    checked: () => preview.panel,
    run: () => preview.togglePanel(),
  },
  {
    id: 'view.hidden',
    group: 'view',
    label: () => 'commands.view.hidden',
    icon: Eye,
    keys: { mac: 'Mod+Shift+.', pc: 'Mod+H' },
    surfaces: ['context:bg', 'palette', 'more'],
    enabled: () => true,
    checked: () => settings.showHidden,
    run: () => {
      settings.showHidden = !settings.showHidden;
    },
  },
  {
    id: 'view.transfers',
    group: 'view',
    label: () => 'commands.view.transfers',
    icon: ArrowDownUp,
    keys: { mac: 'Mod+Alt+L', pc: 'Mod+J' },
    surfaces: ['palette', 'more'],
    allowInInput: true,
    enabled: () => true,
    run: () => {
      ui.transfersOpen = !ui.transfersOpen;
    },
  },
  {
    id: 'conn.add',
    group: 'conn',
    label: () => 'commands.conn.add',
    icon: Plus,
    surfaces: ['palette', 'more'],
    enabled: () => true,
    run: () => ui.open({ kind: 'connection', id: null }),
  },
  {
    id: 'conn.edit',
    group: 'conn',
    label: () => 'commands.conn.edit',
    icon: Pencil,
    surfaces: ['context:conn', 'palette'],
    enabled: (ctx) => actions.connectionFor(ctx.connectionId) !== undefined,
    run: (ctx) => ui.open({ kind: 'connection', id: actions.connectionFor(ctx.connectionId)!.id }),
  },
  {
    id: 'conn.test',
    group: 'conn',
    label: () => 'commands.conn.test',
    icon: Plug,
    surfaces: ['context:conn', 'palette'],
    enabled: (ctx) => actions.connectionFor(ctx.connectionId) !== undefined,
    run: (ctx) => actions.testConnection(actions.connectionFor(ctx.connectionId)!),
  },
  {
    id: 'conn.remove',
    group: 'conn',
    label: () => 'commands.conn.remove',
    icon: Trash2,
    surfaces: ['context:conn', 'palette'],
    enabled: (ctx) => actions.connectionFor(ctx.connectionId) !== undefined,
    danger: () => true,
    run: (ctx) => {
      const connection = actions.connectionFor(ctx.connectionId)!;
      ui.open({ kind: 'confirmRemoveConnection', id: connection.id, name: connection.name });
    },
  },
  {
    id: 'app.palette',
    group: 'app',
    label: () => 'commands.app.palette',
    icon: CommandIcon,
    keys: { mac: 'Mod+K', pc: 'Mod+K' },
    surfaces: ['more'],
    allowInInput: true,
    enabled: () => true,
    run: () => {
      ui.transfersOpen = false;
      ui.paletteOpen = true;
    },
  },
  {
    id: 'app.settings',
    group: 'app',
    label: () => 'commands.app.settings',
    icon: Settings,
    keys: { mac: 'Mod+,', pc: 'Mod+,' },
    surfaces: ['palette', 'more'],
    allowInInput: true,
    enabled: () => true,
    run: () => ui.open({ kind: 'settings' }),
  },
  {
    id: 'app.updates',
    group: 'app',
    label: () => 'commands.app.updates',
    icon: RefreshCw,
    surfaces: ['palette', 'more'],
    enabled: () => true,
    run: actions.checkForUpdates,
  },
];

const byId = new Map(commands.map((c) => [c.id, c]));

export function command(id: CommandId): Command {
  return byId.get(id)!;
}

/** Menus from docs/DESIGN.md, "Menus". */
export const menus = {
  items: ['file.open', 'view.quickLook', 'file.download', 'file.copyPath', '-', 'file.delete'],
  bg: ['file.newFolder', 'file.upload', '-', 'edit.selectAll', 'view.hidden', 'nav.refresh'],
  conn: ['conn.edit', 'conn.test', '-', 'conn.remove'],
  more: [
    'view.preview',
    'view.hidden',
    'view.transfers',
    '-',
    'app.palette',
    'conn.add',
    '-',
    'app.settings',
    'app.updates',
  ],
} as const satisfies Record<string, readonly MenuItem[]>;

/**
 * Only the enabled commands of a menu, without leading, trailing or doubled separators.
 * Destructive commands are expected last, after a separator, as in `menus`.
 */
export function visibleMenu(items: readonly MenuItem[], ctx: Ctx): (Command | '-')[] {
  const out: (Command | '-')[] = [];
  for (const item of items) {
    if (item === '-') {
      if (out.length > 0 && out[out.length - 1] !== '-') out.push('-');
    } else {
      const cmd = command(item);
      if (cmd.enabled(ctx)) out.push(cmd);
    }
  }
  if (out[out.length - 1] === '-') out.pop();
  return out;
}

/** Run a command if it is enabled; errors become toasts. */
export async function run(cmd: Command, ctx: Ctx = {}): Promise<void> {
  if (!cmd.enabled(ctx)) return;
  try {
    await cmd.run(ctx);
  } catch (err) {
    ui.error(err);
  }
}
