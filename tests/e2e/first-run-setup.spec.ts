import { test, expect } from '@playwright/test';
import { signUpThenSignIn } from './fixtures/auth';

const uniqueEmail = () =>
  `first-run-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

test('a new sign-up is walked from an empty account to a ready dashboard', async ({ page }) => {
  await signUpThenSignIn(page, {
    name: 'First Run',
    email: uniqueEmail(),
    password: 'a-long-enough-password',
  });

  // skipping the intro leaves the plain setup steps
  await page.getByTestId('intro').getByRole('button', { name: 'Skip' }).click();
  const setup = page.getByRole('region', { name: 'Get set up' });
  await expect(setup).toBeVisible();
  await expect(page.getByText('Nothing to chart yet')).toHaveCount(0);

  // without an account, adding or importing explains why instead of showing an empty dropdown
  await page.goto('/dashboard?overlay=add');
  await expect(page.getByTestId('no-accounts-notice').first()).toBeVisible();
  await page.goto('/import');
  await expect(page.getByTestId('no-accounts-notice')).toBeVisible();
  await expect(page.getByLabel('CSV file')).toHaveCount(0);

  await page.goto('/dashboard');
  await page.getByTestId('intro').getByRole('button', { name: 'Skip' }).click();
  await setup.getByRole('link', { name: 'Add an account' }).click();
  await expect(page).toHaveURL(/\/accounts/);
  await page.getByRole('button', { name: 'Add an account' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill('Everyday');
  await dialog.getByLabel('Type').selectOption({ label: 'Chequing' });
  await dialog.getByLabel(/(Current|Starting) balance/).fill('0');
  await dialog.getByRole('button', { name: 'Add account' }).click();
  await expect(dialog).toBeHidden();

  await page.goto('/dashboard');
  await expect(setup.getByText('Add an account (done)')).toBeAttached();
  await setup.getByRole('button', { name: 'Add starter categories' }).click();

  // both steps done: the setup card gives way to the ordinary empty state
  await expect(setup).toBeHidden();
  await expect(page.getByText('Nothing to chart yet')).toBeVisible();

  await page.goto('/categories');
  await expect(page.getByText('Groceries', { exact: true }).first()).toBeVisible();
  await page.goto('/import');
  await expect(page.getByLabel('CSV file')).toBeVisible();
});

test('the intro turns take-home pay into a month plan', async ({ page }) => {
  await signUpThenSignIn(page, {
    name: 'Intro',
    email: uniqueEmail(),
    password: 'a-long-enough-password',
  });

  const intro = page.getByTestId('intro');
  await expect(intro.getByRole('button', { name: 'Next' })).toBeDisabled();
  await intro.getByLabel('Take-home pay a month').fill('4000');
  await intro.getByRole('button', { name: 'Next' }).click();
  await intro.getByRole('button', { name: 'See my plan' }).click();
  await intro
    .getByRole('button', { name: /^More for / })
    .first()
    .click();
  await intro.getByRole('button', { name: 'Start with this plan' }).click();

  await expect(intro).toBeHidden();
  await page.goto('/budgets');
  await expect(page.getByText('Groceries', { exact: true }).first()).toBeVisible();
});
