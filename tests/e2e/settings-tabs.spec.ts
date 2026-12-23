import { test, expect, type Page } from '@playwright/test';

const EMAIL = process.env.ADMIN_EMAIL ?? 'dev@example.com';
const PASSWORD = process.env.ADMIN_PASSWORD ?? 'devpassword123';

const openSettings = async (page: Page, query = ''): Promise<void> => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto(`/settings${query}`);
};

const tab = (page: Page, name: string) =>
  page.locator('main').getByRole('tab', { name, exact: true });
const heading = (page: Page, name: string) =>
  page.locator('main').getByRole('heading', { name, exact: true });

test('each tab shows its own settings and stays open after a reload', async ({ page }) => {
  await openSettings(page);
  await expect(tab(page, 'Account')).toHaveAttribute('aria-selected', 'true');
  await expect(heading(page, 'Change password')).toBeVisible();
  await expect(heading(page, 'Delete account')).toBeVisible();
  await expect(heading(page, 'Export data')).toBeHidden();

  await tab(page, 'Preferences').click();
  await expect(heading(page, 'Budgeting')).toBeVisible();
  await expect(heading(page, 'Reminders')).toBeVisible();
  await expect(heading(page, 'Change password')).toBeHidden();

  await tab(page, 'AI').click();
  await expect(heading(page, 'AI categorization')).toBeVisible();

  await tab(page, 'Data').click();
  await expect(page).toHaveURL(/\/settings\?tab=data$/);
  await page.reload();
  await expect(heading(page, 'Export data')).toBeVisible();
  await expect(heading(page, 'Import data')).toBeVisible();
  await expect(tab(page, 'Data')).toHaveAttribute('aria-selected', 'true');
});

test('an unknown tab opens Account', async ({ page }) => {
  await openSettings(page, '?tab=nope');
  await expect(heading(page, 'Change password')).toBeVisible();
});

test('switching tabs keeps what was typed', async ({ page }) => {
  await openSettings(page);
  await page.getByLabel('Current password').fill('half-typed');
  await tab(page, 'Data').click();
  await expect(heading(page, 'Export data')).toBeVisible();
  await tab(page, 'Account').click();
  await expect(page.getByLabel('Current password')).toHaveValue('half-typed');
});

test('the arrow, Home and End keys move between tabs', async ({ page }) => {
  await openSettings(page);
  await tab(page, 'Account').focus();
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'Preferences')).toBeFocused();
  await expect(heading(page, 'Budgeting')).toBeVisible();
  await page.keyboard.press('End');
  await expect(tab(page, 'Data')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'Account')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Home');
  await expect(tab(page, 'Account')).toHaveAttribute('aria-selected', 'true');
});

test('the tabs fit a 320px phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await openSettings(page);
  const box = (await tab(page, 'Data').boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(320);
});

test('clickable controls show the hand cursor, disabled ones do not', async ({ page }) => {
  await openSettings(page, '?tab=preferences');
  await expect(heading(page, 'Budgeting')).toBeVisible();
  const cursors = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLButtonElement>('button')].map((button) => ({
      label: button.textContent,
      disabled: button.disabled,
      cursor: getComputedStyle(button).cursor,
    })),
  );
  expect(cursors.filter((b) => !b.disabled && b.cursor !== 'pointer')).toEqual([]);
  expect(cursors.filter((b) => b.disabled && b.cursor === 'pointer')).toEqual([]);
});
