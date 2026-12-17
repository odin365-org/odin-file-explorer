import { defineConfig, devices } from '@playwright/test';

const CI = !!process.env.CI;

/**
 * UI tests run the real frontend in a browser against a fake Tauri backend
 * (e2e/fixtures/tauri-mock.js), so they are fast and need no S3 server.
 * WebKit matters because Tauri uses it on macOS and Linux; Chromium matches WebView2 on Windows.
 */
export default defineConfig({
  testDir: 'e2e/ui',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1200, height: 760 },
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1200, height: 760 },
        // Headless Chromium refuses clipboard writes unless granted; the app's WebViews allow
        // them on a click. WebKit has no such permission and allows them on a click.
        permissions: ['clipboard-read', 'clipboard-write'],
      },
    },
    ...(CI || process.env.E2E_WEBKIT
      ? [
          {
            name: 'webkit',
            use: { ...devices['Desktop Safari'], viewport: { width: 1200, height: 760 } },
          },
        ]
      : []),
  ],
  webServer: {
    command: 'pnpm build && pnpm preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !CI,
    timeout: 120_000,
  },
});
