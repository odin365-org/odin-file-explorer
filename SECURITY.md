# Security Policy

## Reporting a vulnerability

Please do **not** open a public issue for security problems.

Report them privately through GitHub: open the repository's **Security** tab and choose
**Report a vulnerability**. You will get an answer within 7 days. Please include steps to
reproduce, the affected version and the impact you expect.

## Supported versions

Only the latest release receives security fixes. The app updates itself automatically.

## Scope notes

- Credentials are stored in the operating system's keychain; connection profiles on disk
  contain no secrets.
- The app does not run a server, collect telemetry or contact any service other than the
  storage endpoints you configure and GitHub Releases for update checks.
