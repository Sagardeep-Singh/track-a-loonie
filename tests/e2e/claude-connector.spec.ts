import { createHash, randomBytes } from 'node:crypto';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { signUpThenSignIn } from './fixtures/auth';
import { CLIENT_ID, REDIRECT_URI } from './fixtures/claude-client-server';

/** Plays Claude: starts the sign-in, trades the code for a token and calls tools. */

const ORIGIN = 'http://localhost:3000';
const RESOURCE = `${ORIGIN}/api/mcp`;
const PASSWORD = 'e2e-connector-password-1';

const newUser = () => ({
  name: 'Connector',
  email: `connector-${randomBytes(6).toString('hex')}@example.com`,
  password: PASSWORD,
});

const newRequest = (): { url: string; verifier: string } => {
  const verifier = randomBytes(32).toString('base64url');
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    scope: 'budget:read offline_access',
    state: 'e2e-state',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    resource: RESOURCE,
  });
  return { url: `/api/auth/oauth2/authorize?${query}`, verifier };
};

const signIn = async (page: Page, email: string): Promise<void> => {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
};

/** Presses Connect and waits to land back in Claude, returning what it was given. */
const approve = async (page: Page): Promise<URLSearchParams> => {
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Back in Claude' })).toBeVisible();
  return new URL(page.url()).searchParams;
};

type Tokens = { access_token: string; refresh_token: string };

const requestToken = (request: APIRequestContext, form: Record<string, string>) =>
  request.post('/api/auth/oauth2/token', {
    form: { client_id: CLIENT_ID, resource: RESOURCE, ...form },
  });

const tradeCode = async (
  request: APIRequestContext,
  code: string,
  verifier: string,
): Promise<Tokens> => {
  const response = await requestToken(request, {
    grant_type: 'authorization_code',
    code,
    code_verifier: verifier,
    redirect_uri: REDIRECT_URI,
  });
  expect(response.status(), await response.text()).toBe(200);
  return response.json();
};

const mcp = async (
  request: APIRequestContext,
  token: string,
  method: string,
  params: object = {},
) => {
  const response = await request.post('/api/mcp', {
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2025-06-18',
    },
    data: { jsonrpc: '2.0', id: 1, method, params },
  });
  expect(response.status(), await response.text()).toBe(200);
  const body = await response.text();
  // the reply is either plain JSON or a single server-sent event
  return JSON.parse(body.match(/^data: (.*)$/m)?.[1] ?? body).result;
};

const callTool = async (
  request: APIRequestContext,
  token: string,
  name: string,
  args: object = {},
): Promise<{ isError: boolean; text: string }> => {
  const result = await mcp(request, token, 'tools/call', { name, arguments: args });
  return { isError: result.isError ?? false, text: result.content[0].text };
};

test('points an app without a token at the sign-in server', async ({ request }) => {
  const response = await request.post('/api/mcp', { data: {} });
  expect(response.status()).toBe(401);
  const metadataUrl = response.headers()['www-authenticate'].match(/resource_metadata="([^"]+)"/);

  const resource = await (await request.get(metadataUrl![1])).json();
  expect(resource.resource).toBe(RESOURCE);
  expect(resource.authorization_servers).toEqual([`${ORIGIN}/api/auth`]);

  const server = await request.get('/.well-known/oauth-authorization-server/api/auth');
  expect(await server.json()).toMatchObject({
    authorization_endpoint: `${ORIGIN}/api/auth/oauth2/authorize`,
    client_id_metadata_document_supported: true,
  });
});

test('connects a signed-out user, answers every tool, and stops on disconnect', async ({
  page,
  playwright,
}) => {
  const user = newUser();
  await signUpThenSignIn(page, user);
  await page.context().clearCookies();
  // Claude's own requests carry no browser cookies
  const claude = await playwright.request.newContext({ baseURL: ORIGIN });

  const { url, verifier } = newRequest();
  await page.goto(url);
  await expect(page).toHaveURL(/\/login\?/);
  await signIn(page, user.email);

  await expect(
    page.getByRole('heading', { name: 'Connect Claude to Track a Loonie' }),
  ).toBeVisible();
  await expect(page.getByText(user.email)).toBeVisible();
  await expect(page.getByText('Only continue if you just started this')).toBeVisible();
  const answer = await approve(page);
  expect(answer.get('state')).toBe('e2e-state');
  const tokens = await tradeCode(claude, answer.get('code')!, verifier);

  const { tools } = await mcp(claude, tokens.access_token, 'tools/list');
  const names = tools.map((t: { name: string }) => t.name);
  expect(names.toSorted()).toEqual([
    'get_budgets',
    'get_month_overview',
    'get_net_worth',
    'get_trends',
    'list_accounts',
    'list_categories',
    'search_transactions',
  ]);
  for (const name of names) {
    const result = await callTool(claude, tokens.access_token, name);
    expect(result, `${name}: ${result.text}`).toMatchObject({ isError: false });
  }

  await page.goto('/settings?tab=ai');
  await expect(page.getByText(RESOURCE)).toBeVisible();
  await page.getByRole('button', { name: 'Disconnect Claude' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.getByRole('button', { name: 'Disconnect Claude' })).toBeHidden();

  // the access token itself is still valid for several minutes
  const after = await callTool(claude, tokens.access_token, 'list_accounts');
  expect(after.isError).toBe(true);
  expect(after.text).toContain('This connection was removed');
  const refresh = await requestToken(claude, {
    grant_type: 'refresh_token',
    refresh_token: tokens.refresh_token,
  });
  expect(refresh.status()).toBe(400);
  await claude.dispose();
});

test("only shows the connected account's own data", async ({ page, playwright }) => {
  const claude = await playwright.request.newContext({ baseURL: ORIGIN });
  const connect = async (accountName: string): Promise<string> => {
    await page.context().clearCookies();
    await signUpThenSignIn(page, newUser());
    const created = await page.request.post('/api/accounts', {
      data: { name: accountName, type: 'CHECKING', startingBalance: '10.00' },
    });
    expect(created.ok(), await created.text()).toBe(true);
    const { url, verifier } = newRequest();
    await page.goto(url);
    const code = (await approve(page)).get('code')!;
    return (await tradeCode(claude, code, verifier)).access_token;
  };

  const first = await connect('First person account');
  const second = await connect('Second person account');

  const firstAccounts = (await callTool(claude, first, 'list_accounts')).text;
  const secondAccounts = (await callTool(claude, second, 'list_accounts')).text;
  expect(firstAccounts).toContain('First person account');
  expect(firstAccounts).not.toContain('Second person account');
  expect(secondAccounts).toContain('Second person account');
  expect(secondAccounts).not.toContain('First person account');
  await claude.dispose();
});

test('Cancel sends the user back without access', async ({ page }) => {
  await signUpThenSignIn(page, newUser());
  await page.goto(newRequest().url);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'Back in Claude' })).toBeVisible();

  const answer = new URL(page.url()).searchParams;
  expect(answer.get('error')).toBe('access_denied');
  expect(answer.get('code')).toBeNull();
});

test('refuses a request that was changed or has expired', async ({ page }) => {
  await signUpThenSignIn(page, newUser());
  await page.goto(newRequest().url);
  await expect(page.getByRole('button', { name: 'Connect', exact: true })).toBeVisible();

  const changed = new URL(page.url());
  changed.searchParams.set('state', 'someone-else');
  await page.goto(changed.toString());
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.getByText('This connection request expired.')).toBeVisible();

  changed.searchParams.set('exp', '1');
  await page.goto(changed.toString());
  await expect(page.getByRole('heading', { name: 'Nothing to connect' })).toBeVisible();
});
