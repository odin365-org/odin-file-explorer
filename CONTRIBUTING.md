# Contributing to ODIN File Explorer

Thank you for helping. This guide covers how to set up the project, how the code is organised
and what a pull request needs before it can be merged.

## Setup

1. Install [rustup](https://rustup.rs) (it picks up the pinned toolchain from `rust-toolchain.toml`), Node.js 26+ (LTS)
   and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your OS.
   Node 26 no longer ships Corepack, so install pnpm 12 yourself: `npm install -g pnpm@12` or `brew install pnpm`.
   pnpm 12 skips package versions younger than a day (`minimumReleaseAge`); that is intended.
2. `pnpm install`
3. `pnpm tauri dev` starts the app with hot reload.

## Project structure

```
crates/odin-core/   All logic: storage trait, local + S3 backends, connections, secrets, transfers.
                    Must never depend on Tauri or UI code.
src-tauri/          Thin Tauri adapter: commands, events, plugins. No business logic.
src/lib/api/        The only frontend code that talks to the backend. Types in api/bindings
                    are generated from Rust (do not edit by hand).
src/lib/stores/     Application state (Svelte 5 runes).
src/lib/commands/   Command registry: every user action is defined once here and shown in
                    toolbar, context menus, shortcuts and the command palette.
src/lib/components/ Presentation only. May use stores and commands, never the api layer.
src/lib/i18n/       Translations. en.ts is the source; bs.ts must have the same keys.
src/lib/styles/     Design tokens. Components use tokens, never raw colours or sizes.
e2e/                End-to-end tests (Playwright for the UI, WebdriverIO for the real app).
docs/               Architecture, design guidelines and decisions.
```

The layer rules are enforced by ESLint and by the Rust crate graph, so a violation fails CI.

## Everyday commands

| Task | Command |
| --- | --- |
| Run the app | `pnpm tauri dev` |
| Rust format, lint, test | `cargo fmt --all`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace` |
| Frontend format and lint | `pnpm format`, `pnpm lint`, `pnpm check` |
| Frontend unit tests | `pnpm test` |
| UI end-to-end tests | `pnpm test:e2e` |
| Regenerate TS types from Rust | `pnpm bindings` |

S3 integration tests run against MinIO in CI. To run them locally, point them at any test bucket
(see `crates/odin-core/tests/s3_minio.rs`).

## Pull requests

- Work on a branch and open a pull request against `main`. Direct pushes to `main` are blocked.
- The PR title follows [Conventional Commits](https://www.conventionalcommits.org):
  `feat: ...`, `fix: ...`, `docs: ...`, `refactor: ...`, `test: ...`, `chore: ...`, `ci: ...`.
  PRs are squash-merged, so the title becomes the commit message and drives the changelog.
- All CI checks must pass and review conversations must be resolved.
- Add or update tests with every behaviour change.
- New user-facing text goes into both `en.ts` and `bs.ts`.
- New actions are added to the command registry, not as one-off buttons.
- Keep PRs focused; a large change is easier to review as several small PRs.

## Releases

Releases are automated. Merging the release PR opened by release-please tags a version; CI then
builds signed installers for macOS, Windows and Linux and publishes them with update metadata.

## License

By contributing you agree that your contributions are licensed under the Apache License 2.0.
