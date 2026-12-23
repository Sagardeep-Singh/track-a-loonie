import { test, expect, type Page } from '@playwright/test';
import {
  addTransactionThroughApi,
  configureAiThroughApi,
  lastProviderRequest,
  lastUserMessage,
  programModels,
  programSuggest,
  seedAccountAndCategories,
  signUpFreshUser,
  uniqueApiKey,
} from './fixtures/ai-control';
import { AI_DAILY_SUGGEST_LIMIT } from '@/lib/ai';

/**
 * Shared setup: a fresh user with a configured + verified + disclosure-accepted
 * Anthropic key, driven through the real endpoints (mirroring how other specs
 * build fixture data), plus one eligible uncategorized transaction. The
 * "provider" is the local fixture server; see fixtures/ai-provider-server.ts
 * for why `page.route()` cannot be used here.
 */
type Setup = {
  apiKey: string;
  accountId: string;
  categories: Array<{ id: string; name: string }>;
};

const setUp = async (
  page: Page,
  tag: string,
  toggles?: { sendNote: boolean; sendAmount: boolean },
): Promise<Setup> => {
  const apiKey = uniqueApiKey();
  await signUpFreshUser(page, tag);
  const { accountId, categories } = await seedAccountAndCategories(page);
  await configureAiThroughApi(page, apiKey, toggles);
  return { apiKey, accountId, categories };
};

test('grouped payee cards: a suggestion becomes the main button and can be applied', async ({
  page,
}) => {
  const { apiKey, accountId, categories } = await setUp(page, 'ai-group');
  const payee = `E2E AI Group ${Date.now()}`;
  await addTransactionThroughApi(page, accountId, { payee });
  await programSuggest(page.request, apiKey, { status: 200, categoryId: categories[0].id });

  await page.goto('/categorize');
  const card = page.getByRole('main').getByTestId('payee-group-card').filter({ hasText: payee });
  await expect(card).toBeVisible();

  await card.getByRole('button', { name: 'Suggest with AI' }).click();

  // The suggestion becomes the card's main button, and nothing is applied yet.
  await card.getByRole('button', { name: `Put in ${categories[0].name}` }).click();
  await expect(card).toBeHidden();

  await page.reload();
  await expect(
    page.getByRole('main').getByTestId('payee-group-card').filter({ hasText: payee }),
  ).toHaveCount(0);
});

test('one by one: a suggestion becomes the main button and can be applied', async ({ page }) => {
  const { apiKey, accountId, categories } = await setUp(page, 'ai-table');
  const payee = `E2E AI Table ${Date.now()}`;
  await addTransactionThroughApi(page, accountId, { payee });
  await programSuggest(page.request, apiKey, { status: 200, categoryId: categories[1].id });

  await page.goto('/categorize');
  await page.getByRole('button', { name: 'One by one' }).click();
  const row = page.getByTestId('categorize-row').filter({ hasText: payee });
  await expect(row).toBeVisible();

  const button = row.getByRole('button', { name: 'Suggest with AI' });
  await button.click();

  await row.getByRole('button', { name: `Put in ${categories[1].name}` }).click();
  await expect(row).toBeHidden();
  await page.reload();
  await expect(page.getByTestId('categorize-row').filter({ hasText: payee })).toHaveCount(0);
});

test.describe('mobile width', () => {
  test.use({ viewport: { width: 402, height: 874 } });

  test('the suggested category applies from its card', async ({ page }) => {
    const { apiKey, accountId, categories } = await setUp(page, 'ai-mobile');
    const payee = `E2E AI Mobile ${Date.now()}`;
    await addTransactionThroughApi(page, accountId, { payee });
    await programSuggest(page.request, apiKey, { status: 200, categoryId: categories[2].id });

    await page.goto('/categorize');
    await page.getByRole('button', { name: 'One by one' }).click();
    const card = page.getByTestId('categorize-row').filter({ hasText: payee });
    await expect(card).toBeVisible();

    const button = card.getByRole('button', { name: 'Suggest with AI' });
    await expect(button).toHaveText('Suggest with AI');
    await button.click();

    await card.getByRole('button', { name: `Put in ${categories[2].name}` }).click();
    await expect(card).toBeHidden();
  });
});

test('a rule-matched row never offers Suggest at all', async ({ page }) => {
  const { accountId, categories } = await setUp(page, 'ai-rule');
  const payee = `E2E AI Ruled ${Date.now()}`;
  await page.request.post('/api/rules', {
    data: { categoryId: categories[0].id, matchText: payee, priority: 0 },
  });
  await addTransactionThroughApi(page, accountId, { payee });

  await page.goto('/categorize');
  const card = page.getByRole('main').getByTestId('payee-group-card').filter({ hasText: payee });
  await expect(card).toBeVisible();
  await expect(card.getByText('Rule match')).toBeVisible();
  // Absent, not merely disabled.
  await expect(card.getByRole('button', { name: 'Suggest with AI' })).toHaveCount(0);
});

const errorCase = async (
  page: Page,
  tag: string,
  programmed: { status?: number; delayMs?: number; categoryId?: string; raw?: unknown },
): Promise<{ page: Page; payee: string }> => {
  const { apiKey, accountId } = await setUp(page, tag);
  const payee = `E2E AI ${tag} ${Date.now()}`;
  await addTransactionThroughApi(page, accountId, { payee });
  await programSuggest(page.request, apiKey, programmed);
  await page.goto('/categorize');
  await page.getByRole('main').getByTestId('payee-group-card').filter({ hasText: payee }).waitFor();
  await page
    .getByRole('main')
    .getByTestId('payee-group-card')
    .filter({ hasText: payee })
    .getByRole('button', { name: 'Suggest with AI' })
    .click();
  return { page, payee };
};

test('provider 401 surfaces the exact rejected-key copy', async ({ page }) => {
  await errorCase(page, 'ai-e401', { status: 401 });
  await expect(page.getByRole('alert').filter({ hasText: 'API key was rejected' })).toHaveText(
    'Your Anthropic API key was rejected. Check it in Settings and save it again.',
  );
});

test('provider 429 surfaces the exact rate-limit copy', async ({ page }) => {
  await errorCase(page, 'ai-e429', { status: 429 });
  await expect(page.getByRole('alert').filter({ hasText: 'rate-limiting' })).toHaveText(
    'Anthropic is rate-limiting your key right now. Wait a minute and try again.',
  );
});

test('provider 500 surfaces the exact having-trouble copy', async ({ page }) => {
  await errorCase(page, 'ai-e500', { status: 500 });
  await expect(page.getByRole('alert').filter({ hasText: 'having trouble' })).toHaveText(
    'Anthropic is having trouble right now. Try again in a few minutes.',
  );
});

/**
 * The one intentionally slow test in the suite: it waits out the real
 * AI_TIMEOUT_MS (10s). Deliberately not multiplied across providers or render
 * sites — one case is enough to prove the hard timeout fires.
 */
test('a provider that hangs past the timeout surfaces the timed-out copy', async ({ page }) => {
  test.setTimeout(90_000);
  await errorCase(page, 'ai-etimeout', { status: 200, delayMs: 13_000 });
  await expect(page.getByRole('alert').filter({ hasText: 'timed out' })).toHaveText(
    'The request to Anthropic timed out. Try again in a few minutes.',
    { timeout: 30_000 },
  );
});

test('the "none" sentinel is informational, not an alert', async ({ page }) => {
  await errorCase(page, 'ai-enone', { status: 200, categoryId: 'none' });
  await expect(page.getByRole('status').filter({ hasText: 'No confident match' })).toHaveText(
    'No confident match. Pick a category yourself.',
  );
  await expect(page.getByRole('alert').filter({ hasText: 'No confident match' })).toHaveCount(0);
});

test('a response naming a category that is not the user\'s reads as "no confident match"', async ({
  page,
}) => {
  await errorCase(page, 'ai-eghost', {
    status: 200,
    raw: {
      content: [{ type: 'tool_use', name: 'pick_category', input: { categoryId: 'cat-ghost' } }],
    },
  });
  await expect(page.getByRole('status').filter({ hasText: 'No confident match' })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'No confident match' })).toHaveCount(0);
});

test('the (N+1)th suggestion of the day hits the local cap', async ({ page }) => {
  test.setTimeout(120_000);
  const { apiKey, accountId, categories } = await setUp(page, 'ai-cap');
  await programSuggest(page.request, apiKey, { status: 200, categoryId: categories[0].id });

  // Spend the whole day's quota through the real endpoint — faster than N UI
  // round trips, and the cap is a server property either way.
  for (let i = 0; i < AI_DAILY_SUGGEST_LIMIT; i += 1) {
    const id = await addTransactionThroughApi(page, accountId, {
      payee: `E2E AI Cap ${i} ${Date.now()}`,
    });
    const response = await page.request.post('/api/categorize/suggest-ai', {
      data: { transactionId: id },
    });
    expect(response.status(), `suggestion ${i + 1} should be under the cap`).toBe(200);
  }

  const overflowPayee = `E2E AI Cap overflow ${Date.now()}`;
  await addTransactionThroughApi(page, accountId, { payee: overflowPayee });
  await page.goto('/categorize');
  await page
    .getByRole('main')
    .getByTestId('payee-group-card')
    .filter({ hasText: overflowPayee })
    .getByRole('button', { name: 'Suggest with AI' })
    .click();

  await expect(page.getByRole('alert').filter({ hasText: "today's limit" })).toHaveText(
    `You've hit today's limit of ${AI_DAILY_SUGGEST_LIMIT} AI suggestions. Try again tomorrow.`,
  );
});

test('the note/amount opt-ins are enforced at the real HTTP boundary', async ({ page }) => {
  const { apiKey, accountId, categories } = await setUp(page, 'ai-optin', {
    sendNote: false,
    sendAmount: false,
  });
  const noteToken = `note-token-${Date.now()}`;
  const payee = `E2E AI Optin ${Date.now()}`;
  const transactionId = await addTransactionThroughApi(page, accountId, {
    payee,
    amount: '42.50',
    note: noteToken,
  });
  await programSuggest(page.request, apiKey, { status: 200, categoryId: categories[0].id });

  await page.request.post('/api/categorize/suggest-ai', { data: { transactionId } });
  let sent = await lastProviderRequest(page.request, apiKey);
  expect(lastUserMessage(sent?.body)).toContain(payee);
  expect(lastUserMessage(sent?.body)).not.toContain(noteToken);
  expect(lastUserMessage(sent?.body)).not.toContain('42.50');

  // Data minimization at the real HTTP boundary, not just in the builder: the
  // account name and the transaction date must never leave the server. This is
  // what would catch a future field added to AiSuggestionRequest.
  const wholeBody = JSON.stringify(sent?.body);
  expect(wholeBody).not.toContain('E2E Checking');
  expect(wholeBody).not.toContain(new Date().toISOString().slice(0, 10));
  for (const flag of ['isTransfer', 'isPayment', 'skippedAt', 'accountId']) {
    expect(wholeBody).not.toContain(flag);
  }

  await page.request.patch('/api/settings/ai/toggles', {
    data: { sendNote: true, sendAmount: true },
  });

  const second = await addTransactionThroughApi(page, accountId, {
    payee: `${payee} two`,
    amount: '42.50',
    note: noteToken,
  });
  await page.request.post('/api/categorize/suggest-ai', { data: { transactionId: second } });
  sent = await lastProviderRequest(page.request, apiKey);
  expect(lastUserMessage(sent?.body)).toContain(noteToken);
  expect(lastUserMessage(sent?.body)).toContain('42.50');
});

test('the suggestion request carries the model the user picked', async ({ page }) => {
  const apiKey = uniqueApiKey();
  await signUpFreshUser(page, 'ai-model-used');
  const { accountId, categories } = await seedAccountAndCategories(page);
  await programModels(page.request, apiKey, [
    { id: 'model-newest', created: 300 },
    { id: 'model-picked', created: 100 },
  ]);
  const saved = await page.request.put('/api/settings/ai', {
    data: { provider: 'ANTHROPIC', apiKey, sendNote: false, sendAmount: false },
  });
  expect(saved.ok()).toBe(true);
  await page.request.post('/api/settings/ai/disclosure');

  // Pick the one that is *not* the auto-picked first entry.
  const patched = await page.request.patch('/api/settings/ai/model', {
    data: { modelId: 'model-picked' },
  });
  expect(patched.ok()).toBe(true);

  await programSuggest(page.request, apiKey, { status: 200, categoryId: categories[0].id });
  const transactionId = await addTransactionThroughApi(page, accountId, {
    payee: `E2E AI Model ${Date.now()}`,
  });
  await page.request.post('/api/categorize/suggest-ai', { data: { transactionId } });

  const sent = await lastProviderRequest(page.request, apiKey);
  expect(sent?.body.model).toBe('model-picked');
});

test('a model the provider rejects gives an actionable per-row error, not a sticky disable', async ({
  page,
}) => {
  const apiKey = uniqueApiKey();
  await signUpFreshUser(page, 'ai-model-reject');
  const { accountId } = await seedAccountAndCategories(page);
  await configureAiThroughApi(page, apiKey);

  const rejected = `E2E AI Rejected ${Date.now()}`;
  const other = `E2E AI Other ${Date.now()}`;
  await addTransactionThroughApi(page, accountId, { payee: rejected });
  await addTransactionThroughApi(page, accountId, { payee: other });

  // 404 from the *suggest* endpoint: an unpermitted or retired model id.
  await programSuggest(page.request, apiKey, { status: 404 });

  await page.goto('/categorize');
  const rejectedCard = page
    .getByRole('main')
    .getByTestId('payee-group-card')
    .filter({ hasText: rejected });
  await rejectedCard.waitFor();
  await rejectedCard.getByRole('button', { name: 'Suggest with AI' }).click();

  await expect(
    page.getByRole('alert').filter({ hasText: "wouldn't accept the AI model" }),
  ).toHaveText(
    "Anthropic wouldn't accept the AI model saved in your Settings. Pick a different model in Settings.",
  );

  // Only the daily cap latches the disable-everything branch; a model problem
  // on one row must not take the rest of the queue with it.
  await expect(
    page
      .getByRole('main')
      .getByTestId('payee-group-card')
      .filter({ hasText: other })
      .getByRole('button', { name: 'Suggest with AI' }),
  ).toBeEnabled();
});

test('a rejected model is never auto-cleared from Settings', async ({ page }) => {
  const apiKey = uniqueApiKey();
  await signUpFreshUser(page, 'ai-model-noclear');
  const { accountId } = await seedAccountAndCategories(page);
  await configureAiThroughApi(page, apiKey);
  const payee = `E2E AI NoClear ${Date.now()}`;
  await addTransactionThroughApi(page, accountId, { payee });
  await programSuggest(page.request, apiKey, { status: 404 });

  await page.goto('/categorize');
  const card = page.getByRole('main').getByTestId('payee-group-card').filter({ hasText: payee });
  await card.waitFor();
  await card.getByRole('button', { name: 'Suggest with AI' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: "wouldn't accept the AI model" }),
  ).toBeVisible();

  const settings = await (await page.request.get('/api/settings/ai')).json();
  expect(settings.modelId).toBe('fixture-model');

  // The same failure again, rather than a different one: the stored id is
  // unchanged, so nothing "helpfully" fell back to another model.
  await page.goto('/categorize');
  const again = page.getByRole('main').getByTestId('payee-group-card').filter({ hasText: payee });
  await again.waitFor();
  await again.getByRole('button', { name: 'Suggest with AI' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: "wouldn't accept the AI model" }),
  ).toBeVisible();

  const sent = await lastProviderRequest(page.request, apiKey);
  expect(sent?.body.model).toBe('fixture-model');
});
