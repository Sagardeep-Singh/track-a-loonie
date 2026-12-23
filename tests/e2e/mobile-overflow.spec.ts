import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 402, height: 874 } });

const EMAIL = process.env.ADMIN_EMAIL ?? 'dev@example.com';
const PASSWORD = process.env.ADMIN_PASSWORD ?? 'devpassword123';

const login = async (page: import('@playwright/test').Page): Promise<void> => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
};

const ROUTES = ['/dashboard', '/transactions', '/budgets', '/accounts', '/settings', '/trends'];

test('no screen overflows horizontally at 402px', async ({ page }) => {
  await login(page);

  for (const route of ROUTES) {
    await page.goto(route);
    await expect(page.locator('nav[aria-label="Primary"]').nth(1)).toBeVisible();

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));

    expect(
      overflow.scrollWidth,
      `${route} overflows horizontally (${overflow.scrollWidth} > ${overflow.clientWidth})`,
    ).toBeLessThanOrEqual(overflow.clientWidth + 1);
  }
});

for (const width of [320, 402]) {
  test(`the Transactions quick filters fit one row at ${width}px`, async ({ page }) => {
    await login(page);
    await page.setViewportSize({ width, height: 874 });
    await page.goto('/transactions');

    const filters = page.getByRole('main').getByTestId('transaction-filters');
    await expect(filters).toBeVisible();
    const track = (await filters.boundingBox())!;
    expect(track.x + track.width).toBeLessThanOrEqual(width);
    expect(track.height).toBeLessThan(60);

    for (const name of [/^All$/, /^Spending$/, /^Income$/, /^Uncategorized/]) {
      const button = filters.getByRole('button', { name });
      const box = (await button.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(track.x + track.width);
      // the label isn't wider than its button
      expect(
        await button.evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el.firstChild!);
          return range.getBoundingClientRect().width <= el.getBoundingClientRect().width;
        }),
      ).toBe(true);
    }
  });
}
