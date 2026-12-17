import type { Page } from '@playwright/test';
import { test, expect, row, openSidebarItem, HOME } from './fixtures';

const PICS = `${HOME}/Pictures`;
const PROJ = `${HOME}/Projekti`;

function quickLook(page: Page) {
  return page.locator('.dialog.quicklook');
}

function pane(page: Page) {
  return page.getByRole('complementary', { name: 'Preview' });
}

async function openProjects(page: Page) {
  await openSidebarItem(page, 'Home');
  await row(page, PROJ).dblclick();
  await expect(row(page, `${PROJ}/README.md`)).toBeVisible();
}

test('Space opens Quick Look, arrows move on and Escape closes it', async ({ app: page }) => {
  await openSidebarItem(page, 'Pictures');
  await row(page, `${PICS}/Kancelarija.jpg`).click();
  await page.keyboard.press('Space');

  const ql = quickLook(page);
  await expect(ql.getByRole('heading', { name: 'Kancelarija.jpg' })).toBeVisible();
  await expect(ql.locator('img')).toHaveJSProperty('naturalWidth', 1600);
  await expect(ql).toContainText('1600 × 1067');

  // The list keeps the keyboard: the next file shows in the same window.
  await page.keyboard.press('ArrowDown');
  await expect(ql.getByRole('heading', { name: 'Sajam Sarajevo.jpg' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(ql).toBeHidden();
  await expect(row(page, `${PICS}/Sajam Sarajevo.jpg`)).toHaveAttribute('aria-selected', 'true');

  await page.keyboard.press('Space');
  await expect(ql).toBeVisible();
  await page.keyboard.press('Space');
  await expect(ql).toBeHidden();
});

test('Quick Look is in the context menu and shows text files', async ({ app: page }) => {
  await openProjects(page);
  await row(page, `${PROJ}/README.md`).click({ button: 'right' });
  await page.getByRole('menuitem', { name: /Quick Look/ }).click();
  const ql = quickLook(page);
  await expect(ql.locator('pre')).toContainText('Dokumentacija za projekte firme.');
  await expect(ql.locator('pre')).toContainText('„Arhiva firme“');

  // A long file shows its beginning and says so. Quick Look covers the list, so use the keys.
  await page.keyboard.press('End');
  await expect(ql.locator('pre')).toContainText('sync: 128 objekata provjereno');
  await expect(ql).toContainText('Showing the first 1 MB.');
});

test('Quick Look shows a PDF from S3 page by page', async ({ app: page }) => {
  await openSidebarItem(page, 'Arhiva firme');
  await row(page, 'katalog-2026.pdf').click();
  await page.keyboard.press('Space');
  const ql = quickLook(page);
  await expect(ql).toContainText('12 pages');
  await expect(ql.getByRole('img', { name: 'Page 1 of 12' })).toBeVisible();
  // The first page is drawn, not just laid out.
  await expect
    .poll(() =>
      ql
        .locator('canvas')
        .first()
        .evaluate((c: HTMLCanvasElement) => c.width * c.height),
    )
    .toBeGreaterThan(0);
  await expect(ql.getByRole('button', { name: 'Download' })).toBeEnabled();
});

test('the preview panel follows the selection and is remembered', async ({ app: page }) => {
  const toggle = page.getByRole('button', { name: 'Preview panel' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(pane(page)).toContainText('Select a file to see it here.');

  await openSidebarItem(page, 'Documents');
  await row(page, `${HOME}/Documents/Ponuda – Čelik d.o.o..pdf`).click();
  await expect(pane(page).getByRole('heading')).toHaveText('Ponuda – Čelik d.o.o..pdf');
  await expect(pane(page)).toContainText('PDF document');
  await expect(pane(page).locator('dd').filter({ hasText: /^3$/ })).toBeVisible();
  await expect(pane(page).locator('canvas')).toHaveCount(1);

  await page.keyboard.press('ControlOrMeta+A');
  await expect(pane(page)).toContainText('10 items selected');

  await page.reload();
  await expect(pane(page)).toBeVisible();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Shift+P' : 'Alt+P');
  await expect(pane(page)).toBeHidden();
});
