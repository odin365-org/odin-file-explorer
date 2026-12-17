import { test, expect, row, rows, statusBar, calls, openSidebarItem, HOME } from './fixtures';

const DOCS = `${HOME}/Documents`;

test('navigates with the sidebar, the keyboard and back/up', async ({ app: page }) => {
  await openSidebarItem(page, 'Documents');
  await expect(row(page, `${DOCS}/Ugovori`)).toBeVisible();
  await expect(statusBar(page)).toContainText('10 items');

  await row(page, `${DOCS}/Ugovori`).click();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('navigation', { name: 'Path' })).toContainText('Ugovori');

  // Backspace goes to the enclosing folder and puts the focus back on the folder we came from.
  await page.keyboard.press('Backspace');
  await expect(row(page, `${DOCS}/Ugovori`)).toHaveAttribute('aria-selected', 'true');

  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('navigation', { name: 'Path' })).toContainText('Ugovori');
});

test('search ignores case and diacritics', async ({ app: page }) => {
  await openSidebarItem(page, 'Documents');
  await page.getByRole('searchbox', { name: 'Search in folder' }).fill('IZVJESTAJI');
  await expect(rows(page)).toHaveCount(1);
  await expect(row(page, `${DOCS}/Izvještaji`)).toBeVisible();

  await page.getByRole('searchbox', { name: 'Search in folder' }).fill('nema-toga');
  await expect(page.getByText('Nothing in this folder matches “nema-toga”.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).last().click();
  await expect(rows(page)).toHaveCount(10);
});

test('the context menu lists only available commands with the dangerous one last', async ({
  app: page,
}) => {
  await openSidebarItem(page, 'Documents');
  await row(page, `${DOCS}/Logo ODIN.svg`).click({ button: 'right' });
  const items = page.getByRole('menuitem');
  await expect(items.first()).toHaveText(/Open/);
  await expect(items.last()).toHaveText(/Move to Trash/);
  await expect(items.last()).toHaveAttribute('data-danger', '');
});

test('local delete moves to Trash without asking', async ({ app: page }) => {
  await openSidebarItem(page, 'Documents');
  await row(page, `${DOCS}/Logo ODIN.svg`).click();
  await page.keyboard.press('Delete');
  await expect(row(page, `${DOCS}/Logo ODIN.svg`)).toHaveCount(0);
  await expect(page.locator('.toasts')).toContainText('1 item moved to the Trash');
  expect(await calls(page, 'delete_entry')).toHaveLength(1);
});

test('creates a folder with the keyboard shortcut', async ({ app: page }) => {
  await openSidebarItem(page, 'Documents');
  await page.keyboard.press('ControlOrMeta+Shift+N');
  const dialog = page.getByRole('dialog', { name: 'New folder' });
  await dialog.getByLabel('Folder name').fill('Ponude 2027');
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(dialog).toBeHidden();
  await expect(row(page, `${DOCS}/Ponude 2027`)).toHaveAttribute('aria-selected', 'true');
});

test('the command palette runs commands', async ({ app: page }) => {
  await expect(statusBar(page)).toContainText('2 hidden');
  await page.keyboard.press('ControlOrMeta+K');
  await page.getByPlaceholder('Type a command or location…').fill('hidden');
  await page.keyboard.press('Enter');
  await expect(row(page, `${HOME}/.zshrc`)).toBeVisible();
  await expect(statusBar(page)).not.toContainText('hidden');
});

test.describe('S3', () => {
  test('lists a large folder and only renders visible rows', async ({ app: page }) => {
    await openSidebarItem(page, 'Arhiva firme');
    await row(page, 'Slike/').dblclick();
    await expect(statusBar(page)).toContainText('2,400 items');
    // Virtualised: far fewer than 2,400 rows exist in the DOM.
    expect(await rows(page).count()).toBeLessThan(80);
    await page.keyboard.press('End');
    await expect(row(page, 'Slike/IMG_2400.jpg')).toBeVisible();
  });

  test('delete asks for confirmation and is permanent', async ({ app: page }) => {
    await openSidebarItem(page, 'Arhiva firme');
    await row(page, 'cjenovnik.xlsx').click();
    await page.keyboard.press('Delete');
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('cjenovnik.xlsx');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(row(page, 'cjenovnik.xlsx')).toBeVisible();

    await page.keyboard.press('Delete');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete permanently' }).click();
    await expect(row(page, 'cjenovnik.xlsx')).toHaveCount(0);
    expect(await calls(page, 'delete_entry')).toHaveLength(1);
  });

  test('a folder the key may not list explains what to do', async ({ app: page }) => {
    await openSidebarItem(page, 'Arhiva firme');
    await row(page, 'Računovodstvo/').dblclick();
    const state = page.getByRole('alert');
    await expect(state).toContainText('You don’t have access');
    await expect(state).toContainText('“Arhiva firme”');
    await state.getByRole('button', { name: 'Copy details' }).click();
    await expect(page.locator('.toasts')).toContainText('Error details copied');
  });

  test('a name conflict shows both files and can keep both', async ({ app: page }) => {
    await openSidebarItem(page, 'Arhiva firme');
    await page.evaluate(() => {
      const mock = (window as unknown as { __odinMock: { drag(t: string, p?: string[]): void } })
        .__odinMock;
      mock.drag('drop', ['/Users/adnan/Desktop/katalog-2026.pdf']);
    });
    const dialog = page.getByRole('alertdialog', { name: 'File already exists' });
    await expect(dialog).toContainText('“katalog-2026.pdf” already exists in “Arhiva firme”.');
    await expect(dialog.locator('.cmp')).toHaveCount(2);
    await expect(dialog).toContainText('“katalog-2026 (1).pdf”');
    await dialog.getByRole('button', { name: 'Keep both' }).click();
    await expect(dialog).toBeHidden();
    await expect
      .poll(() => calls(page, 'resolve_transfer'))
      .toEqual([expect.objectContaining({ policy: 'keepBoth' })]);
  });

  test('files dropped from the system are uploaded to the open folder', async ({ app: page }) => {
    await openSidebarItem(page, 'Arhiva firme');
    await page.evaluate(() => {
      const mock = (window as unknown as { __odinMock: { drag(t: string, p?: string[]): void } })
        .__odinMock;
      mock.drag('enter', ['/Users/adnan/Desktop/plan.pdf']);
      mock.drag('drop', ['/Users/adnan/Desktop/plan.pdf']);
    });
    await expect.poll(() => calls(page, 'enqueue_transfer')).toHaveLength(1);
  });
});

test.describe('Bosnian system language', () => {
  test.use({ systemLocale: 'bs-BA' });

  test('uses Bosnian labels, numbers and dates', async ({ app: page }) => {
    await openSidebarItem(page, 'Dokumenti');
    const ponuda = row(page, `${DOCS}/Ponuda – Čelik d.o.o..pdf`);
    await expect(ponuda).toContainText('1,8 MB');
    await expect(ponuda).toContainText(/(Danas|Jučer), \d{2}:\d{2}/);
    await expect(ponuda).toContainText('PDF dokument');
    const older = row(page, `${DOCS}/Specifikacija mašine.pdf`);
    await expect(older).toContainText(/\d{2}\.\d{2}\.\d{4}\. \d{2}:\d{2}/);
    await expect(row(page, `${DOCS}/Ugovori`)).toContainText('—');
    await expect(statusBar(page)).toContainText('10 stavki');
  });
});

test('settings: tabs, and editing a connection comes back to Settings', async ({ app: page }) => {
  await page.keyboard.press('ControlOrMeta+,');
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings.getByRole('heading', { name: 'General' })).toBeVisible();
  await settings.getByRole('button', { name: 'Appearance' }).click();
  await expect(settings).toContainText('Follows the system');
  await settings.getByRole('button', { name: 'Connections' }).click();
  await expect(settings).toContainText('R2 · https://example-account.r2.cloudflarestorage.com');
  await settings.getByRole('button', { name: 'Edit', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit connection' });
  await expect(edit.getByLabel('Name')).toHaveValue('Arhiva firme');
  await edit.getByRole('button', { name: 'Cancel' }).click();
  await expect(settings.getByRole('heading', { name: 'Connections' })).toBeVisible();
});
