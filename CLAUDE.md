# CLAUDE.md

Guidance for Claude Code and other coding agents in this repository. People start with
[CONTRIBUTING.md](CONTRIBUTING.md).

Read before changing code:

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): layers, `odin-core`, testing, decisions.
- [docs/DESIGN.md](docs/DESIGN.md): UI principles, design tokens, the command registry.
- [CONTRIBUTING.md](CONTRIBUTING.md): project structure, everyday commands, PR rules.

## Rules

- **Layers:** components → commands → stores → api. Only `src/lib/api` calls Tauri;
  `src-tauri` stays a thin adapter; `crates/odin-core` never depends on Tauri or UI code.
- **Generated types:** never edit `src/lib/api/bindings` by hand. Change the Rust type and run
  `pnpm bindings`.
- **Commands:** every user action is a command in `src/lib/commands` with its label, icon,
  shortcut and `enabled` rule. Toolbar, context menus, palette and shortcuts render from the
  registry. No one-off buttons or key handlers in components.
- **Styles:** use the variables in `src/lib/styles/tokens.css` only. No raw colours, sizes,
  radii, shadows or durations, no gradients, shadows only on floating layers, one accent colour
  that comes from the OS.
- **Text:** every user-facing string goes into both `en.ts` and `bs.ts` (Bosnian, ijekavian)
  with plural forms; numbers and dates are formatted for the locale.
- **Deleting:** local items go to the system trash; S3 deletion is permanent and needs a
  confirmation. Transfer conflicts go through the one conflict dialog.
- **Errors:** map `ErrorCode` to a translated message that says what happened and what to do.
  Permissions come from S3 IAM and bucket policies; never add a permission system to the app.
- **Secrets:** only through `SecretStore` (OS keychain). Never log, print or write secret keys.
- **Performance:** stream listings, virtualise long lists, keep animations at 220 ms or less and
  respect Reduce Motion.

## Before opening a pull request

- Title in Conventional Commits form (`feat:`, `fix:`, `docs:` ...); PRs are squash-merged.
- Rust: `cargo fmt --all`, `cargo clippy --workspace --all-targets -- -D warnings`,
  `cargo test --workspace`. Frontend: `pnpm format`, `pnpm lint`, `pnpm check`, `pnpm test`.
- UI changes: screenshots in light and dark.
