import { test as base, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const MOCK = fileURLToPath(new URL('../fixtures/tauri-mock.js', import.meta.url));

export const HOME = '/Users/adnan';

type Options = { systemLocale: string };

/** Every test gets the app loaded against the fake backend and fails on any page error. */
export const test = base.extend<Options & { app: Page }>({
  systemLocale: ['en-US', { option: true }],
  app: async ({ page, systemLocale }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.addInitScript((locale) => {
      (window as unknown as { __ODIN_MOCK_LOCALE__: string }).__ODIN_MOCK_LOCALE__ = locale;
    }, systemLocale);
    await page.addInitScript({ path: MOCK });
    await page.goto('/');
    await expect(row(page, `${HOME}/Documents`)).toBeVisible();
    await use(page);
    expect(errors, 'page errors').toEqual([]);
  },
});

export { expect };

/** A row of the file list by its path. */
export function row(page: Page, path: string) {
  return page.locator(`[role=option][data-path="${path}"]`);
}

export function rows(page: Page) {
  return page.locator('[role=option][data-path]');
}

export function statusBar(page: Page) {
  return page.locator('.statusbar');
}

/** Backend calls recorded by the mock, optionally filtered by command name. */
export async function calls(page: Page, cmd: string) {
  return page.evaluate(
    (name) =>
      (
        window as unknown as { __odinMock: { calls: { cmd: string; args: unknown }[] } }
      ).__odinMock.calls
        .filter((c) => c.cmd === name)
        .map((c) => c.args),
    cmd,
  );
}

export async function openSidebarItem(page: Page, label: string) {
  await page.locator('nav.sidebar').getByText(label, { exact: true }).click();
}
