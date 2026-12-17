# Architecture

ODIN File Explorer is split into layers with one-way dependencies. Logic never depends on UI,
and the UI never talks to storage directly.

```
┌──────────────────────────── Svelte frontend (src/) ────────────────────────────┐
│ components  →  commands  →  stores  →  api (only place that calls Tauri)       │
└──────────────────────────────────────┬─────────────────────────────────────────┘
                                       │ IPC (commands, events, channels)
┌──────────────────────────── src-tauri (thin adapter) ──────────────────────────┐
│ commands/*  ·  AppState  ·  updater, dialogs                                   │
└──────────────────────────────────────┬─────────────────────────────────────────┘
                                       │ plain Rust calls
┌──────────────────────────── crates/odin-core ──────────────────────────────────┐
│ StorageManager · TransferQueue · ConnectionStore · SecretStore                 │
│ Storage trait ── LocalStorage (std/tokio fs, trash) ── S3Storage (OpenDAL)      │
└────────────────────────────────────────────────────────────────────────────────┘
```

## odin-core

- **`Storage` trait**: `list` (streamed in batches), `stat`, `create_dir`, `delete`,
  `download_to`, `upload_from`, `check`. Every backend implements the same contract, so the UI
  treats a local folder and a bucket prefix the same way.
- **`LocalStorage`**: absolute OS paths. Deleting moves items to the system trash.
- **`S3Storage`**: AWS S3, MinIO, Cloudflare R2, Wasabi and other S3-compatible services through
  [Apache OpenDAL](https://opendal.apache.org). Multipart transfers (8 MiB parts, 4 in parallel),
  downloads written to a temporary file and renamed only when complete. Ambient AWS config is
  ignored; only the credentials the user entered are used.
- **`ConnectionStore`**: connection profiles as JSON in the app config folder. No secrets.
- **`SecretStore`**: secret access keys in the OS keychain (`KeyringSecretStore`), in memory for tests.
- **`TransferQueue`**: background uploads and downloads with bounded concurrency, throttled
  progress events, cancellation and a conflict policy (ask, overwrite, keep both, skip).
- **Errors** carry a stable `ErrorCode` that the UI translates. Permission errors come from the
  storage itself (IAM, bucket policies); the app has no permission system of its own.

Types that cross the IPC boundary derive `ts_rs::TS` (feature `ts`) and are generated into
`src/lib/api/bindings`. CI fails when the generated files are out of date.

## Testing

- Unit tests next to the code (`cargo test`).
- S3 integration tests in `crates/odin-core/tests/s3_integration.rs` run in CI against SeaweedFS,
  a maintained S3-compatible server, in a service container.

## Decisions

| Decision | Why |
| --- | --- |
| Tauri 2 + Svelte 5 | Small, fast native apps with a Rust core; Svelte keeps the UI light. |
| OpenDAL for S3 | One maintained client for many S3-compatible providers, multipart and retries included. |
| OS keychain for secrets | Secrets never touch disk in plain text. |
| Streamed listings | Buckets with 100,000+ objects show their first entries immediately. |
| SeaweedFS for CI tests | MinIO's community images are no longer published. |
| Apache-2.0 | Permissive, with an explicit patent grant; same licence as Tauri and OpenDAL. |
