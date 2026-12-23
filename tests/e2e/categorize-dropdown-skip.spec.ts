import { test, expect } from '@playwright/test';

const EMAIL = process.env.ADMIN_EMAIL ?? 'dev@example.com';
const PASSWORD = process.env.ADMIN_PASSWORD ?? 'devpassword123';

const login = async (page: import('@playwright/test').Page): Promise<void> => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
};

const addUncategorizedTransaction = async (
  page: import('@playwright/test').Page,
  payee: string,
): Promise<void> => {
  // Fixture setup, not the subject under test: the Transactions header
  // "Log a transaction" button is desktop-only, so widen for the setup and
  // restore the test's own viewport afterwards.
  const original = page.viewportSize();
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.goto('/transactions');
  await page.getByRole('button', { name: 'Log a transaction' }).click();
  const drawer = page.getByRole('dialog', { name: 'Log a transaction' });
  await expect(drawer).toBeVisible();
  await drawer.getByLabel('Payee').fill(payee);
  await drawer.locator('#amount').fill('9.99');
  await drawer.getByRole('button', { name: 'Save transaction' }).click();
  await expect(drawer).toBeHidden();

  if (original) await page.setViewportSize(original);
};

test('skipping a transaction persists — it does not reappear after reload', async ({ page }) => {
  const payee = `E2E Skip ${Date.now()}`;
  await login(page);
  await addUncategorizedTransaction(page, payee);

  await page.goto('/categorize');
  // "By payee" is now the default tab; these row-level dropdown/Skip
  // interactions live in the "One by one" tab.
  await page.getByRole('button', { name: 'One by one' }).click();
  const row = page.getByTestId('categorize-row').filter({ hasText: payee });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Skip' }).click();
  await expect(row).toBeHidden();

  await page.reload();
  await expect(page.getByTestId('categorize-row').filter({ hasText: payee })).toHaveCount(0);
});

test('picking a category from the dropdown categorizes immediately, no separate confirm step', async ({
  page,
}) => {
  const payee = `E2E Dropdown ${Date.now()}`;
  await login(page);
  await addUncategorizedTransaction(page, payee);

  await page.goto('/categorize');
  await page.getByRole('button', { name: 'One by one' }).click();
  const row = page.getByTestId('categorize-row').filter({ hasText: payee });
  await expect(row).toBeVisible();

  // No "Change" button and no separate suggestion-accept button — just the
  // dropdown and Skip.
  await expect(row.getByRole('button', { name: 'Change' })).toHaveCount(0);

  await row.locator('select').selectOption({ index: 1 });
  await expect(row).toBeHidden();

  await page.reload();
  await expect(page.getByTestId('categorize-row').filter({ hasText: payee })).toHaveCount(0);
});

test.describe('mobile width', () => {
  test.use({ viewport: { width: 402, height: 874 } });

  test('tapping a quick pick categorizes immediately, no dropdown involved', async ({ page }) => {
    const stamp = Date.now();
    const payee = `E2E Chip ${stamp}`;
    await login(page);
    await addUncategorizedTransaction(page, `E2E History ${stamp}`);
    await addUncategorizedTransaction(page, payee);

    // quick picks are the categories used most, so there has to be one in use
    await page.goto('/categorize');
    const history = page
      .getByTestId('payee-group-card')
      .filter({ hasText: `E2E History ${stamp}` });
    await history.locator('select').selectOption({ index: 1 });
    await expect(history).toBeHidden();

    await page.goto('/categorize');
    await page.getByRole('button', { name: 'One by one' }).click();
    const card = page.getByTestId('categorize-row').filter({ hasText: payee });
    await expect(card).toBeVisible();

    const firstChip = card.getByRole('button').filter({ hasNotText: 'Skip' }).first();
    await firstChip.click();
    await expect(card).toBeHidden();

    await page.reload();
    await expect(page.getByTestId('categorize-row').filter({ hasText: payee })).toHaveCount(0);
  });
});

test("saving one row's category leaves the other rows' controls usable", async ({ page }) => {
  const stamp = Date.now();
  const slowPayee = `E2E Slow ${stamp}`;
  const otherPayee = `E2E Other ${stamp}`;
  await login(page);
  await addUncategorizedTransaction(page, slowPayee);
  await addUncategorizedTransaction(page, otherPayee);

  await page.goto('/categorize');
  await page.getByRole('button', { name: 'One by one' }).click();
  const slowRow = page.getByTestId('categorize-row').filter({ hasText: slowPayee });
  const otherRow = page.getByTestId('categorize-row').filter({ hasText: otherPayee });
  await expect(slowRow).toBeVisible();
  await expect(otherRow).toBeVisible();

  // Hold the slow row's save open so its pending state can be observed.
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/transactions/*', async (route) => {
    if (route.request().method() === 'PATCH') await held;
    await route.continue();
  });

  await slowRow.locator('select').selectOption({ index: 1 });
  await expect(slowRow.locator('select')).toBeDisabled();
  await expect(otherRow.locator('select')).toBeEnabled();
  await expect(otherRow.getByRole('button', { name: 'Skip' })).toBeEnabled();

  release();
  await expect(slowRow).toBeHidden();
  await expect(otherRow).toBeVisible();
});
