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

// Both navs carry aria-label="Primary"; the sidebar comes first in the DOM.
const sidebar = (page: import('@playwright/test').Page) =>
  page.locator('nav[aria-label="Primary"]').first();
const bottomNav = (page: import('@playwright/test').Page) =>
  page.locator('nav[aria-label="Primary"]').nth(1);

test.describe('mobile width', () => {
  test.use({ viewport: { width: 402, height: 874 } });

  test('sidebar is hidden and the bottom nav is visible', async ({ page }) => {
    await login(page);

    await expect(sidebar(page)).toBeHidden();
    await expect(bottomNav(page)).toBeVisible();

    for (const label of ['Overview', 'Transactions', 'Categorize', 'Budgets']) {
      await expect(bottomNav(page).getByRole('link', { name: label })).toBeVisible();
    }
    await expect(bottomNav(page).getByRole('button', { name: 'More' })).toBeVisible();
  });

  test('the "More" modal reaches the remaining nav items and closes on navigation', async ({
    page,
  }) => {
    await login(page);

    await bottomNav(page).getByRole('button', { name: 'More' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    for (const label of ['Trends', 'Accounts', 'Rules', 'Import', 'Settings']) {
      await expect(dialog.getByRole('link', { name: label })).toBeVisible();
    }
    await expect(dialog.getByRole('button', { name: 'Sign out' })).toBeVisible();

    await dialog.getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/\/settings/);
    await expect(dialog).toBeHidden();
  });

  test('the month ring sits above its numbers', async ({ page }) => {
    await login(page);
    await page.goto('/dashboard');
    const hero = page.getByTestId('month-hero');
    test.skip((await hero.count()) === 0, 'this user has no account yet');
    // the page streams in as a hidden copy first
    await expect(page.getByRole('main').getByTestId('month-hero')).toBeVisible();

    const ring = await hero.getByTestId('ring').boundingBox();
    const heading = await hero.getByRole('heading').first().boundingBox();
    expect(ring!.y + ring!.height).toBeLessThanOrEqual(heading!.y);
  });

  test('sidebar and bottom-nav Categorize badge state agree', async ({ page }) => {
    await login(page);

    // Read both regardless of visibility — only one is displayed at a time.
    // The badge is omitted entirely when nothing is left to categorize.
    const sidebarBadge = sidebar(page).getByTestId('nav-badge-categorize');
    const count =
      (await sidebarBadge.count()) > 0 ? Number((await sidebarBadge.textContent())?.trim()) : 0;

    const dot = page.getByTestId('nav-dot-categorize');
    if (count > 0) {
      await expect(dot).toHaveCount(1);
      await expect(dot).toHaveClass(/bg-rose/);
    } else {
      await expect(dot).toHaveCount(0);
    }
  });
});

test.describe('desktop width (regression)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('sidebar is visible and the bottom nav is hidden', async ({ page }) => {
    await login(page);

    await expect(sidebar(page)).toBeVisible();
    await expect(bottomNav(page)).toBeHidden();

    // Overview has its own button, so the sidebar offers one everywhere else
    const logLink = sidebar(page).getByRole('link', { name: 'Log a transaction' });
    await expect(logLink).toHaveCount(0);
    await page.goto('/budgets');
    await expect(logLink).toBeVisible();
  });

  test('the month ring sits beside its numbers', async ({ page }) => {
    await login(page);
    await page.goto('/dashboard');
    const hero = page.getByTestId('month-hero');
    test.skip((await hero.count()) === 0, 'this user has no account yet');
    // the page streams in as a hidden copy first
    await expect(page.getByRole('main').getByTestId('month-hero')).toBeVisible();

    const ring = await hero.getByTestId('ring').boundingBox();
    const heading = await hero.getByRole('heading').first().boundingBox();
    expect(ring!.x + ring!.width).toBeLessThanOrEqual(heading!.x);
  });
});
