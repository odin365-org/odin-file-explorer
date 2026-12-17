# ODIN File Explorer

A fast, standalone desktop file explorer for local files and S3-compatible buckets
(AWS S3, MinIO, Cloudflare R2, Wasabi and others). Runs on macOS, Windows and Linux.

> **Status: early development.** There is no release yet. Follow the repository for the first version.

## Why

Teams keep files in S3-compatible buckets but still need a simple, native way to browse,
upload and download them. ODIN File Explorer is that tool: it works on its own, talks
directly to your storage and needs no other server or service.

## Principles

- **Standalone.** No account, no backend, no telemetry. The app only talks to the storage you configure.
- **Your credentials stay on your machine.** Secret keys are stored in the operating system's
  keychain (macOS Keychain, Windows Credential Manager, Secret Service on Linux), never in files.
- **Storage decides what you may do.** Permissions are enforced by S3 itself (IAM and bucket
  policies). The app is a client and shows clearly when an action is not allowed.
- **Fast and calm.** Large folders and buckets stay responsive; the interface follows your
  system's light or dark theme and uses one consistent set of actions everywhere.
- **Bosnian and English**, chosen automatically from the system language, switchable in settings.

## Planned for the first version

- Browse local folders, drives and common places
- Add, edit, test and remove S3 connections
- List buckets' folders, create folders, delete
- Upload (button or drag and drop) and download, with a transfer queue, progress and cancel
- Automatic, signed updates from GitHub Releases

## Building from source

Prerequisites:

- [rustup](https://rustup.rs) (installs the pinned Rust toolchain automatically)
- [Node.js](https://nodejs.org) 26 or newer and [pnpm](https://pnpm.io) 12 (`npm install -g pnpm@12` or `brew install pnpm`)
- The platform dependencies listed in the [Tauri prerequisites](https://tauri.app/start/prerequisites/)

```sh
pnpm install
pnpm tauri dev      # run the app in development mode
pnpm tauri build    # build installers for your platform
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for tests, linting and the project structure.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md). Security issues: see [SECURITY.md](SECURITY.md).

## License

Licensed under the [Apache License, Version 2.0](LICENSE). The name "ODIN" and its logo are
not covered by the license; forks must use a different name.

---

### Ukratko na bosanskom

ODIN File Explorer je samostalan desktop program za pregled lokalnih fajlova i S3 bucketa
(AWS S3, MinIO, Cloudflare R2, Wasabi). Ne zavisi ni od jednog drugog servera, ključeve čuva u
sistemskom keychainu, a dozvole provodi sam S3. Interfejs je na bosanskom i engleskom.
Projekat je u ranom razvoju; prva verzija još nije objavljena.
