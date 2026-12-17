# Design

How the ODIN File Explorer interface looks and behaves. Every screen follows these rules, so a
new feature fits in without its own style or its own buttons.

- **Values:** [`src/lib/styles/tokens.css`](../src/lib/styles/tokens.css) is the single source
  for colours, type, spacing, radii, shadows and motion.
- **Components:** [`src/lib/styles/ui.css`](../src/lib/styles/ui.css) is the one stylesheet for
  every component (buttons, fields, menus, dialogs, list, status bar), built from the tokens.
  Components use its classes and add no styles of their own.
- **Actions:** the command registry in `src/lib/commands/` (see [Commands](#commands)).
- **Visual reference:** the interactive mockup with the key screens, in light and dark, on
  macOS, Windows and Linux: [ODIN File Explorer design guidelines](https://claude.ai/artifact/Pz1WKf9FxRikxGSj7GKuwg)
  (maintainers). When the mockup and this document disagree, this document wins.

## Principles

1. **One command registry.** An action is defined once: label, icon, shortcut and when it is
   available. The toolbar, context menus, command palette, app menu and shortcuts only render it.
2. **Stable layout.** The toolbar looks the same in every folder: an unavailable command is
   disabled, never hidden. Context menus and the palette list only what can be done right now.
3. **The OS decides the look.** System font, light or dark appearance and accent colour come from
   the OS. The window frame is native. The app has no colour palette of its own.
4. **Colour carries meaning.** Surfaces are neutral grey. The accent marks selection, focus, the
   primary action and progress. Red is only for permanent deletion and errors.
5. **Flat and calm.** No gradients, illustrations or decoration. Shadows only on layers that
   float: menus, popovers, dialogs, the palette.
6. **Keyboard first.** Every command is in the palette (`⌘K` / `Ctrl+K`), frequent ones have a
   shortcut, focus is always visible, typing a name jumps to it.
7. **Speed is a feature.** Lists are virtualised, a folder shows its first entries while it is
   still loading, animations last 220 ms at most and stop with Reduce Motion.
8. **Safe deletion.** Local items go to the system trash without a question. S3 deletion is
   permanent and always asks first. Transfer conflicts always ask.
9. **Errors that help.** A message says what happened and what the user can do, in their
   language. The technical code is secondary and can be copied.
10. **Two languages, same keys.** Bosnian (ijekavian) and English. Plurals follow each language
    (1 stavka, 2 stavke, 5 stavki); numbers and dates use the locale's format.

## Window anatomy

| Area | Size | Content |
| --- | --- | --- |
| Title bar | native | Folder name. Drawn by the OS. |
| Sidebar | `--sidebar-w` 216 px | Places, Drives, S3 connections, "Add connection". |
| Toolbar | `--toolbar-h` 44 px | Back, forward, up · breadcrumbs · new folder, upload, download, delete, preview panel · list/grid · search · ⋯ |
| Content | flexible | List (or grid). Empty state, error and drop zone use the same area. |
| Preview panel | `--preview-w` 300 px | Optional, right of the list: preview and details of the cursor row. Hidden when the window is narrow. |
| Status bar | `--statusbar-h` 26 px | Item count, selection and size, loading · transfers with progress (opens the panel). |
| Layers | | Menu, transfers popover, palette, dialog, toast. One at a time; `Esc` closes the top one. |
| Quick Look | `--quicklook-w` × `--quicklook-h`, 880 × 620 px | Floating preview of the cursor row over the list (`Space`). The list keeps the keyboard, so arrows move to the next file; `Space` or `Esc` closes it. |

## Tokens

Components use tokens only: no raw colours, sizes, radii, shadows or durations. The root element
carries `data-theme` (`light` | `dark`), `data-accent` and `data-density` (`standard` |
`compact`).

| Group | Tokens | Values |
| --- | --- | --- |
| Font | `--font-ui`, `--font-mono` | System UI font (SF Pro, Segoe UI Variable, Cantarell/Ubuntu/Noto Sans); system monospace. Numbers use `tabular-nums`. |
| Text size / line height | `--text-xs` … `--text-xl` | 11/14, 12/16, 13/18 (body), 15/20, 20/26 px |
| Weight | `--weight-regular`, `-medium`, `-semibold` | 400, 500, 600 |
| Spacing | `--space-1` … `--space-10` | 4, 8, 12, 16, 20, 24, 32, 40 px (4 px scale) |
| Radius | `--radius-sm`, `-md`, `-lg`, `-full` | 4 (tags, segments), 6 (buttons, fields, rows), 10 (menus, dialogs), 999 px (progress) |
| Controls | `--control-sm`, `-md`, `-lg`, `--row-h` | 24, 28, 32 px; list row 28 px (24 compact) |
| Icons | `--icon-sm` … `--icon-xl` | 14, 16 (default), 20, 40 px. [Lucide](https://lucide.dev), monochrome, stroke 1.75. |
| Motion | `--dur-fast`, `-base`, `-slow`, `--ease` | 90, 150, 220 ms, one curve; 0 ms with Reduce Motion. Lists and navigation never animate. |
| Elevation | `--shadow-popover`, `--shadow-dialog`, `--shadow-seg` | Floating layers only. |
| Layers | `--z-popover`, `--z-dialog`, `--z-toast` | 50, 100, 150 |

**Colour tokens** (values for light and dark are in `tokens.css`):

| Token | Use |
| --- | --- |
| `--bg-window`, `--bg-sidebar`, `--bg-elevated`, `--bg-input`, `--bg-muted` | Surfaces: content, sidebar, floating layers, fields, segmented controls and notes |
| `--bg-hover`, `--bg-active`, `--bg-hover-solid` | Hover and pressed states |
| `--bg-selected`, `--accent-subtle`, `--focus-halo` | Selected rows, drop zone, focus ring; mixed from the accent |
| `--border`, `--border-strong` | Dividers and surface edges; field and secondary button borders |
| `--fg`, `--fg-muted`, `--fg-subtle`, `--fg-disabled` | Text and icons, from primary to disabled |
| `--accent`, `--accent-hover`, `--accent-fg`, `--on-accent` | Primary button, progress, accent text, text on accent |
| `--danger`, `--danger-hover`, `--danger-fg`, `--on-danger` | Permanent delete button, error text, destructive menu items, text on the danger button |
| `--success-fg`, `--warning-fg` | Test passed, transfer done; server unreachable, conflict |
| `--track`, `--scrim`, `--scrim-light` | Progress track; backdrop behind dialogs and the palette |

**Accent.** Rust reads the OS accent (macOS `NSColor.controlAccentColor`, Windows `UISettings`,
Linux XDG desktop portal) and sets `--accent`, `--accent-fg` and `--on-accent` on the root. CSS
`AccentColor` is the fallback, then neutral blue `#0064d2`. Text on the accent is white or dark,
whichever has more contrast. The user can also pick a fixed accent in Settings.

**Contrast.** Body text meets WCAG AA (4.5:1) in both themes, including `--fg-subtle` and every
accent's `--accent-fg`. Only `--fg-disabled` is exempt.

## Commands

Every user action is a `Command` in `src/lib/commands/`:

```ts
export interface Command {
  id: CommandId;                       // 'file.delete'
  group: 'nav' | 'file' | 'edit' | 'view' | 'conn' | 'app';
  label: (ctx: Ctx) => MessageKey;     // 'moveToTrash' locally, 'deleteS3' on S3
  icon: LucideIcon;
  keys?: { mac: string; pc: string };  // 'Mod+Backspace' / 'Delete'
  surfaces: Surface[];                 // 'toolbar' | 'context:items' | 'palette' | ...
  enabled: (ctx: Ctx) => boolean;      // one rule for every surface
  danger?: (ctx: Ctx) => boolean;
  checked?: (ctx: Ctx) => boolean;     // toggles (hidden files, view mode)
  run: (ctx: Ctx) => Promise<void>;    // calls stores and lib/api only
}
```

Display rules:

- The toolbar has a fixed layout; unavailable commands are disabled.
- Context menus and the palette show only enabled commands, in the registry's order.
- Toggles show a check mark instead of an icon.
- Destructive commands are red and last, after a separator.
- Shortcuts are shown in the platform's format: `⇧⌘N` on macOS, `Ctrl+Shift+N` elsewhere.
- Shortcuts are handled by the window's key handler from the registry, never by a component.

### v1 commands

| ID | English | Bosnian | macOS | Windows / Linux | Shown in | Enabled when |
| --- | --- | --- | --- | --- | --- | --- |
| `nav.back` | Back | Nazad | `⌘[` | `Alt+←` | toolbar, palette | history has a previous location |
| `nav.forward` | Forward | Naprijed | `⌘]` | `Alt+→` | toolbar, palette | history has a next location |
| `nav.up` | Enclosing folder | Nadređeni folder | `⌘↑` | `Alt+↑` | toolbar, palette | location is not a root |
| `nav.goto` | Go to location… | Idi na lokaciju… | `⌘L` | `Ctrl+L` | palette | always |
| `nav.search` | Search in folder | Traži u folderu | `⌘F` | `Ctrl+F` | palette | folder can be listed |
| `nav.refresh` | Refresh | Osvježi | `⌘R` | `F5` | menu: background, palette | always |
| `file.open` | Open | Otvori | `↩` | `Enter` | menu: items, palette | exactly 1 item selected |
| `file.newFolder` | New folder | Novi folder | `⇧⌘N` | `Ctrl+Shift+N` | toolbar, menu: background, palette | location is writable |
| `file.upload` | Upload files… | Otpremi fajlove… | `⌘U` | `Ctrl+U` | toolbar, menu: background, palette | S3 folder |
| `file.download` | Download | Preuzmi | `⇧⌘D` | `Ctrl+Shift+D` | toolbar, menu: items, palette | S3, 1+ items selected |
| `file.copyPath` | Copy path | Kopiraj putanju | `⌥⌘C` | `Ctrl+Shift+C` | menu: items, palette | exactly 1 item selected |
| `file.delete` | Move to Trash / Delete permanently | Premjesti u Kantu / Obriši trajno | `⌘⌫` | `Delete` | toolbar, menu: items, palette | 1+ items selected, location writable |
| `edit.selectAll` | Select all | Označi sve | `⌘A` | `Ctrl+A` | menu: background, palette | folder not empty |
| `view.list` | List view | Prikaz liste | `⌘1` | `Ctrl+1` | view switch, palette | always |
| `view.grid` | Grid view | Prikaz mreže | `⌘2` | `Ctrl+2` | view switch, palette | always (ships after v1) |
| `view.hidden` | Show hidden files | Prikaži skrivene fajlove | `⇧⌘.` | `Ctrl+H` | menu: background, palette, ⋯ menu | always |
| `view.transfers` | Transfers | Transferi | `⌥⌘L` | `Ctrl+J` | palette, ⋯ menu | always |
| `conn.add` | Add connection | Dodaj konekciju | | | palette, ⋯ menu | always |
| `conn.edit` | Edit connection… | Izmijeni konekciju… | | | menu: connection, palette | on a connection |
| `conn.test` | Test connection | Testiraj konekciju | | | menu: connection, palette | on a connection |
| `conn.remove` | Remove connection… | Ukloni konekciju… | | | menu: connection, palette | on a connection |
| `app.palette` | Command palette | Paleta komandi | `⌘K` | `Ctrl+K` | ⋯ menu | always |
| `app.settings` | Settings… | Postavke… | `⌘,` | `Ctrl+,` | palette, ⋯ menu | always |
| `app.updates` | Check for updates | Provjeri ažuriranja | | | palette, ⋯ menu | always |

Later: `file.rename` (`F2`), `file.move`, `file.shareLink` (presigned URL), `nav.newTab`,
`nav.searchBucket`.

### Menus

| Menu | Order (`—` is a separator) |
| --- | --- |
| Right-click on items | Open · Download · Copy path · — · Move to Trash / Delete permanently |
| Right-click on empty space | New folder · Upload files… · — · Select all · Show hidden files · Refresh |
| Right-click on a connection | Edit connection… · Test connection · — · Remove connection… |
| ⋯ in the toolbar | Show hidden files · Transfers · — · Command palette · Add connection · — · Settings… · Check for updates |

## Behaviour

- **Keyboard:** arrows move, `Shift`/`Mod` extend the selection, `Enter` opens,
  `Backspace` / `Alt+↑` goes up, typing jumps to a name, `Esc` closes the top layer. `Mod` is
  `⌘` on macOS and `Ctrl` elsewhere.
- **Delete:** local → system trash, with a toast. S3 → confirmation dialog naming the
  count ("Permanently delete 2 items?"), red primary button.
- **Conflicts:** one dialog for every transfer: Replace, Keep both (adds " (1)"), Skip, with
  "Apply to the remaining N conflicts".
- **Drag and drop:** files dropped on an S3 folder upload there; the content area shows the drop
  zone.
- **Transfers:** progress in the status bar; the panel lists active, queued, done and failed
  transfers with cancel and retry. Progress updates at most 10 times a second.
- **Errors:** map `ErrorCode` to a translated title and hint; show the raw code and S3 action in
  monospace below, with Retry and Copy details. Permissions come from IAM and bucket policies,
  never from the app.
- **Language:** follows the OS; `bs`, `hr`, `sr` and `cnr` locales get Bosnian, everything else
  English. The user can switch in Settings. Search ignores diacritics (`c` finds `č`).
